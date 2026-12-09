import { AmbientLight, Color, DirectionalLight, PerspectiveCamera, RenderTarget, Scene } from 'three';
import { WebGPURenderer } from 'three/webgpu';
import { SlicedComplexGPU } from '@holotope/three/webgpu';
import { Rotor4, TransformN, VecN } from '@holotope/core';
import { IndirectSlicer } from './indirect.ts';
import { axis, combinedTets, fixture, oracle, seed, small, sweep, tilted } from './fixtures.mjs';

const requireIt = (ok, msg) => {
  if (!ok) throw Error(msg);
};
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const stats = (a) => {
  const s = [...a].sort((x, y) => x - y),
    n = s.length;
  return {
    median: (s[Math.floor((n - 1) / 2)] + s[Math.floor(n / 2)]) / 2,
    p95: s[Math.ceil(0.95 * n) - 1],
  };
};
function cameraFor(w, h) {
  const c = new PerspectiveCamera(45, w / h, 0.1, 30);
  c.position.set(0.25, 0.4, 5);
  c.lookAt(0, 0, 0);
  return c;
}
function stage() {
  const s = new Scene();
  s.background = new Color(0x101725);
  const sun = new DirectionalLight(0xffffff, 2);
  sun.position.set(2, 3, 4);
  s.add(new AmbientLight(0xffffff, 0.65), sun);
  return s;
}
const product = (mode, c, s) =>
  mode === 'fixed' ? new SlicedComplexGPU(c, s) : new IndirectSlicer(c, s);
function area(a) {
  const [p, q, r] = a,
    u = q.map((v, i) => v - p[i]),
    v = r.map((x, i) => x - p[i]);
  return (
    0.5 * Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
  );
}
function triangles(array, fixed = false, total = Infinity) {
  const m = new Map(),
    locals = new Map();
  for (let i = 0; i < array.length; i += 12) {
    // Fixed-slot zero padding has no presence bit. Test exact-vertex tets away from the display origin.
    if (fixed && array.subarray(i, i + 12).every((x) => x === 0)) continue;
    const id = array[i + 3];
    requireIt(
      Number.isSafeInteger(id) && id >= 0 && id < total && id === array[i + 7] && id === array[i + 11],
      'bad owner ' + id,
    );
    if (fixed) requireIt(id === Math.floor(i / 24), 'owner differs from fixed slot');
    const k = fixed ? (i / 12) % 2 : (locals.get(id) ?? 0);
    requireIt(k === 0 || k === 1, 'extra local triangle');
    locals.set(id, k + 1);
    const pts = [0, 4, 8].map((j) => Array.from(array.subarray(i + j, i + j + 3)));
    requireIt(
      pts.every((p) => p.every(Number.isFinite)),
      'nonfinite output',
    );
    m.set(id + ':' + k, pts);
  }
  return m;
}
function compare(a, b) {
  let missing = 0,
    extra = 0,
    maxPosition = 0,
    maxTriangleArea = 0,
    areaA = 0,
    areaB = 0;
  for (const [key, v] of a) {
    const other = b.get(key),
      av = area(v);
    areaA += av;
    if (!other) {
      missing++;
      continue;
    }
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 3; k++) maxPosition = Math.max(maxPosition, Math.abs(v[j][k] - other[j][k]));
    maxTriangleArea = Math.max(maxTriangleArea, Math.abs(av - area(other)));
  }
  for (const [k, v] of b) {
    if (!a.has(k)) extra++;
    areaB += area(v);
  }
  return {
    missing,
    extra,
    maxPosition,
    maxTriangleArea,
    areaA,
    areaB,
    trianglesA: a.size,
    trianglesB: b.size,
  };
}
const pass = (d) =>
  !d.extra &&
  !d.missing &&
  d.maxPosition <= 1e-5 &&
  d.maxTriangleArea <= 1e-5 &&
  Math.abs(d.areaA - d.areaB) <= 1e-5 * Math.max(1, d.areaA);
