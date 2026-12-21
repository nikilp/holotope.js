import { project, shellFrame, lens, tideView } from './optics.js';
import { tones } from './bays.js';
import { aperture } from './loom.ts';
const tau = 2 * Math.PI,
  gold = '#ffda95',
  fog = '#bfe9ef';
function circle(g, x, y, r, c, fill = true) {
  g.beginPath();
  g.arc(x, y, r, 0, tau);
  if (fill) {
    g.fillStyle = c;
    g.fill();
  } else {
    g.strokeStyle = c;
    g.stroke();
  }
}
function line(g, x, y, u, v, c, width = 1) {
  g.lineWidth = width;
  g.strokeStyle = c;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(u, v);
  g.stroke();
}
function glow(g, x, y, r, c, power = '70') {
  const shade = g.createRadialGradient(x, y, 0, x, y, r);
  shade.addColorStop(0, c + power);
  shade.addColorStop(1, c + '00');
  g.fillStyle = shade;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
}
function label(g, x, y, t, c = fog, size = 11) {
  g.fillStyle = c;
  g.font = '600 ' + size + 'px system-ui';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t, x, y);
}
function base(canvas) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const dpr = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  return { w, h, g };
}

// The drawing is a projection of the oriented round sphere. A bell seen
// edge-on collapses to a line, even though its spanning ball still matters.
function drawShell(g, x, y, r, bell, m, color, small) {
  const {
    columns: [a, b, c],
    ratio,
    angle,
  } = shellFrame(bell, m);
  glow(g, x, y, 1.5 * r, color, small ? '24' : '58');
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  const minor = Math.max(0.6, r * ratio);
  if (minor > 2) {
    g.save();
    g.scale(1, minor / r);
    const shade = g.createRadialGradient(0, 0, 0, 0, 0, r);
    for (const [k, alpha] of [
      [0, '22'],
      [0.5, '04'],
      [0.82, '23'],
      [0.95, '50'],
      [0.992, 'b8'],
      [1, '62'],
    ])
      shade.addColorStop(k, color + alpha);
    g.fillStyle = shade;
    g.beginPath();
    g.arc(0, 0, r, 0, tau);
    g.fill();
    g.restore();
  }
  g.lineWidth = small ? 1 : 1.5;
  g.strokeStyle = color + 'b8';
  g.beginPath();
  g.ellipse(0, 0, r, minor, 0, 0, tau);
  g.stroke();
  g.restore();
  if (small || minor < 3) return;
  const P = (t, p) => {
    const A = Math.sin(t) * Math.cos(p),
      B = Math.cos(t),
      C = Math.sin(t) * Math.sin(p);
    return [
      x + r * (a[0] * A + b[0] * B + c[0] * C),
      y - r * (a[1] * A + b[1] * B + c[1] * C),
      a[2] * A + b[2] * B + c[2] * C,
    ];
  };
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (let j = 0; j < 36; j++) {
    g.beginPath();
    for (let i = 0; i <= 68; i++) {
      const t = (i * Math.PI) / 68,
        p = (j * tau) / 36 + 0.32 * Math.cos(t * 3 + (j % 2) * 0.3) + 0.04 * Math.cos(t * 13);
      const [u, v] = P(t, p);
      g.lineTo(u, v);
    }
    g.strokeStyle = color + (j % 3 ? '22' : '4e');
    g.lineWidth = j % 3 ? 0.7 : 1.15;
    g.stroke();
  }
  for (let j = 0; j < 1600; j++) {
    const t = Math.acos(1 - (j + 0.5) / 800),
      p = j * 2.399963;
    const [u, v, d] = P(t, p);
    const size = (0.56 + 0.18 * d) * (j % 37 === 0 ? 3 : j % 7 === 0 ? 1.8 : 1);
    circle(g, u, v, size, j % 37 === 0 ? '#ffe9b3' : color + (d >= 0 ? 'c0' : '73'));
    if (j % 37 === 0) glow(g, u, v, 7, color, 'b0');
  }
  g.restore();
}
function gate(g, x, y, r, u, v, c) {
  g.save();
  g.translate(x, y);
  g.rotate(Math.atan2(-v, u));
  g.shadowColor = c;
  g.shadowBlur = 10;
  line(g, 0, -r, 0, r, c, 3.3);
  circle(g, 0, -r, 3.6, c);
  circle(g, 0, r, 3.6, c);
  const a = Math.min(8, r * 0.45);
  line(g, 6, -a, 6 + a, 0, 'white', 2.2);
  line(g, 6, a, 6 + a, 0, 'white', 2.2);
  g.restore();
}
const scale = (w, h, small) => Math.min(w / (small ? 7.55 : 7.6), h / (small ? 7.5 : 7));
export function pointer(canvas, event, point, k) {
  const box = canvas.getBoundingClientRect();
  const s = scale(canvas.clientWidth, canvas.clientHeight, k === 2);
  const toTick = (v) => Math.max(-3.2, Math.min(3.2, Math.round((10 * v) / s) / 10));
  const p = point.slice();
  p[k] = toTick(event.clientX - box.left - box.width / 2);
  p[k + 1] = toTick(box.top + box.height / 2 - event.clientY);
  return p;
}

