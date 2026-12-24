import { MatN } from '@holotope/core';
import { describe, expect, it } from 'vitest';
import {
  convexStatistics4,
  massPropertiesFromConvexBoundary4,
  massPropertiesOfGlome4,
  massPropertiesOfHyperbox4
} from '../src/index.js';

/**
 * Expected values come from closed forms, never from the function under test.
 *
 * For a uniform body K in R⁴ with volume V and coordinate covariance Σ,
 *
 *   L⁸ = det Σ / V²,   and under x ↦ Tx + b:   Σ ↦ TΣTᵀ,  V ↦ |det T| V,  L ↦ L.
 *
 *   box of half-extents h        Σ = diag(hᵢ²/3)        V = 16 h₀h₁h₂h₃   L = 1/√12
 *   cross-polytope conv{±r eᵢ}   Σ = (r²/15) I          V = 2r⁴/3         L = 15^(-1/2) (3/2)^(1/4)
 *   simplex conv{0, e₁, …, e₄}   Σ = (I − 11ᵀ/5)/30     V = 1/24          L⁸ = 24²/(5⁵·6⁴)
 *   ball of radius r             Σ = (r²/6) I           V = π²r⁴/2        L = 2^(1/4)/√(6π)
 *
 * The simplex spectrum is 1/30 three times and 1/150 once, so its condition is 5.
 */

const BOX = 1 / Math.sqrt(12);
const CROSS = Math.pow(1.5, 0.25) / Math.sqrt(15);
const SIMPLEX = Math.pow(576 / (3125 * 1296), 1 / 8);
const BALL = Math.pow(2, 0.25) / Math.sqrt(6 * Math.PI);

function matrix(rows: readonly (readonly number[])[]): MatN {
  const m = new MatN(4);
  rows.forEach((row, i) => row.forEach((x, j) => m.set(i, j, x)));
  return m;
}

function moments(volume: number, density: number, covariance: MatN) {
  const mass = density * volume;
  return {
    volume,
    mass,
    covarianceAtCenter: new MatN(
      4,
      covariance.data.map((x) => x * mass)
    )
  };
}

function expectMatrix(actual: MatN, expected: MatN, digits = 12): void {
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) expect(actual.get(i, j)).toBeCloseTo(expected.get(i, j), digits);
}

function crossPolytope(radius: number) {
  const positions = new Float64Array(32);
  for (let axis = 0; axis < 4; axis++) {
    positions[8 * axis + axis] = radius;
    positions[8 * axis + 4 + axis] = -radius;
  }
  // One vertex per axis: sixteen sign choices, sixteen tetrahedral facets.
  const indices = new Uint32Array(64);
  for (let signs = 0; signs < 16; signs++)
    for (let axis = 0; axis < 4; axis++) indices[4 * signs + axis] = 2 * axis + ((signs >> axis) & 1);
  return { positions, indices };
}

function simplex(vertices: readonly (readonly number[])[]) {
  const indices: number[] = [];
  for (let omit = 0; omit < 5; omit++) for (let v = 0; v < 5; v++) if (v !== omit) indices.push(v);
  return { positions: new Float64Array(vertices.flat()), indices: new Uint32Array(indices) };
}

function mapped(
  boundary: { positions: Float64Array; indices: Uint32Array },
  map: MatN,
  shift: readonly number[]
) {
  const positions = new Float64Array(boundary.positions.length);
  for (let v = 0; v < positions.length; v += 4)
    for (let i = 0; i < 4; i++) {
      let x = shift[i]!;
      for (let j = 0; j < 4; j++) x += map.get(i, j) * boundary.positions[v + j]!;
      positions[v + i] = x;
    }
  return { positions, indices: boundary.indices };
}

