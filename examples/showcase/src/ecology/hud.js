import { setup, circle, text, tag, sign, scale, cross } from '../nursery/hud.js';
import { position } from '../nursery/tide.ts';
import { swimmer } from './lagoon.js';
import { colors, home, radii, trail, ripe } from './life.js';

function line(g, path, c, size, dash = []) {
  g.save();
  g.lineWidth = size;
  g.strokeStyle = c;
  g.setLineDash(dash);
  g.beginPath();
  for (const [x, y] of path) g.lineTo(x, y);
  g.stroke();
  g.restore();
}
function fallback(g, world, xy, unit, pin, states) {
  for (const [i, b] of world.grid.entries()) {
    if (!b) continue;
    const p = position(i);
    if (p[1] !== pin[1] || p[3] !== pin[3]) continue;
    const [x, y] = xy(p);
    circle(g, x, y, unit * 0.39, '#2b6973');
    for (let j = 0; j < 7; j++)
      circle(
        g,
        x + 0.24 * unit * Math.cos(j * 0.897),
        y + 0.24 * unit * Math.sin(j * 0.897),
        unit * 0.078,
        j % 2 ? '#70ddd3' : '#b69aee'
      );
  }
  for (const f of [...world.plants, { p: home, ripe: 0 }]) {
    const [x, y] = xy(f.p);
    circle(g, x, y, unit * (ripe(world, f) ? 0.46 : 0.2), '#ffd37d45');
    circle(g, x, y, unit * 0.22, '#ffdb88');
  }

  for (const [i, { pos }] of states.entries()) {
    const [x, y] = xy(pos),
      a = world.animals[i];
    g.save();
    g.translate(x, y);
    const d = a.next.map((v, k) => v - a.p[k]);
    g.rotate(-Math.atan2(d[0], -d[2]));
    const k = unit * (a.hunter ? 1.14 : 0.58 + a.stage * 0.17);
    g.scale(k, k);
    g.fillStyle = colors[i];
    g.beginPath();
    g.moveTo(0, -0.7);
    g.quadraticCurveTo(0.26, -0.26, 0.94, -0.29);
    g.quadraticCurveTo(0.1, 0.05, 0, 0.95);
    g.quadraticCurveTo(-0.1, 0.05, -0.94, -0.29);
    g.quadraticCurveTo(-0.26, -0.26, 0, -0.7);
    g.fill();
    circle(g, 0, -0.25, 0.1, '#164757');
    g.restore();
  }
}
export function display(map, cut, s, stage, t) {
  const { world, pin, active, phase } = s;
  const { w, h, g } = setup(map),
    small = w < 540;
  const xy = (p) => stage.screen(s, p),
    unit = stage.unit();
  const states = world.animals.map((a) => ({ pos: swimmer(a, phase) }));
  const focus = world.animals[active],
    c = colors[active],
    path = trail(world, focus);
  const axis = s.wUp ? 1 : 3;
  const onLayer = (p) => p[axis] === pin[axis] && (s.mode !== 'reef' || p[1] === pin[1]);
  if (cut.clientWidth > 0) {
    const routes = world.animals.map((a, i) => ({
      a: { color: colors[i], size: radii(a) },
      path: i === active ? path : null
    }));
    cross(cut, { plan: { routes }, active, pin, grid: world.grid }, states, t);
    const [d, x, y] = scale(cut.clientWidth, cut.clientHeight);
    for (const f of world.plants) {
      if (f.p[0] !== pin[0] || f.p[2] !== pin[2]) continue;
      text(
        cut.getContext('2d'),
        x + f.p[3] * d,
        y - f.p[1] * d,
        '✦',
        ripe(world, f) ? '#ffe385' : '#8e795d',
        d * 0.65
      );
    }
  }
  if (stage.flat) fallback(g, world, xy, unit, pin, states);
  if (s.compare && s.shadow) {
    for (const a of s.shadow.animals) {
      const [x, y] = xy(swimmer(a, phase));
      g.save();
      g.setLineDash([3, 4]);
      g.lineWidth = 2;
      circle(g, x, y, 0.6 * unit, '#ffe295b2', false);
      g.restore();
      text(g, x, y, a.name.slice(0, 2), '#ffe9a9', 10);
    }
  }
  if (!s.slice) {
    const track = focus.track;
    for (let i = 1; i < track.length; i++) {
      const opacity = Math.round(25 + (113 * i) / track.length)
        .toString(16)
        .padStart(2, '0');
      line(g, [xy(track[i - 1]), xy(track[i])], c + opacity, 1.8);
    }
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        hidden = !onLayer(a) || !onLayer(b);
      const u = xy(a),
        v = xy(b);
      line(g, [u, v], c + 'c4', 1.8, hidden ? [3, 6] : []);
      if (Math.hypot(u[0] - v[0], u[1] - v[1]) < 0.25) circle(g, ...v, 4, c, false);
    }
    if (s.mode === 'reef') {
      for (const f of world.plants) {
        const [x, y] = xy(f.p);
        const dark = !ripe(world, f);
        const off = f.p[3] !== pin[3] ? 'W ' + sign(f.p[3]) : 'Y ' + sign(f.p[1]);
        const label = dark ? Math.ceil(f.ripe - world.t) : !onLayer(f.p) ? off : f.name;
        text(g, x, y + unit * 0.65 + 4, label, dark ? '#c3cbce' : '#ffebc2', small ? 9 : 10);
      }
      const [nx, ny] = xy(home);
      text(g, nx - unit * 1.18, ny, 'NEST', '#9effda', small ? 8 : 10);
    }
  }
  const [x, y] = xy(pin);
  g.save();
  g.lineWidth = 1.65;
  g.strokeStyle = '#ffe499';
  const u = Math.max(8, unit * 0.49);
  g.beginPath();
  g.roundRect(x - u, y - u * 0.83, 2 * u, 1.66 * u, u * 0.25);
  g.fillStyle = '#ffd4711a';
  g.fill();
  g.stroke();
  circle(g, x, y, 2, '#ffe393');
  g.restore();
  const used = [];
  s.targets = [];
  for (const a of [focus, ...world.animals.filter((a) => a !== focus)]) {
    const i = a.i,
      p = states[i].pos,
      [px, py] = xy(p),
      sel = i === active;
    const tint = colors[i],
      r = unit * (a.hunter ? 1.2 : 0.74 + a.stage * 0.13);
    if (s.slice && Math.abs(p[axis] - pin[axis]) >= radii(a)[axis]) continue;
    const spark = (world.t + phase - a.spark) / 3;
    g.save();
    if (sel && !s.slice) {
      g.setLineDash([6, 6]);
      g.lineDashOffset = -t * 7;
      g.lineWidth = 1.4;
      circle(g, px, py, r, tint + 'ab', false);
    }
    if (spark >= 0 && spark < 1) {
      g.setLineDash([]);
      g.globalAlpha = 1 - spark;
      circle(g, px, py, (0.5 + 1.6 * spark) * unit, tint, false);
      for (let j = 0; j < 9; j++) {
        const theta = (j * Math.PI * 2) / 9,
          rad = unit * (0.46 + spark * 1.33 + 0.23 * Math.cos(j));
        circle(g, px + rad * Math.sin(theta), py + rad * Math.cos(theta), small ? 1.4 : 2.2, tint);
      }
    }
    g.restore();
    const extra =
      Math.abs(p[axis]) > 0.05 && (!small || sel)
        ? ' · ' + (s.wUp ? 'Y' : 'W') + sign(Math.round(p[axis] * 10) / 10)
        : '';
    const label = a.name + extra + (a.cargo ? ' ✦' : '');
    const initial = py - Math.max(21, r * 0.87 + 10);
    let yy = initial;
    const heights = [
      initial,
      py + r * 0.9 + 10,
      initial - 22,
      py + r * 0.9 + 32,
      initial - 44,
      py + r * 0.9 + 54
    ];
    yy = heights.find(
      (v) =>
        v >= 11 &&
        v < h - 11 &&
        used.every(([X, Y]) => Math.abs(px - X) > (small ? 57 : 76) || Math.abs(v - Y) > 21)
    );
    if (yy !== undefined) {
      used.push([px, yy]);
      tag(g, px, yy, label, tint, w, small ? 9 : 11);
      s.targets.push({ x: px, y: yy, i });
    }
    s.targets.push({ x: px, y: py, i });
  }
}