export function chart(canvas, k) {
  const small = k === 2;
  const layer = document.createElement('canvas');
  let cache = '';
  return function draw(s, t) {
    const { w, h, g } = base(canvas);
    const u = scale(w, h, small),
      x = w / 2,
      y = h / 2;
    const m = small ? tideView : lens(s.yaw, s.pitch, s.tilt);
    const screen = (p) => {
      const [a, b] = project(m, p);
      return [x + a * u, y - b * u];
    };
    const { bells } = s.bay;
    const points = s.visible;
    const end = points.at(-1);
    const key = [w, h, canvas.width, s.level, s.bay.seed, ...m].join();
    if (key !== cache) {
      cache = key;
      layer.width = canvas.width;
      layer.height = canvas.height;
      const ctx = layer.getContext('2d');
      ctx.setTransform(g.getTransform());
      for (let i = -3; i <= 3; i++)
        for (let j = -3; j <= 3; j++) circle(ctx, x + i * u, y + j * u, 1.15, fog + '54');
      if (small) {
        line(ctx, 0, y, w, y, fog + '29');
        line(ctx, x, 0, x, h, fog + '29');
        label(ctx, w - 11, y - 11, 'Z');
        label(ctx, x + 11, 13, 'W');
      }
      bells.forEach((bell, i) => {
        const [cx, cy] = screen(bell.center);
        drawShell(ctx, cx, cy, u * bell.radius, bell, m, tones[i], small);
      });
    }
    g.drawImage(layer, 0, 0, w, h);
    g.lineJoin = g.lineCap = 'round';
    bells.forEach((b, i) => {
      const [cx, cy] = screen(b.center),
        color = tones[i];
      const now = s.results[i];
      if (now.count !== 0 && now.count !== null) glow(g, cx, cy, b.radius * u * 1.6, color, '5c');
      if (!s.pull && !s.look && !s.flat && !s.sealed) {
        const opening = aperture(b, end, k);
        if (opening) {
          const X = x + opening.x * u,
            Y = y - opening.y * u;
          if (opening.kind === 'chord') gate(g, X, Y, opening.r * u, opening.u, opening.v, color);
          else circle(g, X, Y, opening.r * u, color + '45');
        }
      }
      g.lineWidth = 1.5;
      circle(g, cx, cy, 5, color, false);
      circle(g, cx, cy, 2, 'white');
    });
    const stroke = s.pull ? s.pull.at(1 - (1 - s.pull.elapsed) ** 2) : points;
    const loc = stroke.map(screen);
    if (s.pull) {
      const old = points.map(screen);
      g.setLineDash([3, 5]);
      old.forEach((p, i) => line(g, ...p, ...old[(i + 1) % old.length], gold + '88', 1.2));
      g.setLineDash([]);
    }
    const [a, b] = loc[0],
      [c, d] = loc.at(-1);
    g.save();
    g.shadowColor = gold;
    g.shadowBlur = 9;
    for (let j = 0; j < loc.length; j++) {
      const start = loc[j],
        next = loc[(j + 1) % loc.length];
      const seam = j === loc.length - 1 && !s.sealed && !s.pull;
      g.setLineDash(seam ? [4, 6] : []);
      const contact = s.results.some((r) => r.contact === j);
      line(g, ...start, ...next, contact ? '#ff6c7e' : seam ? '#ffe7bbaf' : gold, seam ? 1.6 : 2.4);
    }
    g.restore();

    loc.forEach(([x, y]) => circle(g, x, y, 3.1, gold));
    g.save();
    g.translate(a, b);
    g.rotate(Math.PI / 4);
    g.fillStyle = '#08232a';
    g.strokeStyle = gold;
    g.lineWidth = 2;
    g.fillRect(-5, -5, 10, 10);
    g.strokeRect(-5, -5, 10, 10);
    g.restore();
    if (!s.pull)
      for (const [i, r] of s.results.entries()) {
        for (const { point, sign, edge } of r.hits) {
          const [X, Y] = screen(point);
          const dashed = !s.sealed && edge === loc.length - 1;
          circle(g, X, Y, 7.8, dashed ? '#012028' : tones[i]);
          g.lineWidth = 1.2;
          circle(g, X, Y, 7.8, tones[i], false);
          label(g, X, Y, sign === 1 ? '+' : '−', dashed ? tones[i] : '#031d28', 13);
        }
      }
    if (s.pull) {
      if (s.pull.elapsed === 1 && s.pull.first) {
        const [X, Y] = screen(s.pull.first.point);
        glow(g, X, Y, 33, '#ff574d', 'fa');
        g.lineWidth = 2;
        circle(g, X, Y, 6, '#ffe6d6');
        circle(g, X, Y, 13, '#ff8377', false);
      }
    } else if (s.sealed) {
      const at = s.runner * loc.length,
        i = Math.floor(at),
        next = loc[(i + 1) % loc.length],
        p = loc[i],
        f = at - i;
      const X = p[0] * (1 - f) + next[0] * f,
        Y = p[1] * (1 - f) + next[1] * f;
      glow(g, X, Y, 29, gold, 'cf');
      circle(g, X, Y, 4, 'white');
    } else {
      glow(g, c, d, 24, gold, 'bc');
      g.lineWidth = 1.7;
      circle(g, c, d, 11 + 1.8 * Math.cos(t * 3), gold, false);
      circle(g, c, d, 3.6, 'white');
      if (!small && points.length === 1) label(g, c, Math.min(h - 9, d + 27), 'NEEDLE', gold, 10);
    }
    if (s.ghost && s.ghost.k === k) {
      const [X, Y] = screen(s.ghost.point);
      g.setLineDash([3, 4]);
      line(g, c, d, X, Y, '#ffffefaa', 1.4);
      g.setLineDash([]);
      circle(g, X, Y, 4, '#ffffef');
    }
    if (s.lesson) {
      const [X, Y] = screen(s.lesson);
      const step = points.length;
      if ((step === 2) === small) {
        g.lineWidth = 1.6;
        circle(g, X, Y, 15 + 2 * Math.sin(t * 2), gold, false);
        label(g, X, Math.max(10, Y - 26), 'TAP', gold, 10);
      }
    }
  };
}
