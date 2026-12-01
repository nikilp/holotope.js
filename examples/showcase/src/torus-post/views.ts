import type { RouteInspection } from './route-inspector.js';
import { order, projectedVertex, type Route, type Surface, type Node } from './surface.js';

interface Point {
  x: number;
  y: number;
}
const colors = { gold: '#f5bf75', blue: '#9fe3db' };
type Trace = { ids: number[]; returns: boolean };
export interface Delivery {
  path: readonly number[];
  progress: number;
}
const routeNames = ['gold', 'blue'] as const;

function drawing(canvas: HTMLCanvasElement) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    scale = Math.min(devicePixelRatio || 1, 2);
  const c = canvas.getContext('2d')!;
  const pixelWidth = Math.round(w * scale);
  const pixelHeight = Math.round(h * scale);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, w, h);
  return { c, w, h };
}
function line(c: CanvasRenderingContext2D, pts: Point[], close = false) {
  c.beginPath();
  pts.forEach((p, i) => {
    if (i === 0) c.moveTo(p.x, p.y);
    else c.lineTo(p.x, p.y);
  });
  if (close) c.closePath();
}
function pin(c: CanvasRenderingContext2D, p: Point, packet: boolean) {
  c.save();
  c.translate(p.x, p.y);
  c.fillStyle = packet ? '#fff4d9' : '#152e32';
  c.strokeStyle = '#fff2d4';
  c.lineWidth = 1.6;
  if (packet) {
    c.strokeStyle = '#102729';
    c.lineWidth = 3;
    c.strokeRect(-9, -6, 18, 12);
    c.fillRect(-9, -6, 18, 12);
    c.strokeStyle = '#76572c';
    c.lineWidth = 1.6;
    line(c, [
      { x: -9, y: -5 },
      { x: 0, y: 2 },
      { x: 9, y: -5 }
    ]);
    c.stroke();
  } else {
    c.beginPath();
    c.arc(0, 0, 5.5, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }
  c.restore();
}
function segment(path: readonly number[], progress: number) {
  const t = progress * (path.length - 1),
    index = Math.min(Math.floor(t), path.length - 2);
  return { a: path[index]!, b: path[index + 1]!, fraction: t - index };
}
const mix = (a: Point, b: Point, t: number): Point => ({
  x: a.x + t * (b.x - a.x),
  y: a.y + t * (b.y - a.y)
});

export function displaySurface(
  canvas: HTMLCanvasElement,
  world: Surface,
  traces: Record<Route, Trace>,
  angle: number,
  delivery?: Delivery,
  inspection?: RouteInspection
) {
  const { c, w, h } = drawing(canvas),
    zoom = Math.min(w * 0.18, h * 0.185);
  const points = world.nodes.map((node) => {
    const p = projectedVertex(node, angle);
    return { x: w / 2 + p.x * zoom, y: h / 2 + p.y * zoom, depth: p.depth };
  });
  const faces = world.faces
    .map((ids) => {
      const corners = ids.map((id) => points[id]!);
      const depth = corners.reduce((sum, v) => sum + v.depth, 0) / 4;
      return { corners, depth };
    })
    .sort((a, b) => a.depth - b.depth);
  for (const { corners } of faces) {
    // Light the projected facets in camera space. This has no effect on the route graph.
    const a = corners[0]!,
      b = corners[1]!,
      d = corners[3]!;
    const ux = b.x - a.x,
      uy = b.y - a.y,
      uz = (b.depth - a.depth) * zoom;
    const vx = d.x - a.x,
      vy = d.y - a.y,
      vz = (d.depth - a.depth) * zoom;
    const nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz);
    const diffuse = length
      ? Math.max(0, (Math.sign(nz) * (-0.48 * nx - 0.65 * ny + 0.58 * nz)) / length)
      : 0;
    const light = Math.round(18 + 34 * diffuse);
    c.fillStyle = 'hsl(' + (176 - 18 * diffuse) + ' 28% ' + light + '%)';
    c.strokeStyle = '#9ab9a466';
    c.lineWidth = 0.6;
    line(c, corners, true);
    c.fill();
    c.stroke();
  }
  for (const route of routeNames) {
    const ids = traces[route].ids;
    c.lineWidth = w < 280 ? 2 : 3;
    c.strokeStyle = colors[route];
    c.setLineDash(route === 'blue' ? [5, 3] : []);
    line(
      c,
      ids.map((id) => points[id]!)
    );
    c.stroke();
    if (!traces[route].returns) {
      const end = points[ids[ids.length - 1]!]!;
      c.fillStyle = colors[route];
      c.fillRect(end.x - 3, end.y - 3, 6, 6);
    }
  }
  if (inspection) {
    c.strokeStyle = '#fff7df';
    c.lineWidth = 2;
    c.setLineDash([3, 4]);
    line(c, inspection.path.map(row => points[row]!));
    c.stroke();
  }
  c.setLineDash([]);
  pin(c, points[world.start]!, false);
  if (delivery) {
    const s = segment(delivery.path, delivery.progress);
    pin(c, mix(points[s.a]!, points[s.b]!, s.fraction), true);
  }
}

