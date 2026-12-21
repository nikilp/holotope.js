import { expect, it } from 'vitest';
import {
  MatN,
  convexSectionProfile4,
  inertiaEllipsoidN,
  convexSectionVolume3,
  fVector,
  intersectSlabs4,
  polarMomentSpectrumN,
  polarVertices4,
  raggedItem,
  tetrahedralizeLattice
} from '@holotope/core';

const box = [0, 1, 2, 3].map((i) => ({ normal: [0, 1, 2, 3].map((j) => +(i === j)), bound: 1 }));
it('distinguishes repeated facets, tangent squares and inactive constraints', () => {
  const p = intersectSlabs4([
    ...box,
    { normal: [-2, 0, 0, 0], bound: 2 },
    { normal: [1, 1, 0, 0], bound: 2 },
    { normal: [0, 1, 1, 1], bound: 5 }
  ]);
  expect(fVector(p.body.lattice)).toEqual([16, 32, 24, 8]);
  expect(fVector(p.polar.lattice)).toEqual([8, 24, 32, 16]);
  expect(p.facetSources[0]).toEqual([1, -5]);
  expect(p.vertexSources.filter((s) => s.includes(6))).toHaveLength(4);
  expect(p.facetSources.flat().map(Math.abs)).not.toContain(6);
  expect(p.vertexSources.flat().map(Math.abs)).not.toContain(7);
});
it('retains exact incidence with signed oblique cuts and unequal scales', () => {
  const { body, polar } = intersectSlabs4([...box, { normal: [512, -512, 2, 22], bound: 511 }]);
  expect(fVector(polar.lattice)).toEqual(fVector(body.lattice).reverse());
  const actual = polarVertices4(body.lattice, body.positions);
  actual.forEach((x, i) => expect(x).toBeCloseTo(polar.positions[i]!, 8));
  for (let f = 0; f < polar.lattice.vertexCount; f++)
    for (const v of raggedItem(body.lattice.layers[3]!.vertices, f))
      expect(raggedItem(polar.lattice.layers[3]!.vertices, v)).toContain(f);
  for (const side of [body, polar])
    expect(tetrahedralizeLattice(side.lattice, side.positions).indices.length).toBeGreaterThan(0);
});
it('refuses unbounded or nonexact slab input', () => {
  expect(() => intersectSlabs4([...box.slice(0, 3), box[0]!])).toThrow(/unbounded/);
  for (const x of [0, 1.5, 513, NaN])
    expect(() => intersectSlabs4([...box, { normal: [x, 0, 0, 0], bound: 1 }])).toThrow();
});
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
it('finds off-axis extrema for noncommuting moment matrices', () => {
  const a = new MatN(2, [2, 1, 1, 1]),
    b = new MatN(2, [1, 0, 0, 2]);
  const result = polarMomentSpectrumN(a, b);
  expect(result.reference).toBeCloseTo(4 / 9, 14);
  for (const i of [0, 1]) {
    const x = result.directions.get(0, i),
      y = result.directions.get(1, i);
    const independent = (((x * x + 2 * y * y) / (x * x - 2 * x * y + 2 * y * y)) * 9) / 4;
    expect(independent).toBeCloseTo(((2 + (i ? 1 : -1) * Math.SQRT2) * 9) / 4, 11);
    expect(result.ratios[i]).toBeCloseTo(independent, 11);
    expect(result.ratioAlong([x, y])).toBeCloseTo(independent, 11);
  }
  expect(() => result.ratioAlong([0, 0])).toThrow();
  expect(() => polarMomentSpectrumN(a, new MatN(2, [1, 0, 0, -1]))).toThrow();
});

it('uses the quadratic form for support and its inverse for polar support', () => {
  const e = inertiaEllipsoidN(new MatN(2, [5, 2, 2, 1]));
  expect(e.volume).toBeCloseTo(Math.PI, 12);
  expect(e.support([2, -1])).toBeCloseTo(Math.sqrt(13), 12);
  expect(e.polarSupport([2, -1])).toBeCloseTo(Math.sqrt(17), 12);
  expect(inertiaEllipsoidN(MatN.identity(3)).volume).toBeCloseTo((4 * Math.PI) / 3, 12);
  expect(() => e.support([1])).toThrow();
  expect(() => e.polarSupport([NaN, 0])).toThrow();
  expect(() => inertiaEllipsoidN(new MatN(2, [1, 1, 1, 1]))).toThrow();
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
