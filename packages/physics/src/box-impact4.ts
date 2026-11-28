import { rotationMatrix, type VecN } from '@holotope/core';
import type { BoxImpactSweep4 } from './contact-pipeline4.js';
import { gjkDistance, type GjkResult } from './gjk.js';
import { boxRelativeTo, HyperboxSupportShape4, isBuiltInBox } from './hyperbox4.js';
import type { HyperboxContactOptions4 } from './hyperbox-contact4.js';
import { hyperboxSat4 } from './hyperbox-sat4.js';
import { HyperplaneColliderN } from './hyperplane-collider.js';

/** Convert the squared-length support residual to the possible excess of
 * the witness distance over its separating-plane gap. */
export function looseBoxWitness4(query: GjkResult, band: number): boolean {
  return query.status === 'separated' && query.distance > band &&
    (query.termination.supportGap >= query.distance * (query.distance - band) ||
     query.termination.supportGap > 64 * Number.EPSILON * query.distance * Math.max(1, query.distance));
}

export function boxBridgeGap4(
  a: HyperboxSupportShape4, b: HyperboxSupportShape4, options: HyperboxContactOptions4,
  cap: number, cast?: { readonly pointA: VecN; readonly pointB: VecN }
): number | undefined {
  if (hyperboxSat4(a, b, options).status !== 'separated') return undefined;
  const rounding = geometryRoundingEnvelope4(a, b);
  if (rounding > cap) return undefined;
  const worldGap = measuredBoxGap4(a, b, rounding, cap, cast);
  if ((worldGap !== undefined && worldGap <= cap) || !isBuiltInBox(a) || !isBuiltInBox(b)) return worldGap;

  // Re-clamp witnesses to the represented event poses in A's frame. The
  // subtraction forming B's centre costs at most epsilon times its relative
  // magnitude. Refuse caps below world-coordinate resolution above.
  const origin = a.center;
  const localA = boxRelativeTo(a, origin), localB = boxRelativeTo(b, origin);
  const localRounding = geometryRoundingEnvelope4(localA, localB) + 2 * Number.EPSILON * localB.center.length();
  if (localRounding >= rounding) return worldGap;
  return measuredBoxGap4(localA, localB, localRounding, cap, cast && {
    pointA: cast.pointA.clone().sub(origin), pointB: cast.pointB.clone().sub(origin)
  });
}

function measuredBoxGap4(
  a: HyperboxSupportShape4, b: HyperboxSupportShape4, rounding: number, cap: number,
  cast?: { readonly pointA: VecN; readonly pointB: VecN }
): number | undefined {
  const query = gjkDistance(a, b);
  const gap = (p: VecN, q: VecN) => clampIntoHyperbox4(a, p).distanceTo(clampIntoHyperbox4(b, q)) + rounding;
  if (query.status !== 'iteration-limit') {
    const measured = gap(query.closestPointA, query.closestPointB);
    if (measured <= cap) return measured;
  }
  // The cast can have a better pair of witnesses. Re-clamp both at this
  // response pose, even when their original cast fraction was later.
  return cast && gap(cast.pointA, cast.pointB);
}

/**
 * Declared absolute rounding envelope for one evaluation of SAT, a support
 * distance, or a box clamp in R4: 64 machine epsilons times the coordinate
 * magnitude involved (each box's centre norm plus its summed half extents; a
 * plane's offset). These evaluations are short sums of products of unit
 * vectors with coordinates of that magnitude, whose rounding error is a small
 * multiple of epsilon times it; 64 leaves a wide margin. Away from the
 * origin it grows: at 1e6 world units it exceeds the default 1e-8 bridge
 * cap, so such a contact is never bridged.
 */
export function geometryRoundingEnvelope4(
  shapeA: HyperboxSupportShape4,
  shapeB: HyperboxSupportShape4 | HyperplaneColliderN
): number {
  const magnitude = (shape: HyperboxSupportShape4 | HyperplaneColliderN): number => {
    if (shape instanceof HyperplaneColliderN) return Math.abs(shape.offset);
    let extents = 0;
    for (const extent of shape.halfExtents) extents += extent;
    return shape.transform.position.length() + extents;
  };
  return 64 * Number.EPSILON * Math.max(1, magnitude(shapeA) + magnitude(shapeB));
}

/** The closest point of a box to `point`: clamped in the box's own frame. */
function clampIntoHyperbox4(shape: HyperboxSupportShape4, point: VecN): VecN {
  const local = shape.transform.inverse().applyToPoint(point);
  for (let axis = 0; axis < 4; axis++) {
    const extent = shape.halfExtents[axis]!;
    local.data[axis] = Math.min(extent, Math.max(-extent, local.data[axis]!));
  }
  return shape.transform.applyToPoint(local);
}

/** A point in each box gives an upper bound on the physical gap. A strict
 * interior point can also witness overlap at zero distance tolerance. */
