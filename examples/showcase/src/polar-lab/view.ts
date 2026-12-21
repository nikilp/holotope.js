import type { Section } from './model.js';

type Point = { x: number; y: number; z: number };
export type Camera = { yaw: number; pitch: number };
export type Display = 'both' | 'section' | 'shadow';

function hull(points: Point[]) {
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (input: Point[]) => {
    const chain: Point[] = [];
    for (const p of input) {
      while (chain.length >= 2) {
        const a = chain.at(-2)!,
          b = chain.at(-1)!;
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 1e-6) break;
        chain.pop();
      }
      chain.push(p);
    }
    chain.pop();
    return chain;
  };
  return half(points).concat(half(points.reverse()));
}

export function draw(
  canvas: HTMLCanvasElement,
  side: Section,
  camera: Camera,
  mode: Display,
  polar: boolean,
  selected: number,
  witness: number
) {
  const { width: w, height: h } = canvas.getBoundingClientRect(),
    d = Math.min(devicePixelRatio, 2);
  const ctx = canvas.getContext('2d')!;
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d);
    canvas.height = Math.round(h * d);
  }
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.lineJoin = 'round';
  const { yaw, pitch } = camera,
    c = Math.cos(yaw),
    s = Math.sin(yaw),
    a = Math.cos(pitch),
    b = Math.sin(pitch);
  const { solid, world, cut } = side;
  let radius = 0;
  for (let i = 0; i < solid.lattice.vertexCount; i++) {
    radius = Math.max(radius, Math.hypot(...world.subarray(i * 4, i * 4 + 4)));
  }
  const scale = (Math.min(w, h) * 0.465) / radius;
  function project(p: Float64Array, i: number) {
    const j = i * 4,
      x = p[j]!,
      y = p[j + 1]!,
      z = p[j + 2]!;
    const depth = -s * x + c * z;
    return {
      x: w / 2 + scale * (c * x + s * z),
      y: h / 2 - scale * (a * y - b * depth),
      z: scale * (b * y + a * depth)
    };
  }
  const nodes = Array.from({ length: solid.lattice.vertexCount }, (_, i) => project(world, i));
  const ink = polar ? '#ffb574' : '#75e7dc';
  function dot(p: Point, size: number, color: string) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, size, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  const edges = solid.lattice.layers[1]!.vertices.data;
  if (mode !== 'section') {
    ctx.lineWidth = mode === 'shadow' ? 1.35 : 1;
    ctx.strokeStyle = ink;
    for (let i = 0; i < edges.length; i += 2) {
      const u = nodes[edges[i]!]!,
        v = nodes[edges[i + 1]!]!;
      ctx.globalAlpha =
        (0.52 + (0.21 * (u.z + v.z)) / Math.max(w, h)) * (mode === 'shadow' ? 1 : 0.52);
      ctx.beginPath();
      ctx.moveTo(u.x, u.y);
      ctx.lineTo(v.x, v.y);
      ctx.stroke();
    }
    ctx.globalAlpha = mode === 'shadow' ? 1 : 0.78;
    for (const p of nodes) dot(p, mode === 'shadow' ? 2.4 : 1.65, ink);
    ctx.globalAlpha = 1;
  }
  const hits = new Map<number, Path2D>();
  if (mode !== 'shadow') {
    // Merge the triangles of each incident source facet into one polygon.
    const vertices = Array.from({ length: cut.triangles * 3 }, (_, i) => project(cut.points, i));
    for (const [id, indices] of side.faces) {
      const pts = hull(indices.map((i) => vertices[i]!));
      if (pts.length < 3) continue;
      const o = pts[0]!,
        l = pts[1]!,
        r = pts.at(-1)!;
      const x1 = l.x - o.x,
        y1 = l.y - o.y,
        z1 = l.z - o.z,
        x2 = r.x - o.x,
        y2 = r.y - o.y,
        z2 = r.z - o.z;
      const nx = y1 * z2 - z1 * y2,
        ny = z1 * x2 - x1 * z2,
        nz = x1 * y2 - y1 * x2;
      const mag = Math.hypot(nx, ny, nz);
      // A central section contains the origin. The screen hull is clockwise,
      // so its normal has positive z. Only outward-facing hulls are visible.
      if (nz < 1e-6 || nx * (o.x - w / 2) + ny * (o.y - h / 2) + nz * o.z <= 0) continue;
      const path = new Path2D();
      path.moveTo(o.x, o.y);
      for (const p of pts.slice(1)) path.lineTo(p.x, p.y);
      path.closePath();
      hits.set(id, path);
      const light = (-0.48 * nx - 0.69 * ny + 0.53 * nz) / mag;
      const t = 31 + light * 24 + (10 * nz) / mag;
      const hue = polar ? 24 + light * 8 : 183 - light * 12;
      const gradient = ctx.createLinearGradient(w * 0.25, 0, w * 0.7, h);
      gradient.addColorStop(0, 'hsl(' + hue + ' 68% ' + (t + 13) + '%)');
      gradient.addColorStop(
        1,
        'hsl(' + (hue + (polar ? -12 : 14)) + ' 73% ' + Math.max(9, t - 9) + '%)'
      );
      ctx.fillStyle = selected === id ? '#ffdf7a' : gradient;
      ctx.fill(path);
      ctx.strokeStyle = polar ? '#ffe1bcaa' : '#cafdf8ae';
      ctx.lineWidth = 1.2;
      ctx.stroke(path);
    }
  }
  if (witness >= 0 && nodes[witness]) {
    const p = nodes[witness]!;
    ctx.strokeStyle = '#ffdf7a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 9, 0, 2 * Math.PI);
    ctx.stroke();
    dot(p, 5, '#101b25');
    dot(p, 3.6, '#ffdf7a');
  }
  return (x: number, y: number) => {
    for (const [i, path] of hits) if (ctx.isPointInPath(path, x * d, y * d)) return i;
    return -1;
  };
}
