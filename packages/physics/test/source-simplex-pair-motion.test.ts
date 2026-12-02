import { CellComplex, createSourceCellReferenceN, createSourceSimplexReferenceN } from '@holotope/core';
import { describe, expect, it } from 'vitest';
import { sweepParallelTriangles4 } from '../src/source-simplex-pair-motion.js';
import { sweepSourceTriangles4 } from '../src/index.js';

const normal = [0, 0, 0, 1];
const triangleA = [-1, -1, 0, 0, 1, -1, 0, 0, 0, 1, 0, 0];
const triangleB = [-1, 0, -1, -1, 1, 0, -1, -1, 0, 0, 1, -1];

function move(vertices: ArrayLike<number>, x: number, w: number): Float64Array {
  return Float64Array.from(vertices, (value, i) => value + ([x, 0, 0, w][i % 4]!));
}

function fixture(startA = Float64Array.from(triangleA), startB = Float64Array.from(triangleB),
  endA = move(startA, 1, 0), endB = move(startB, 1, 3)) {
  const complex = new CellComplex(4, Float64Array.from([...startA, ...startB]), [
    { dim: 2, kind: 'simplex', verticesPerCell: 3, indices: Uint32Array.of(0, 1, 2, 3, 4, 5) }
  ]);
  const group = complex.groups[0]!;
  const ref = (i: number) => createSourceSimplexReferenceN(createSourceCellReferenceN(complex, group, i));
  return {
    group,
    a: { reference: ref(0), start: startA, end: endA },
    b: { reference: ref(1), start: startB, end: endB }
  };
}