export async function environment(canvas) {
  if (!navigator.gpu) throw Error('WebGPU unavailable. Use localhost/HTTPS and a WebGPU browser.');
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) throw Error('No WebGPU adapter');
  const stamps = adapter.features.has('timestamp-query');
  const device = await adapter.requestDevice({ requiredFeatures: stamps ? ['timestamp-query'] : [] });
  const g = new WebGPURenderer({ canvas, device, antialias: false, trackTimestamp: false });
  try {
    await g.init();
    requireIt(g.backend.isWebGPUBackend, 'WebGPU backend unavailable');
  } catch (error) {
    await g.dispose().catch(() => {});
    device.destroy();
    throw error;
  }
  const w = 480,
    h = 320;
  g.setPixelRatio(1);
  g.setSize(w, h, false);
  const target = new RenderTarget(w, h, { samples: 0 });
  const camera = cameraFor(w, h);
  const info = adapter.info || {};
  const facts = {
    baselineRevision: 'fc6ad738eccdd068b4d995e024235e7984cec4c4',
    three: '0.187.0',
    seed,
    viewport: [w, h],
    pixelRatio: 1,
    antialias: false,
    opaque: true,
    browser: navigator.userAgent,
    adapter: Object.fromEntries(
      ['vendor', 'architecture', 'device', 'description', 'isFallbackAdapter'].map((k) => [
        k,
        info[k] ?? null,
      ]),
    ),
    timestampQuery: stamps,
  };
  const errors = [];
  device.addEventListener('uncapturederror', (e) => errors.push(e.error.message));
  return {
    g,
    target,
    device,
    camera,
    facts,
    errors,
    async close() {
      try {
        target.dispose();
        await g.dispose();
      } finally {
        device.destroy();
      }
    },
  };
}

