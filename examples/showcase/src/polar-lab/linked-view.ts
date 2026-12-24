import type { ConvexRegion3 } from '@holotope/core';
import type { Camera } from './view.js';

type Screen = { x: number; y: number; z: number };
type Point = ArrayLike<number>;
export type Layers = 'both' | 'section' | 'shadow';

export function drawLinked(
  canvas: HTMLCanvasElement,
  eye: Camera,
  shadow: ConvexRegion3,
  section: ConvexRegion3,
  marker: Point,
  radius: number,
  labels: string[],
  side: number,
  mode: Layers,
  inside: boolean
) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    dpr = Math.min(devicePixelRatio, 2);
  const g = canvas.getContext('2d')!;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const s = (Math.min(w, h) * 0.443) / radius,
    cx = w / 2,
    cy = h / 2;
  const c = Math.cos(eye.yaw),
    d = Math.sin(eye.yaw),
    u = Math.cos(eye.pitch),
    v = Math.sin(eye.pitch);
  const ink = side ? '#ffb574' : '#73ebdd',
    edge = side ? '#ffe2ba' : '#c9fff8';
  function project(p: Point): Screen {
    const z = -d * p[0]! + c * p[2]!;
    return {
      x: cx + s * (c * p[0]! + d * p[2]!),
      y: cy - s * (u * p[1]! - v * z),
      z: s * (v * p[1]! + u * z)
    };
  }
  function invert(x: number, y: number, z: number) {
    const a = (x - cx) / s,
      b = (cy - y) / s,
      depth = -b * v + (u * z) / s;
    return [c * a - d * depth, u * b + (v * z) / s, d * a + c * depth];
  }
  function dot(p: Screen, r: number, fill: string) {
    g.fillStyle = fill;
    g.beginPath();
    g.arc(p.x, p.y, r, 0, Math.PI * 2);
    g.fill();
  }
  function line(x: number, y: number, x1: number, y1: number) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x1, y1);
    g.stroke();
  }
  function path(points: Screen[]) {
    const path = new Path2D();
    points.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
    path.closePath();
    return path;
  }
  g.lineJoin = 'round';
  const image = shadow.points.map(project);
  function wire(front: boolean) {
    if (mode === 'section') return;
    g.lineWidth = front ? 1.15 : 1;
    g.setLineDash(front ? [4, 4] : []);
    g.strokeStyle = ink + (front ? 'bf' : '45');
    const drawn = new Set<string>();
    for (const face of shadow.faces) {
      for (let i = 0; i < face.length; i++) {
        const j = face[i]!,
          k = face[(i + 1) % face.length]!,
          key = Math.min(j, k) + ':' + Math.max(j, k);
        if (drawn.has(key)) continue;
        drawn.add(key);
        const p = image[j]!,
          q = image[k]!;
        line(p.x, p.y, q.x, q.y);
      }
    }
    g.setLineDash([]);
    if (front) for (const p of image) dot(p, 2, edge);
  }
  wire(false);
  const hits: { path: Path2D; p: Screen; x: number; y: number; z: number }[] = [];
  const vertices = section.points.map(project);
  if (mode !== 'shadow') {
    // In screen coordinates +y points down: a front face has negative signed area.
    for (const face of section.faces) {
      const points = face.map((i) => vertices[i]!);
      const p = points[0]!;
      let x = 0,
        y = 0,
        z = 0;
      for (let i = 1; i < points.length - 1; i++) {
        const l = points[i]!,
          r = points[i + 1]!;
        x += (l.y - p.y) * (r.z - p.z) - (l.z - p.z) * (r.y - p.y);
        y += (l.z - p.z) * (r.x - p.x) - (l.x - p.x) * (r.z - p.z);
        z += (l.x - p.x) * (r.y - p.y) - (l.y - p.y) * (r.x - p.x);
      }
      if (section.rank === 3 && z >= -1e-7) continue;
      const facePath = path(points);
      const light = (x * 0.38 + y * 0.68 - z * 0.62) / (Math.hypot(x, y, z) || 1);
      const hue = side ? 26 + light * 9 : 185 - light * 11;
      const level = 23 + Math.max(-0.45, light) * 31;
      const gradient = g.createLinearGradient(w * 0.3, h * 0.12, w * 0.67, h);
      gradient.addColorStop(0, 'hsl(' + hue + ' 72% ' + (level + 17) + '%)');
      gradient.addColorStop(1, 'hsl(' + (hue + (side ? -14 : 15)) + ' 70% ' + (level - 7) + '%)');
      g.fillStyle = gradient;
      g.fill(facePath);
      g.lineWidth = 1.45;
      g.strokeStyle = edge + 'd5';
      g.stroke(facePath);
      if (Math.abs(z) > 1e-7) hits.push({ path: facePath, p, x, y, z });
    }
    if (section.rank === 1) {
      g.lineWidth = 3;
      g.strokeStyle = edge;
      line(vertices[0]!.x, vertices[0]!.y, vertices[1]!.x, vertices[1]!.y);
    }
    if (section.rank === 0) dot(vertices[0]!, 5, edge);
  }
  wire(true);

  const mark = project(marker);
  const accent = inside ? '#f8fcff' : '#ff7894';
  g.setLineDash([2, 3]);
  g.strokeStyle = accent + 'aa';
  g.lineWidth = 1;
  line(cx, cy, mark.x, mark.y);
  g.setLineDash([]);
  dot({ x: cx, y: cy, z: 0 }, 2.4, '#06141a');
  dot(mark, 13, accent + '35');
  dot(mark, 8, '#07171f');
  dot(mark, 6, accent);
  dot(mark, 2.2, '#0e2637');
  const ox = 43,
    oy = h - 44;
  g.font = '11px ui-monospace,monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let i = 0; i < 3; i++) {
    const a = project([0, 1, 2].map((j) => (i === j ? 1 : 0))),
      dx = (a.x - cx) / s,
      dy = (a.y - cy) / s;
    g.strokeStyle = ink + 'aa';
    g.lineWidth = 1.4;
    line(ox, oy, ox + dx * 23, oy + dy * 23);
    g.fillStyle = edge;
    g.fillText(labels[i]!, ox + dx * 33, oy + dy * 33);
  }
  return {
    mark,
    move: (x: number, y: number) => invert(x, y, mark.z),
    pick(x: number, y: number) {
      for (const f of hits) {
        if (!g.isPointInPath(f.path, x * dpr, y * dpr)) continue;
        return invert(x, y, f.p.z - ((x - f.p.x) * f.x + (y - f.p.y) * f.y) / f.z);
      }
      return undefined;
    }
  };
}