describe('exact moving source triangles in R4', () => {
  it('preserves both references and reconstructs the same source point at t=1/3', () => {
    const { a, b } = fixture();
    const hit = sweepParallelTriangles4(a, b, normal);
    expect(hit.status).toBe('hit');
    if (hit.status !== 'hit') return;
    expect(hit.time).toEqual({ numerator: 1n, denominator: 3n });
    expect(hit.referenceA).toBe(a.reference);
    expect(hit.referenceB).toBe(b.reference);

    const denominator = [...hit.weightsA, ...hit.weightsB].reduce((scale, w) => scale * w.denominator, 1n);
    const point = (motion: typeof a, weights: typeof hit.weightsA) => {
      const integers = weights.map(w => w.numerator * (denominator / w.denominator));
      expect(integers.every(weight => weight >= 0n)).toBe(true);
      expect(integers.reduce((sum, weight) => sum + weight, 0n)).toBe(denominator);
      return [0, 1, 2, 3].map(axis => integers.reduce((sum, weight, vertex) => {
        const index = vertex * 4 + axis;
        return sum + weight * BigInt(2 * motion.start[index]! + motion.end[index]!);
      }, 0n));
    };
    const sourcePoint = point(a, hit.weightsA);
    expect(sourcePoint).toEqual(point(b, hit.weightsB));
    expect(sourcePoint.slice(1)).toEqual([0n, 0n, 0n]);
    // At t=1/3, both triangles cut the x-axis over [-1/6, 5/6].
    expect(2n * sourcePoint[0]!).toBeGreaterThanOrEqual(-denominator);
    expect(2n * sourcePoint[0]!).toBeLessThanOrEqual(5n * denominator);
    expect(sweepParallelTriangles4(b, a, [0, 0, 0, -1])).toMatchObject({ status: 'hit', time: hit.time });
  });

  it('clears an XYZ-disjoint pair with exactly the same W crossing', () => {
    const { a, b } = fixture(undefined, move(triangleB, 4, 0));
    expect(sweepParallelTriangles4(a, b, normal)).toEqual({ status: 'clear' });
  });

  it('clears disjoint triangles even when all coordinate bounds overlap at the crossing', () => {
    const a0 = Float64Array.of(0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 0);
    const b0 = Float64Array.of(1.25, 1.25, 0, -1, 2.5, 1.25, 0, -1, 1.25, 2.5, 0, -1);
    // XY boxes overlap, but A has x+y <= 2 while B has x+y >= 2.5.
    const { a, b } = fixture(a0, b0, a0, move(b0, 0, 3));
    expect(sweepParallelTriangles4(a, b, normal)).toEqual({ status: 'clear' });
  });

  it('does not round a subnormal separation into contact', () => {
    const tiny = move(triangleA, 0, Number.MIN_VALUE);
    const { a, b } = fixture(undefined, tiny, undefined, move(tiny, 1, Number.MIN_VALUE));
    expect(sweepParallelTriangles4(a, b, normal)).toEqual({ status: 'clear' });
  });

  it('reports an exact endpoint or a shared vertex with no area overlap', () => {
    const a0 = Float64Array.of(0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0);
    const b0 = Float64Array.of(0, 0, 0, -1, -1, 0, 0, -1, 0, -1, 0, -1);
    for (const offset of [1, 3]) {
      const { a, b } = fixture(a0, b0, a0, move(b0, 0, offset));
      const atVertex = [{ numerator: 1n, denominator: 1n }, ...Array(2).fill({ numerator: 0n, denominator: 1n })];
      expect(sweepParallelTriangles4(a, b, normal)).toMatchObject({
        status: 'hit', time: { numerator: 1n, denominator: BigInt(offset) },
        weightsA: atVertex, weightsB: atVertex
      });
    }
  });

  it('handles an oblique fixed normal with common drift and translation', () => {
    const { a, b } = fixture();
    // Integer invertible change of frame: x'=x+w, w'=x-w; x'-w' = 2w.
    const frame = (buffer: Float64Array, drift: number) => Float64Array.from(buffer, (value, i) => {
      if (i % 4 === 0) return value + buffer[i + 3]! + 24 + drift;
      if (i % 4 === 3) return buffer[i - 3]! - value - 16 + drift;
      return value;
    });
    const oblique = (motion: typeof a) => ({ ...motion, start: frame(motion.start, 0), end: frame(motion.end, 8) });
    expect(sweepParallelTriangles4(oblique(a), oblique(b), [1, 0, 0, -1])).toMatchObject({
      status: 'hit', time: { numerator: 1n, denominator: 3n }
    });
  });

  it('distinguishes an initial coincidence from unsupported later contact', () => {
    const coincident = move(triangleB, 0, 1);
    const { a, b } = fixture(undefined, coincident, undefined, move(coincident, 1, 0));
    expect(sweepParallelTriangles4(a, b, normal)).toMatchObject({
      status: 'hit', time: { numerator: 0n, denominator: 1n }
    });
    const separated = { ...b, start: move(b.start, 4, 0) };
    expect(sweepParallelTriangles4(a, separated, normal)).toEqual({
      status: 'unresolved', reason: 'coincident-planes'
    });
    separated.start[3] = 1;
    expect(sweepParallelTriangles4(a, separated, normal)).toEqual({
      status: 'unresolved', reason: 'nonparallel-planes'
    });
  });

  it('rejects missing normals, nonfinite geometry and retired source identities', () => {
    const { a, b, group } = fixture();
    expect(sweepParallelTriangles4(a, b, [0, 0, 0, 0])).toEqual({ status: 'invalid', reason: 'normal' });
    const invalid = { ...b, start: b.start.slice() };
    invalid.start[0] = NaN;
    expect(sweepParallelTriangles4(a, invalid, normal)).toEqual({ status: 'invalid', reason: 'geometry' });
    group.indices[0] = 3;
    expect(sweepParallelTriangles4(a, b, normal)).toEqual({ status: 'invalid', reason: 'retired-source' });
  });
});