// Instrument in the harness only. Never derive drawRange from the counter.
function watch(g) {
  const counts = { maps: 0, reads: 0, indirect: 0, direct: 0, dispatches: 0 },
    restore = [];
  for (const [obj, k, c] of [
    [GPUBuffer.prototype, 'mapAsync', 'maps'],
    [g, 'getArrayBufferAsync', 'reads'],
    [GPURenderPassEncoder.prototype, 'drawIndirect', 'indirect'],
    [GPURenderPassEncoder.prototype, 'draw', 'direct'],
    [GPUComputePassEncoder.prototype, 'dispatchWorkgroups', 'dispatches'],
  ]) {
    const own = Object.hasOwn(obj, k),
      old = obj[k];
    obj[k] = function (...args) {
      counts[c]++;
      return old.apply(this, args);
    };
    restore.push(() => {
      if (own) obj[k] = old;
      else delete obj[k];
    });
  }
  return { counts, stop: () => restore.reverse().forEach((f) => f()) };
}
export async function verify(env) {
  const { g, target, device, camera } = env;
  g.setRenderTarget(target);
  const obs = watch(g),
    cases = [],
    disposals = [],
    imageChecks = [],
    scene = stage();
  const fixtures = [
    [
      'local',
      small(
        [
          [-1, 1, 1, 1],
          [-1, -1, 1, 1],
          [-1, -1, -1, 1],
        ],
        0.125,
      ),
      axis(0),
      [0, 2, 0, -2, 0.2, 0, 2, 0],
    ],
    [
      'capacity scrub',
      small(
        [
          [-1, -1, 1, 1],
          [1, -1, 1, -1],
        ],
        0.125,
      ),
      axis(0),
      [0, 2, 0, -2, 0],
    ],
    [
      'exact vertex/facet',
      small(
        [
          [-1, -1, -1, 0],
          [-1, 0, 0, 0],
          [0, 0, 0, 1],
          [0, 1, 1, 1],
          [0, 0, 0, 0],
        ],
        0.125,
      ),
      axis(0),
      [0, 2, 0],
    ],
    ['Float32 boundary', small([[1 - 0.99e-6, 1.1, 1.1, 1.1]], 0.125), axis(1), [1]],
    ['epsilon policy', small([[-0.5e-6, 0.2, 0.2, 0.2]], 0.125), axis(0), [0]],
    ['120-cell', fixture('120-cell'), axis(0), [0.123, 1.37, 2, 0.123]],
    ['random-8192', fixture('8192'), axis(0), [0.037, 0.9, 2, 0.037]],
    ['random-32768', fixture('32768'), axis(0), [0.037, 0.9, 2]],
    [
      'oblique + transform',
      small(
        [
          [-1, 1, 1, 1],
          [-1, -1, 1, 1],
          [-1, -1, -1, 1],
        ],
        0.125,
      ),
      tilted(),
      [0.013, 0.27, -0.24],
      new TransformN(
        4,
        Rotor4.fromPlanes([{ i: 0, j: 3, angle: 0.23 }]),
        new VecN([0.01, 0.05, 0, 0.1]),
      ),
    ],
  ];
  try {
    for (const [name, c, s, offsets, transform] of fixtures) {
      const f = product('fixed', c, s),
        k = product('indirect', c, s),
        t = combinedTets(c);
      try {
        for (const offset of offsets) {
          s.offset = offset;
          const before = { ...obs.counts };
          for (const p of [f, k]) {
            scene.add(p.object);
            p.update(transform, g);
            g.render(scene, camera);
            scene.remove(p.object);
          }
          await device.queue.onSubmittedWorkDone();
          requireIt(
            obs.counts.maps === before.maps && obs.counts.reads === before.reads,
            'readback on ordinary path',
          );
          requireIt(
            obs.counts.indirect - before.indirect === 1 &&
              obs.counts.direct - before.direct === 1 &&
              obs.counts.dispatches - before.dispatches === 4,
            'unexpected GPU command counts ' + JSON.stringify(obs.counts),
          );
          const args = Array.from(
            new Uint32Array(await g.getArrayBufferAsync(k.verificationBuffers.args)),
          );
          requireIt(
            equal(args.slice(1), [1, 0, 0]) && args[0] <= 6 * k.tetCount && args[0] % 3 === 0,
            'invalid draw arguments ' + args,
          );
          const compact = args[0]
            ? new Float32Array(
                await g.getArrayBufferAsync(k.verificationBuffers.vertices, null, 0, args[0] * 16),
              )
            : new Float32Array();
          const km = triangles(compact, false, k.tetCount),
            fm = triangles(await f.readSection(g), true, f.tetCount);
          const cpu = triangles(oracle(c, t, s, 1e-6, transform)),
            cpuDefault = triangles(oracle(c, t, s, 1e-9, transform));
          const kc = compare(cpu, km),
            fc = compare(cpu, fm),
            fk = compare(fm, km);
          const record = {
            name,
            offset,
            args,
            compactVsCPU: kc,
            fixedVsCPU: fc,
            compactVsFixed: fk,
            defaultCPU: cpuDefault.size,
          };
          cases.push(record);
          if (name === 'Float32 boundary') {
            requireIt(
              cpu.size === 0 && cpuDefault.size === 1 && km.size === 1 && pass(fk),
              'rounding fixture does not expose expected 0 vs 1',
            );
          } else {
            requireIt(pass(kc), 'compact/CPU: ' + JSON.stringify(record));
            requireIt(pass(fc) && pass(fk), 'fixed/CPU: ' + JSON.stringify(record));
          }
          if (name === 'capacity scrub')
            requireIt(args[0] === (offset === 0 ? 6 * k.tetCount : 0), 'full to empty reset');
          if (name === 'epsilon policy')
            requireIt(
              cpuDefault.size === 1 && cpu.size === 0 && km.size === 0,
              'default epsilon fixture',
            );
          if (name === 'local' && offset === 0) requireIt(args[0] === 12, '1/2/1 triangle fixture');
          if (name === 'exact vertex/facet' && offset === 0)
            requireIt(
              args[0] === 6 && area(km.get('0:0')) === 0 && area(km.get('1:0')) > 0,
              'exact vertex/facet oracle',
            );
        }
        // Inspect Three r187 resource ownership only in the test. Actual destroy() is observed.
        const disposeEvents = [];
        for (const [j, resource] of [...k.passes, k.geometry, k.object.material].entries())
          resource.addEventListener('dispose', () => disposeEvents.push(j));
        const handles = k.owned.map((a) => g.backend.get(a).buffer);
        requireIt(handles.every(Boolean), 'missing allocated GPU buffer');
        const destroyed = new Set(),
          old = GPUBuffer.prototype.destroy;
        GPUBuffer.prototype.destroy = function () {
          if (handles.includes(this)) destroyed.add(this);
          return old.call(this);
        };
        try {
          k.dispose();
          k.dispose();
        } finally {
          GPUBuffer.prototype.destroy = old;
        }
        requireIt(destroyed.size === 5, 'storage disposal ' + destroyed.size);
        let rejected = false;
        try {
          k.update(undefined, g);
        } catch {
          rejected = true;
        }
        requireIt(rejected, 'disposed update accepted');
        requireIt(
          equal(disposeEvents.slice().sort(), [0, 1, 2, 3, 4]),
          'missing or repeated dispose event',
        );
        disposals.push({
          fixture: name,
          destroyed: destroyed.size,
          computeMeshMaterialEvents: disposeEvents.length,
          updateRejected: rejected,
        });
      } finally {
        f.dispose();
        k.dispose();
      }
    }

    // Pixel evidence for the actual indirect draw, beyond inspecting its args. The
    // opaque meshes share a material and camera. Compare coverage rather than
    // coincident fragments' colour (ordering is unspecified).
    const imageSource = fixture('120-cell'),
      imageSlice = axis(0.123);
    for (const mode of ['fixed', 'indirect']) {
      const p = product(mode, imageSource, imageSlice);
      scene.add(p.object);
      try {
        for (const offset of [0.123, 2, 0.123]) {
          imageSlice.offset = offset;
          p.update(undefined, g);
          g.render(scene, camera);
          const pixels = await g.readRenderTargetPixelsAsync(target, 0, 0, 480, 320);
          // Width is a 64-pixel multiple only on some targets: Three may return
          // padded rows. Always index using the actual pitch.
          const pitch = Math.ceil((480 * 4) / 256) * 256;
          const row = pixels.length === 480 * 320 * 4 ? 480 * 4 : pitch;
          const mask = new Uint8Array(480 * 320);
          let occupied = 0;
          for (let y = 0; y < 320; y++)
            for (let x = 0; x < 480; x++) {
              const i = row * y + 4 * x;
              if (
                pixels[i] !== pixels[0] ||
                pixels[i + 1] !== pixels[1] ||
                pixels[i + 2] !== pixels[2]
              ) {
                mask[y * 480 + x] = 1;
                occupied++;
              }
            }
          requireIt(
            offset === 2 ? occupied === 0 : occupied > 200,
            'unexpected rendered coverage ' + occupied,
          );
          imageChecks.push({ mode, offset, occupied, mask });
        }
      } finally {
        scene.remove(p.object);
        p.dispose();
      }
    }
    for (let i = 0; i < 3; i++)
      requireIt(
        imageChecks[i].mask.every((x, j) => x === imageChecks[i + 3].mask[j]),
        'coverage mismatch',
      );
    imageChecks.forEach((x) => delete x.mask);
    return {
      facts: env.facts,
      cases,
      disposals,
      imageChecks,
      ordinaryReadbacks: 0,
      instrumentation: { ...obs.counts },
    };
  } finally {
    obs.stop();
  }
}

