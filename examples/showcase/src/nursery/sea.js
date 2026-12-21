import * as T from 'three';
import { makeSea, seedRandom } from '../foldwater/sea.js';
import { rayModel } from '../foldwater/ray.js';
import { makeRay } from '../foldwater/animal.js';
import { position, sample } from './tide.ts';
import { MatN } from '@holotope/core';

const C = (x) => new T.Color(x);
const V = (...a) => new T.Vector3(...a);
const { sin, cos, PI } = Math;
const reefAngle = 0.92;
const glowData = document.createElement('canvas');
glowData.width = glowData.height = 128;
const pen = glowData.getContext('2d');
const ramp = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
for (const [k, v] of [
  [0, 1],
  [0.12, 0.62],
  [0.29, 0.26],
  [0.64, 0.065],
  [1, 0]
])
  ramp.addColorStop(k, 'rgba(255,255,255,' + v + ')');
pen.fillStyle = ramp;
pen.fillRect(0, 0, 128, 128);
const glowTexture = new T.CanvasTexture(glowData);
function glow(root, color, size, x = 0, y = 0, z = 0) {
  const s = new T.Sprite(
    new T.SpriteMaterial({
      map: glowTexture,
      color,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false
    })
  );
  s.scale.setScalar(size);
  s.position.set(x, y, z);
  root.add(s);
  return s;
}
function instances(root, geom, max, lit = true) {
  const material = lit ? new T.MeshStandardMaterial({ roughness: 0.74 }) : new T.MeshBasicMaterial({});
  const mesh = new T.InstancedMesh(geom, material, max);
  const item = new T.Object3D();
  mesh.count = 0;
  mesh.frustumCulled = false;
  root.add(mesh);
  return {
    mesh,
    add(x, y, z, sx, sy, sz, c, rx = 0, ry = 0, rz = 0) {
      item.position.set(x, y, z);
      item.scale.set(sx, sy, sz);
      item.rotation.set(rx, ry, rz);
      item.updateMatrix();
      mesh.setMatrixAt(mesh.count, item.matrix);
      mesh.setColorAt(mesh.count++, C(c));
    },
    commit() {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  };
}

function shelf(scene) {
  const floor = new T.Mesh(
    new T.PlaneGeometry(35, 26),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;uniform float t;
    void main(){
      vec2 q=p;
      float h=t*.24;
      for(int i=1;i<5;i++){
        float k=float(i);
        q+=.29*vec2(sin(q.y*k+h),cos(q.x*k-h));
      }
      float caustic=pow(max(0.,.5+.5*sin(q.x*4.+q.y*3.+h)),6.);
      float light=exp(-.011*dot(p,p));
      vec3 col=mix(vec3(.012,.061,.11),vec3(.026,.25,.29),light*.8+.13*cos(q.x*q.y));
      col+=vec3(.01,.066,.083)*caustic*light;
      vec2 edge=abs(p)-vec2(7.5,4.5);
      float shore=max(edge.x,edge.y);
      vec2 grid=abs(fract(p)-.5);
      col+=vec3(.17,.38,.38)*(.17*(1.-smoothstep(.004,.022,min(grid.x,grid.y)))+.55*(1.-smoothstep(.01,.05,length(grid))))*(1.-step(0.,shore));
      gl_FragColor=vec4(col,1.-smoothstep(.1,2.8,shore));
    }`,
      uniforms: { t: { value: 0 } }
    })
  );
  floor.rotation.x = -PI / 2;
  floor.position.y = -0.6;
  floor.renderOrder = -5;
  scene.add(floor);
  return floor;
}

// The garden outside the marked bounds is decorative.
function garden(scene) {
  const rnd = seedRandom(1812);
  const rock = instances(scene, new T.DodecahedronGeometry(1, 0), 650);
  const fronds = instances(scene, new T.OctahedronGeometry(1, 0), 4300);
  const pearls = instances(scene, new T.IcosahedronGeometry(1, 0), 3600, false);
  for (let i = 0; i < 490; i++) {
    const x = (rnd() - 0.5) * 23,
      z = (rnd() - 0.5) * 16;
    if (Math.abs(x) < 7.95 && Math.abs(z) < 5.0) continue;
    const h = (0.46 + rnd() ** 2 * 1.08) * Math.min(1, 0.5 + 0.07 * Math.abs(x));
    const y = -1.25 + (z < 0 ? 0.22 : -0.45) + 0.32 * sin(x * 1.8 + z);
    rock.add(x, y, z, 1.26 * h, 0.88 * h, h, ['#11344e', '#0d3a4c', '#172448', '#104959'][i % 4], x, y, z);
    const n = 5 + Math.floor(rnd() * 8);
    const hue = [0.48, 0.53, 0.68, 0.78, 0.56, 0.47][i % 6];
    const c = new T.Color().setHSL(hue, 0.65, 0.38);
    const height = rnd() ** 3 * 1.65 + 0.18;
    for (let j = 0; j < n; j++) {
      const t = (2 * PI * j) / n,
        d = 0.09 + 0.34 * rnd(),
        l = height * (0.45 + rnd() * 0.66);
      const rx = d * 1.6 * sin(t),
        rz = d * 1.6 * cos(t);
      const a = x - cos(t) * d,
        b = z + sin(t) * d;
      fronds.add(
        a,
        y + 0.66 * h + l * 0.28,
        b,
        0.055 + l * 0.045,
        l * 0.62,
        0.094,
        c.clone().multiplyScalar(0.45 + rnd()),
        rx,
        0,
        rz
      );
      if (i % 4 !== 0) {
        const k = 0.03 + 0.05 * rnd();
        pearls.add(
          a - l * 0.6 * sin(rz),
          y + 0.66 * h + l * (0.28 + 0.59 * cos(rx) * cos(rz)),
          b + l * 0.6 * cos(rz) * sin(rx),
          k,
          k * 1.6,
          k,
          c.clone().multiplyScalar(1.5 * rnd()),
          rx,
          0,
          rz
        );
      }
    }
    if (i % 6 === 0) glow(scene, c, 2.3, x, y + 0.74 * h + height, z).material.opacity = 0.22;
  }
}
// Procedural polyp colonies give the dive view a scale cue. They are
// surface colour only: the underlying collision cells remain cubical.
function coralSkin() {
  const face = document.createElement('canvas');
  face.width = face.height = 256;
  const ctx = face.getContext('2d');
  const rnd = seedRandom(8831);
  ctx.fillStyle = '#364456';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 175; i++) {
    const a = i * 2.39996,
      d = 12.3 * Math.sqrt(i),
      x = 128 + d * cos(a),
      y = 128 + d * sin(a);
    const scale = (12 + 9 * rnd()) * (1.36 - d / 275);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.scale(scale, scale);
    const p = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.3);
    p.addColorStop(0, '#222246');
    p.addColorStop(0.26, '#445686');
    p.addColorStop(0.7, i % 3 ? '#c2e8dc' : '#ccabdc');
    p.addColorStop(1, '#394465');
    ctx.fillStyle = p;
    ctx.beginPath();
    for (let j = 0; j < 70; j++) {
      const u = (2 * PI * j) / 70,
        r = 0.95 + 0.13 * cos(u * 7);
      ctx.lineTo(r * cos(u), r * sin(u));
    }
    ctx.fill();
    ctx.restore();
  }
  const tex = new T.CanvasTexture(face);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
function flora(scene) {
  const group = new T.Group();
  scene.add(group);
  const stones = instances(group, new T.DodecahedronGeometry(0.5, 0), 180);
  const petals = instances(group, new T.SphereGeometry(0.5, 7, 5), 1700);
  const tips = instances(group, new T.IcosahedronGeometry(0.5, 0), 1700, false);
  const blocks = instances(scene, new T.BoxGeometry(0.966, 0.966, 0.966), 700);
  blocks.mesh.material.map = coralSkin();
  blocks.mesh.material.emissiveMap = blocks.mesh.material.map;
  blocks.mesh.material.emissive.set('#27526b');
  const wire = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ color: 0x63fff2, transparent: true, opacity: 0.19, depthWrite: false })
  );
  const unit = new T.EdgesGeometry(new T.BoxGeometry(0.97, 0.97, 0.97)).attributes.position.array;
  wire.frustumCulled = false;
  scene.add(wire);
  let old = null,
    layer = '';
  return (s, turn) => {
    group.visible = s.mode === 'reef';
    wire.visible = !group.visible;
    blocks.mesh.visible = s.mode === 'dive';
    const key = [s.mode, s.pin[1], s.pin[3], s.wUp].join();
    if (old === s.grid && key === layer) return;
    old = s.grid;
    layer = key;
    const vertices = [];
    blocks.mesh.count = 0;
    for (const g of [stones, petals, tips]) g.mesh.count = 0;
    for (let p = 0; p < old.length; p++) {
      if (!old[p]) continue;
      const [x, y, z, w] = position(p);
      if (group.visible) {
        if (w !== s.pin[3] || y !== s.pin[1]) continue;
        const col = (x + z) % 2 === 0 ? '#226a84' : '#225776';
        stones.add(x, -0.29, z, 0.97, 0.68, 0.97, col, 0, z, 0);
        for (let j = 0; j < 9; j++) {
          const a = j * 2.399 + z,
            r = Math.sqrt(j) * 0.108,
            h = 0.48 + cos(j * 12.21 + x * 2 + z * 37) * 0.145;
          const dx = r * cos(a),
            dz = r * sin(a);
          petals.add(
            x + dx,
            h / 2 - 0.19,
            z + dz,
            0.19,
            h,
            0.18,
            j % 2 ? '#298f9e' : '#6552a7',
            dz * 1.35,
            a,
            -dx * 1.4
          );
          tips.add(
            x + dx * 1.24,
            h - 0.18,
            z + dz * 1.24,
            0.104,
            0.115,
            0.104,
            j % 2 ? '#67e3d0' : '#baaaff'
          );
        }
      } else {
        if (s.wUp ? y !== s.pin[1] : w !== s.pin[3]) continue;
        const c = turn([x, y, z, w]);
        blocks.add(...c, 1, 1, 1, (x + y + z) % 2 === 0 ? '#185579' : '#12636c');
        for (let j = 0; j < unit.length; j++) vertices.push(unit[j] + c[j % 3]);
      }
    }
    for (const g of [stones, petals, tips]) g.commit();
    blocks.commit();
    wire.geometry.dispose();
    wire.geometry = new T.BufferGeometry();
    wire.geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  };
}

function bloom(scene, i) {
  const root = new T.Group(),
    shade = i === 0 ? '#86ffdc' : i === 1 ? '#ffd05c' : '#8dfae8';
  const petal = instances(root, new T.SphereGeometry(0.5, 8, 6), 28);
  const lights = instances(root, new T.IcosahedronGeometry(0.5, 1), 28, false);
  const nest = i === 2;
  for (let j = 0; j < 24; j++) {
    const a = j * 2.399,
      d = 0.12 + 0.26 * Math.sqrt(j / 24),
      x = d * cos(a),
      z = d * sin(a),
      h = 0.78 - d * 0.9;
    petal.add(x, -0.17, z, 0.17, h, 0.13, nest ? '#26747c' : i ? '#d27b40' : '#36a798', z * 2.7, 0, -x * 2.7);
    lights.add(x * 1.38, h * 0.5 - 0.2, z * 1.38, 0.076, 0.085, 0.076, shade);
  }
  lights.add(0, 0.24, 0, 0.39, 0.49, 0.39, shade);
  glow(root, shade, 1.9, 0, 0.3);
  glow(root, '#fffbe2', 0.65, 0, 0.32, 0.14);
  root.scale.setScalar(nest ? 1.65 : 1.03);
  scene.add(root);
  return root;
}

function creature(scene, i, tint) {
  const group = new T.Group();
  scene.add(group);
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.78, 24),
    new T.MeshBasicMaterial({ color: 0x001525, transparent: true, opacity: 0.46, depthWrite: false })
  );
  shadow.rotation.x = -PI / 2;
  scene.add(shadow);
  const color = tint ?? ['#70f6d6', '#ffd384', '#ff6a5b'][i];
  const swim = rayModel(group, makeRay(28, 20, 4));
  const animal = group.children[0];
  const pal = [
    'color*=vec3(.74,1.14,.95);',
    'color=color.bgr*vec3(1.4,.94,.6)+vec3(.15,.05,.04);',
    'color=vec3(.15,.0,.04)+color.bgr*vec3(1.57,.34,.58);'
  ];
  const hue = tint ? [1, 3, 5].map((k) => parseInt(tint.slice(k, k + 2), 16) / 255) : null;
  const dye = hue
    ? 'float l=dot(color,vec3(.18,.65,.17));color=mix(l*vec3(' +
      hue.map((v) => (v * 1.36).toFixed(3)).join(',') +
      '),color,.22)+vec3(.12)*smoothstep(.74,1.,l);'
    : pal[i];
  animal.material.fragmentShader = animal.material.fragmentShader.replace(
    'gl_FragColor=vec4(color,1.);',
    dye + 'gl_FragColor=vec4(color,1.);'
  );
  const size = i === 2 ? 0.32 : 0.24;
  animal.scale.set(i === 2 ? 0.75 : 1, 1.48, i === 2 ? 1.4 : 1);
  group.scale.setScalar(size);
  glow(group, color, 4.2, 0, 0.3, 0).material.opacity = 0.28;
  const body = new T.Mesh(
    new T.SphereGeometry(1, 20, 12),
    new T.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.25 })
  );
  scene.add(body);
  return (point, radii, t, yaw, s, note, cutScale, growth = 1) => {
    const dive = s.mode === 'dive',
      reef = s.mode === 'reef';
    body.visible = !reef;
    body.position.set(...point);
    body.scale.set(radii[0], s.wUp ? radii[3] : radii[1], radii[2]);
    group.visible = !dive;
    if (dive) {
      body.visible = i !== s.active && cutScale > 0;
      body.scale.multiplyScalar(cutScale);
      shadow.visible = false;
      return;
    }
    swim(t + i * 1.54, 'shadow', 0, 0, note, 0);
    group.position.set(...point);
    if (reef) {
      // Move along the view ray, so the body stays over its projected route
      // while drawing above the reef, even on a different W layer.
      group.position.y = 0.7 + 0.045 * sin(t * 1.6 + i);
      group.position.z += group.position.y / Math.tan(reefAngle);
    }
    group.rotation.set(-0.08, yaw, 0.13 * sin(t * 1.51 + i), 'YXZ');
    group.scale.setScalar(growth * (reef ? size : size * 0.63));
    shadow.scale.setScalar(growth);
    shadow.position.set(point[0], -0.565, point[2]);
    shadow.visible = reef;
  };
}

export { shelf, garden, flora, creature, bloom, glow, reefAngle };

export function underwater(canvas, field) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance'
  });
  const world = new T.Scene();
  const sea = makeSea(world),
    floor = shelf(world);
  garden(world);
  const updateWall = flora(world);
  const sky = new T.HemisphereLight(0xcdffff, 0x54b9ff, 1.65);
  world.add(sky);
  const sun = new T.DirectionalLight(0xfff2cc, 2.15);
  sun.position.set(-6, 10, 7);
  world.add(sun);
  const lens = new T.OrthographicCamera(-1, 1, 1, -1, 0.06, 70);
  const first = new T.PerspectiveCamera(72, 1, 0.02, 50);
  let camera = lens,
    box,
    pix;
  const entities = [0, 1, 2].map((i) => creature(world, i));
  const blooms = [0, 1, 2].map((i) => bloom(world, i));
  const rotation = MatN.rotationInPlane(4, 1, 3, -PI / 2);
  const src = new Float64Array(4),
    dst = new Float64Array(4);
  function turn(p) {
    src.set(p);
    rotation.applyToPositions(src, dst, 1);
    return [dst[0], dst[1], dst[2]];
  }
  const cutView = (s, p) => (s.mode === 'reef' ? [p[0], 0, p[2]] : s.wUp ? turn(p) : [p[0], p[1], p[2]]);
  const focus = new T.Mesh(
    new T.RingGeometry(0.47, 0.52, 4, 1, Math.PI / 4),
    new T.MeshBasicMaterial({
      color: 0xffde90,
      side: T.DoubleSide,
      transparent: true,
      depthTest: false,
      opacity: 0.95
    })
  );
  focus.rotation.x = -PI / 2;
  focus.scale.set(1.35, 1.35, 1);
  focus.renderOrder = 13;
  world.add(focus);
  function resize() {
    const w = innerWidth,
      h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, Math.sqrt(2350000 / (w * h))));
    renderer.setSize(w, h, false);
    box = field.getBoundingClientRect();
  }
  function project(p) {
    const a = V(...p).project(camera);
    return [((a.x + 1) * innerWidth) / 2 - box.left, ((1 - a.y) * innerHeight) / 2 - box.top, a.z];
  }
  function screen(s, p) {
    return project(cutView(s, p));
  }
  function pick(s, x, y) {
    const point = V((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0).unproject(lens);
    const dir = lens.getWorldDirection(V());
    point.addScaledVector(dir, -point.y / dir.y);
    return [Math.round(point.x), s.pin[1], Math.round(point.z), s.pin[3]];
  }
  function paint(s, t, states) {
    const w = innerWidth,
      h = innerHeight;
    if (
      !box ||
      (box.width !== field.clientWidth && Math.abs(box.width - field.clientWidth) > 1) ||
      Math.abs(box.height - field.clientHeight) > 1
    )
      resize();
    const x = box.left + box.width / 2,
      y = box.top + box.height / 2;
    const reef = s.mode === 'reef',
      dive = s.mode === 'dive';
    camera = dive ? first : lens;
    const a = reef ? reefAngle : s.pitch,
      theta = reef ? 0 : s.yaw;
    if (!dive) {
      pix = Math.min(box.width / (reef ? 15.9 : 18.4), box.height / (reef ? 8.45 : 10.4)) * s.zoom;
      lens.left = -x / pix;
      lens.right = (w - x) / pix;
      lens.top = y / pix;
      lens.bottom = -(h - y) / pix;
      lens.position.set(Math.sin(theta) * cos(a), sin(a), cos(theta) * cos(a)).multiplyScalar(15);
      lens.lookAt(0, 0, 0);
    } else {
      first.setViewOffset(w, h, w / 2 - x, h / 2 - y, w, h);
      first.position.set(...s.diver.slice(0, 3));
      first.rotation.set(s.pitch, s.yaw, 0, 'YXZ');
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const targets = [s.bay.actors[0].goal, s.bay.actors[1].goal, s.bay.actors[2].goal];
    for (let i = 0; i < 3; i++) {
      const { pos, phase } = states[i],
        trip = s.plan.routes[i],
        hunter = i === 2;
      const mid = cutView(s, pos);
      const yaw = heading(trip, s.time);
      const cutScale = Math.sqrt(Math.max(0, 1 - ((pos[3] - s.pin[3]) / trip.a.size[3]) ** 2));

      entities[i](
        mid,
        trip.a.size,
        t,
        yaw,
        s,
        phase === 'home' ? Math.min(1, s.time - trip.arrival) : 0,
        cutScale
      );
      const root = blooms[i];
      const returning = dive && i === s.active && s.swim.cargo;
      root.position.set(...cutView(s, returning ? trip.a.start : targets[i]));
      root.visible = !dive || (s.pin[3] === 0 && i === s.active && !s.swim.arrived);
      root.scale.setScalar(
        (hunter ? 1.54 : phase === 'home' || phase === 'return' ? 0.49 : 1.08) *
          (0.98 + 0.04 * sin(t * 2.18 + i))
      );
      root.rotation.y = t * 0.34;
    }
    focus.position.set(...cutView(s, s.pin));
    focus.visible = !dive;
    updateWall(s, (p) => cutView(s, p));
    floor.material.uniforms.t.value = t;
    floor.position.y = reef ? -0.6 : s.wUp ? -3.55 : -2.55;
    sea(t * 0.7, s.wUp ? 2 : 0, 0, canvas.height);
    renderer.render(world, camera);
  }
  resize();
  return { paint, screen, pick, resize, reefAngle };
}
function heading(trip, time) {
  const a = sample(trip, Math.max(0, time - 0.24)).pos,
    b = sample(trip, time + 0.24).pos;
  if (Math.abs(b[0] - a[0]) + Math.abs(b[2] - a[2]) < 1e-5)
    return trip.a.hunter || time > trip.arrival / 2 ? -PI / 2 : PI / 2;
  return Math.atan2(b[0] - a[0], b[2] - a[2]);
}
