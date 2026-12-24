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
