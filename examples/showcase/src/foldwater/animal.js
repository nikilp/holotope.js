// A single four-dimensional volume over a two-dimensional footprint.
// Over each interior point sits a whole disk in (y,w). Its boundary is a circle.
// The disk collapses at the rim. The union of the circular fibres is the skin.
import { MatN, ParallelSectionPlan4 } from '@holotope/core';
import { raySkin } from './skin.ts';
const { sin, cos, PI, abs, exp, sqrt } = Math;
const bell = (t) => exp(-t * t);
const clamp = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
export const noseZ = 2.18;
export const radius = 0.18; // range of the feeding receptor, in four-space
export const mouthW = 0.46;
export const appointments = [0, -0.62, 0.38, -0.95, 0.18];
export const halfPi = PI / 2;
export function makeRay(ns = 46, nb = 32, nc = 8) {
  if (nc % 4 !== 0 || nb % 2 !== 0) throw Error('Need the cardinal samples');
  const points = [],
    coords = [],
    strips = [],
    grid = [];
  // At a fixed station the entire disk carries the same deformation.
  function station(i, j) {
    const s = i / ns,
      b = i === 0 || i === ns ? 0 : sin(PI * (j / nb - 0.5)),
      f = abs(b);
    const z = noseZ - 6.52 * s;
    const width =
      (0.66 * bell((s - 0.152) / 0.225) +
        3.42 * bell((s - 0.318) / 0.119) +
        0.33 * bell((s - 0.405) / 0.13) +
        0.081 +
        0.19 * bell((s - 0.919) / 0.045)) *
      sqrt(Math.min(1, s * 14, (1 - s) * 35));
    const lateral = b * width,
      ax = abs(lateral);
    // Swept-back leading edge. The last portion is a narrow, undulating tail.
    const zz = z - 0.087 * lateral * lateral;
    const behind = ease((s - 0.43) * 2.1);
    const x = lateral - 1.42 * behind + 0.47 * behind * sin(s * 10.5);
    const lobe = 1 - exp(-((ax / 1.47) ** 2));
    const fold = mouthW - 1.39 * lobe + 0.11 * sin(s * 7) * ease(s * 6) + 0.065 * lateral;
    const bearing = ease(ax / 3.9),
      rim = sqrt(Math.max(0, 1 - b * b));
    const h = sqrt(Math.min(1, s * 14, (1 - s) * 35)) * rim;
    const ry =
      (0.046 +
        0.388 * bell((s - 0.206) / 0.235) * bell(ax / 0.79) +
        0.154 * bell((s - 0.3) / 0.156) +
        0.033 * bell((s - 0.91) / 0.05)) *
      h;
    const rw = (0.107 + 0.455 * bell((s - 0.22) / 0.315) + 0.2 * bell((s - 0.323) / 0.121)) * h;
    const y =
      0.16 * sin(s * 5) +
      0.32 * bearing ** 2 -
      0.14 * bell((ax - 0.92) / 0.49) * ease(s * 7) -
      0.08 * behind;
    const loop = [],
      start = points.length / 4;
    for (let k = 0; k < nc; k++) {
      const angle = (2 * PI * k) / nc;
      if (k === 0 || h > 0) {
        loop.push(points.length / 4);
        const a = h === 0 || k === nc / 4 || k === (3 * nc) / 4 ? 0 : cos(angle);
        const d = h === 0 || k === 0 || k === nc / 2 ? 0 : sin(angle);
        points.push(x, y + ry * a, zz, fold + rw * d);
        coords.push(s, b, a, d);
      } else loop.push(start);
    }
    const id = strips.length;
    strips.push({ loop, start, end: points.length / 4, s, b, ax, behind, zz, bearing });
    return id;
  }
  for (let i = 0; i <= ns; i++) {
    const row = [];
    for (let j = 0; j <= nb; j++) row.push(j && (i === 0 || i === ns) ? row[0] : station(i, j));
    grid.push(row);
  }
  const { tets, footprint } = raySkin(grid, strips.map((station) => station.loop));
  const base = Float64Array.from(points),
    material = Float64Array.from(coords);
  const current = base.slice(),
    turned = base.slice();
  // Rotation takes (x,y,z,w) to (x,w,z,-y) before dropping the last coordinate.
  const roll = MatN.rotationInPlane(4, 1, 3, -Math.PI / 2);
  const plan = new ParallelSectionPlan4(tets, 0).prepare(base);
  function pose(t, turn = false) {
    for (const { start, end, s, b, behind, zz, bearing } of strips) {
      const wave =
        0.7 * bearing * sin(1.43 * t - 6.1 * s + 2.6 * abs(b) + 0.51 * b) +
        0.135 * bearing * sin(2.35 * t - 9.5 * s + 0.5 * b) +
        0.125 * sin(1.66 * t - 8 * s) * ease(6 * s) +
        behind * 0.14 * sin(t * 2.1 + 11 * s);
      const bend = 0.49 * ease((-zz - 0.68) / 3.52) * sin(1.73 * t + 2.25 * zz);
      for (let i = 4 * start; i < 4 * end; i += 4) {
        current[i] = base[i] + bend;
        current[i + 1] = base[i + 1] + wave;
      }
    }
    if (turn) roll.applyToPositions(current, turned, current.length / 4);
    return turn ? turned : current;
  }
  function surface(mode, h) {
    const verts = [],
      uv = [],
      indices = [],
      lookup = new Map();
    const n = points.length / 4;
    function vertex(a, b = a, t = 0) {
      if (t === 0) b = a;
      else if (t === 1) {
        a = b;
        t = 0;
      }
      const key = Math.min(a, b) * n + Math.max(a, b);
      if (lookup.has(key)) return lookup.get(key);
      const i = verts.length / 3;
      verts.push(a, b, t);
      lookup.set(key, i);
      for (let j = 0; j < 4; j++) uv.push(coords[4 * a + j] * (1 - t) + coords[4 * b + j] * t);
      return i;
    }
    function tri(a, b, c) {
      if (a === b || b === c || a === c) return;
      const j = mode === 'fold' ? 3 : 2;
      const sign = uv[4 * a + j] + uv[4 * b + j] + uv[4 * c + j];
      const coord = (k, v) => {
        const i = 3 * k,
          t = verts[i + 2];
        return points[4 * verts[i] + v] * (1 - t) + points[4 * verts[i + 1] + v] * t;
      };
      const x = coord(a, 0),
        z = coord(a, 2);
      const d = (coord(b, 2) - z) * (coord(c, 0) - x) - (coord(c, 2) - z) * (coord(b, 0) - x);
      if (sign * d < 0) indices.push(a, c, b);
      else indices.push(a, b, c);
    }
    if (mode === 'cut') {
      // Local w values are invariant during the stroke. Intersection edge IDs
      // and weights can be reused exactly as x and y move. Global translation
      // along w is handled by subtracting the animal's position from h.
      const c = plan.slice([h])[0];
      const get = (i) => vertex(c.edgeVertices[2 * i], c.edgeVertices[2 * i + 1], c.edgeParameters[i]);
      for (let i = 0; i < c.triangles * 3; i += 3) tri(get(i), get(i + 1), get(i + 2));
    } else {
      // Cardinal samples give both envelopes of the projected solid.
      const k = mode === 'fold' ? nc / 4 : 0;
      for (const [a, b, c] of footprint)
        for (const i of [k, k + nc / 2]) tri(vertex(a[i]), vertex(b[i]), vertex(c[i]));
    }
    const v = Float64Array.from(verts);
    function update(t, out) {
      const p = pose(t, mode === 'fold');
      for (let i = 0; i < v.length; i += 3) {
        const a = 4 * v[i],
          b = 4 * v[i + 1],
          q = v[i + 2];
        for (let d = 0; d < 3; d++) out[i + d] = p[a + d] * (1 - q) + p[b + d] * q;
      }
      return out;
    }
    return { uv: new Float32Array(uv), indices: new Uint32Array(indices), refs: v, update };
  }
  return { base, tets, material, pose, surface };
}
// Test a continuous straight flight against a stationary 4D receptor over a
// finite segment. The ray swims in its own rest frame. No frame sampling.
export function pass(seedW, drift) {
  const dw = seedW - (mouthW + drift),
    d = Math.abs(dw);
  // Include tangencies despite roundoff in the hundredth-step controls.
  const hit = d <= radius + 8 * Number.EPSILON;
  return { d, hit, entry: hit ? noseZ + sqrt(Math.max(0, radius * radius - d * d)) : null };
}
