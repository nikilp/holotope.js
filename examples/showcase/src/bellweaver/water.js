// The swimmer and scenery are spectators. Neither decides a link.
import * as T from 'three';
import { makeSea } from '../foldwater/sea.js';
import { makeRay } from '../foldwater/animal.js';
import { rayModel } from '../foldwater/ray.js';

export function water(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  if (!gl) return () => {}; // Both interactive charts still work without 3D acceleration.
  const renderer = new T.WebGLRenderer({ canvas, context: gl });
  const scene = new T.Scene();
  const sea = makeSea(scene);
  const camera = new T.PerspectiveCamera(40, 1, 0.01, 90);
  camera.position.z = 13;
  const school = new T.Group();
  const swim = rayModel(school, makeRay(28, 20, 4));
  const mesh = school.children[0];
  mesh.material.transparent = true;
  mesh.material.fragmentShader = mesh.material.fragmentShader.replace(
    'gl_FragColor=vec4(color,1.);',
    'gl_FragColor=vec4(color*.83,.74);',
  );
  scene.add(school);
  let w = 0,
    h = 0,
    last = -1;
  return (t, flash) => {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (width !== w || height !== h) {
      w = width;
      h = height;
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.45, Math.sqrt(2200000 / (w * h))));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    } else if (t - last < 1 / 30) return;
    last = t;
    swim(t * 1.5, 'shadow', 0, 0, flash, 0);
    const a = t * 0.19 - 1.07;
    school.position.set(
      5.6 * Math.sin(a),
      -1.35 + 1.1 * Math.sin(a * 1.75 + 0.25),
      -2.6 + 1.55 * Math.cos(a),
    );
    school.scale.setScalar(0.42);
    school.rotation.set(0.45, 1.6 + a, 0.25 * Math.sin(a * 2), 'YXZ');
    sea(t * 0.7, 0, 0, canvas.height);
    renderer.render(scene, camera);
  };
}
