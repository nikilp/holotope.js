import { describe, it, expect } from 'vitest';
import { EllipsoidGridN } from '../src/geometry/index.js';

describe('EllipsoidGridN', () => {
  it('floods from all reachable sources without crossing locked layers', () => {
    // Two independent 4 by 2 floors. One well is walled in the upper floor.
    const mask = new Uint8Array(16);
    mask[1] = mask[5] = mask[15] = 1;
    const g = new EllipsoidGridN([4, 2, 2], mask, [0.4, 0.4, 0.4]);
    const wells = [
      [0, 0, 0],
      [3, 1, 0],
      [3, 1, 1],
      [0, 0, 0]
    ];
    expect([...g.distances(wells, [2])]).toEqual([0, -1, 2, 1, 1, -1, 1, 0, ...Array(8).fill(-1)]);
    const field = g.distances(wells);
    expect([...field.slice(8)]).toEqual([1, 2, 3, 2, 2, 3, 2, -1]);
    field.fill(70);
    expect(g.distances([]).every((n) => n === -1)).toBe(true);
    expect(g.distances(wells)[0]).toBe(0);
    expect(() => g.distances([[4, 0, 0]])).toThrow();
    expect(() => g.distances([], [-1])).toThrow();
  });
  it('a passage that exists only by changing W, with an unchanged XYZ section', () => {
    const n = 5,
      mask = new Uint8Array(n ** 4);
    for (let p = 0; p < mask.length; p++) if (p % n === 2) mask[p] = 1;
    mask[2 + n * 2 + n ** 2 * 2 + n ** 3 * 3] = 0;
    const g = new EllipsoidGridN([n, n, n, n], mask, [0.4, 0.4, 0.4, 0.4]);
    const a = [1, 2, 2, 2],
      b = [3, 2, 2, 2];
    expect(g.route(a, b, [3])).toBeNull();
    expect(g.route(a, b)).toEqual({
      steps: 4,
      points: [a, [1, 2, 2, 3], [2, 2, 2, 3], [3, 2, 2, 3], b]
    });
    expect(new EllipsoidGridN([n, n, n, n], mask, [0.4, 0.4, 0.4, 0.6]).route(a, b)).toBeNull();
    mask.fill(1);
    expect(g.route(b, a)?.steps).toBe(4);
  });
  it('allows tangency, rejects diagonal overlap and respects finite boundaries', () => {
    const m = new Uint8Array(25);
    m[12] = 1;
    const g = (r: number) => new EllipsoidGridN([5, 5], m, [r, r]);
    expect(g(0.5).fits([2, 1])).toBe(true);
    expect(g(0.501).fits([2, 1])).toBe(false);
    expect(g(0.7).fits([1, 1])).toBe(true);
    expect(g(0.71).fits([1, 1])).toBe(false);
    expect(g(0.51).fits([0, 0])).toBe(false);
    expect(g(3).route([1, 1], [1, 1])).toBeNull();
  });
  it('matches direct closest-point checks on an anisotropic five-dimensional mask', () => {
    const shape = [7, 5, 4, 6, 3],
      r = [1.65, 0.56, 0.4, 1.02, 0.49],
      size = shape.reduce((x, y) => x * y);
    const m = Uint8Array.from({ length: size }, (_, i) => Number((i * 37 + 17) % 163 < 3));
    const points = Array.from(m, (_, p) =>
      shape.map((n) => {
        const x = p % n;
        p = Math.floor(p / n);
        return x;
      })
    );
    const solids = points.filter((_, i) => m[i]);
    const grid = new EllipsoidGridN(shape, m, r);
    for (const a of points) {
      const inside = a.every((x, i) => Math.min(x + 0.5, shape[i]! - x - 0.5) >= r[i]!);
      const collision = solids.some(
        (b) => b.reduce((s, x, i) => s + (Math.max(0, Math.abs(x - a[i]!) - 0.5) / r[i]!) ** 2, 0) < 1
      );
      expect(grid.fits(a)).toBe(inside && !collision);
    }
  });
  it('does not wrap rows or accept invalid indices', () => {
    const g = new EllipsoidGridN([3, 2], new Uint8Array([1, 1, 0, 0, 1, 1]), [0.3, 0.3]);
    expect(g.route([2, 0], [0, 1])).toBeNull();
    expect(g.route([0, 1], [0, 1])?.steps).toBe(0);
    expect(() => g.fits([3, 0])).toThrow();
    expect(() => g.route([0, 1], [0, 1], [2])).toThrow();
    expect(() => new EllipsoidGridN([3], new Uint8Array(3), [NaN])).toThrow();
  });
});

it('resolves exact off-axis tangency and either one-ulp change of radius', () => {
  const mask = new Uint8Array(7 * 11 * 7);
  mask[4 + 7 * (7 + 11 * 5)] = 1;
  // The nearest corner has normalized squared distance (2²+3²+6²)/7².
  for (const step of [-1, 0, 1]) {
    const grid = new EllipsoidGridN([7, 11, 7], mask, [1.75, 3.5, 1.75 + step * Number.EPSILON]);
    expect(grid.fits([3, 5, 3])).toBe(step <= 0);
    expect(grid.route([2, 5, 3], [3, 5, 3])?.steps).toBe(step <= 0 ? 1 : undefined);
  }
  expect(new EllipsoidGridN([3], new Uint8Array(3), [1.5]).fits([1])).toBe(true);
});
