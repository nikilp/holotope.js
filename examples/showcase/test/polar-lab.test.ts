import { expect, it } from 'vitest';
import { axes, direction, frame, study } from '../src/polar-lab/model.js';

it('agrees with two independent volume formulas on either side of incidence changes', () => {
  for (const t of [100, 101, 199, 200, 201, 235, 299, 300, 301, 399, 400]) {
    const { left, right, spectrum } = study('regular', t, 0);
    const r = t / 100;
    // Positive orthant: use inclusion-exclusion for x_i <= 1 in the simplex.
    const body =
      (16 / 24) * [1, -4, 6, -4, 1].reduce((s, c, i) => s + c * Math.max(0, r - i) ** 4, 0);
    // In a sorted positive chamber use successive differences of the polar
    // coordinates. The support coefficients then become min(i,r).
    const dual = 16 / [1, 2, 3, 4].reduce((p, i) => p * Math.min(r, i), 1);
    expect(left.stats.volume).toBeCloseTo(body, 9);
    expect(right.stats.volume).toBeCloseTo(dual, 9);
    expect(spectrum.ratios[3]).toBeCloseTo(spectrum.ratios[0]!, 10);
    if (t === 100 || t === 400) expect(spectrum.ratios[0]).toBeCloseTo(1, 10);
    if (t === 200) expect([left.lattice.vertexCount, right.lattice.vertexCount]).toEqual([24, 24]);
  }
});
it('finds an off-axis witness, turns the section to it, and preserves the spectrum under shear', () => {
  const s = study('oblique', 235, 0);
  const shear = study('oblique', 235, -0.61);
  expect(s.spectrum.ratios[0]).toBeLessThan(0.95 * Math.min(...s.samples));
  expect(shear.product).toBeCloseTo(s.product, 10);
  for (const i of axes) expect(shear.spectrum.ratios[i]).toBeCloseTo(s.spectrum.ratios[i]!, 10);
  for (const side of [s, shear]) {
    for (const probe of ['min', 'max'] as const) {
      const chart = frame(direction(side, probe), 0);
      const normal = axes.map((j) => chart.get(3, j));
      expect(side.spectrum.ratioAlong(normal)).toBeCloseTo(
        side.spectrum.ratios[probe === 'min' ? 0 : 3]!,
        10
      );
    }
  }
});

import { lift, projection } from '../src/polar-lab/paper.js';

it('reconstructs the whole-space quotient from projected tangent distances', () => {
  for (const s of [study('oblique', 235, 0.7), study('weighted', 190, 0)]) {
    expect(s.inertiaProduct / s.inertiaReference).toBeCloseTo(
      Math.sqrt(s.spectrum.ratios.reduce((a, b) => a * b)),
      10
    );
    for (const probe of ['min', 'X', 'W', 'view'] as const) {
      for (const tip of [-87, 0, 43]) {
        const p = projection(s, probe, tip, false);
        const m = frame(direction(s, probe), tip);
        expect((p.outer.support / p.inner.support) ** 2).toBeCloseTo(
          s.spectrum.ratioAlong(axes.map((j) => m.get(3, j))),
          10
        );
      }
    }
  }
});
it('matches both lifted volumes to independently measured moments', () => {
  const cube = lift(study('regular', 400, 0), 0);
  expect(cube.body.volume).toBeCloseTo(64, 10);
  expect(cube.polar.volume).toBeCloseTo(4 / 45, 10);
  expect(cube.product).toBeCloseTo(cube.reference, 10);
  for (const s of [
    study('regular', 200, 0),
    study('weighted', 235, 0),
    study('weighted', 101, 0)
  ]) {
    for (const i of axes) {
      const l = lift(s, i);
      expect(l.body.relativeError).toBeLessThan(1e-9);
      expect(l.polar.relativeError).toBeLessThan(1e-9);
      expect(l.product / l.reference).toBeCloseTo(s.samples[i]!, 9);
    }
  }
  expect(() => lift(study('oblique', 235, 0), 3)).toThrow();
  expect(() => lift(study('regular', 400, 1), 0)).toThrow();
});