export async function bench(env, opts = {}, notify = () => {}) {
  const { g, camera, device, target } = env;
  const frames = opts.frames ?? 32,
    blocks = opts.blocks ?? 4,
    warm = opts.warm ?? 8,
    profile = opts.profile ?? 8;
  const names = opts.names ?? ['120-cell', '8192', '32768'];
  const scene = stage(),
    runs = [];
  g.setRenderTarget(target);
  g.backend.trackTimestamp = false;
  for (const name of names) {
    const c = fixture(name),
      t = combinedTets(c),
      s = axis(0),
      objects = { fixed: product('fixed', c, s), indirect: product('indirect', c, s) };
    try {
      for (const regime of ['empty', 'sparse', 'dense']) {
        const offsets = sweep(name, regime, frames);
        // Untimed attribution: same source oracle, later checked against actual GPU args.
        const emitted = offsets.map((offset) => {
          s.offset = offset;
          return oracle(c, t, s, 1e-6).length / 4;
        });
        for (let j = 0; j < frames; j++) {
          s.offset = offsets[j];
          objects.indirect.update(undefined, g);
          const args = new Uint32Array(
            await g.getArrayBufferAsync(objects.indirect.verificationBuffers.args),
          );
          requireIt(
            args[0] === emitted[j] && args[1] === 1 && args[2] === 0 && args[3] === 0,
            'sweep draw count ' + name + ' ' + regime + ' ' + j,
          );
        }
        for (let b = 0; b < blocks; b++)
          for (const mode of b % 2 ? ['indirect', 'fixed'] : ['fixed', 'indirect']) {
            notify(name + ' · ' + regime + ' · ' + mode + ' · ' + (b + 1) + '/' + blocks);
            const p = objects[mode];
            scene.add(p.object);
            const frame = async (i) => {
              s.offset = offsets[i % frames];
              p.update(undefined, g);
              g.render(scene, camera);
              await device.queue.onSubmittedWorkDone();
            };
            for (let i = 0; i < warm; i++) await frame(i);
            const wall = [];
            const guard = watch(g);
            try {
              for (let i = 0; i < frames; i++) {
                const start = performance.now();
                await frame(i);
                wall.push(performance.now() - start);
              }
            } finally {
              guard.stop();
            }
            requireIt(
              !guard.counts.maps &&
                !guard.counts.reads &&
                guard.counts[mode === 'fixed' ? 'direct' : 'indirect'] === frames,
              'timed path incorrect',
            );
            const compute = [],
              render = [];
            if (env.facts.timestampQuery && profile) {
              g.backend.trackTimestamp = true;
              try {
                for (let i = 0; i < profile; i++) {
                  await frame(Math.floor((i * frames) / profile));
                  compute.push(await g.resolveTimestampsAsync('compute'));
                  render.push(await g.resolveTimestampsAsync('render'));
                }
              } finally {
                g.backend.trackTimestamp = false;
              }
              requireIt(
                [...compute, ...render].every((x) => Number.isFinite(x) && x >= 0),
                'timestamp not available',
              );
            }
            runs.push({
              name,
              regime,
              mode,
              block: b,
              tets: p.tetCount,
              offsets,
              emitted,
              submitted: mode === 'fixed' ? p.tetCount * 6 : 'emitted',
              wall,
              wallStats: stats(wall),
              compute,
              render,
              guard: guard.counts,
            });
            scene.remove(p.object);
          }
      }
    } finally {
      for (const p of Object.values(objects)) {
        scene.remove(p.object);
        p.dispose();
      }
    }
  }
  return {
    facts: env.facts,
    method: {
      frames,
      blocks,
      warm,
      profile,
      unit: 'ms',
      wall: 'unpaced queue-complete frame, offscreen target, 1 frame in flight',
      gpu: 'separate instrumented frames',
    },
    runs,
  };
}
export { cameraFor, stage, product };
