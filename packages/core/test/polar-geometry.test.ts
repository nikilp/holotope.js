import { expect, it } from 'vitest';
import { convexSectionProfile4, convexSectionVolume3 } from '@holotope/core';

it('measures a tetrahedron in an oblique chart without reading trailing storage', () => {
  const v = [
    [0, 0, 0, 0],
    [1, 0, 0, 0],
    [0, 1, 0, 0],
    [0, 0, 0.6, 0.8]
  ];
  const points = Float64Array.from([
    ...v.flatMap((_, i) => v.filter((_, j) => i !== j).flat()),
    NaN
  ]);
  expect(convexSectionVolume3({ points, triangles: 4 })).toBeCloseTo(1 / 6, 13);
  expect(() => convexSectionVolume3({ points, triangles: 5 })).toThrow();
});

it('integrates the non-symmetric unit 4-simplex by its cubic X sections', () => {
  const indices = Uint32Array.from([0, 1, 2, 3, 0, 1, 2, 4, 0, 1, 3, 4, 0, 2, 3, 4, 1, 2, 3, 4]);
  const positions = new Float64Array(20);
  for (let j = 0; j < 4; j++) positions[4 + 5 * j] = 1;
  const p = convexSectionProfile4(indices, positions, 0);
  expect(p.volumeAt(0.2)).toBeCloseTo(0.8 ** 3 / 6, 13);
  expect(p.volumeAt(0)).toBeCloseTo(1 / 6, 13);
  expect(p.volumeAt(-0.1)).toBe(0);
  expect(p.volumeAt(1)).toBeCloseTo(0, 13);
  expect(p.integral).toBeCloseTo(1 / 24, 13);
  expect(p.firstMoment).toBeCloseTo(1 / 120, 13);
  expect(p.secondMoment).toBeCloseTo(1 / 360, 13);
  expect(() => convexSectionProfile4(indices, positions, 4)).toThrow();
});
