import { inspectSourceSimplexReferenceN, type SourceSimplexReferenceN } from '@holotope/core';
import { exactDyadic } from './exact-dyadic.js';

interface TriangleMotion4 {
  readonly reference: SourceSimplexReferenceN;
  /** Twelve coordinates in the reference's own vertex order at each endpoint. */
  readonly start: Float64Array;
  readonly end: Float64Array;
}

interface Rational {
  readonly numerator: bigint;
  readonly denominator: bigint;
}

export type ParallelTriangleSweep4 =
  | { readonly status: 'clear' }
  | {
      readonly status: 'hit';
      readonly time: Rational;
      readonly referenceA: SourceSimplexReferenceN;
      readonly referenceB: SourceSimplexReferenceN;
      readonly weightsA: readonly Rational[];
      readonly weightsB: readonly Rational[];
    }
  | { readonly status: 'unresolved'; readonly reason: 'nonparallel-planes' | 'coincident-planes' }
  | { readonly status: 'invalid'; readonly reason: 'normal' | 'geometry' | 'retired-source' };

function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}

function ratio(numerator: bigint, denominator: bigint): Rational {
  const divisor = gcd(numerator, denominator) * (denominator < 0n ? -1n : 1n);
  return { numerator: numerator / divisor, denominator: denominator / divisor };
}

/** One common positive power-of-two scale for a short vector of finite inputs. */
function toIntegers(values: ArrayLike<number>): bigint[] {
  const parts = Array.from(values, exactDyadic);
  const base = Math.min(...parts.map(part => part.exponent));
  return parts.map(({ mantissa, exponent }) => mantissa << BigInt(exponent - base));
}

function integerTriangles(a: Float64Array, b: Float64Array, c: Float64Array, d: Float64Array) {
  const values = toIntegers([...a, ...b, ...c, ...d]);
  return Array.from({ length: 12 }, (_, i) => values.slice(4 * i, 4 * (i + 1)));
}

const dot = (a: readonly bigint[], b: readonly bigint[]) =>
  a.reduce((sum, component, i) => sum + component * b[i]!, 0n);

/** Solve an overdetermined integer system with independent columns. */
function nonnegativeSolution(rows: bigint[][], columns: number): Rational[] | undefined {
  for (let column = 0; column < columns; column++) {
    const pivot = rows.findIndex((row, index) => index >= column && row[column] !== 0n);
    if (pivot < 0) return undefined;
    [rows[column], rows[pivot]] = [rows[pivot]!, rows[column]!];
    const source = rows[column]!;
    for (const [index, row] of rows.entries()) {
      const factor = row[column]!;
      if (index === column || factor === 0n) continue;
      const reduced = row.map((value, j) => source[column]! * value - factor * source[j]!);
      const common = reduced.reduce(gcd, 0n);
      rows[index] = common > 1n ? reduced.map(value => value / common) : reduced;
    }
  }
  if (rows.slice(columns).some(row => row[columns] !== 0n)) return undefined;
  const weights = rows.slice(0, columns).map((row, i) => ratio(row[columns]!, row[i]!));
  return weights.every(weight => weight.numerator >= 0n) ? weights : undefined;
}

// A feasible pair of normalized barycentric vectors lies in a compact
// polytope and has a basic solution. Enumerating the seven nonempty supports
// on each triangle therefore decides feasibility in at most 49 small solves.
function intersectionWeights(points: readonly (readonly bigint[])[]): Rational[] | undefined {
  for (let maskA = 1; maskA < 8; maskA++) {
    for (let maskB = 1; maskB < 8; maskB++) {
      const mask = maskA | (maskB << 3);
      const slots = [0, 1, 2, 3, 4, 5].filter(slot => (mask & (1 << slot)) !== 0);
      const rows = [0, 1, 2, 3].map(axis => [
        ...slots.map(slot => (slot < 3 ? 1n : -1n) * points[slot]![axis]!),
        0n
      ]);
      rows.push(
        [...slots.map(slot => slot < 3 ? 1n : 0n), 1n],
        [...slots.map(slot => slot < 3 ? 0n : 1n), 1n]
      );
      const active = nonnegativeSolution(rows, slots.length);
      if (!active) continue;
      const weights = Array.from({ length: 6 }, () => ratio(0n, 1n));
      slots.forEach((slot, i) => { weights[slot] = active[i]!; });
      return weights;
    }
  }
  return undefined;
}

/**
 * Internal exact query for two affine triangles in parallel, translating planes
 * of R4 over normalized time [0, 1]. Vertices may move independently within
 * each plane. The supplied normal and finite binary64 endpoints are interpreted
 * as exact dyadics. If the planes meet at only one time, only that rational
 * time can contain contact, and exact barycentric feasibility decides it.
 * Coincident planes can contain subsequent in-plane events, so only a hit at
 * their initial time is resolved by this query.
 */
export function sweepParallelTriangles4(
  a: TriangleMotion4,
  b: TriangleMotion4,
  normal: ArrayLike<number>
): ParallelTriangleSweep4 {
  if (normal.length !== 4) return { status: 'invalid', reason: 'normal' };
  const components = Array.from(normal);
  if (!components.every(Number.isFinite) || components.every(component => component === 0)) {
    return { status: 'invalid', reason: 'normal' };
  }
  for (const { reference, start, end } of [a, b]) {
    if (reference.complex.ambientDim !== 4 || reference.vertexIndices.length !== 3 ||
        start.length !== 12 || end.length !== 12 ||
        !start.every(Number.isFinite) || !end.every(Number.isFinite)) {
      return { status: 'invalid', reason: 'geometry' };
    }
    if (inspectSourceSimplexReferenceN(reference).kind === 'retired') {
      return { status: 'invalid', reason: 'retired-source' };
    }
  }

  // Packed order is A0, B0, A1, B1. Scaling coordinates and normal by
  // independent positive powers of two leaves all gap signs and roots intact.
  const points = integerTriangles(a.start, b.start, a.end, b.end);
  const axis = toIntegers(components);
  const offsets: bigint[] = [];
  for (let i = 0; i < points.length; i += 3) {
    const offset = dot(points[i]!, axis);
    if (dot(points[i + 1]!, axis) !== offset || dot(points[i + 2]!, axis) !== offset) {
      return { status: 'unresolved', reason: 'nonparallel-planes' };
    }
    offsets.push(offset);
  }
  const startGap = offsets[1]! - offsets[0]!;
  const endGap = offsets[3]! - offsets[2]!;
  const coincident = startGap === 0n && endGap === 0n;
  if ((startGap > 0n && endGap > 0n) || (startGap < 0n && endGap < 0n)) return { status: 'clear' };

  const time = coincident ? ratio(0n, 1n) : ratio(startGap, startGap - endGap);
  const { numerator, denominator } = time;
  const atTime = points.slice(0, 6).map((point, i) =>
    point.map((value, axis) => value * (denominator - numerator) + points[i + 6]![axis]! * numerator)
  );
  const weights = intersectionWeights(atTime);
  if (!weights) return coincident ? { status: 'unresolved', reason: 'coincident-planes' } : { status: 'clear' };
  return {
    status: 'hit', time,
    referenceA: a.reference, referenceB: b.reference,
    weightsA: weights.slice(0, 3), weightsB: weights.slice(3)
  };
}
