import { expect, it } from 'vitest';
import {
  CellComplex, HyperplaneSlice4, HyperplaneSliceN, sectionSimplexGroupN, sliceTetrahedraAmbient
} from '../src/index.js';

const normal = [1, 1, 1, 1];
const indices = Uint32Array.of(0, 1, 2, 3);
function both(p: number[], n: number[], epsilon = 1e-9) {
  const complex = new CellComplex(4, Float64Array.from(p), [
    { dim: 3, verticesPerCell: 4, kind: 'simplex', indices }
  ]);
  const raw = new Float64Array(24);
  const slice = new HyperplaneSlice4({ normal: n });
  const count = sliceTetrahedraAmbient(complex.positions, indices, slice, raw, epsilon);
  const generic = sectionSimplexGroupN({
    complex, group: complex.groups[0]!, slice: new HyperplaneSliceN({ normal: n }), epsilon
  });
  expect(generic.cellCount * 3).toBe(count);
  expect(generic.ambientPositions).toEqual(raw.slice(0, count * 4));
  return raw.slice(0, count * 4);
}

it('classifies a translated tetrahedron by its residual, not the magnitude of the cancelling terms', () => {
  const h = 2 ** 28;
  const slice = new HyperplaneSlice4({normal});
  // The normalized coefficients are exactly 1/2. The two h terms cancel.
  expect(slice.signedDistance(h, -1e-8, -h, 0)).toBe(-5e-9);
  for (const delta of [0, 1e-9, 2e-9, 2.0000000000000005e-9, 1e-8]) {
    const data = [h, -delta, -h, 0, h + 1, 0, -h, 0, h, 1, -h, 0, h, 0, -h, 1];
    expect(both(data, normal)).toHaveLength(delta > 2e-9 ? 12 : 0);
  }
});

