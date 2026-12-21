import { describe, expect, it } from 'vitest';
import { MatN, fVector, raggedCount, raggedItem, tetrahedralizeLattice } from '@holotope/core';
import { deformation, preset, study, type Family } from '../src/convex-duality/model.js';
import { dualFaceLattice4, polarVertices4 } from '@holotope/core';
import { measure } from '../src/convex-duality/measurements.js';

function close(a: Float64Array, b: Float64Array) {
  expect(a.length).toBe(b.length);
  expect(Math.max(...a.map((x, i) => Math.abs(x - b[i]!)))).toBeLessThan(1e-9);
}

// Analytic source volume, polar volume and coordinate variance in the
// chosen circumradius convention, all at uniform density.
const fixtures: [Family, number, number, number][] = [
  ['cube', 16, 2 / 3, 1 / 3],
  ['cross', 2 / 3, 16, 1 / 15],
  ['simplex', Math.sqrt(5) / 24, (625 * Math.sqrt(5)) / 24, 1 / 30],
  // A unit cube in R4 with eight height-1/2 pyramids. The cube,
  // two axial caps and six transverse caps contribute to ∫x² respectively.
  ['cell24', 2, 8, (1 / 12 + 2 * (11 / 240) + 6 / 144) / 2]
];
describe.each(fixtures)('%s and its polar', (name, volume, polarVolume, variance) => {
  const source = preset(name);
  const { lattice, dual, base } = source;
  const reference = study(source, MatN.identity(4), 0);
  it('integrates the analytic volume, normalized moments and product', () => {
    const stats = reference.primal.stats;
    expect(stats.volume).toBeCloseTo(volume, 10);
    expect(reference.polar.stats.volume).toBeCloseTo(polarVolume, 10);
    expect(reference.product).toBeCloseTo(volume * polarVolume, 10);
    close(
      stats.covariance.data,
      MatN.identity(4).data.map((x) => x * variance)
    );
    expect(stats.condition).toBeCloseTo(1, 10);
    expect(stats.logDet).toBeCloseTo(4 * Math.log(variance), 10);
    expect(stats.isotropic).toBeCloseTo(Math.sqrt(variance) / volume ** 0.25, 10);
  });
  it('reverses all incidence ranks, merging tetrahedra by their parent cell', () => {
    expect(fVector(dual)).toEqual(fVector(lattice).reverse());
    const twice = dualFaceLattice4(dual);
    for (let k = 1; k <= 3; k++) {
      const layer = lattice.layers[k]!.vertices;
      for (let i = 0; i < raggedCount(layer); i++) {
        expect(raggedItem(twice.layers[k]!.vertices, i).slice().sort()).toEqual(
          raggedItem(layer, i).slice().sort()
        );
      }
    }
    const tets = tetrahedralizeLattice(lattice, base);
    expect(tets.tetToCell.length).toBeGreaterThan(dual.vertexCount);
    expect(new Set(tets.tetToCell).size).toBe(dual.vertexCount);
    for (let v = 0; v < lattice.vertexCount; v++)
      for (let f = 0; f < dual.vertexCount; f++) {
        let dot = 0;
        for (let k = 0; k < 4; k++) dot += base[4 * v + k]! * reference.polar.positions[4 * f + k]!;
        const on = raggedItem(lattice.layers[3]!.vertices, f).includes(v);
        expect(raggedItem(dual.layers[3]!.vertices, v).includes(f)).toBe(on);
        if (on) expect(dot).toBeCloseTo(1, 10);
        else expect(dot).toBeLessThan(1 - 1e-6);
      }
  });
  it('recovers the centered source after inverse-transpose deformation and a second polar', () => {
    for (const [s, h] of [
      [0.5, -1.25],
      [2, 1.25],
      [1.7, 0.65]
    ] as const) {
      const transform = MatN.rotationInPlane(4, 1, 3, 0.4).multiply(deformation(s, h));
      const { primal, polar, product } = study(source, transform, 42);
      expect(primal.stats.volume).toBeCloseTo(volume * s, 9);
      expect(polar.stats.volume).toBeCloseTo(polarVolume / s, 9);
      expect(product).toBeCloseTo(reference.product, 9);
      expect(primal.stats.condition).toBeGreaterThan(1);
      expect(primal.stats.isotropic).toBeCloseTo(reference.primal.stats.isotropic, 10);
      expect(polar.stats.isotropic).toBeCloseTo(reference.polar.stats.isotropic, 10);
      const original = new Float64Array(polar.positions.length);
      transform.transpose().applyToPositions(polar.positions, original, dual.vertexCount);
      close(original, reference.polar.positions);
      close(polarVertices4(dual, polar.positions), primal.positions);
      const offset = new Float64Array([3, -5, 6, 7]);
      const moved = primal.positions.map((x, i) => x + offset[i % 4]!);
      close(polarVertices4(lattice, moved, offset), polar.positions);
      const translated = measure(tetrahedralizeLattice(lattice, moved), 43, 3.75);
      if (translated.status !== 'full') throw Error(translated.reason);
      expect(translated.revision).toBe(43);
      close(translated.covariance.data, primal.stats.covariance.data);
      expect(translated.isotropic).toBeCloseTo(primal.stats.isotropic, 10);
    }
  });
});
it('rejects flat, nonconvex, malformed and exterior-center input', () => {
  const { lattice, base } = preset('cube');
  expect(() => polarVertices4(lattice, base.slice(4))).toThrow(/vertices/);
  expect(() => polarVertices4(lattice, base, new Float64Array([9, 0, 0, 0]))).toThrow();
  expect(() => polarVertices4(lattice, base, base.slice(0, 4))).toThrow();
  expect(() =>
    polarVertices4(
      lattice,
      base.map((x, i) => (i % 4 === 0 ? 0 : x))
    )
  ).toThrow(/degenerate/);
  expect(() =>
    polarVertices4(
      lattice,
      base.map((x, i) => (i < 4 ? x * 0.01 : x))
    )
  ).toThrow(/nonplanar|support/);
  expect(() =>
    polarVertices4(
      lattice,
      base.map(() => NaN)
    )
  ).toThrow(/Non-finite/);
  const facets = lattice.layers[3]!.vertices;
  facets.data.set(raggedItem(facets, 0), facets.offsets[1]);
  expect(() => polarVertices4(lattice, base)).toThrow(/Duplicate/);
});
it('refuses to report L when volume or normalized covariance is unresolved', () => {
  const { lattice, base } = preset('simplex');
  const boundary = tetrahedralizeLattice(lattice, base);
  for (const scale of [0, 1e-8]) {
    const positions = boundary.positions.map((x, i) => (i % 4 === 0 ? x * scale : x));
    const result = measure({ ...boundary, positions }, 8);
    expect(result.status).toBe('indeterminate');
    expect(result).not.toHaveProperty('isotropic');
  }
});