export function boxBandWitness4(
  a: HyperboxSupportShape4, b: HyperboxSupportShape4, band: number, motionRounding: number
): { pointA: VecN; pointB: VecN; interior: boolean } | undefined {
  const margin = motionRounding + geometryRoundingEnvelope4(a, b);
  for (const [source, target] of [[a, b], [b, a]] as const) {
    const inverse = target.transform.inverse();
    const orthogonal = rotationMatrix(target.transform.rotation).orthogonalityError() <= 8 * Number.EPSILON;
    // Alternating projections from the other box's centre handle parallel
    // faces whose corners all fall outside the opposing face.
    const probes = [clampIntoHyperbox4(source, target.center), ...source.enumerateVertices().map(v => v.point)];
    for (const point of probes) {
      const local = inverse.applyToPoint(point);
      const interior = orthogonal && local.data.every((v, i) => Math.abs(v) + margin < target.halfExtents[i]!);
      const other = interior ? point.clone() : clampIntoHyperbox4(target, point);
      if (interior || point.distanceTo(other) + margin <= band) {
        return source === a ? { pointA: point, pointB: other, interior } : { pointA: other, pointB: point, interior };
      }
    }
  }
  return undefined;
}

type BoxPair4 = readonly [HyperboxSupportShape4, HyperboxSupportShape4];

/** Check the first physical crossings on the unchanged free paths after the
 * shared bridge pose. Interpolation merely proposes where to look. */
export function shareBoxCrossing4(a: BoxImpactSweep4, b: BoxImpactSweep4, start: number, cap: number): boolean {
  if (!a.centered || !b.centered || !(a.speed > 0 && b.speed > 0)) return false;
  const probe = Math.min(1, start + 8 * cap / Math.max(a.speed, b.speed));
  const entryGap = hyperboxSat4(...a.start, { contactTolerance: 0 }).signedAxisDistance;
  const probeGap = hyperboxSat4(...a.at(probe), { contactTolerance: 0 }).signedAxisDistance;
  if (!(entryGap > 0 && probeGap < 0)) return false;
  const estimate = start + (probe - start) * entryGap / (entryGap - probeGap);
  // Limit the whole bracket's relative travel in each pair to its own scale,
  // independently of the much larger caller-configurable bridge distance.
  const maxWidth = Math.min(...[a, b].map(pair =>
    Math.min(cap, 1024 * Number.EPSILON * pair.radius) / pair.speed));
  // Leave room for rounding both endpoints of a fraction in [0, 1].
  const halfWidth = maxWidth / 2 - Number.EPSILON;
  const lo = estimate - halfWidth, hi = estimate + halfWidth;
  if (!(start < lo && lo < hi && hi <= probe)) return false;
  return [a, b].every(pair => {
    const upper = pair.at(hi);
    const margin = geometryRoundingEnvelope4(...upper) + pair.poseRounding;
    return (containsVertex(upper[0], upper[1], margin) || containsVertex(upper[1], upper[0], margin)) &&
      boxFacesSeparateInterval4(pair.start, pair.at(lo), pair, lo - start, 0);
  });
}

function containsVertex(box: HyperboxSupportShape4, other: HyperboxSupportShape4, margin: number): boolean {
  if (rotationMatrix(box.transform.rotation).orthogonalityError() > 8 * Number.EPSILON) return false;
  const inverse = box.transform.inverse();
  return other.enumerateVertices().some(({ point }) =>
    inverse.applyToPoint(point).data.every((value, i) => Math.abs(value) + margin < box.halfExtents[i]!));
}

/** A common signed material face separates the boxes throughout this prefix.
 * For every vertex difference d and rotating face normal n, (n·d)'' is
 * bounded by |n''||d| + 2|n'||d'| + |d''|. Every projected gap therefore
 * stays above its endpoint chord minus M h²/8, including at support changes. */
export function boxFacesSeparateInterval4(
  start: BoxPair4, end: BoxPair4,
  bounds: Pick<BoxImpactSweep4, 'radius' | 'speed' | 'spin' | 'acceleration' | 'poseRounding'>,
  duration: number, target: number
): boolean {
  const centers = start[0].center.sub(start[1].center);
  const reach = centers.length() + bounds.radius + bounds.speed * duration;
  const curvature = bounds.spin ** 2 * reach + 2 * bounds.spin * bounds.speed + bounds.acceleration;
  const allowance = Math.max(geometryRoundingEnvelope4(...start), geometryRoundingEnvelope4(...end)) +
    bounds.poseRounding + target;
  const gap = (boxes: BoxPair4, axis: VecN) => {
    const minimum = boxes[0].support(axis.clone().multiplyScalar(-1)).point;
    return axis.dot(minimum.sub(boxes[1].support(axis).point));
  };
  return start.some((box, side) => {
    const endAxes = end[side]!.worldAxes();
    return box.worldAxes().some((axis, i) => {
      const sign = centers.dot(axis) < 0 ? -1 : 1;
      const first = gap(start, axis.normalize().multiplyScalar(sign)) - allowance;
      if (!(first > 0)) return false;
      const last = gap(end, endAxes[i]!.normalize().multiplyScalar(sign)) - allowance;
      if (!(last > 0)) return false;
      const bend = curvature * duration ** 2 / 2;
      // The minimum of the lower quadratic is at an endpoint if its
      // slope does not change sign.
      if (Math.abs(last - first) >= bend) return true;
      const u = 0.5 + (first - last) / (2 * bend);
      return (1 - u) * first + u * last > bend * u * (1 - u);
    });
  });
}
