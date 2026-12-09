import { environment, verify, bench, product, cameraFor, stage } from './harness.mjs';
import { axis, fixture } from './fixtures.mjs';
import { WebGLRenderer } from 'three';
import { SlicedComplex3D } from '@holotope/three';
const $ = (id) => document.getElementById(id),
  status = $('status');
let canvas = $('view');
let env,
  renderer,
  cpuOnly = false;
try {
  env = await environment(canvas);
  renderer = env.g;
} catch (e) {
  cpuOnly = true;
  status.textContent = 'CPU section only. ' + e.message;
  try {
    // A failed WebGPU initialization may already have claimed this canvas's context.
    const fallback = canvas.cloneNode(false);
    canvas.replaceWith(fallback);
    canvas = fallback;
    renderer = new WebGLRenderer({ canvas });
    renderer.setSize(480, 320, false);
  } catch {
    status.textContent += ' WebGL also unavailable.';
  }
}
const offscreen = new URLSearchParams(location.search).has('offscreen');
const audit = new URLSearchParams(location.search).has('audit');
if (offscreen && env) canvas.hidden = true;
const scene = stage(),
  cam = cameraFor(480, 320),
  s = axis(0.17),
  c = fixture('120-cell');
let item,
  mode = cpuOnly ? 'cpu' : 'fixed';
const products = new Map();
function paint() {
  const request = cpuOnly ? 'cpu' : $('mode').value;
  s.offset = Number($('offset').value);
  $('value').value = s.offset.toFixed(3);
  if (cpuOnly && !renderer) return;
  if (!item || request !== mode) {
    let next = products.get(request);
    if (!next) {
      next = request === 'cpu' ? new SlicedComplex3D(c, s) : product(request, c, s);
      products.set(request, next);
    }
    if (item) scene.remove(item.object);
    mode = request;
    item = next;
    scene.add(item.object);
  }
  if (!cpuOnly) renderer.setRenderTarget(offscreen ? env.target : null);
  item.update(undefined, mode === 'cpu' ? undefined : renderer);
  renderer.render(scene, cam);
}
window.sliceStudy = {
  facts: env?.facts,
  run: async (opts = {}) => {
    if (!env) throw Error(status.textContent);
    // Release all diagnostic allocations after each run. The live modes
    // retain their own buffers so scrubbing and switching can reuse them.
    const study = audit ? env : await environment(document.createElement('canvas'));
    study.device.pushErrorScope('validation');
    try {
      const verification = await verify(study);
      const measurement = opts.verifyOnly
        ? null
        : await bench(study, opts, (m) => (status.textContent = m));
      return { verification, measurement };
    } finally {
      try {
        const err = await study.device.popErrorScope();
        if (err || study.errors.length) throw Error(err?.message ?? study.errors.join('\n'));
      } finally {
        if (study !== env) await study.close();
      }
    }
  },
};
if (!audit) {
  $('mode').value = mode;
  if (cpuOnly) {
    $('mode').disabled = true;
    $('check').disabled = true;
    $('measure').disabled = true;
  } else status.textContent = '120-cell · 4,320 tetrahedra · no statistics readback while scrubbing';
  let validated = false,
    validating = false;
  const show = async () => {
    if (validating) return;
    const firstIndirect = !cpuOnly && !validated && $('mode').value === 'indirect';
    if (firstIndirect) {
      validating = true;
      env.device.pushErrorScope('validation');
    }
    try {
      let error;
      try {
        paint();
      } finally {
        if (firstIndirect) error = await env.device.popErrorScope();
      }
      if (error) throw Error(error.message);
      if (firstIndirect) {
        validated = true;
        paint();
      } // apply any input during validation
    } catch (e) {
      if (firstIndirect || mode === 'indirect') {
        $('mode').value = 'fixed';
        try {
          paint();
          status.textContent = 'Using fixed slots. ' + e.message;
        } catch (fallbackError) {
          status.textContent = fallbackError.message;
        }
      } else status.textContent = e.message;
    } finally {
      validating = false;
    }
  };
  if (offscreen && env)
    status.textContent =
      'Offscreen comparison · preview hidden · both modes still draw to the same target';
  $('mode').onchange = show;
  $('offset').oninput = show;
  await show();
  const run = async (verifyOnly) => {
    const controls = [...document.querySelectorAll('input,select,button')];
    controls.forEach((el) => (el.disabled = true));
    status.textContent = 'Checking GPU output…';
    try {
      const result = await window.sliceStudy.run({ verifyOnly });
      window.lastSliceStudy = result;
      $('result').textContent = verifyOnly
        ? `Checked ${result.verification.cases.length} cuts, including oblique slices, Float32 boundary cases and empty frames. Download JSON for the comparisons.`
        : brief(result.measurement.runs);
      if (window.studyURL) URL.revokeObjectURL(window.studyURL);
      const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
      window.studyURL = URL.createObjectURL(blob);
      $('download').href = window.studyURL;
      $('download').hidden = false;
      status.textContent = 'Finished.';
    } catch (e) {
      status.textContent = 'Run failed: ' + e.message;
    } finally {
      controls.forEach((el) => (el.disabled = false));
      await show();
    }
  };
  $('check').onclick = () => run(true);
  $('measure').onclick = () => run(false);
}
function brief(runs) {
  return [
    'Fixture · cut · mode  |  pooled median / p95 ms',
    ...Array.from(new Set(runs.map((r) => [r.name, r.regime, r.mode].join(' · ')))).map((k) => {
      const a = runs
        .filter((r) => [r.name, r.regime, r.mode].join(' · ') === k)
        .flatMap((r) => r.wall)
        .sort((a, b) => a - b);
      return (
        k +
        '  |  ' +
        ((a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2).toFixed(2) +
        ' / ' +
        a[Math.ceil(0.95 * a.length) - 1].toFixed(2)
      );
    }),
  ].join('\n');
}
window.addEventListener('pagehide', (event) => {
  if (event.persisted) return;
  for (const p of products.values()) p.dispose();
  if (window.studyURL) URL.revokeObjectURL(window.studyURL);
  if (env) void env.close();
  else renderer?.dispose();
});
