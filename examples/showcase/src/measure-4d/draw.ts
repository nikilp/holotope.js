import { raggedItem, type ParallelSection4 } from '@holotope/core';
import type { Measured } from './model.js';

type Point = { x: number; y: number; z: number };
type Ctx = CanvasRenderingContext2D;
type Project = (p: Float64Array, index: number) => Point;
export type Camera = { yaw: number; pitch: number };
export type Hit = { id: number; row?: number };
export type Pick = (x: number, y: number) => Hit | undefined;
const gold = '#ffc174';
export const mint = '#68e4ce',
  violet = '#b69aff';

function setup(canvas: HTMLCanvasElement) {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  const scale = Math.min(3, window.devicePixelRatio || 1);
  const width = Math.max(1, Math.round(w * scale)),
    height = Math.max(1, Math.round(h * scale));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return { ctx, w, h };
}

function camera(side: Measured, eye: Camera, w: number, h: number, diagram: boolean): Project {
  const cy = Math.cos(eye.yaw),
    sy = Math.sin(eye.yaw);
  const cp = Math.cos(eye.pitch),
    sp = Math.sin(eye.pitch);
  const n = side.body.lattice.vertexCount;
  let radius = 0;
  for (let i = 0; i < n; i++)
    radius = Math.max(radius, Math.hypot(...side.world.subarray(i * 4, i * 4 + 4)));
  const view: Project = (p, i) => {
    const k = 4 * i;
    let x = p[k]!,
      y = p[k + 1]!,
      z = p[k + 2]!;
    if (diagram) {
      // Fixed extra tilt for the context diagrams only. Never use the
      // perspective-divided coordinates for section measurements.
      const v = p[k + 3]!;
      const a = 0.96 * v + 0.28 * x;
      x = 0.96 * x - 0.28 * v;
      const b = 0.8 * a - 0.6 * y;
      y = 0.8 * y + 0.6 * a;
      const factor = 1 / (1 - (0.96 * b - 0.28 * z) / (2.45 * radius));
      z = (0.96 * z + 0.28 * b) * factor;
      x *= factor;
      y *= factor;
    }
    const d = cy * z - sy * x;
    return { x: cy * x + sy * z, y: sp * d - cp * y, z: cp * d + sp * y };
  };
  const all = Array.from({ length: n }, (_, i) => view(side.world, i));
  const xs = all.map((p) => p.x),
    ys = all.map((p) => p.y);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys);
  const small = h < 220;
  const padTop = small ? 43 : h < 290 ? 47 : 55,
    padBottom = small ? 24 : 39;
  const scale = Math.min((w * 0.86) / (right - left), (h - padTop - padBottom) / (bottom - top));
  return (p, i) => {
    const point = view(p, i);
    return {
      x: (point.x - (left + right) / 2) * scale + w / 2,
      y: (point.y - (top + bottom) / 2) * scale + (h + padTop - padBottom) / 2,
      z: point.z * scale
    };
  };
}

function path(c: Ctx, pts: Point[], stroke: string, width: number, fill?: string) {
  c.beginPath();
  for (const p of pts) c.lineTo(p.x, p.y);
  if (pts.length > 2) c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  c.strokeStyle = stroke;
  c.lineWidth = width;
  c.stroke();
}

