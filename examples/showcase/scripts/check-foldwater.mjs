import assert from 'node:assert/strict';
import { makeRay, noseZ, mouthW, pass, appointments, radius } from '../src/foldwater/animal.js';
import { makeChannel, passage, lip, span, startZ, endZ } from '../src/foldwater/current.ts';
import { ParallelSectionPlan4 } from '@holotope/core';

const ray = makeRay(),
  N = ray.base.length / 4;
assert.equal(ray.tets.length / 4, 66464);
// Every triangular face of the skin is shared by exactly two tetrahedra.
const faces = new Map();
for (let i = 0; i < ray.tets.length; i += 4) {
  const row = [...ray.tets.subarray(i, i + 4)].sort((a, b) => a - b);
  assert.equal(new Set(row).size, 4);
  for (let j = 0; j < 4; j++) {
    const k = row.filter((_, d) => d !== j).reduce((n, x) => n * N + x, 0);
    faces.set(k, 1 + (faces.get(k) || 0));
  }
}
assert([...faces.values()].every((n) => n === 2));
console.log('Skin:', N, 'vertices;', faces.size, 'paired faces');

function components({ indices, refs }) {
  const n = refs.length / 3,
    edges = new Map(),
    used = new Set();
  const parent = Uint32Array.from({ length: n }, (_, i) => i);
  function root(i) {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  }
  for (let i = 0; i < indices.length; i++) {
    const a = indices[i],
      b = indices[i - (i % 3) + ((i + 1) % 3)],
      k = Math.min(a, b) * n + Math.max(a, b);
    used.add(a);
    parent[root(a)] = root(b);
    edges.set(k, 1 + (edges.get(k) || 0));
  }
  assert(
    [...edges.values()].every((v) => v === 2),
    'an open or nonmanifold edge',
  );
  return new Set([...used].map(root)).size;
}
const shadow = ray.surface('shadow', 0),
  fold = ray.surface('fold', 0);
assert.equal(components(shadow), 1);
assert.equal(components(fold), 1);
// A fold in the footprint could invalidate the projection envelopes.
const xyz = new Float64Array(shadow.refs.length);
for (let t = 0; t < 12; t += 0.1875) {
  shadow.update(t, xyz);
  for (let i = 0; i < shadow.indices.length; i += 3) {
    const a = shadow.indices[i],
      b = shadow.indices[i + 1],
      c = shadow.indices[i + 2];
    const x = xyz[3 * a],
      z = xyz[3 * a + 2];
    const det = (xyz[3 * b + 2] - z) * (xyz[3 * c] - x) - (xyz[3 * c + 2] - z) * (xyz[3 * b] - x);
    const side = shadow.uv[4 * a + 2] + shadow.uv[4 * b + 2] + shadow.uv[4 * c + 2];
    assert(det * side > 0);
  }
  const p = ray.pose(t);
  assert.deepEqual([...p.subarray(0, 4)], [0, 0, noseZ, mouthW]);
  for (let a = 0; a < p.length; a += 4) {
    assert(Math.abs(p[a]) < 4.7 && Math.abs(p[a + 1]) < 1.91);
    assert.equal(p[a + 2], ray.base[a + 2]);
    assert.equal(p[a + 3], ray.base[a + 3]);
  }
}
const p = ray.pose(1.6).slice(),
  q = ray.pose(1.6, true);
for (let i = 0; i < p.length; i += 4) {
  assert(Math.abs(p[i + 3] - q[i + 1]) < 1e-13 && Math.abs(p[i + 1] + q[i + 3]) < 1e-13);
}
console.log('Both envelopes closed; footprint preserved in 64 sampled poses');

