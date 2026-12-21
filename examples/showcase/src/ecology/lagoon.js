import * as T from 'three';
import { MatN } from '@holotope/core';
import { makeSea, seedRandom } from '../foldwater/sea.js';
import { shelf, garden, flora, creature, bloom, glow, reefAngle } from '../nursery/sea.js';
import { home, day, colors, radii } from './life.js';

const V = (...xs) => new T.Vector3(...xs);
export const lerp = (a, b, k) => a.map((x, i) => x + k * (b[i] - x));
export function swimmer(a, phase) {
  return lerp(a.p, a.next, phase * phase * (3 - 2 * phase));
}
function makeDrift(scene) {
  const rnd = seedRandom(511);
  const geo = new T.BufferGeometry(),
    pts = [];
  for (let i = 0; i < 400; i++) pts.push((rnd() - 0.5) * 25, rnd() * 4, (rnd() - 0.5) * 15);
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  const cloud = new T.Points(
    geo,
    new T.PointsMaterial({
      color: 0xa2fff5,
      transparent: true,
      depthWrite: false,
      opacity: 0.36,
      size: 0.028,
      blending: T.AdditiveBlending
    })
  );
  scene.add(cloud);
  return cloud;
}
function init(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance'
  });
  const world = new T.Scene();
  const water = makeSea(world),
    floor = shelf(world);
  const scenic = new T.Group();
  world.add(scenic);
  garden(scenic);
  const walls = flora(world),
    drift = makeDrift(world);
  const ambient = new T.HemisphereLight(0xd0ffff, 0x5eafff, 1.52);
  world.add(ambient);
  const light = new T.DirectionalLight(0xffecda, 2.3);
  light.position.set(-4, 9, 6);
  world.add(light);
  const nest = bloom(world, 2);
  const gardens = Array.from({ length: 10 }, (_, i) => bloom(world, i % 2));
  const fish = colors.map((color, i) => {
    const node = new T.Group();
    world.add(node);
    const draw = creature(node, i === 3 ? 2 : i % 2, i < 2 || i === 3 ? undefined : color);
    const seed = glow(node, '#ffd06a', 0.88);
    return { node, draw, seed, yaw: i === 3 ? -Math.PI / 2 : Math.PI / 2 };
  });
  return { renderer, world, water, floor, scenic, walls, drift, ambient, light, nest, gardens, fish };
}

