import { id, limit } from './tide.ts';
const pi = Math.PI;
function setup(canvas) {
  const g = canvas.getContext('2d'),
    w = canvas.clientWidth,
    h = canvas.clientHeight,
    r = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) {
    canvas.width = Math.round(w * r);
    canvas.height = Math.round(h * r);
  }
  g.setTransform(r, 0, 0, r, 0, 0);
  g.clearRect(0, 0, w, h);
  g.lineCap = g.lineJoin = 'round';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  return { w, h, g };
}
function circle(g, x, y, r, c, fill = true) {
  g.beginPath();
  g.arc(x, y, r, 0, 2 * pi);
  if (fill) {
    g.fillStyle = c;
    g.fill();
  } else {
    g.strokeStyle = c;
    g.stroke();
  }
}
function text(g, x, y, str, c, size = 11) {
  g.fillStyle = c;
  g.font = '600 ' + size + 'px system-ui';
  g.fillText(str, x, y);
}
function scale(w, h) {
  const pitch = Math.min((w - 20) / 7, (h - 18) / 5);
  return [pitch, w / 2 + 5, h / 2 - 5];
}
export { setup, circle, text, tag, scale, sign };
export function aim(el, e, pin) {
  const r = el.getBoundingClientRect(),
    [d, cx, cy] = scale(el.clientWidth, el.clientHeight);
  return [
    pin[0],
    Math.max(-2, Math.min(2, Math.round((cy - e.clientY + r.top) / d))),
    pin[2],
    Math.max(-3, Math.min(3, Math.round((e.clientX - r.left - cx) / d)))
  ];
}
function tag(g, x, y, str, c, width, sz) {
  g.font = '600 ' + sz + 'px system-ui';
  const w = g.measureText(str).width + 16,
    h = sz + 10;
  x = Math.max(w / 2 + 1, Math.min(width - w / 2 - 1, x));
  g.beginPath();
  g.roundRect(x - w / 2, y - h / 2, w, h, h * 0.5);
  g.fillStyle = '#011a27df';
  g.fill();
  g.lineWidth = 1;
  g.strokeStyle = c + '55';
  g.stroke();
  text(g, x, y, str, c, sz);
}
const sign = (v) => (v > 0 ? '+' + v : String(v).replace('-', '−'));
export function cross(canvas, s, states, t) {
  const { w, h, g } = setup(canvas),
    [d, cx, cy] = scale(w, h),
    r = d * 0.39;
  const [X, Y, Z, W] = s.pin;
  const screen = (y, q) => [cx + q * d, cy - y * d];
  const here = (p) => p[0] === X && p[2] === Z;
  const focus = s.plan.routes[s.active];
  const route = s.mode === 'dive' ? [] : (focus.path ?? []);
  const col = focus.a.color;
  const sz = w > 220 ? 11 : 9;
  for (let y = -2; y <= 2; y++)
    for (let q = -3; q <= 3; q++) {
      const [x, v] = screen(y, q);
      if (q === -3) text(g, cx - d * 3.5 - 8, v, sign(y), '#9cc4d1', sz);
      if (y === -2) text(g, x, cy + d * 2.5 + 7, sign(q), '#9cc4d1', sz);
      const solid = s.grid[id([X, y, Z, q])];
      g.beginPath();
      g.roundRect(x - r, v - r, r * 2, r * 2, r * 0.47);
      g.fillStyle = solid ? '#226071' : '#0c2c3e';
      g.fill();
      g.lineWidth = 1;
      g.strokeStyle = solid ? '#60cac488' : '#94eaea14';
      g.stroke();
      if (solid) {
        for (let i = 0; i < 5; i++) {
          const a = (i * 2 * pi) / 5;
          circle(
            g,
            x + r * 0.49 * Math.sin(a),
            v + r * 0.49 * Math.cos(a),
            0.19 * r,
            i % 2 ? '#81daca' : '#a0b3e9'
          );
        }
        circle(g, x, v, 0.17 * r, '#ddffff');
      } else circle(g, x, v, 1.4, '#598190');
      if (s.lock && q !== 0) {
        g.fillStyle = '#0114228a';
        g.fillRect(x - r - 1, v - r - 1, r * 2 + 2, r * 2 + 2);
      }
    }
  for (const [i, p] of route.entries()) {
    if (!here(p)) continue;
    const [x, v] = screen(p[1], p[3]);
    const next = route[i + 1];
    if (next && here(next)) {
      g.beginPath();
      g.moveTo(x, v);
      g.lineTo(...screen(next[1], next[3]));
      g.lineWidth = 3;
      g.strokeStyle = col;
      g.stroke();
    }
    g.save();
    g.shadowBlur = 12;
    g.shadowColor = col;
    circle(g, x, v, r * 0.61, col + '51');
    circle(g, x, v, r * 0.29, col);
    g.restore();
  }
  const [fx, fy] = screen(Y, W);
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(fx - 0.47 * d, fy - 0.47 * d, d * 0.94, d * 0.94, r * 0.6);
  g.strokeStyle = '#ffda8c';
  g.stroke();
  // This plane goes through the test body's centre. The actual clearance
  // also depends on neighbouring cells off this Y–W plane.
  g.save();
  g.beginPath();
  g.ellipse(fx, fy, d * focus.a.size[3], d * focus.a.size[1], 0, 0, 2 * pi);
  g.strokeStyle = col;
  g.fillStyle = col + '30';
  g.lineWidth = 1.7;
  g.fill();
  g.stroke();
  g.restore();
  for (const [i, { pos: p }] of states.entries()) {
    if (i === s.active && s.mode === 'dive') continue;
    if (Math.abs(p[0] - X) > 0.49 || Math.abs(p[2] - Z) > 0.49) continue;
    const [x, v] = screen(p[1], p[3]);
    g.lineWidth = 2;
    circle(g, x, v, r * (0.71 + 0.17 * Math.sin(t * 5)), s.plan.routes[i].a.color, false);
  }
  text(g, 10, h - 10, 'Y', '#7af7ec', sz);
  text(g, w - 10, h - 10, 'W', '#7af7ec', sz);
}

