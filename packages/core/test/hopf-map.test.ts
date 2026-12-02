import { describe, expect, it } from 'vitest';
import { createHopfFiber, hopfBasePoint, type HopfProjectivePoint } from '@holotope/core';

describe('Hopf projective point', () => {
  it('keeps the pole and imaginary-axis conventions with finite coordinates', () => {
    expect(hopfBasePoint([0, 0, 1, 0])).toEqual([0, 0, 1]);
    expect(hopfBasePoint([1, 0, 0, 0])).toEqual([0, 0, -1]);
    expect(hopfBasePoint([0, 1, 1, 0])).toEqual([0, 1, 0]);
    expect(hopfBasePoint([1, 0, 1e-300, 0])).toEqual([2e-300, 0, -1]);
    expect(hopfBasePoint([Number.MAX_VALUE, 0, Number.MAX_VALUE, 0])).toEqual([1, 0, 0]);
    expect(() => hopfBasePoint([0, 0, 0, 0])).toThrow();
    expect(() => hopfBasePoint([1, 0, NaN, 0])).toThrow();
  });

  it('is invariant under common complex scaling, and phase leaves the same base', () => {
    const pair: HopfProjectivePoint = [0.4, -1.2, 0.7, 0.5];
    const base = hopfBasePoint(pair);
    for (const [c, d] of [[2, 3], [0, -1], [4e220, 9e220], [2e-290, 1e-290]] as const) {
      const [a, b, u, v] = pair;
      const result = hopfBasePoint([a * c - b * d, a * d + b * c, u * c - v * d, u * d + v * c]);
      expect(Math.hypot(...result.map((x, i) => x - base[i]!))).toBeLessThan(1e-15);
    }
    const fiber = createHopfFiber({ base, segments: 19 });
    for (let i = 0; i < 76; i += 4) {
      const point = hopfBasePoint([fiber.positions[i]!, fiber.positions[i + 1]!, fiber.positions[i + 2]!, fiber.positions[i + 3]!]);
      expect(Math.hypot(...point.map((x, axis) => x - base[axis]!))).toBeLessThan(1e-15);
    }
  });
});