// Compare cached edge interpolation to a fresh march of the posed mesh.
// Triangle keys preserve multiplicity and ignore winding only.
const key = (a, i) => [a[i], a[i + 1], a[i + 2]].map((x) => Math.round(x * 1e8)).join(',');
const fresh = new ParallelSectionPlan4(ray.tets, 0).prepare(p);
for (const [h, count] of [
  [-1.55, 0],
  [-0.65, 2],
  [0, 1],
  [0.46, 1],
  [1.55, 0],
]) {
  const cut = ray.surface('cut', h);
  assert.equal(components(cut), count);
  if (h === 0.46) continue; // exact vertex events may drop collapsed triangles
  const actual = cut.update(1.6, new Float64Array(cut.refs.length));
  const ref = fresh.slice([h])[0];
  const A = [],
    B = [];
  assert.equal(ref.triangles, cut.indices.length / 3);
  for (let i = 0; i < ref.triangles; i++) {
    A.push(
      [0, 1, 2]
        .map((k) => key(actual, 3 * cut.indices[3 * i + k]))
        .sort()
        .join('/'),
    );
    B.push(
      [0, 1, 2]
        .map((k) => key(ref.points, 12 * i + 4 * k))
        .sort()
        .join('/'),
    );
  }
  assert.deepEqual(A.sort(), B.sort());
}
console.log('Section connectivity and animated cuts agree with reference');
for (const w of appointments) {
  for (const sign of [-1, 1]) {
    const h = mouthW + w + sign * radius;
    assert(pass(h, w).hit);
    assert(!pass(h + 0.01 * sign, w).hit);
    const shot = pass(h - 0.04 * sign, w);
    assert(Math.abs(Math.hypot(shot.entry - noseZ, shot.d) - radius) < 1e-12);
  }
}
assert.equal(pass(-0.67, 0).hit, false);
assert(pass(0.46, 0).hit);
console.log('Feeding: first contact, miss and tangency on all five passes');
const sweep = makeChannel(ray);
const wMin = Math.min(...ray.base.filter((_, i) => i % 4 === 3));
const wMax = Math.max(...ray.base.filter((_, i) => i % 4 === 3));
// A complete translation along Z can pass exactly when the *entire*
// connected body lies above or below the W interval of the curtain.
for (let wi = -250; wi <= 250; wi += 4) {
  const w = wi / 100;
  for (const [from, to] of [
    [startZ, endZ],
    [endZ, startZ],
  ]) {
    const { value: z, contact } = sweep('z', from, to, w);
    assert.equal(!contact, wMin + w >= span || wMax + w <= -span);
    if (!contact) {
      assert.equal(z, to);
      continue;
    }
    const { vertices: [a, b], parameter: t, simplex } = contact;
    const owner = ray.tets.subarray(4*simplex, 4*simplex+4);
    assert(owner.includes(a) && owner.includes(b));
    const at = (i) => ray.base[4*a + i] * (1 - t) + ray.base[4*b + i] * t;
    assert(t >= 0 && t <= 1);
    assert(Math.abs(at(3) + w) <= span + 1e-9);
    assert(Math.abs(at(2) + z + Math.sign(to - from) * lip) < 1e-9);
  }
}
// Slider cannot jump through the wall while the body straddles it.
const traverse = passage(sweep);
traverse.forward();
traverse.tick(9);
assert(traverse.contact);
assert.equal(traverse.z, -noseZ - lip);
traverse.adjust(1.5);
traverse.forward();
traverse.tick(9);
assert(traverse.contact && traverse.z + noseZ > lip);
traverse.adjust(2.25);
traverse.forward();
traverse.tick(0.41);
traverse.adjust(-2.25);
assert(traverse.contact && traverse.w > 0);
traverse.adjust(2.25);
traverse.forward();
traverse.tick(9);
assert.equal(traverse.z, endZ);
traverse.adjust(-1.85);
traverse.reverse();
traverse.tick(9);
assert.equal(traverse.z, startZ);
console.log(
  'Curtain: 252 forward/return sweeps, nose and wing contacts, mid-crossing slider, clear and return',
);
