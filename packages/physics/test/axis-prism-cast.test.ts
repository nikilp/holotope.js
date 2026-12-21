import { describe, expect, it } from 'vitest';
import { AxisPrismCastN, type AxisPrismMotionN } from '../src/index.js';

const request: AxisPrismMotionN = {
  axis: 2, transverseAxis: 3, interval: [-1, 1], transverseInterval: [-1, 1],
  from: -5, to: 5
};
const points = (zw: number[]) => new AxisPrismCastN(4, new Float64Array(zw),
  Uint32Array.from({ length: zw.length / 4 }, (_, i) => i), 1);

describe('AxisPrismCastN', () => {
  it('finds both interior edge witnesses even if no vertex lies inside the strip', () => {
    const p = new Float64Array([0, 0, -2, -2, 0, 0, 2, 2]);
    const ids = new Uint32Array([0, 1]);
    const cast = new AxisPrismCastN(4, p, ids, 2);
    p.fill(999); ids.fill(0);
    const forward = cast.cast(request);
    const back = cast.cast({ ...request, from: 5, to: -5 });
    expect(forward).toEqual({ status: 'impact', offset: -2, fraction: 0.3,
      witness: { simplex: 0, vertices: [1, 0], parameter: 0.25 } });
    expect(back).toEqual({ status: 'impact', offset: 2, fraction: 0.3,
      witness: { simplex: 0, vertices: [0, 1], parameter: 0.25 } });
    expect(cast.cast({ ...request, from: 0, to: 0 }).status).toBe('initial-overlap');
  });

  it('preserves a nonconvex gap and identifies the first cell in a tie', () => {
    const cast = points([0, 0, 2, -2, 0, 0, 2, 2, 0, 0, 2, 2]);
    expect(cast.cast(request)).toEqual({ status: 'clear', offset: 5, fraction: 1 });
    expect(cast.cast({ ...request, transverseOffset: -2 })).toMatchObject({
      status: 'impact', offset: -3, witness: { simplex: 1, vertices: [1, 1] }
    });
  });

  it('catches an initial overlap in a later simplex even after a time-zero hit', () => {
    const cast = points([0, 0, 4, 0, 0, 0, 5, 0]);
    expect(cast.cast(request)).toEqual({
      status: 'initial-overlap', offset: -5, fraction: 0, simplex: 1
    });
  });

  it('allows sliding, separation and stillness, but blocks inward motion including at endpoints', () => {
    const cast = points([0, 0, 0, 0]);
    const move = (from: number, to: number) => cast.cast({ ...request, from, to });
    expect(move(-1, -2).status).toBe('clear');
    expect(move(-1, -1).status).toBe('clear');
    expect(move(-1, 3)).toMatchObject({ status: 'impact', fraction: 0 });
    expect(move(-3, -1)).toMatchObject({ status: 'impact', fraction: 1 });
    expect(cast.cast({ ...request, transverseOffset: 1 }).status).toBe('clear');
    expect(cast.cast({ ...request, transverseOffset: 1 - 1e-12, tolerance: 1e-9 }).status).toBe('clear');
    expect(cast.cast({ ...request, transverseOffset: 1 - 1e-12 }).status).toBe('impact');
  });

  it('supports a different dimension and off-centre bounds with unused axes', () => {
    const cast = new AxisPrismCastN(5, Float64Array.of(3, 10, 15, -5, 2, 3, 12, 55, 6, 4, 3, 14, 1, 1, 9),
      Uint32Array.of(0, 1, 2), 3);
    expect(cast.cast({ axis: 4, transverseAxis: 0, from: -5, to: 24,
      interval: [20, 21], transverseInterval: [2, 7] })).toMatchObject({
        status: 'impact', offset: 11, witness: { vertices: [2, 2] }
      });
  });

  it('rejects malformed input and nonsensical motion rather than claiming free travel', () => {
    expect(() => new AxisPrismCastN(2, Float64Array.of(1, 0), Uint32Array.of(1), 1)).toThrow();
    expect(() => points([1, 2, 3, NaN])).toThrow();
    const cast = points([]);
    expect(cast.cast(request).status).toBe('clear');
    for (const bad of [{ axis: 3 }, { transverseAxis: 4 }, { tolerance: -1 }, { tolerance: 1 },
      { to: Infinity }, { interval: [1, 1] as const }]) {
      expect(() => cast.cast({ ...request, ...bad })).toThrow();
    }
  });
});