describe('moving triangle dispatcher', () => {
  const slot = Float64Array.from(triangleA);
  const blade = Float64Array.of(-2, -1, -1, -1, -2, -1, 1, -1, -2, 1, 0, 1);
  const time = (numerator: bigint, denominator: bigint) => ({ numerator, denominator });

  it('finds the first and last contacts despite persistent overlap and lack of common normal', () => {
    const { a, b } = fixture(slot, blade, slot, move(blade, 4, 0));
    const forward = sweepSourceTriangles4(a, b, normal);
    expect(forward).toMatchObject({
      status: 'hit', time: time(3n, 8n), referenceA: a.reference, referenceB: b.reference,
      weightsA: [time(1n, 2n), time(0n, 1n), time(1n, 2n)],
      weightsB: [time(1n, 4n), time(1n, 4n), time(1n, 2n)]
    });
    const reversed = sweepSourceTriangles4(a, { ...b, start: b.end, end: b.start });
    expect(reversed).toMatchObject({ status: 'hit', time: time(3n, 8n) }); // t = 5/8 in forward time
    const decoy = move(blade, 0, 3);
    expect(sweepSourceTriangles4(a, { ...b, start: decoy, end: move(decoy, 4, 0) })).toEqual({ status: 'clear' });
  });

  it('falls back to translation when coincident planes contain a later intersection', () => {
    const collision = move(triangleA, 4, 0);
    const { a, b } = fixture(slot, collision, slot, move(collision, -6, 0));
    expect(sweepParallelTriangles4(a, b, normal)).toEqual({ status: 'unresolved', reason: 'coincident-planes' });
    expect(sweepSourceTriangles4(a, b, normal)).toMatchObject({ status: 'hit', time: time(1n, 3n) });
    expect(sweepSourceTriangles4(a, { ...b, start: slot, end: slot })).toMatchObject({
      status: 'hit', time: time(0n, 1n)
    });
  });

  it('admits in-plane deformation only with the applicable normal', () => {
    const { a, b } = fixture();
    b.end[0]! += 0.125;
    expect(sweepSourceTriangles4(a, b)).toEqual({ status: 'unresolved', reason: 'unsupported-motion' });
    expect(sweepSourceTriangles4(a, b, normal)).toMatchObject({ status: 'hit', time: time(1n, 3n) });
    b.end[3]! += 0.125;
    expect(sweepSourceTriangles4(a, b, normal)).toEqual({ status: 'unresolved', reason: 'nonparallel-planes' });
  });

  it('checks translations before rounded subtraction and retains exact subnormal gaps', () => {
    const { a, b } = fixture();
    const end = Float64Array.from(a.start, (value, i) => i % 4 === 0 ? 2 ** 54 : value);
    expect(end[0]! - a.start[0]!).toBe(end[4]! - a.start[4]!);
    expect(sweepSourceTriangles4({ ...a, end }, b)).toEqual({ status: 'unresolved', reason: 'unsupported-motion' });
    const translated = move(slot, 0, Number.MIN_VALUE);
    expect(sweepSourceTriangles4({ ...a, end: slot }, { ...b, start: translated, end: translated })).toEqual({ status: 'clear' });
  });

  it('keeps the same earliest time across exact partitions and rejects retired sources', () => {
    const { a, b, group } = fixture(slot, blade, slot, move(blade, 4, 0));
    for (const steps of [1, 8, 64]) {
      let earliest: ReturnType<typeof sweepSourceTriangles4> | undefined;
      let firstStep = 0;
      for (; firstStep < steps; firstStep++) {
        earliest = sweepSourceTriangles4(a, {
          ...b,
          start: move(blade, 4 * firstStep / steps, 0),
          end: move(blade, 4 * (firstStep + 1) / steps, 0)
        });
        if (earliest.status === 'hit') break;
        expect(earliest.status).toBe('clear');
      }
      expect(earliest?.status).toBe('hit');
      if (earliest?.status !== 'hit') continue;
      const { numerator, denominator } = earliest.time;
      expect(8n * (BigInt(firstStep) * denominator + numerator)).toBe(3n * BigInt(steps) * denominator);
    }
    group.indices[0] = 3;
    expect(sweepSourceTriangles4(a, b)).toEqual({ status: 'invalid', reason: 'retired-source' });
  });
});
