import { units, roundedRatio } from '../math/binary64.js';

/** An (N−2)-sphere in the hyperplane through center perpendicular to normal. */
export interface RoundSphereN {
  /** Ambient coordinates, length N ≥ 3. */
  readonly center: ArrayLike<number>;
  /** Orients the spanning (N−1)-ball. Need not have unit length. */
  readonly normal: ArrayLike<number>;
  /** Positive Euclidean radius of the sphere in that plane. */
  readonly radius: number;
}

/** One contribution to the oriented intersection count with a spanning ball. */
export interface RoundSphereCrossingN {
  /** Starting vertex of the edge; the last edge wraps to vertex zero. */
  readonly edge: number;
  /** Fraction along the edge, rounded to binary64 after classification. */
  readonly t: number;
  /** +1 going from the negative to the nonnegative side; −1 in reverse. */
  readonly sign: 1 | -1;
}

/** Contact with the sphere itself leaves the linking number undefined. */
export type RoundSphereLinkN =
  | { readonly status: 'contact'; readonly edge: number }
  | {
      readonly status: 'disjoint';
      readonly linkingNumber: number;
      readonly crossings: readonly RoundSphereCrossingN[];
    };

function dot(a: bigint[], b: bigint[]): bigint {
  let sum = 0n;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum;
}

// For a coplanar segment the maximum squared distance is at an endpoint.
// An exterior pair can still meet the sphere at an interior minimum or twice.
function coplanarContact(a: bigint[], b: bigint[], rr: bigint): boolean {
  const aa = dot(a, a) - rr,
    bb = dot(b, b) - rr;
  if (aa < 0n && bb < 0n) return false;
  if (aa <= 0n || bb <= 0n) return true;
  const d = b.map((v, i) => v - a[i]!);
  const dd = dot(d, d),
    u = -dot(a, d);
  return u > 0n && u < dd && aa * dd <= u * u;
}

/**
 * Link an oriented polygonal loop with a round codimension-two sphere in R^N.
 * The last vertex connects implicitly to the first. Repeated vertices and
 * self-crossings of the loop are allowed. A zero count is algebraic cancellation,
 * not a general unlinking certificate. Only a round sphere is supported.
 *
 * Predicates are exact on finite binary64 input. Plane vertices belong to the
 * nonnegative side, so a touch inside the ball can contribute an opposite pair.
 * A coplanar run contributes only through its adjacent noncoplanar edges.
 * Report boundary contact even for tangencies or edges contained in the plane.
 *
 * @param vertices Ordered loop vertices (at least three), each of dimension N.
 * @param sphere Round sphere and orientation of its spanning ball.
 * @returns The first contacting edge in traversal order, or the signed number and its witnesses.
 */
export function linkRoundSphereN(
  vertices: readonly ArrayLike<number>[],
  sphere: RoundSphereN,
): RoundSphereLinkN {
  const n = sphere.center.length;
  if (!Number.isSafeInteger(n) || n < 3 || vertices.length < 3)
    throw new RangeError('Expected N ≥ 3 and at least three vertices');
  function vector(v: ArrayLike<number>): bigint[] {
    if (v.length !== n) throw new RangeError('Inconsistent dimension');
    return Array.from({ length: n }, (_, i) => {
      const value = v[i]!;
      if (!Number.isFinite(value)) throw new RangeError('Non-finite coordinate');
      return units(value);
    });
  }
  if (!Number.isFinite(sphere.radius) || sphere.radius <= 0)
    throw new RangeError('Expected positive finite radius');
  const center = vector(sphere.center),
    normal = vector(sphere.normal);
  if (normal.every((v) => v === 0n)) throw new RangeError('Zero normal');
  const rr = units(sphere.radius) ** 2n;
  const points = vertices.map((v) => vector(v).map((x, i) => x - center[i]!));
  const sides = points.map((p) => dot(p, normal));
  const crossings: RoundSphereCrossingN[] = [];
  let linkingNumber = 0;
  for (let edge = 0; edge < points.length; edge++) {
    const next = (edge + 1) % points.length;
    const a = points[edge]!,
      b = points[next]!,
      u = sides[edge]!,
      v = sides[next]!;
    if ((u > 0n && v > 0n) || (u < 0n && v < 0n)) continue;
    if (u === 0n && v === 0n) {
      if (coplanarContact(a, b, rr)) return { status: 'contact', edge };
      continue;
    }
    // Clear the denominator of the squared radius test before comparing.
    const q = b.map((x, i) => u * x - v * a[i]!);
    const delta = u - v,
      radial = dot(q, q) - rr * delta * delta;
    if (radial === 0n) return { status: 'contact', edge };
    if (radial > 0n || u < 0n === v < 0n) continue;
    const sign = u < 0n ? 1 : -1;
    const t = delta > 0n ? roundedRatio(u, delta) : roundedRatio(-u, -delta);
    crossings.push({ edge, sign, t });
    linkingNumber += sign;
  }
  return { status: 'disjoint', linkingNumber, crossings };
}
