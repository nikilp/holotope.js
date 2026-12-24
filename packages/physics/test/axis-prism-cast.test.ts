import { describe, expect, it } from 'vitest';
import { AxisPrismCastN, type AxisPrismMotionN } from '../src/index.js';

const request: AxisPrismMotionN = {
  axis: 2,
  transverseAxis: 3,
  interval: [-1, 1],
  transverseInterval: [-1, 1],
  from: -5,
  to: 5
};
const points = (zw: number[]) =>
  new AxisPrismCastN(
    4,
    new Float64Array(zw),
    Uint32Array.from({ length: zw.length / 4 }, (_, i) => i),
    1
  );

describe('AxisPrismCastN', () => {
  it('finds both interior edge witnesses even if no vertex lies inside the strip', () => {
    const p = new Float64Array([0, 0, -2, -2, 0, 0, 2, 2]);
    const ids = new Uint32Array([0, 1]);
    const cast = new AxisPrismCastN(4, p, ids, 2);
    p.fill(999);
    ids.fill(0);
    const forward = cast.cast(request);
    const back = cast.cast({ ...request, from: 5, to: -5 });
    expect(forward).toEqual({
      status: 'impact',
      offset: -2,
      fraction: 0.3,
      witness: { simplex: 0, vertices: [1, 0], parameter: 0.25 }
    });
    expect(back).toEqual({
      status: 'impact',
      offset: 2,
      fraction: 0.3,
      witness: { simplex: 0, vertices: [0, 1], parameter: 0.25 }
    });
    expect(cast.cast({ ...request, from: 0, to: 0 }).status).toBe('initial-overlap');
  });

  it('preserves a nonconvex gap and identifies the first cell in a tie', () => {
    const cast = points([0, 0, 2, -2, 0, 0, 2, 2, 0, 0, 2, 2]);
    expect(cast.cast(request)).toEqual({ status: 'clear', offset: 5, fraction: 1 });
    expect(cast.cast({ ...request, transverseOffset: -2 })).toMatchObject({
      status: 'impact',
      offset: -3,
      witness: { simplex: 1, vertices: [1, 1] }
    });
  });

  it('catches an initial overlap in a later simplex even after a time-zero hit', () => {
    const cast = points([0, 0, 4, 0, 0, 0, 5, 0]);
    expect(cast.cast(request)).toEqual({
      status: 'initial-overlap',
      offset: -5,
      fraction: 0,
      simplex: 1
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
    expect(cast.cast({ ...request, transverseOffset: 1 - 1e-12, tolerance: 1e-9 }).status).toBe(
      'clear'
    );
    expect(cast.cast({ ...request, transverseOffset: 1 - 1e-12 }).status).toBe('impact');
  });

  it('supports a different dimension and off-centre bounds with unused axes', () => {
    const cast = new AxisPrismCastN(
      5,
      Float64Array.of(3, 10, 15, -5, 2, 3, 12, 55, 6, 4, 3, 14, 1, 1, 9),
      Uint32Array.of(0, 1, 2),
      3
    );
    expect(
      cast.cast({
        axis: 4,
        transverseAxis: 0,
        from: -5,
        to: 24,
        interval: [20, 21],
        transverseInterval: [2, 7]
      })
    ).toMatchObject({
      status: 'impact',
      offset: 11,
      witness: { vertices: [2, 2] }
    });
  });

  it('rejects malformed input and nonsensical motion rather than claiming free travel', () => {
    expect(() => new AxisPrismCastN(2, Float64Array.of(1, 0), Uint32Array.of(1), 1)).toThrow();
    expect(() => points([1, 2, 3, NaN])).toThrow();
    const cast = points([]);
    expect(cast.cast(request).status).toBe('clear');
    for (const bad of [
      { axis: 3 },
      { transverseAxis: 4 },
      { tolerance: -1 },
      { tolerance: 1 },
      { to: Infinity },
      { interval: [1, 1] as const }
    ]) {
      expect(() => cast.cast({ ...request, ...bad })).toThrow();
    }
  });
});

describe('axis prism edge cases', () => {
  const gate: AxisPrismMotionN = {
    axis: 0,
    transverseAxis: 1,
    interval: [-1, 1],
    transverseInterval: [-1, 1],
    from: -3,
    to: -2
  };
  const segments = (...coords: number[]) =>
    new AxisPrismCastN(
      2,
      Float64Array.from(coords),
      Uint32Array.from({ length: coords.length / 2 }, (_, i) => i),
      2
    );

  it('treats a shallow corner as touching without moving a distant stop', () => {
    const body = segments(-10, 1 - 1e-12 - 1e-5, 10, 1 - 1e-12 + 1e-5);
    const start: AxisPrismMotionN = {
      ...gate,
      interval: [0, 1],
      transverseInterval: [0, 1],
      from: 0,
      to: 1,
      tolerance: 1e-9
    };
    expect(body.cast(start)).toMatchObject({ status: 'impact', fraction: 0 });
    expect(body.cast({ ...start, to: -1 }).status).toBe('clear');
    expect(body.cast({ ...start, to: 0 }).status).toBe('clear');
    expect(body.cast({ ...start, tolerance: 0 }).status).toBe('initial-overlap');
    const approach = { ...start, from: -5 };
    expect(body.cast(approach)).toEqual(body.cast({ ...approach, tolerance: 0 }));
  });
  it('preserves leading endpoint arrival, reverse touching and source order in a tie', () => {
    for (const tolerance of [0, 1e-9]) {
      expect(segments(-2, -2, 3, 3).cast({ ...gate, tolerance })).toMatchObject({
        status: 'impact',
        fraction: 1,
        offset: -2
      });
      expect(
        segments(-3, -2, 2, 3).cast({
          ...gate,
          interval: [-5, -4],
          transverseInterval: [-1, 5],
          from: -2,
          to: -6,
          tolerance
        })
      ).toMatchObject({ status: 'impact', fraction: 0, offset: -2 });
      expect(
        segments(3, -2, -2, 3, 2, -1, -2, 3).cast({
          ...gate,
          from: -4,
          to: 8,
          interval: [2, 3],
          transverseInterval: [0, 4],
          tolerance
        })
      ).toMatchObject({
        status: 'impact',
        offset: 1,
        witness: { simplex: 0, vertices: [0, 1], parameter: 0.4 }
      });
    }
  });
  it('applies the band symmetrically at both ends of each axis', () => {
    const body = points([0, 0, 0, 0]);
    for (const direction of [1, -1]) {
      const motion = { ...request, tolerance: 1e-9, from: direction * (1 - 1e-12), to: direction * 2 };
      expect(body.cast(motion).status).toBe('clear');
      expect(body.cast({ ...motion, to: 0 })).toMatchObject({
        status: 'impact',
        offset: motion.from,
        fraction: 0
      });
      expect(body.cast({ ...motion, tolerance: 0 }).status).toBe('initial-overlap');
      expect(body.cast({ ...request, transverseOffset: direction }).status).toBe('clear');
      expect(
        body.cast({ ...request, transverseOffset: direction * (1 - 1e-12), tolerance: 1e-9 }).status
      ).toBe('clear');
    }
  });
  it('rejects collapsed travel or transverse bounds and malformed axes and topology', () => {
    expect(() => points([0, 0, 1e17, 0]).cast({ ...request, from: -1e17, to: -1e17 + 1e5 })).toThrow(
      /collapsed/
    );
    for (const bad of [
      { axis: -1 },
      { axis: 1.5 },
      { transverseAxis: 4 },
      { transverseOffset: 1e17 },
      { to: Number.MAX_VALUE },
      { transverseInterval: [0, 0.5] as const, tolerance: 0.3 }
    ])
      expect(() => points([]).cast({ ...request, ...bad })).toThrow();
    for (const [dim, length, count, size] of [
      [1, 2, 1, 1],
      [2, 3, 1, 1],
      [2, 4, 3, 2],
      [2, 4, 4, 4],
      [2, 4, 0, 0]
    ] as const)
      expect(
        () => new AxisPrismCastN(dim, new Float64Array(length), new Uint32Array(count), size)
      ).toThrow();
  });
});
