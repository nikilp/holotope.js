import { expect, it } from 'vitest';
import { experiment, preset, support, type Measured } from '../src/measure-4d/model.js';

it('recovers the cube plateau and the linear-radius cross-polytope at every height', () => {
  const { primal, polar, bySlices } = experiment(preset('cube'), 1, 0, 0);
  for (const w of [-1.25, -0.75, -0.25, 0, 0.125, 0.5, 0.875, 1.25]) {
    expect(primal.section(w).volume).toBeCloseTo(Math.abs(w) < 1 ? 8 : 0, 10);
    expect(polar.section(w).volume).toBeCloseTo((4 / 3) * Math.max(0, 1 - Math.abs(w)) ** 3, 10);
  }
  for (const { w, volume } of polar.curve)
    expect(volume).toBeCloseTo((4 / 3) * Math.max(0, 1 - Math.abs(w)) ** 3, 10);
  expect(primal.section(primal.minimum).volume).toBeCloseTo(8, 8);
  expect(bySlices).toBeCloseTo(32 / 3, 10);
});

it('keeps linked facets on their polar support plane through stretches, shears and turns', () => {
  let count = 0,
    worstVolume = 0,
    worstSupport = 0,
    worstProduct = 0,
    triangles = 0;
  function check(side: Measured, opposite: Measured) {
    count++;
    worstVolume = Math.max(worstVolume, side.error);
    for (let j = 0; j < 13; j++) {
      const h = side.minimum + ((j + 0.43) / 13) * (side.maximum - side.minimum);
      const { cut } = side.section(h);
      expect(cut.triangles).toBeGreaterThan(0);
      triangles += cut.triangles;
      const edges = new Map<string, number>();
      for (let i = 0; i < cut.triangles; i++) {
        const id = side.tetToCell[cut.owners[i]!]!;
        worstSupport = Math.max(worstSupport, support(cut, i, id, opposite.world));
        const keys = [0, 1, 2].map((k) => {
          const a = cut.edgeVertices[6 * i + 2 * k]!,
            b = cut.edgeVertices[6 * i + 2 * k + 1]!;
          return a < b ? a + ':' + b : b + ':' + a;
        });
        for (let k = 0; k < 3; k++) {
          const key = [keys[k], keys[(k + 1) % 3]].sort().join('/');
          edges.set(key, (edges.get(key) ?? 0) + 1);
        }
      }
      expect([...edges.values()].every((n) => n === 2)).toBe(true);
    }
  }
  for (const name of ['cube', 'simplex', 'cross', 'cell24'] as const) {
    const source = preset(name);
    const base = experiment(source, 1, 0, 0);
    for (const [s, h] of [
      [1, 0],
      [2, 1.25],
      [0.5, -1.25],
      [1.7, 0.65]
    ] as const) {
      for (const turn of [34, -67, 0, 90]) {
        const pair = experiment(source, s, h, turn);
        check(pair.primal, pair.polar);
        check(pair.polar, pair.primal);
        worstProduct = Math.max(worstProduct, Math.abs(pair.bySlices / base.product - 1));
        expect(pair.primal.body.stats.isotropic).toBeCloseTo(base.primal.body.stats.isotropic, 10);
      }
    }
  }
  console.log({ count, triangles, worstVolume, worstSupport, worstProduct });
  expect(worstVolume).toBeLessThan(1e-10);
  expect(worstProduct).toBeLessThan(1e-10);
  expect(worstSupport).toBeLessThan(1e-10);
});