export function displayMap(
  canvas: HTMLCanvasElement,
  world: Surface,
  traces: Record<Route, Trace>,
  delivery?: Delivery,
  inspection?: RouteInspection
) {
  const { c, w, h } = drawing(canvas),
    side = Math.min(w * 0.83, h * 0.85);
  const coord = (u: number, v: number): Point => ({
    x: (w - side) / 2 + (side * u) / order,
    y: (h + side) / 2 - (side * v) / order
  });
  const mapped = (n: Node) => coord(n.u, n.v);
  // Use the lower-left face address on the unfolded map, including at joined edges.
  if (inspection?.status === 'bounds') {
    c.fillStyle = '#ffefc1';
    for (const [i, weight] of inspection.filling.entries()) {
      if (!weight) continue;
      const { u, v } = world.nodes[world.faces[i]![0]!]!;
      const corner = coord(u, v + 1);
      const size = side / order;
      c.fillRect(corner.x, corner.y, size, size);
    }
  }
  for (let i = 0; i <= order; i++) {
    c.strokeStyle = i % 4 === 0 ? '#56736b' : '#314f4d';
    c.lineWidth = 1;
    line(c, [coord(i, 0), coord(i, order)]);
    c.stroke();
    line(c, [coord(0, i), coord(order, i)]);
    c.stroke();
  }
  for (const route of routeNames) {
    const trace = traces[route],
      across = route === 'gold';
    const axis = (along: number, other: number) => (across ? coord(along, other) : coord(other, along));
    c.strokeStyle = colors[route];
    c.setLineDash(trace.returns ? [] : [4, 4]);
    c.lineWidth = 2;
    for (const k of [0, order]) {
      line(c, [axis(k, 0), axis(k, order)]);
      c.stroke();
    }
    c.setLineDash(across ? [] : [5, 3]);
    c.lineWidth = 3;
    line(c, [axis(trace.returns ? 0 : order / 2, order / 2), axis(order, order / 2)]);
    c.stroke();
    c.setLineDash([]);
    c.fillStyle = colors[route];
    const endpoint = axis(order, order / 2);
    if (!trace.returns) c.fillRect(endpoint.x - 3, endpoint.y - 3, 6, 6);
    const tip = axis(order * 0.77, order / 2);
    c.save();
    c.translate(tip.x, tip.y);
    if (!across) c.rotate(-Math.PI / 2);
    line(
      c,
      [
        { x: 4, y: 0 },
        { x: -3, y: -4 },
        { x: -3, y: 4 }
      ],
      true
    );
    c.fill();
    c.restore();
  }
  if (inspection) {
    c.strokeStyle = '#fff7df';
    c.lineWidth = 2;
    c.setLineDash([3, 3]);
    for (let i = 1; i < inspection.path.length; i++) {
      const a = world.nodes[inspection.path[i - 1]!]!, b = world.nodes[inspection.path[i]!]!;
      const end = coord(a.u - b.u > 1 ? order : b.u, a.v - b.v > 1 ? order : b.v);
      line(c, [mapped(a), end]); c.stroke();
    }
    c.setLineDash([]);
  }
  pin(c, mapped(world.nodes[world.start]!), false);
  if (delivery) {
    const s = segment(delivery.path, delivery.progress),
      a = world.nodes[s.a]!,
      b = world.nodes[s.b]!;
    // A joined edge crosses the map border without crossing the interior pixels.
    const u = a.u - b.u > 1 ? order : b.u,
      v = a.v - b.v > 1 ? order : b.v;
    const marker = s.fraction === 1 ? mapped(b) : mix(mapped(a), coord(u, v), s.fraction);
    pin(c, marker, true);
  }
}