export function overlay(canvas, s, states, t, stage) {
  const { w, h, g } = setup(canvas);
  const selected = s.plan.routes[s.active],
    route = selected.path ?? [];
  const loc = (p) => stage.screen(s, p);
  const reef = s.mode === 'reef',
    dive = s.mode === 'dive';
  if (dive) {
    g.lineWidth = 1.4;
    circle(g, w / 2, h / 2, 6, '#ffffffaa', false);
    circle(g, w / 2, h / 2, 1, 'white');
    const d = s.swim;
    const delta = d.delta.map((v, j) => 'XYZW'[j] + ' ' + sign(v)).join('    ');
    const name = d.arrived ? 'Arrived' : selected.a.hunter ? 'Nest' : d.cargo ? 'Home' : 'Bloom';
    tag(g, w / 2, 18, d.arrived ? name : name + '   ·   Δ ' + delta, selected.a.color, w, w > 480 ? 13 : 11);
    return;
  }
  const [a, b] = loc(s.pin);
  const cell = loc([s.pin[0] + 1, ...s.pin.slice(1)])[0] - a;
  if (reef) {
    g.save();
    g.strokeStyle = '#ffdd9244';
    g.lineWidth = 1;
    g.setLineDash([3, 6]);
    g.beginPath();
    g.moveTo(a, 0);
    g.lineTo(a, h);
    g.moveTo(0, b);
    g.lineTo(w, b);
    g.stroke();
    g.restore();
  }
  const c = selected.a.color;
  const hidden = (p) => (s.wUp ? p[1] !== s.pin[1] : p[3] !== s.pin[3] || (reef && p[1] !== s.pin[1]));
  for (let j = 1; j < route.length; j++) {
    const p = route[j - 1],
      q = route[j],
      u = loc(p),
      v = loc(q);
    const off = hidden(q) || hidden(p);
    g.save();
    g.shadowBlur = 6;
    g.shadowColor = c;
    g.beginPath();
    g.moveTo(u[0], u[1]);
    g.lineTo(v[0], v[1]);
    g.lineWidth = off ? 2 : 2.8;
    g.strokeStyle = c + (off ? 'e0' : 'fc');
    if (off) g.setLineDash([3, 6]);
    g.stroke();
    if (Math.hypot(v[0] - u[0], v[1] - u[1]) < 0.2) {
      g.setLineDash([]);
      circle(g, ...v.slice(0, 2), 5, c, false);
    }
    g.restore();
  }

  if (reef) {
    const s0 = w < 475 ? 9 : 11;
    for (const [j, r] of s.plan.routes.entries()) {
      const [x, y] = loc(r.a.goal);
      if (!r.a.hunter && ['home', 'return'].includes(states[j].phase)) continue;
      if (x < 0 || x > w) continue;
      const top = j === 0 ? -1 : 1;
      if (j !== 2 && Math.hypot(x - loc(states[j].pos)[0], y - loc(states[j].pos)[1]) < cell * 1.7) continue;
      const str = j === 2 ? 'NEST' : '✦';
      text(
        g,
        x + (j === 2 ? -1.31 * cell : 0),
        y + (j === 2 ? 0 : top * 0.85 * cell),
        str,
        j === 2 ? '#a9ffde' : r.a.color,
        s0
      );
    }
    if (Math.abs(a) > 0) {
      g.lineWidth = 1.6;
      g.beginPath();
      g.ellipse(
        a,
        b,
        cell * selected.a.size[0],
        cell * selected.a.size[2] * Math.sin(stage.reefAngle),
        0,
        0,
        2 * pi
      );
      g.strokeStyle = c;
      g.fillStyle = c + '25';
      g.fill();
      g.stroke();
    }
  }
  const used = [];
  for (const i of [2, 0, 1]) {
    const r = s.plan.routes[i];
    const p = states[i].pos,
      [x, y] = loc(p);
    const sz = w > 490 ? 11 : 9;
    const v = s.wUp ? p[1] : p[3];
    const txt =
      r.a.name +
      (!reef || Math.abs(v) > 0.05 ? (s.wUp ? ' · Y ' : ' · W ') + sign(Math.round(v * 10) / 10) : '');
    let yy = y - (reef ? Math.max(i === 2 ? cell * 1.14 : cell * 1.08, 29) : 22);
    yy = Math.min(h - 12, Math.max(12, yy));
    if (used.some(([u, v]) => Math.abs(x - u) < 80 && Math.abs(v - yy) < 21)) yy = Math.min(h - 12, yy + 24);
    used.push([x, yy]);
    tag(g, x, yy, txt, r.a.color, w, sz);
  }
}
