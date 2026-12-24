import { expect, it } from 'vitest';
import { axes, direction, frame, study } from '../src/polar-lab/model.js';

it('agrees with two independent volume formulas on either side of incidence changes', () => {
  for (const t of [100, 101, 199, 200, 201, 235, 299, 300, 301, 399, 400]) {
    const { left, right, spectrum } = study('regular', t, 0);
    const r = t / 100;
    // Positive orthant: use inclusion-exclusion for x_i <= 1 in the simplex.
    const body = (16 / 24) * [1, -4, 6, -4, 1].reduce((s, c, i) => s + c * Math.max(0, r - i) ** 4, 0);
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
  for (const s of [study('regular', 200, 0), study('weighted', 235, 0), study('weighted', 101, 0)]) {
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

import { probeFrame, turnFrame } from '../src/polar-lab/model.js';
import { blockPair, charts, linkedSections } from '../src/polar-lab/linked.js';

it('keeps both pictures on a continuous frame through sign changes and W=0', () => {
  for (const values of [
    Array.from({ length: 15 }, (_, j) => [203 + j, 0] as const),
    Array.from({ length: 15 }, (_, j) => [235, -1 + j * 0.01] as const)
  ]) {
    let base: ReturnType<typeof probeFrame> | undefined;
    for (const [t, h] of values) {
      const s = study('oblique', t, h),
        next = probeFrame(s, 'min', base);
      if (base)
        expect(Math.max(...next.data.map((x, i) => Math.abs(x - base!.data[i]!)))).toBeLessThan(0.1);
      base = next;
      const p = projection(s, 'min', 37, false, base);
      const r = turnFrame(base, 37);
      expect((p.outer.support / p.inner.support) ** 2).toBeCloseTo(
        s.spectrum.ratioAlong(r.data.subarray(12)),
        10
      );
    }
  }
});
it('links an actual coordinate cut to its 4D section profile, then changes only the observer', () => {
  const s = study('weighted', 235, 0),
    pair = blockPair(s, 3),
    proof = lift(s, 3);
  const miss = Float64Array.of(0.65, 0.55, 0.1, 0.72, 0.22, -0.14);
  const c = charts(pair, false, [0, 0, 0]),
    cut = linkedSections(c, miss);
  expect(cut.left.volume).toBeCloseTo(proof.body.section(0.72), 9);
  expect(cut.left.rank).toBe(3);
  expect(cut.right.rank).toBe(3);
  expect(cut.gauge).toBeGreaterThan(1);
  const tilted = linkedSections(charts(pair, false, [31, -22, 43]), miss);
  expect(tilted.gauge).toEqual(cut.gauge);
  expect(tilted.left.volume).not.toBeCloseTo(cut.left.volume, 4);
});

it('uses raw centered moments at unit density and keeps the sign-symmetry precondition', () => {
  const cube = study('regular', 400, 0);
  // ∫ x_i² over [-1,1]^4 is 16/3. On its polar, integrate x_i²
  // against the octahedral section (4/3)(1-|x_i|)^3 to get 2/45.
  expect(cube.spectrum.reference).toBeCloseTo(32 / 135, 14);
  for (const i of axes) {
    expect(cube.left.stats.covarianceAtCenter.get(i, i)).toBeCloseTo(16 / 3, 11);
    expect(cube.right.stats.covarianceAtCenter.get(i, i)).toBeCloseTo(2 / 45, 11);
    expect(cube.left.metrics.covariance.get(i, i)).toBeCloseTo(1 / 3, 11);
    expect(cube.spectrum.ratioAlong(axes.map((j) => +(i === j)))).toBeCloseTo(1, 11);
  }
  // Pairing with the independently reflected hull would change the body.
  for (const invalid of [study('oblique', 235, 0), study('regular', 400, 0.75)]) {
    expect(() => blockPair(invalid, 3)).toThrow();
    expect(() => lift(invalid, 3)).toThrow();
  }
});
