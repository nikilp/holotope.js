import { inspectSourceSimplexReferenceN, type SourceSimplexReferenceN } from '@holotope/core';
import { ratio, reduceSystem, toIntegers, type TriangleSweepRational } from './source-simplex-pair-exact.js';
import { firstTranslationIntersection } from './source-simplex-pair-translation.js';

/** Affine motion of three source vertices in four spatial dimensions. */
export interface SourceTriangleMotion4 {
  /** A current source simplex reference with three ordered vertices in R4. */
  readonly reference: SourceSimplexReferenceN;
  /** Twelve vertex-major coordinates at time zero, in reference order. */
  readonly start: Float64Array;
  /** Twelve vertex-major coordinates at time one, in the same order. */
  readonly end: Float64Array;
}

/** Exact first contact, certified separation, or a reason the query could not decide. */
export type SourceTriangleSweepResult4 =
  | { readonly status: 'clear' }
  | {
      readonly status: 'hit';
      readonly time: TriangleSweepRational;
      readonly referenceA: SourceSimplexReferenceN;
      readonly referenceB: SourceSimplexReferenceN;
      readonly weightsA: readonly TriangleSweepRational[];
      readonly weightsB: readonly TriangleSweepRational[];
    }
  | { readonly status: 'unresolved'; readonly reason: 'nonparallel-planes' | 'coincident-planes' | 'unsupported-motion' }
  | { readonly status: 'invalid'; readonly reason: 'normal' | 'geometry' | 'retired-source' };

function integerTriangles(a: Float64Array, b: Float64Array, c: Float64Array, d: Float64Array) {
  const values = toIntegers([...a, ...b, ...c, ...d]);
  return Array.from({ length: 12 }, (_, i) => values.slice(4 * i, 4 * (i + 1)));
}

const dot = (a: readonly bigint[], b: readonly bigint[]) =>
  a.reduce((sum, component, i) => sum + component * b[i]!, 0n);

// A feasible pair of normalized barycentric vectors lies in a compact
// polytope and has a basic solution. Enumerating the seven nonempty supports
// on each triangle therefore decides feasibility in at most 49 small solves.
function intersectionWeights(points: readonly (readonly bigint[])[]): TriangleSweepRational[] | undefined {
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
      const { solution: active } = reduceSystem(rows, slots.length);
      if (!active || active.some(weight => weight.numerator < 0n)) continue;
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
  a: SourceTriangleMotion4,
  b: SourceTriangleMotion4,
  normal: ArrayLike<number>
): SourceTriangleSweepResult4 {
  const axis = normalComponents(normal);
  if (!axis) return { status: 'invalid', reason: 'normal' };
  return validateMotions(a, b) ?? sweepInParallelPlanes(a, b, integerTriangles(a.start, b.start, a.end, b.end), axis);
}

function normalComponents(normal: ArrayLike<number>): bigint[] | undefined {
  if (normal.length !== 4) return undefined;
  const components = Array.from(normal);
  if (!components.every(Number.isFinite) || components.every(component => component === 0)) return undefined;
  return toIntegers(components);
}

function validateMotions(a: SourceTriangleMotion4, b: SourceTriangleMotion4):
  Extract<SourceTriangleSweepResult4, { status: 'invalid' }> | undefined {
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
  return undefined;
}

function sweepInParallelPlanes(
  a: SourceTriangleMotion4, b: SourceTriangleMotion4, points: readonly bigint[][], axis: bigint[]
): SourceTriangleSweepResult4 {
  // Scaling coordinates and normal by independent positive powers of two
  // leaves all gap signs and roots intact.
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

/**
 * Find the earliest intersection of two affine source triangles in R4 over
 * normalized time [0, 1]. Each triangle can translate by its own constant
 * displacement, across arbitrary orientations. An optional fixed normal also
 * supports in-plane deformation when both triangles keep constant normal
 * offsets across their vertices at each endpoint.
 *
 * Coordinates are interpreted as exact binary64 dyadics. A hit returns a
 * reduced rational time and ordered exact barycentric weights on both source
 * features. Clear covers the whole interval. Treat unresolved as undecided;
 * this query supplies neither a clearance threshold nor collision response.
 */
export function sweepSourceTriangles4(
  a: SourceTriangleMotion4, b: SourceTriangleMotion4, normal?: ArrayLike<number>
): SourceTriangleSweepResult4 {
  const invalid = validateMotions(a, b);
  if (invalid) return invalid;
  const axis = normal === undefined ? undefined : normalComponents(normal);
  if (normal !== undefined && !axis) return { status: 'invalid', reason: 'normal' };

  const points = integerTriangles(a.start, b.start, a.end, b.end);
  const parallel = axis && sweepInParallelPlanes(a, b, points, axis);
  if (parallel?.status === 'hit' || parallel?.status === 'clear') return parallel;
  const translation = firstTranslationIntersection(points);
  if (translation?.status !== 'hit') {
    return translation ?? parallel ?? { status: 'unresolved', reason: 'unsupported-motion' };
  }
  return {
    status: 'hit', time: translation.time,
    referenceA: a.reference, referenceB: b.reference,
    weightsA: translation.weights.slice(0, 3), weightsB: translation.weights.slice(3)
  };
}