function dot(c: Ctx, p: Point, r: number, color: string, glow = false) {
  if (glow) {
    c.shadowColor = color;
    c.shadowBlur = 13;
  }
  c.beginPath();
  c.arc(p.x, p.y, r, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  c.shadowBlur = 0;
}

function marker(c: Ctx, p: Point, color: string, hot: boolean, r: number) {
  if (hot) dot(c, p, r * 2.6, color + '25', true);
  dot(c, p, r + 1.25, '#0d1522');
  dot(c, p, r, color, hot);
  if (hot) dot(c, p, r / 2.3, '#fff7df');
}

function center(points: Point[]): Point {
  const p = { x: 0, y: 0, z: 0 };
  for (const q of points) {
    p.x += q.x / points.length;
    p.y += q.y / points.length;
    p.z += q.z / points.length;
  }
  return p;
}

// Projection markers index the maximal facets, not the tetrahedra in their fan.
export function diagram(
  canvas: HTMLCanvasElement,
  side: Measured,
  eye: Camera,
  pin: number,
  source: boolean,
  color: string
): Pick {
  const { ctx: c, w, h } = setup(canvas);
  const toScreen = camera(side, eye, w, h, true);
  const lattice = side.body.lattice;
  const points = Array.from({ length: lattice.vertexCount }, (_, i) => toScreen(side.world, i));
  const facets = lattice.layers[3]!.vertices;
  const active = source ? raggedItem(facets, pin) : undefined;
  const polygons = lattice.layers[2]!.vertices;
  const edges = lattice.layers[1]!.vertices.data;
  const dense = points.length > 16;
  const highlight: Point[][] = [];

  for (let i = 0; i + 1 < polygons.offsets.length; i++) {
    const ids = raggedItem(polygons, i);
    const poly = Array.from(ids, (id) => points[id]!);
    if (active && ids.every((id) => active.includes(id))) highlight.push(poly);
    else path(c, poly, 'transparent', 1, color + (dense ? '04' : source ? '0a' : '0c'));
  }
  const links: Point[][] = [];
  for (let i = 0; i < edges.length; i += 2) {
    const a = edges[i]!,
      b = edges[i + 1]!;
    const line = [points[a]!, points[b]!];
    const hot = active ? active.includes(a) && active.includes(b) : a === pin || b === pin;
    if (hot) links.push(line);
    else {
      const shade = Math.max(0, Math.min(1, (points[a]!.z + points[b]!.z) / h + 0.5));
      c.globalAlpha = (dense ? 0.2 : 0.43) + 0.43 * shade;
      path(c, line, color, dense ? 1 : 1.35);
    }
  }
  c.globalAlpha = 1;
  for (const poly of highlight) path(c, poly, 'transparent', 1, '#ffb44f1e');
  for (const line of links) {
    path(c, line, '#ffb86326', 5);
    path(c, line, source ? gold : '#ffd296bd', source ? 1.85 : 1.45);
  }
  let marks = points;
  if (source) {
    points.forEach((p, i) => dot(c, p, dense ? 1.6 : 2.3, active!.includes(i) ? gold : color));
    marks = Array.from({ length: facets.offsets.length - 1 }, (_, i) =>
      toScreen(side.world, side.body.boundary.cellCentroidVertex[i]!)
    );
  }
  const r = h < 220 ? 2.4 : dense ? 3 : 3.9;
  marks.forEach((p, i) => {
    if (i !== pin) marker(c, p, color, false, r);
  });
  marker(c, marks[pin]!, gold, true, r + 1.6);
  return (x, y) => {
    let id = -1,
      min = h < 220 ? 11 : 14;
    marks.forEach((p, i) => {
      const d = Math.hypot(x - p.x, y - p.y);
      if (d < min) {
        min = d;
        id = i;
      }
    });
    if (id !== -1) return { id };
  };
}

type Triangle = {
  row: number;
  id: number;
  pts: Point[];
  front: boolean;
  light: number;
  area: number;
};
function cross(a: Point, b: Point, p: { x: number; y: number }) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

function triangle(
  cut: ParallelSection4,
  row: number,
  id: number,
  screen: Project,
  o: Point
): Triangle {
  const a = screen(cut.points, 3 * row),
    b = screen(cut.points, 3 * row + 1),
    d = screen(cut.points, 3 * row + 2);
  let nx = (b.y - a.y) * (d.z - a.z) - (d.y - a.y) * (b.z - a.z);
  let ny = (b.z - a.z) * (d.x - a.x) - (d.z - a.z) * (b.x - a.x);
  let nz = cross(a, b, d);
  if ((a.x - o.x) * nx + (a.y - o.y) * ny + (a.z - o.z) * nz < 0) {
    nx *= -1;
    ny *= -1;
    nz *= -1;
  }
  const light = (0.42 * nz - 0.75 * ny - 0.48 * nx) / (Math.hypot(nx, ny, nz) || 1);
  return { row, id, pts: [a, b, d], front: nz > 0, light, area: Math.abs(nz) / 2 };
}

export function drawSection(
  canvas: HTMLCanvasElement,
  side: Measured,
  eye: Camera,
  cut: ParallelSection4,
  pin: number,
  row: number,
  reverse: boolean
) {
  const { ctx: c, w, h } = setup(canvas);
  const project = camera(side, eye, w, h, false);
  const origin = center(
    Array.from({ length: 3 * cut.triangles }, (_, i) => project(cut.points, i))
  );
  const faces = Array.from({ length: cut.triangles }, (_, i) =>
    triangle(cut, i, side.tetToCell[cut.owners[i]!]!, project, origin)
  );
  const visible = faces.filter((f) => f.front && f.area > 1e-6);
  const biggest = visible.reduce<Triangle | undefined>(
    (a, f) => (!a || f.area > a.area ? f : a),
    undefined
  );
  if (pin < 0 && biggest) pin = biggest.id;
  const selected = faces.filter((f) => f.id === pin && f.area > 1e-6);
  const behind = selected.length && !selected.some((f) => f.front);
  const borders = new Map<string, { line: Point[]; id: number; outside: boolean }>();
  function trace(f: Triangle) {
    for (let j = 0; j < 3; j++) {
      const a = f.pts[j]!,
        b = f.pts[(j + 1) % 3]!;
      const key = [a, b]
        .map((p) => p.x.toFixed(5) + ',' + p.y.toFixed(5))
        .sort()
        .join('/');
      const last = borders.get(key);
      if (last) last.outside = last.id !== f.id;
      else borders.set(key, { line: [a, b], id: f.id, outside: true });
    }
  }
  const hue = reverse ? 257 : 173;
  for (const f of visible) {
    const hot = f.id === pin;
    const lum = Math.min(77, Math.max(21, 41 + f.light * 30));
    const base = hot
      ? 'hsl(35 86% ' + (55 + f.light * 14) + '%)'
      : 'hsl(' + (hue - f.light * 9) + ' ' + (reverse ? 60 : 56) + '% ' + lum + '%)';
    const fill = c.createLinearGradient(0, 0, w * 0.3, h);
    fill.addColorStop(0, hot ? '#ffdd98' : reverse ? '#d0bdff' : '#acfff4');
    fill.addColorStop(0.43, base);
    fill.addColorStop(1, hot ? '#c97c39' : reverse ? '#452488' : '#0b526a');
    c.beginPath();
    for (const p of f.pts) c.lineTo(p.x, p.y);
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    c.strokeStyle = base;
    c.lineWidth = 1;
    c.stroke();
    trace(f);
  }
  for (const f of visible) path(c, f.pts, '#0420373b', 0.65);
  for (const { line, outside } of borders.values())
    if (outside) {
      path(c, line, '#071b2aad', 2.1);
      path(c, line, '#e8fcffab', 0.9);
    }
  if (behind) {
    borders.clear();
    selected.forEach(trace);
    c.setLineDash([5, 4]);
    for (const { line, outside } of borders.values()) if (outside) path(c, line, gold, 1.7);
    c.setLineDash([]);
  }
  const chosen = visible.find((f) => f.id === pin && f.row === row);
  if (chosen) path(c, chosen.pts, '#fff6d4', 1.9, '#ffffee50');
  const pick: Pick = (x, y) => {
    for (const { pts, id, row } of visible) {
      const s = pts.map((p, i) => cross(p, pts[(i + 1) % 3]!, { x, y }));
      if (s.every((k) => k >= 0) || s.every((k) => k <= 0)) return { id, row };
    }
  };
  return { pick, pin, behind, count: selected.length, empty: !visible.length };
}

function tick(x: number) {
  return Math.abs(x) < 1e-10 ? '0' : String(+x.toPrecision(3)).replace('-', '−');
}

export function graph(
  canvas: HTMLCanvasElement,
  side: Measured,
  height: number,
  current: number,
  bound: number,
  color: string
) {
  const { ctx: c, w, h } = setup(canvas);
  const top = 12,
    bottom = h - 25,
    left = 39,
    right = w - 12;
  const peak = Math.max(...side.curve.map((v) => v.volume));
  const unit = Math.pow(10, Math.floor(Math.log10(peak)));
  const high = (Math.ceil((peak / unit) * 2) / 2) * unit;
  const X = (x: number) => left + ((x + bound) / (2 * bound)) * (right - left);
  const Y = (y: number) => bottom - (y / high) * (bottom - top);
  c.fillStyle = '#93a4ba';
  c.font = '11px ui-monospace, monospace';
  c.textBaseline = 'middle';
  c.textAlign = 'right';
  for (let i = 0; i <= 4; i++) {
    const v = (high * i) / 4,
      y = Y(v);
    c.beginPath();
    c.moveTo(left, y);
    c.lineTo(right, y);
    c.lineWidth = 1;
    c.strokeStyle = i === 0 ? '#415065' : '#28344a';
    c.stroke();
    if (i % 2 === 0) c.fillText(tick(v), left - 8, y);
  }
  c.textAlign = 'center';
  for (let i = -2; i <= 2; i++) {
    const v = (bound * i) / 2;
    c.fillText(tick(v), X(v), bottom + 15);
    c.beginPath();
    c.moveTo(X(v), top);
    c.lineTo(X(v), bottom);
    c.strokeStyle = i === 0 ? '#415065' : '#273247';
    c.stroke();
  }
  const grad = c.createLinearGradient(0, top, 0, bottom);
  grad.addColorStop(0, color + '6e');
  grad.addColorStop(1, color + '0a');
  c.beginPath();
  c.moveTo(X(side.minimum), bottom);
  for (const v of side.curve) c.lineTo(X(v.w), Y(v.volume));
  c.lineTo(X(side.maximum), bottom);
  c.fillStyle = grad;
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = color;
  c.stroke();
  const x = X(height),
    y = Y(current);
  c.strokeStyle = gold;
  c.lineWidth = 1.3;
  c.setLineDash([3, 4]);
  c.beginPath();
  c.moveTo(x, top - 4);
  c.lineTo(x, bottom);
  c.stroke();
  c.setLineDash([]);
  marker(c, { x, y, z: 0 }, gold, true, 4.6);
  return (x: number) => bound * ((2 * (x - left)) / (right - left) - 1);
}
