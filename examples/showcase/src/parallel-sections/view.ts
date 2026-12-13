import type { Cut } from './model.js';

interface Facet {
  id: number;
  xy: number[];
  front: boolean;
  shade: number;
  area: number;
}

// Convex sources only. The mean of the section vertices provides an
// interior point, even for cuts whose centre is away from the w axis.
export function project(cut: Cut, yaw: number, pitch: number): Facet[] {
  if (!cut.triangles) return [];
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cx = Math.cos(pitch),
    sx = Math.sin(pitch);
  const a = cut.points,
    count = cut.triangles * 3;
  let mx = 0,
    my = 0,
    mz = 0;
  const view = new Float64Array(count * 3);
  for (let i = 0; i < count; i++) {
    const x = a[4 * i]!,
      y = a[4 * i + 1]!,
      z = a[4 * i + 2]!;
    const d = cy * z - sy * x;
    mx += view[3 * i] = cy * x + sy * z;
    my += view[3 * i + 1] = cx * y - sx * d;
    mz += view[3 * i + 2] = sx * y + cx * d;
  }
  mx /= count;
  my /= count;
  mz /= count;
  const facets: Facet[] = [];
  for (let i = 0; i < cut.triangles; i++) {
    const j = 9 * i;
    const x = view[j]!,
      y = view[j + 1]!,
      z = view[j + 2]!;
    const bx = view[j + 3]!,
      by = view[j + 4]!,
      bz = view[j + 5]!;
    const dx = view[j + 6]!,
      dy = view[j + 7]!,
      dz = view[j + 8]!;
    const u = (by - y) * (dz - z) - (bz - z) * (dy - y);
    const v = (bz - z) * (dx - x) - (bx - x) * (dz - z);
    const w = (bx - x) * (dy - y) - (by - y) * (dx - x);
    if (Math.abs(w) < 1e-14) continue;
    const sign = (x - mx) * u + (y - my) * v + (z - mz) * w < 0 ? -1 : 1;
    const shade = (sign * (-0.49 * u + 0.69 * v + 0.52 * w)) / Math.hypot(u, v, w);
    facets.push({
      id: cut.owners[i]!,
      xy: [x, -y, bx, -by, dx, -dy],
      front: sign * w > 0,
      shade,
      area: Math.abs(w)
    });
  }
  return facets;
}

function scale(width: number, height: number) {
  return Math.min(width * 0.447, height * 0.414);
}

export function pick(canvas: HTMLCanvasElement, faces: Facet[], x: number, y: number) {
  const box = canvas.getBoundingClientRect();
  const s = scale(box.width, box.height);
  const px = (x - box.left - box.width / 2) / s,
    py = (y - box.top - box.height / 2) / s;
  return faces.find((f) => {
    if (!f.front) return false;
    const p = f.xy;
    const side = (i: number, j: number) =>
      (p[j]! - p[i]!) * (py - p[i + 1]!) - (p[j + 1]! - p[i + 1]!) * (px - p[i]!);
    const a = side(0, 2),
      b = side(2, 4),
      c = side(4, 0);
    return (a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0);
  })?.id;
}

// Start with a prominent tetrahedron visible in several cuts.
export function guide(sets: Facet[][]) {
  const score = new Map<number, number>();
  for (const faces of sets)
    for (const f of faces) {
      if (f.front) score.set(f.id, (score.get(f.id) ?? 0) + Math.sqrt(f.area));
    }
  let best = 0,
    id = 0;
  for (const [key, value] of score)
    if (value > best) {
      id = key;
      best = value;
    }
  return id;
}

export function paint(canvas: HTMLCanvasElement, faces: Facet[], pin: number, index: number) {
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
  if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
  const g = canvas.getContext('2d')!;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, width, height);
  const s = scale(width, height);
  g.translate(width / 2, height / 2);
  const draw = (f: Facet, marked: boolean) => {
    const p = f.xy;
    g.beginPath();
    g.moveTo(p[0]! * s, p[1]! * s);
    g.lineTo(p[2]! * s, p[3]! * s);
    g.lineTo(p[4]! * s, p[5]! * s);
    g.closePath();
    if (marked) {
      g.fillStyle = f.front ? '#ffb047' : '#ffb04752';
      g.strokeStyle = '#ffe6a6';
      g.lineWidth = 1.6;
      g.setLineDash(f.front ? [] : [3, 3]);
    } else {
      const t = Math.max(0, (f.shade + 0.5) / 1.5);
      g.fillStyle = 'hsl(' + (204 - t * 31 + index) + ',55%,' + (16 + 60 * t * t) + '%)';
      g.strokeStyle = 'rgba(170,229,237,.45)';
      g.lineWidth = 0.78;
    }
    g.fill();
    g.stroke();
  };
  g.setLineDash([]);
  for (const f of faces) if (f.front) draw(f, false);
  for (const f of faces) if (f.id === pin) draw(f, true);
}
