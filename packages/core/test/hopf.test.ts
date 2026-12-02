import { describe, expect, it } from 'vitest';
import { createHopfFiber } from '@holotope/core';

const unit = (base: [number, number, number]) => {
  const scale = Math.max(...base.map(Math.abs));
  const scaled = base.map(value => value / scale);
  const norm = Math.hypot(...scaled);
  return scaled.map(value => value / norm);
};

describe('stable Hopf fibers', () => {
  it('keeps distinguishable offsets around the former north-pole cutoff', () => {
    const bases: Array<[number, number, number]> = [
      [1e-6, 0, 1], [2e-6, 0, 1], [1e-8, -2e-8, 1], [1e-6, 2e-6, -1], [0, 0, 1], [0, 0, -1],
      [Number.MIN_VALUE, Number.MIN_VALUE, 1],
      [Number.MIN_VALUE, -Number.MIN_VALUE, Number.MIN_VALUE],
      [Number.MAX_VALUE, -Number.MAX_VALUE, Number.MAX_VALUE]
    ];
    for (const base of bases) {
      const fiber = createHopfFiber({ base, segments: 16, radius: 2 });
      const expected = unit(base);
      for (let i = 0; i < 64; i += 4) {
        const x = fiber.positions[i]! / 2;
        const y = fiber.positions[i + 1]! / 2;
        const s = fiber.positions[i + 2]! / 2;
        const t = fiber.positions[i + 3]! / 2;
        const recoveredBase = [2 * (x * s + y * t), 2 * (y * s - x * t), s * s + t * t - x * x - y * y];
        expect(Math.abs(Math.hypot(x, y, s, t) - 1)).toBeLessThan(2e-15);
        expect(Math.hypot(...recoveredBase.map((value, j) => value - expected[j]!))).toBeLessThan(3e-15);
      }
    }
  });

  it('preserves the established seed phase, sample order, and closing edge', () => {
    const a = 0.48;
    const b = -0.64;
    const c = 0.6;
    const u = Math.sqrt((1 - c) / 2);
    const fiber = createHopfFiber({ base: [a, b, c], segments: 4 });
    const seed = [u, 0, a / (2 * u), -b / (2 * u)];
    Array.from(fiber.positions.slice(0, 4)).forEach((value, i) => expect(value).toBeCloseTo(seed[i]!, 14));
    const next = [0, seed[0]!, -seed[3]!, seed[2]!];
    Array.from(fiber.positions.slice(4, 8)).forEach((value, i) => expect(value).toBeCloseTo(next[i]!, 14));
    expect(Array.from(fiber.groups[0]!.indices)).toEqual([0, 1, 1, 2, 2, 3, 3, 0]);
  });

  it('rejects invalid bases, radii and segment counts', () => {
    for (const base of [[0, 0, 0], [NaN, 0, 1], [0, Infinity, 0]] as [number, number, number][]) {
      expect(() => createHopfFiber({ base })).toThrow(/finite and nonzero/);
    }
    for (const radius of [0, -1, NaN, Infinity]) {
      expect(() => createHopfFiber({ base: [1, 0, 0], radius })).toThrow(/radius/);
    }
    for (const segments of [2, 3.5, Infinity, NaN, 2 ** 32 + 1]) {
      expect(() => createHopfFiber({ base: [1, 0, 0], segments })).toThrow(/segments/);
    }
  });

  it('preserves the representable subnormal seed and keeps a maximal-radius fiber finite', () => {
    const tiny = createHopfFiber({ base: [Number.MIN_VALUE, Number.MIN_VALUE, 1], segments: 8 });
    expect(tiny.positions[0]).toBe(Number.MIN_VALUE);
    const huge = createHopfFiber({ base: [1e-300, -2e-300, 1], radius: Number.MAX_VALUE, segments: 100 });
    expect(huge.positions.every(Number.isFinite)).toBe(true);
  });
});
