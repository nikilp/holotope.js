import type { Projection, Lift } from './paper.js';

type Ellipse = Projection['inner'];
const radius = ({ xx, xy, yy }: Ellipse) => Math.sqrt((xx + yy + Math.hypot(xx - yy, 2 * xy)) / 2);
export function plot(canvas: HTMLCanvasElement, p: Projection) {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (!w || !h) return;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const g = canvas.getContext('2d')!;
  const size = Math.min(w, h) * 0.39,
    scale = size / Math.max(radius(p.outer), radius(p.inner));
  g.setTransform(dpr, 0, 0, -dpr, (w * dpr) / 2, (h * dpr) / 2);
  const { dx, dy } = p;
  function line(x: number, y: number, a: number, b: number) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(a, b);
    g.stroke();
  }
  function dot(x: number, y: number, r: number, color: string) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  }
  g.strokeStyle = '#82a7be44';
  g.lineWidth = 1;
  line(-w / 2, 0, w / 2, 0);
  line(0, -h / 2, 0, h / 2);
  for (let j = 1; j < 5; j++) {
    g.setLineDash([2, 5]);
    g.strokeStyle = '#b0cad02e';
    g.beginPath();
    g.arc(0, 0, (j * size) / 4, 0, Math.PI * 2);
    g.stroke();
  }
  function drawEllipse(e: Ellipse, color: string, dashed: boolean) {
    // Cholesky maps the unit circle to this projected boundary.
    const a = Math.sqrt(e.xx),
      b = e.xy / a,
      c = Math.sqrt(e.yy - b * b);
    g.save();
    g.transform(scale * a, scale * b, 0, scale * c, 0, 0);
    g.beginPath();
    g.arc(0, 0, 1, 0, 2 * Math.PI);
    g.restore();
    g.lineWidth = 2.1;
    g.setLineDash(dashed ? [6, 4] : []);
    g.fillStyle = color + '16';
    g.strokeStyle = color;
    g.fill();
    g.stroke();
  }
  drawEllipse(p.outer, '#ffbb80', false);
  drawEllipse(p.inner, '#86eee3', true);
  g.setLineDash([]);
  g.strokeStyle = '#dcecfb99';
  g.lineWidth = 1.4;
  line(-size * 1.1 * dx, -size * 1.1 * dy, size * 1.1 * dx, size * 1.1 * dy);
  dot(0, 0, 3, 'white');
  dot(size * 1.1 * dx, size * 1.1 * dy, 6, '#f8fbff');
  dot(size * 1.1 * dx, size * 1.1 * dy, 3, '#244248');
  function tangent(e: Ellipse, color: string, dashed: boolean) {
    const x = e.support * scale * dx,
      y = e.support * scale * dy;
    const u = e.contact[0] * scale,
      v = e.contact[1] * scale;
    g.strokeStyle = color;
    g.lineWidth = 1.25;
    g.setLineDash(dashed ? [6, 4] : []);
    const span = Math.hypot(u - x, v - y) + size * 0.56;
    const mx = (u + x) / 2,
      my = (v + y) / 2;
    line(mx - (dy * span) / 2, my + (dx * span) / 2, mx + (dy * span) / 2, my - (dx * span) / 2);
    dot(u, v, 4, color);
    dot(x, y, 2.5, 'white');
  }
  tangent(p.outer, '#ffbb80', false);
  tangent(p.inner, '#86eee3', true);
}

type Point = [number, number, number];
function shell(dual: boolean, t: number) {
  const points: Point[] = dual
    ? [
        [1, 0, 0],
        [-1, 0, 0],
        [0, 1, 0],
        [0, -1, 0],
        [0, 0, 1],
        [0, 0, -1]
      ]
    : Array.from({ length: 8 }, (_, i) => [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);
  // Orthographic wireframe of the unit norm ball at this fraction of its full size.
  const project = ([x, y, z]: Point) => {
    const s = dual ? 57 : 35;
    return [s * (0.8 * x - 0.6 * y), s * (0.3 * x + 0.4 * y - Math.sqrt(0.75) * z)];
  };
  let d = '';
  for (const [i, a] of points.entries())
    for (const b of points.slice(i + 1)) {
      if (a.reduce((sum, x, j) => sum + Math.abs(x - b[j]!), 0) !== 2) continue;
      if (dual && a.some((x, j) => x * b[j]! === -1)) continue;
      d += 'M' + project(a).join(',') + 'L' + project(b).join(',');
    }
  return (
    '<svg viewBox="-60 -64 120 128" aria-hidden="true"><path d="' +
    d +
    '" opacity=".27" stroke="currentColor" fill="none" stroke-dasharray="3 4"/>' +
    (t
      ? '<path d="' +
        d +
        '" transform="scale(' +
        t +
        ')" stroke="currentColor" stroke-width="1.7" vector-effect="non-scaling-stroke" fill="none"/>'
      : '<circle r="2" fill="currentColor"/>') +
    '</svg>'
  );
}
export function shellPlot(l: Lift['body'], dual: boolean, t: number) {
  const values = Array.from({ length: 201 }, (_, i) => l.density(l.maximum * (i / 200)));
  const peak = Math.max(...values);
  const X = (x: number) => 9 + x * 280;
  const Y = (v: number) => 104 - (90 * v) / peak;
  const curve = values.map((v, i) => X(i / 200) + ',' + Y(v)).join(' ');
  const x = X(t),
    y = Y(l.density(t * l.maximum));
  return (
    shell(dual, t) +
    '<svg viewBox="0 0 302 132" role="img" aria-label="6D volume per unit radius, peak approximately ' +
    peak.toFixed(4) +
    '">' +
    '<path d="M9 14H289M9 59H289M9 104H289" stroke="currentColor" stroke-dasharray="3 4" opacity=".3"/>' +
    '<polygon points="9,104 ' +
    curve +
    ' 289,104" fill="currentColor" opacity=".12"/>' +
    '<polyline points="' +
    curve +
    '" stroke="currentColor" stroke-width="2" fill="none"/>' +
    '<path d="M' +
    x +
    ' 9V104" stroke="white" opacity=".7"/>' +
    '<circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="4" fill="white"/>' +
    '<g fill="currentColor" font-size="11"><text x="9" y="121">0</text><text x="145" text-anchor="middle" y="121">radius r</text><text x="289" text-anchor="end" y="121">' +
    l.maximum.toFixed(3) +
    '</text></g></svg>'
  );
}
