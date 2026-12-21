import * as T from 'three';
import { makeSea } from './sea.js';
import { rayModel } from './ray.js';
import { makeCurtain } from './curtain.js';
import { noseZ, mouthW, radius } from './animal.js';

function orb(color) {
  const obj = new T.Group();
  const mat = new T.MeshBasicMaterial({ color, depthTest: false });
  const solid = new T.Mesh(new T.SphereGeometry(1, 24, 16), mat);
  obj.add(solid);
  solid.renderOrder = 12;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d'),
    g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  [
    [0, 1],
    [0.12, 0.92],
    [0.29, 0.39],
    [0.56, 0.12],
    [1, 0],
  ].forEach(([x, k]) => g.addColorStop(x, 'rgba(255,255,255,' + k + ')'));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const sprite = new T.Sprite(
    new T.SpriteMaterial({
      map: new T.CanvasTexture(c),
      color,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }),
  );
  sprite.scale.set(10, 10, 1);
  sprite.renderOrder = 14;
  obj.add(sprite);
  return obj;
}
export function stage(canvas, model) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(35, 1, 0.04, 90);
  const parallel = new T.OrthographicCamera(-1, 1, 1, -1, 0.04, 90);
  const sea = makeSea(scene),
    ray = rayModel(scene, model),
    curtain = makeCurtain(scene);
  let yaw = 0.37,
    pitch = 0.68,
    zoom = 1,
    drag;
  const guide = new T.Mesh(
    new T.PlaneGeometry(9, 6, 12, 8),
    new T.MeshBasicMaterial({
      color: 0xeeb963,
      opacity: 0.21,
      wireframe: true,
      transparent: true,
      depthWrite: false,
    }),
  );
  guide.rotation.x = -Math.PI / 2;
  guide.position.z = -0.65;
  const loop = new T.LineSegments(
    new T.EdgesGeometry(new T.PlaneGeometry(9, 6)),
    new T.LineBasicMaterial({ color: 0xffca80, transparent: true, opacity: 0.78 }),
  );
  guide.add(loop);
  scene.add(guide);
  const mouth = orb(0xbcffed),
    seed = orb(0xffac36);
  scene.add(mouth, seed);
  const line = new T.Line(
    new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3()]),
    new T.LineDashedMaterial({
      color: 0xffdda0,
      dashSize: 0.066,
      gapSize: 0.07,
      depthTest: false,
      transparent: true,
      opacity: 0.79,
    }),
  );
  line.renderOrder = 13;
  scene.add(line);
  const shell = new T.Mesh(
    new T.SphereGeometry(1, 16, 10),
    new T.MeshBasicMaterial({
      color: 0xa2fff2,
      transparent: true,
      opacity: 0.15,
      wireframe: true,
      depthWrite: false,
    }),
  );
  scene.add(shell);
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    drag = [e.clientX, e.clientY, yaw, pitch];
    canvas.classList.add('drag');
  };
  canvas.onpointermove = (e) => {
    if (!drag || !e.isPrimary) return;
    yaw = drag[2] - (e.clientX - drag[0]) * 0.007;
    pitch = clamp(drag[3] + (e.clientY - drag[1]) * 0.007, -1.36, 1.45);
  };
  canvas.onlostpointercapture = () => {
    drag = null;
    canvas.classList.remove('drag');
  };
  function closer(f) {
    zoom = clamp(zoom * f, 0.6, 1.65);
  }
  canvas.onwheel = (e) => {
    e.preventDefault();
    closer(Math.exp(e.deltaY * 0.001));
  };
  function resize() {
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, 1.8, Math.sqrt(2600000 / (innerWidth * innerHeight))),
    );
    cam.aspect = innerWidth / innerHeight;
    renderer.setSize(innerWidth, innerHeight, false);
    const shift = innerWidth <= 740 ? -0.005 : Math.min(0.115, 0.09 / cam.aspect);
    cam.setViewOffset(innerWidth, innerHeight, -shift * innerWidth, 0, innerWidth, innerHeight);
  }
  resize();
  window.addEventListener('resize', resize);
  function home(mode, feed, route) {
    zoom = 1;
    if (route) {
      yaw = -1.2;
      pitch = mode === 'fold' ? 0.09 : 0.72;
      return;
    }
    yaw = mode === 'fold' ? (feed ? -0.92 : 0.15) : feed ? -0.68 : -0.44;
    pitch = mode === 'fold' ? (feed ? 0 : 0.185) : feed ? 0.58 : 0.68;
  }
  function paint({ time: t, mode, h, feed, drift, z, wave, captured, route }) {
    const fold = mode === 'fold',
      cut = mode === 'cut',
      faceW = mouthW + drift;
    const subject = ray(t, mode, route ? 0 : h, drift, wave, route?.z ?? 0);
    curtain(t, route, mode, model);
    const m = fold ? faceW : 0,
      y = fold ? h : 0;
    const sectionRadius = cut ? Math.sqrt(Math.max(0, radius ** 2 - (faceW - h) ** 2)) : radius;
    mouth.visible = feed && sectionRadius > 0;
    mouth.position.set(0, m, noseZ);
    mouth.scale.setScalar(sectionRadius * 0.36);
    shell.visible = mouth.visible;
    shell.position.copy(mouth.position);
    shell.scale.setScalar(sectionRadius);
    seed.visible = feed && !captured;
    seed.scale.setScalar(0.088 + 0.009 * Math.sin(4 * t));
    seed.position.set(0, y, z);
    line.visible = seed.visible && mouth.visible;
    if (line.visible) {
      const g = line.geometry;
      g.attributes.position.setXYZ(0, 0, m, noseZ);
      g.attributes.position.setXYZ(1, 0, y, z);
      g.attributes.position.needsUpdate = true;
      line.computeLineDistances();
      line.frustumCulled = false;
    }
    guide.visible = fold && !feed && !route;
    guide.position.y = h;
    sea(t, fold ? 2 : cut ? 1 : 0, h, canvas.height);
    const mobile = innerWidth <= 740;
    const r =
      zoom *
      (route
        ? Math.max(16.8, 29 / cam.aspect)
        : Math.max(fold ? 11.8 : feed ? 13.8 : 12.15, (mobile ? 16.5 : 16.1) / cam.aspect)) *
      (innerHeight < 575 ? 1.26 : 1);
    const lift = (mobile && innerHeight > 510 ? 0.043 : cam.aspect < 1.48 ? 0.008 : -0.019) * r;
    const target = new T.Vector3(
      0,
      lift + (fold && !route ? -0.17 : 0),
      route ? 0 : feed ? 0.56 : -0.45,
    );
    cam.position
      .set(
        r * Math.sin(yaw) * Math.cos(pitch),
        r * Math.sin(pitch),
        r * Math.cos(yaw) * Math.cos(pitch),
      )
      .add(target);
    cam.lookAt(target);
    if ((fold && feed) || route) {
      // At the home angle two equal W coordinates lie on the same scanline
      // even though the seed and mouth are at different Z positions.
      parallel.position.copy(cam.position);
      parallel.quaternion.copy(cam.quaternion);
      const half = (route ? 0.315 : 0.3) * r;
      const center = route ? 0.45 : -0.43;
      parallel.left = -half * cam.aspect + center;
      parallel.right = half * cam.aspect + center;
      parallel.top = half;
      parallel.bottom = -half;
      parallel.updateProjectionMatrix();
      renderer.render(scene, parallel);
    } else renderer.render(scene, cam);
    return subject;
  }
  return { paint, home, closer };
}