describe('convexStatistics4', () => {
  it('reads condition, log determinant and L from a known rotated spectrum', () => {
    // Rational rotations in planes 01 and 23 keep the expected matrix exact to rounding.
    const q = matrix([
      [3 / 5, -4 / 5, 0, 0],
      [4 / 5, 3 / 5, 0, 0],
      [0, 0, 5 / 13, -12 / 13],
      [0, 0, 12 / 13, 5 / 13]
    ]);
    const spectrum = [1 / 4, 2, 3, 9];
    const diagonal = matrix(spectrum.map((x, i) => [0, 0, 0, 0].map((_, j) => (i === j ? x : 0))));
    const covariance = q.multiply(diagonal).multiply(q.transpose());
    const volume = 48;

    const stats = convexStatistics4(moments(volume, 7, covariance));

    expect(stats.volume).toBe(volume);
    expectMatrix(stats.covariance, covariance);
    expect(stats.condition).toBeCloseTo(36, 10);
    expect(stats.logDet).toBeCloseTo(Math.log(13.5), 12);
    expect(stats.isotropic).toBeCloseTo(Math.pow(13.5, 1 / 8) / Math.pow(volume, 1 / 4), 13);
  });

  it('gives every box the isotropic constant of the cube', () => {
    const half = [0.5, 1.25, 2, 3.5];
    const stats = convexStatistics4(massPropertiesOfHyperbox4(half, { density: 3 }));

    expect(stats.volume).toBeCloseTo(16 * 0.5 * 1.25 * 2 * 3.5, 12);
    half.forEach((h, i) => expect(stats.covariance.get(i, i)).toBeCloseTo((h * h) / 3, 13));
    expect(stats.condition).toBeCloseTo(49, 10);
    expect(stats.logDet).toBeCloseTo(
      half.reduce((sum, h) => sum + Math.log((h * h) / 3), 0),
      12
    );
    expect(stats.isotropic).toBeCloseTo(BOX, 14);
  });

  it('matches the ball from its analytic moments', () => {
    const radius = 1.7;
    const stats = convexStatistics4(massPropertiesOfGlome4(radius, { density: 3 }));

    expect(stats.volume).toBeCloseTo((Math.PI ** 2 * radius ** 4) / 2, 11);
    for (let i = 0; i < 4; i++) expect(stats.covariance.get(i, i)).toBeCloseTo(radius ** 2 / 6, 13);
    expect(stats.condition).toBeCloseTo(1, 12);
    expect(stats.isotropic).toBeCloseTo(BALL, 14);
  });

  it('leaves the supplied moments untouched and returns its own matrix', () => {
    const properties = massPropertiesOfHyperbox4([0.5, 1.25, 2, 3.5], { density: 3 });
    const before = Array.from(properties.covarianceAtCenter.data);
    const stats = convexStatistics4(properties);

    expect(Array.from(properties.covarianceAtCenter.data)).toEqual(before);
    expect(stats.covariance).not.toBe(properties.covarianceAtCenter);
    expect(stats.covariance.data).not.toBe(properties.covarianceAtCenter.data);
  });

  it('matches the integrated cross-polytope', () => {
    const radius = 1.5;
    const stats = convexStatistics4(massPropertiesFromConvexBoundary4(crossPolytope(radius)));

    expect(stats.volume).toBeCloseTo((2 * radius ** 4) / 3, 12);
    expectMatrix(
      stats.covariance,
      matrix([0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => (i === j ? radius ** 2 / 15 : 0))))
    );
    expect(stats.condition).toBeCloseTo(1, 10);
    expect(stats.logDet).toBeCloseTo(4 * Math.log(radius ** 2 / 15), 12);
    expect(stats.isotropic).toBeCloseTo(CROSS, 13);
  });

  it('matches the integrated simplex, whose covariance is not a multiple of the identity', () => {
    const standard = simplex([
      [0, 0, 0, 0],
      [1, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 0, 1, 0],
      [0, 0, 0, 1]
    ]);
    const stats = convexStatistics4(massPropertiesFromConvexBoundary4(standard));

    expect(stats.volume).toBeCloseTo(1 / 24, 14);
    expectMatrix(
      stats.covariance,
      matrix([0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => ((i === j ? 1 : 0) - 1 / 5) / 30))),
      14
    );
    expect(stats.condition).toBeCloseTo(5, 10);
    expect(stats.logDet).toBeCloseTo(-4 * Math.log(30) - Math.log(5), 11);
    expect(stats.isotropic).toBeCloseTo(SIMPLEX, 13);
  });

  it('keeps L under an orientation-reversing affine map and moves the rest by its determinant', () => {
    // Upper triangular with one negative pivot: det T = 2 · (−3) · 1/2 · 4 = −12.
    const map = matrix([
      [2, 1, 0, -1],
      [0, -3, 2, 0],
      [0, 0, 1 / 2, 5],
      [0, 0, 0, 4]
    ]);
    const radius = 1.5;
    const stats = convexStatistics4(
      massPropertiesFromConvexBoundary4(mapped(crossPolytope(radius), map, [3, -1, 4, 2]), {
        density: 5
      })
    );

    expect(stats.volume).toBeCloseTo((12 * 2 * radius ** 4) / 3, 10);
    const expected = map.multiply(map.transpose());
    expected.data.forEach((x, i) => (expected.data[i] = (x * radius ** 2) / 15));
    expectMatrix(stats.covariance, expected, 11);
    expect(stats.logDet).toBeCloseTo(4 * Math.log(radius ** 2 / 15) + 2 * Math.log(12), 10);
    expect(stats.isotropic).toBeCloseTo(CROSS, 12);
  });

  it('is unchanged by uniform density and tracks a change of length unit', () => {
    const body = crossPolytope(1);
    const unit = convexStatistics4(massPropertiesFromConvexBoundary4(body));
    const dense = convexStatistics4(massPropertiesFromConvexBoundary4(body, { density: 1e6 }));
    expect(dense.isotropic).toBeCloseTo(unit.isotropic, 14);
    expect(dense.logDet).toBeCloseTo(unit.logDet, 11);
    expectMatrix(dense.covariance, unit.covariance, 14);

    // At lengths of 1e-40 and 1e40 the determinant itself leaves binary64; its logarithm does not.
    for (const length of [1e-40, 1e40]) {
      const covariance = matrix(
        [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => (i === j ? length ** 2 / 15 : 0)))
      );
      const stats = convexStatistics4(moments((2 * length ** 4) / 3, 1, covariance));
      expect(stats.isotropic / CROSS).toBeCloseTo(1, 12);
      expect(stats.logDet).toBeCloseTo(8 * Math.log(length) - 4 * Math.log(15), 9);
      expect(stats.condition).toBeCloseTo(1, 12);
    }
  });

  it('refuses a body with no resolved fourth direction', () => {
    const diagonal = (last: number) =>
      matrix([
        [1, 0, 0, 0],
        [0, 1, 0, 0],
        [0, 0, 1, 0],
        [0, 0, 0, last]
      ]);
    expect(() => convexStatistics4(moments(1, 1, diagonal(0)))).toThrow(/rank/i);
    expect(() => convexStatistics4(moments(1, 1, diagonal(1e-14)))).toThrow(/rank/i);
    expect(() => convexStatistics4(moments(1, 1, diagonal(-1e-3)))).toThrow(/rank/i);
    // Thin is not flat: a ratio of 1e-8 is resolved and reported.
    expect(convexStatistics4(moments(1, 1, diagonal(1e-8))).condition).toBeCloseTo(1e8, 0);
  });

  it('judges symmetry against the covariance itself, not against unit length', () => {
    for (const length of [1e-10, 1, 1e10]) {
      const covariance = matrix(
        [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => (i === j ? length ** 2 / 15 : 0)))
      );
      covariance.set(0, 1, length ** 2 / 150);
      expect(() => convexStatistics4(moments((2 * length ** 4) / 3, 1, covariance))).toThrow(
        /symmetric/
      );
    }
  });

  it('refuses moments that do not describe a solid in R4', () => {
    const identity = MatN.identity(4);
    for (const volume of [0, -1, Number.NaN, Number.POSITIVE_INFINITY])
      expect(() => convexStatistics4({ volume, mass: 1, covarianceAtCenter: identity })).toThrow(
        /positive volume/
      );
    for (const mass of [0, -1, Number.NaN, Number.POSITIVE_INFINITY])
      expect(() => convexStatistics4({ volume: 1, mass, covarianceAtCenter: identity })).toThrow(
        /positive volume/
      );
    expect(() =>
      convexStatistics4({ volume: 1, mass: 1, covarianceAtCenter: MatN.identity(3) })
    ).toThrow(/4D covariance/);
    expect(() => convexStatistics4({ volume: 1, mass: 1, covarianceAtCenter: new MatN(4) })).toThrow(
      /covariance/
    );
  });
});

it('refuses underflowed moments before interpreting the isotropic constant', () => {
  const box = (h: number) => convexStatistics4(massPropertiesOfHyperbox4([h, h, h, h]));
  expect(box(1e-50).isotropic).toBeCloseTo(BOX, 12);
  expect(() => box(1e-54)).toThrow(/subnormal/i);
});
