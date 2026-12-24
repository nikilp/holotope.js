import { it, expect } from 'vitest';
import { MatN, liftCoordinateBlockN, polarChart3, polarMomentSpectrumN } from '@holotope/core';

const box = Float64Array.from(
  Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].map((j) => (i & (1 << j) ? 1 : -1))).flat()
);
const cross = Float64Array.from(
  Array.from({ length: 8 }, (_, i) =>
    [0, 1, 2, 3].map((j) => (j === i >> 1 ? (i & 1 ? 1 : -1) : 0))
  ).flat()
);
const cube = liftCoordinateBlockN(box, 4, 3, 3, 'infinity');
const polar = liftCoordinateBlockN(cross, 4, 3, 3, 'one');

it('lifts a 4-cube and its polar and distinguishes coincident, grazing and empty cuts', () => {
  expect(cube.length).toBe(64 * 6);
  expect(polar.length).toBe(12 * 6);
  const a = polarChart3(cube, polar, MatN.identity(6));
  const b = polarChart3(polar, cube, MatN.identity(6));
  expect(a.section([1, 1, 1]).volume).toBeCloseTo(8, 11);
  expect(b.section([0.3, 0.2, 0]).volume).toBeCloseTo(1 / 6, 11);
  expect(b.section([1, 0, 0]).rank).toBe(0);
  expect(a.section([1.01, 0, 0]).rank).toBe(-1);
  expect(() => a.section([0])).toThrow();
  expect(() => polarChart3(cube, polar, new MatN(6))).toThrow();
  expect(() => liftCoordinateBlockN(box, 4, 4, 3, 'one')).toThrow();
});
it('recovers the oblique cube image and drops to a square at the supporting plane', () => {
  const chart = polarChart3(cube, polar, MatN.rotationInPlane(6, 0, 3, Math.PI / 4));
  expect(chart.shadow.volume).toBeCloseTo(8 * Math.SQRT2, 10);
  expect(chart.section([0.5, 0, 0]).volume).toBeCloseTo(8 * (Math.SQRT2 - 0.5), 10);
  expect(chart.section([Math.SQRT2, 0, 0]).rank).toBe(2);
  const sample = [1, 2, 3, 4, 5, 6];
  chart.source(chart.coordinates(sample)).forEach((x, i) => expect(x).toBeCloseTo(sample[i]!, 12));
  const second = polarChart3(
    cube,
    polar,
    MatN.rotationInPlane(6, 1, 4, Math.PI / 4).multiply(MatN.rotationInPlane(6, 0, 3, Math.PI / 4))
  );
  expect(second.section([Math.SQRT2, Math.SQRT2, 0]).rank).toBe(1);
});
it('aligns only within the minimizing subspace, preserving orientation under a tie', () => {
  const spectrum = polarMomentSpectrumN(MatN.identity(3), new MatN(3, [1, 0, 0, 0, 1, 0, 0, 0, 2]));
  const d = spectrum.alignedDirection('min', [-3, 4, 2]);
  expect(d[0]).toBeCloseTo(-0.6, 12);
  expect(d[1]).toBeCloseTo(0.8, 12);
  expect(d[2]).toBe(0);
  expect(spectrum.ratioAlong(d)).toBeCloseTo(spectrum.ratios[0]!, 11);
  expect(() => spectrum.alignedDirection('max', [0, 0, 0])).toThrow();
});

// A non-final axis and unequal widths distinguish the two norms, axis order,
// factor of two and reciprocal scaling. No slabs, hull or cubature in the oracle.
it('lifts a rectangular box along Y and its polar by reciprocal widths', () => {
  const widths = [1, 2, 3, 5];
  const K = liftCoordinateBlockN(
    box.map((x, i) => x * widths[i % 4]!),
    4,
    1,
    3,
    'infinity'
  );
  const dual = liftCoordinateBlockN(
    cross.map((x, i) => x / widths[i % 4]!),
    4,
    1,
    3,
    'one'
  );
  const lifted = [1, 3, 5, 2, 2, 2];
  expect(K.length).toBe(64 * 6);
  expect(dual.length).toBe(12 * 6);
  K.forEach((x, i) => expect(Math.abs(x)).toBe(lifted[i % 6]));
  for (let i = 0; i < 12; i++) {
    const row = dual.subarray(i * 6, 6 * i + 6);
    expect(row.reduce((sum, x, j) => sum + Math.abs(x) * lifted[j]!, 0)).toBeCloseTo(1, 13);
    expect(row.filter(Boolean)).toHaveLength(1);
  }
  const identity = MatN.identity(6);
  const chart = polarChart3(dual, K, identity);
  // The fixed triple uses 60% of the weighted one-norm budget.
  const section = chart.section([0.1, -0.2, 0]);
  expect(section.volume).toBeCloseTo((8 * 0.4 ** 3) / (6 * 15), 12);
  expect(chart.section([0.3, 0.3, 0]).rank).toBe(-1);
  expect(polarChart3(K, dual, identity).section([2, -2, 2]).volume).toBeCloseTo(8 * 15, 10);
});

it('matches the volume of an oblique shadow to the sum of projected box minors', () => {
  const r = MatN.rotationInPlane(6, 0, 3, 0.37)
    .multiply(MatN.rotationInPlane(6, 1, 4, -0.24))
    .multiply(MatN.rotationInPlane(6, 2, 5, 0.52))
    .multiply(MatN.rotationInPlane(6, 1, 3, 0.7))
    .multiply(MatN.rotationInPlane(6, 2, 4, -0.41));
  // The projection is the Minkowski sum of six segments. Every triple
  // contributes the volume of its parallelepiped exactly once.
  const minor = (a: number, b: number) => r.get(1, a) * r.get(2, b) - r.get(2, a) * r.get(1, b);
  let expected = 0;
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < i; j++)
      for (let k = 0; k < j; k++)
        expected +=
          8 *
          Math.abs(r.get(0, i) * minor(j, k) - r.get(0, j) * minor(i, k) + r.get(0, k) * minor(i, j));
  const chart = polarChart3(cube, polar, r);
  expect(chart.shadow.volume).toBeCloseTo(expected, 10);
  expect(chart.section([0, 0, 0]).volume).toBeLessThan(expected - 1);
});

it('keeps the first maximizing source generator when the view or input storage changes', () => {
  const source = polar.slice();
  const chart = polarChart3(cube, source, MatN.rotationInPlane(6, 0, 3, 0.41));
  const point = [1.25, -1.25, 0, 0.4, 0, 0];
  const expected = polarChart3(cube, source, MatN.identity(6)).gaugeAt(point);
  source.fill(0);
  expect(chart.gaugeAt(point)).toEqual(expected);
  expect(expected.value).toBe(1.25);
  // Compute all source scores, independent of the chart and axis ordering.
  const dots = Array.from({ length: polar.length / 6 }, (_, i) =>
    point.reduce((sum, x, j) => sum + x * polar[6 * i + j]!, 0)
  );
  expect(dots.filter((x) => x === 1.25)).toHaveLength(2);
  expect(expected.polarIndex).toBe(dots.indexOf(1.25));
  expect(chart.gaugeAt(new Float64Array(6))).toEqual({ value: 0, polarIndex: 0 });
  expect(polarChart3(polar, cube, MatN.identity(6)).gaugeAt(point).value).toBeCloseTo(2.9, 13);
  expect(() => chart.gaugeAt([0, 0, 0])).toThrow();
  expect(() => chart.gaugeAt([0, 0, NaN, 0, 0, 0])).toThrow();
});