it('keeps the exact side when the rounded residual would equal the snap threshold', () => {
  // Exact real distance is -1 - 2^-55. The sign comparison must precede
  // rounding the distance to -1 for interpolation.
  const data = [-2, -(2 ** -54), 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
  expect(both(data, normal, 1)).toHaveLength(12);
});

it('copies an on-plane vertex and avoids overflowing finite opposite endpoints and distances', () => {
  const axis = [0, 0, 0, 1];
  const cut = (a: number, b: number, lo: number, hi: number) => both([
    a, 0, 0, lo, b, 0, 0, hi, b, 1, 0, hi, b, 0, 1, hi
  ], axis);
  const end = cut(2 ** 55, 1, -1, 0);
  expect(end[0]).toBe(1);
  const wide = cut(-1e308, 1e308, -1e308, 1e308);
  expect(wide).toEqual(Float64Array.of(0,0,0,0, 0,0.5,0,0, 0,0,0.5,0));
});

it('preserves crossing fractions when the residuals overflow or underflow', () => {
  const h = 1e308;
  const wide = both([
    -h,-h,-h,-h, h,h,h,h, 1,1,-1,-1, 2,-1,-1,0
  ], normal);
  expect(wide).toEqual(Float64Array.of(0,0,0,0, 1,1,-1,-1, 2,-1,-1,0));

  // The first residual is -2^-1075, the others +2^-1074. Rounding the
  // magnitudes separately would put the crossing halfway along the edge.
  const m = Number.MIN_VALUE;
  const tiny = both([
    -m,0,0,0, 2*m,3,-3,0, 2*m,0,3,-3, 2*m,-3,0,3
  ], normal, 0);
  expect(tiny).toEqual(Float64Array.of(0,1,-1,0, 0,0,1,-1, 0,-1,0,1));
});

it('distinguishes a rounded parameter from a snapped endpoint under normal reversal', () => {
  const h = 2 ** 55;
  const p = [-h,0,0,-h, 1,0,0,1, 1,1,0,1, 1,0,1,1];
  const complex = new CellComplex(4, Float64Array.from(p), [
    { dim: 3, verticesPerCell: 4, kind: 'simplex', indices }
  ]);
  for (const sign of [1, -1]) {
    const n = [0, 0, 0, sign];
    expect(both(p, n)).toEqual(Float64Array.of(0,0,0,0, 0,1,0,0, 0,0,1,0));
    const { lineage } = sectionSimplexGroupN({
      complex, group: complex.groups[0]!, slice: new HyperplaneSliceN({ normal: n })
    });
    expect(lineage.weights.slice(0, 2)).toEqual(Float64Array.of(2 ** -55, 1));
  }
});

it('keeps a representable position even when one weight underflows to zero', () => {
  const h = 2 ** 1000, tiny = 2 ** -200;
  // w = 0 at a weight of about 2^-1200 on the first vertex, so x rounds to tiny.
  const p = [h,0,0,-h, 0,0,0,tiny, 0,1,0,tiny, 0,0,1,tiny];
  for (const sign of [1, -1]) {
    expect(both(p, [0, 0, 0, sign], 0)).toEqual(
      Float64Array.of(tiny,0,0,0, tiny,1,0,0, tiny,0,1,0)
    );
  }
});

it('refreshes distances when the same shared input buffer changes or a cut is scrubbed', () => {
  const p = Float64Array.of(0,0,0,-1, 1,0,0,1, 0,1,0,1, 0,0,1,1);
  const tets = Uint32Array.of(...indices, ...indices);
  const out = new Float64Array(48);
  const s = HyperplaneSlice4.axisAligned();
  const count = () => sliceTetrahedraAmbient(p, tets, s, out);
  expect(count()).toBe(6);
  p[3] = 2;
  expect(count()).toBe(0);
  s.offset = 1.5;
  expect(count()).toBe(6);
  s.setNormal([1,0,0,0]);
  expect(count()).toBe(0);
});

it('honours overridden signed distances and still snaps within the caller’s band', () => {
  const p = Float64Array.of(0,0,0,1, 1,0,0,2, 0,1,0,2, 0,0,1,2);
  const group = { dim: 3, verticesPerCell: 4, kind: 'simplex' as const, indices };
  const complex = new CellComplex(4, p, [group]);
  const four = HyperplaneSlice4.axisAligned();
  const general = HyperplaneSliceN.axisAligned(4, 3);
  const offset = 1 + 2 ** -32;
  four.signedDistance = (_x, _y, _z, w) => w - offset;
  general.signedDistance = point => point[3]! - offset;
  for (const epsilon of [0, 1e-9]) {
    const out = new Float64Array(24);
    const count = sliceTetrahedraAmbient(p, indices, four, out, epsilon);
    const cut = sectionSimplexGroupN({ complex, group, slice: general, epsilon });
    expect(count).toBe(epsilon === 0 ? 3 : 0);
    expect(cut.ambientPositions).toEqual(out.slice(0, count * 4));
  }
});

it('preserves the smaller weight even when the parameter is several ulps below one', () => {
  const h = 2 ** 53;
  const p = [-h,0,0,-h, 1,0,0,4, 1,1,0,4, 1,0,1,4];
  const complex = new CellComplex(4, Float64Array.from(p), [
    { dim: 3, verticesPerCell: 4, kind: 'simplex', indices }
  ]);
  // Exact x = -3h/(h+4). Direct a + t*(b-a) would instead produce -4.
  for (const sign of [1, -1]) {
    const n = [0, 0, 0, sign];
    const raw = both(p, n);
    expect(raw[0]).toBe(-3 * h / (h + 4));
    const { lineage } = sectionSimplexGroupN({
      complex, group: complex.groups[0]!, slice: new HyperplaneSliceN({ normal: n })
    });
    expect(lineage.weights[0]).toBe(4 / (h + 4));
    expect(lineage.weights[1]).toBe(h / (h + 4));
  }
});

it('keeps a constant finite coordinate near tangency, with either orientation', () => {
  const x = Number.MAX_VALUE;
  for (const sign of [1, -1]) {
    const cut = both([x,0,0,-1, x,0,0,2e-9, x,1,0,2e-9, x,0,1,2e-9], [0,0,0,sign]);
    expect(cut).toHaveLength(12);
    expect([cut[0], cut[4], cut[8]]).toEqual([x,x,x]);
  }
});