export function lagoon(canvas, area) {
  const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0.05, 80);
  const rotation = MatN.rotationInPlane(4, 1, 3, -Math.PI / 2);
  const src = new Float64Array(4),
    dst = new Float64Array(4);
  let stage;
  if (canvas.getContext('webgl2', { antialias: true, alpha: false })) stage = init(canvas);
  else canvas.hidden = true;
  let box, pix, oldW, oldH;
  function coords(s, p) {
    if (s.mode === 'reef') return [p[0], 0, p[2]];
    if (!s.wUp) return p.slice(0, 3);
    src.set(p);
    rotation.applyToPositions(src, dst, 1);
    return [dst[0], dst[1], dst[2]];
  }
  function screen(s, p) {
    const a = V(...coords(s, p)).project(lens);
    return [((a.x + 1) * innerWidth) / 2 - box.left, ((1 - a.y) * innerHeight) / 2 - box.top];
  }
  function pick(s, x, y) {
    const q = V((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0).unproject(lens);
    const dir = lens.getWorldDirection(V());
    q.addScaledVector(dir, -q.y / dir.y);
    return [Math.round(q.x), s.pin[1], Math.round(q.z), s.pin[3]];
  }

  function render(s, t) {
    const w = innerWidth,
      h = innerHeight;
    box = area.getBoundingClientRect();
    const reef = s.mode === 'reef',
      x = box.left + box.width / 2,
      y = box.top + box.height / 2;
    const pitch = reef ? reefAngle : s.pitch,
      yaw = reef ? 0 : s.yaw;
    pix = Math.min(box.width / (reef ? 15.8 : 17), box.height / (reef ? 8.2 : 10.9)) * s.zoom;
    lens.left = -x / pix;
    lens.right = (w - x) / pix;
    lens.top = y / pix;
    lens.bottom = -(h - y) / pix;
    lens.position
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(16);
    lens.lookAt(0, 0, 0);
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    if (!stage) return;
    const { renderer, world, water, floor, scenic, walls, drift, ambient, light, nest, gardens, fish } =
      stage;
    if (w !== oldW || h !== oldH) {
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.55, Math.sqrt(2240000 / (w * h))));
      renderer.setSize(w, h, false);
      oldW = w;
      oldH = h;
    }
    const a = s.world,
      st = { ...s, grid: a.grid };
    const sun = 0.5 + 0.5 * Math.cos(2 * Math.PI * ((a.t + s.phase) / day - 0.27));
    ambient.intensity = 1.13 + sun * 0.58;
    light.intensity = 1.7 + sun * 0.68;
    water(t * 0.55, s.wUp ? 2 : 0, 0, canvas.height);
    drift.position.set(0.45 * Math.cos(t * 0.2), 0.24 * Math.cos(t * 0.4), 0.65 * Math.sin(0.18 * t));
    floor.position.y = reef ? -0.59 : s.wUp ? -3.8 : -2.8;
    floor.material.uniforms.t.value = t;
    scenic.visible = reef || s.pitch > 0.34;
    const cut = s.mode === 'orbit' && s.slice;
    walls(cut ? { ...st, mode: 'dive' } : st, (p) => coords(s, p));
    const other = s.wUp ? 1 : 3;
    nest.visible = !cut || s.pin[other] === 0;
    nest.position.set(...coords(s, home));
    nest.rotation.y = t * 0.17;
    nest.scale.setScalar(1.24 + Math.min(a.bank, 3) * 0.11 + 0.045 * Math.cos(t * 2));
    gardens.forEach((root, i) => {
      const f = a.plants[i];
      root.visible = !!f && (!cut || s.pin[other] === f.p[other]);
      if (!root.visible) return;
      const left = Math.max(0, f.ripe - a.t - s.phase);
      root.position.set(...coords(s, f.p));
      root.rotation.y = t * 0.28 + i;
      root.scale.setScalar(
        (left === 0 ? 1.12 : 0.24 + 0.4 * Math.exp(-0.086 * left)) * (1 + 0.045 * Math.sin(2 * t + i))
      );
    });

    fish.forEach(({ draw, node, seed }, i) => {
      const b = a.animals[i];
      node.visible = !!b;
      if (!b) return;
      const p = swimmer(b, s.phase),
        q = coords(s, p),
        r = radii(b);
      const step = b.next.map((n, k) => n - b.p[k]);
      if (step[0] || step[2]) {
        const d = Math.atan2(step[0], step[2]) - fish[i].yaw;
        fish[i].yaw += 0.35 * Math.atan2(Math.sin(d), Math.cos(d));
      }
      const section = Math.sqrt(Math.max(0, 1 - ((s.pin[other] - p[other]) / r[other]) ** 2));
      const spark = Math.min(1, (a.t + s.phase - b.spark) / 2);
      draw(
        q,
        r,
        t * (b.energy < 18 ? 0.62 : 1),
        fish[i].yaw,
        cut ? { ...st, mode: 'dive', active: -1 } : st,
        spark,
        section,
        b.hunter ? 1 : [0.65, 0.83, 1.04][b.stage]
      );
      seed.visible = b.cargo && !cut;
      seed.position.set(q[0], q[1] + (reef ? 1.02 : 0.48), q[2] + (reef ? 0.51 : 0));
    });
    renderer.render(world, lens);
  }
  return { render, pick, screen, unit: () => pix, flat: !stage };
}
