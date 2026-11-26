import {
  Rotor4,
  TransformN,
  VecN
} from '@holotope/core';
import {
  gjkDistance,
  type GjkOptions,
  type GjkResult,
  type GjkWarmStartN
} from './gjk.js';
import {
  HyperplaneColliderN,
  querySupportShapeHyperplane,
  type HyperplaneQueryResult
} from './hyperplane-collider.js';
import {
  convexLinearCastN,
  type ConvexLinearCastOptionsN,
  type LinearCastReasonN,
  type LinearCastStatusN
} from './linear-cast.js';
import { angularVelocityOperatorNorm4 } from './orientation-coordinates4.js';
import { HyperboxSupportShape4, isBuiltInBox } from './hyperbox4.js';
import { boxBandWitness4, boxFacesSeparateInterval4, looseBoxWitness4 } from './box-impact4.js';
import { hyperboxSat4 } from './hyperbox-sat4.js';
import { RigidTrajectory4 } from './rigid-trajectory4.js';
import {
  GlomeSupportShapeN,
  RoundedSupportShapeN,
  TransformedSupportShapeN,
  supportShapeVerticesN,
  type SupportFeatureId,
  type SupportShapeN,
  type SupportVertexN
} from './support-shape.js';

export interface RigidCastMotion4 {
  readonly trajectory: RigidTrajectory4;
  /** Inferred for auditable built-ins; required for opaque support functions. */
  readonly boundingRadius?: number;
}

export interface RigidCastTraceEntry4 {
  readonly iteration: number;
  readonly time: number;
  readonly distance: number;
  readonly closingSpeedBound: number | null;
  readonly advance: number | null;
  /** Rounded-down support-plane gap at a stalled or inconclusive box distance query. */
  readonly separationLowerBound?: number;
  /** Lower bound on the fixed-axis gap throughout a longer, curvature-bounded step. */
  readonly intervalSeparationLowerBound?: number;
}

/**
 * Result of casting one convex R⁴ shape against another under rigid motion.
 *
 * `status` decides which of the remaining fields carry an answer:
 *
 * | status | `hit` | `time` |
 * | --- | --- | --- |
 * | `impact` | `true` | time of impact |
 * | `miss` | `false` | `null` |
 * | `initial-overlap` | `true` | `0` |
 * | `indeterminate` | `null` | `null` |
 *
 * `safeTime` is the one time field always worth reading: motion up to it is
 * proven free of contact whatever the status, so a caller that cannot use an
 * indeterminate result can still advance that far and re-cast.
 *
 * An `indeterminate` status is a refusal, not a miss: the conservative
 * advancement hit an iteration or stall limit before deciding, and `reason`
 * says which. Treating it as a miss is how a tunnelling bug is written.
 */
export interface ConvexRigidCastResult4 {
  /** Discriminant, for narrowing a union of cast results. */
  readonly kind: 'rigid-convex';
  /** What the cast established; see the table above. */
  readonly status: LinearCastStatusN;
  /** Why it stopped — the separating condition met, or the limit reached. */
  readonly reason: LinearCastReasonN;
  /** `null` when the cast did not decide. */
  readonly hit: boolean | null;
  /** Time of impact in the cast's parameter, `null` unless one was found. */
  readonly time: number | null;
  /** Motion is proven contact-free up to here regardless of `status`. */
  readonly safeTime: number;
  /** Final GJK distance estimate, or the verified point-pair distance for a box contact recovered geometrically. */
  readonly distance: number;
  /** Separating direction from B toward A. Null when none was determined. */
  readonly normal: VecN | null;
  /** World-space witness on A. A recovered box contact can improve on the final GJK witnesses. */
  readonly pointA: VecN;
  /** Final world-space witness on B. On a refused query it need not be closest. */
  readonly pointB: VecN;
  /** Conservative-advancement steps taken. */
  readonly iterations: number;
  /** GJK iterations summed across those steps; the cost of the cast. */
  readonly gjkIterations: number;
  /** Radius bounding A about its centre of rotation, as used in the bound. */
  readonly boundingRadiusA: number;
  /** The same for B. */
  readonly boundingRadiusB: number;
  /** Bound on A's angular speed; with the radius it bounds how fast the
   * shapes can close, which is what makes the advancement conservative. */
  readonly angularSpeedBoundA: number;
  /** The same for B. */
  readonly angularSpeedBoundB: number;
  /** The GJK query the result was read from, for inspecting the witness. */
  readonly finalQuery: GjkResult;
  /** Per-iteration record, present only when tracing was requested. */
  readonly trace?: readonly RigidCastTraceEntry4[];
}

/**
 * Result of casting one convex R⁴ shape against an infinite hyperplane under
 * rigid motion. `status` decides the other fields exactly as it does for a
 * convex pair, and `safeTime` is likewise always meaningful.
 *
 * No GJK runs here — distance to a hyperplane is a support query — so
 * `gjk-iteration-limit` cannot be the reason, and the type says so.
 */
export interface HyperplaneRigidCastResult4 {
  /** Discriminant, for narrowing a union of cast results. */
  readonly kind: 'rigid-hyperplane';
  /** What the cast established. */
  readonly status: LinearCastStatusN;
  /** Why it stopped; a GJK limit is not among the possibilities. */
  readonly reason: Exclude<LinearCastReasonN, 'gjk-iteration-limit'>;
  /** `null` when the cast did not decide. */
  readonly hit: boolean | null;
  /** Time of impact, `null` unless one was found. */
  readonly time: number | null;
  /** Motion is proven contact-free up to here regardless of `status`. */
  readonly safeTime: number;
  /** Signed separation at the final query; negative once the shape crosses. */
  readonly distance: number;
  /** The plane's unit normal, which is fixed and so never null here. */
  readonly normal: VecN;
  /** Deepest point of the shape toward the plane, in world coordinates. */
  readonly pointOnShape: VecN;
  /** Its projection onto the plane. */
  readonly pointOnPlane: VecN;
  /** Which support feature `pointOnShape` came from, for warm-starting. */
  readonly featureId: SupportFeatureId;
  /** Conservative-advancement steps taken. */
  readonly iterations: number;
  /** Radius bounding the shape about its centre of rotation. */
  readonly boundingRadius: number;
  /** Bound on the shape's angular speed, which with the radius bounds how
   * fast it can approach the plane. */
  readonly angularSpeedBound: number;
  /** The support query the result was read from. */
  readonly finalQuery: HyperplaneQueryResult;
  /** Per-iteration record, present only when tracing was requested. */
  readonly trace?: readonly RigidCastTraceEntry4[];
}

interface ResolvedRigidCastMotion4 {
  trajectory: RigidTrajectory4;
  boundingRadius: number;
  geometricRadius: number;
  angularSpeedBound: number;
}

interface ResolvedRigidCastOptions4 {
  maxIterations: number;
  targetDistance: number;
  distanceTolerance: number;
  timeTolerance: number;
  speedTolerance: number;
  gjkOptions: Omit<
    GjkOptions,
    'absoluteTolerance' | 'warmStart' | 'signOracle'
  >;
  recordTrace: boolean;
}

/**
 * Exact pivot radius for auditable built-in supports, or null for an opaque
 * support function without a finite vertex enumeration.
 */
export function supportShapeBoundingRadius4(
  shape: SupportShapeN,
  pivot: VecN | ArrayLike<number> = shape.center
): number | null {
  if (shape.dim !== 4) {
    throw new Error('supportShapeBoundingRadius4: shape must be R4');
  }
  const center = vector4(pivot, 'pivot', 'supportShapeBoundingRadius4');
  if (shape instanceof GlomeSupportShapeN) {
    return center.distanceTo(shape.center) + shape.radius;
  }
  if (shape instanceof RoundedSupportShapeN) {
    const source = supportShapeBoundingRadius4(shape.source, center);
    return source === null ? null : source + shape.margin;
  }
  if (shape instanceof TransformedSupportShapeN) {
    const localPivot = shape.transform.inverse().applyToPoint(center);
    return supportShapeBoundingRadius4(shape.source, localPivot);
  }
  if (isBuiltInBox(shape)) {
    const origin = commonBoxOrigin(Math.max(...shape.halfExtents), [shape.transform.position, center]);
    if (origin) {
      shape = boxRelativeTo(shape, origin);
      center.sub(origin);
    }
  }
  const vertices = supportShapeVerticesN(shape);
  if (vertices === undefined) return null;
  let radius = 0;
  for (const vertex of vertices) {
    radius = Math.max(radius, vertex.point.distanceTo(center));
  }
  return radius;
}

/** Conservative advancement for two explicit constant-generator R4 paths. */
export function convexRigidCast4(
  shapeA: SupportShapeN,
  motionA: RigidCastMotion4,
  shapeB: SupportShapeN,
  motionB: RigidCastMotion4,
  options: ConvexLinearCastOptionsN = {}
): ConvexRigidCastResult4 {
  if (shapeA.dim !== 4 || shapeB.dim !== 4) {
    throw new Error('convexRigidCast4: both shapes must be R4');
  }
  if ((options.targetDistance ?? 0) === 0 && isBuiltInBox(shapeA) && isBuiltInBox(shapeB) &&
      motionA.trajectory.constructor === RigidTrajectory4 && motionB.trajectory.constructor === RigidTrajectory4 &&
      (motionA.trajectory.angularDisplacementWorld.coeffs.some(x => x !== 0) ||
       motionB.trajectory.angularDisplacementWorld.coeffs.some(x => x !== 0))) {
    const origin = commonBoxOrigin(Math.max(...shapeA.halfExtents, ...shapeB.halfExtents), [
      shapeA.transform.position, shapeB.transform.position,
      motionA.trajectory.start.position, motionB.trajectory.start.position
    ]);
    if (origin) {
      const local = castInFrame(
        boxRelativeTo(shapeA, origin), motionRelativeTo(motionA, origin),
        boxRelativeTo(shapeB, origin), motionRelativeTo(motionB, origin), options
      );
      const query = local.finalQuery;
      return {
        ...local,
        pointA: local.pointA.clone().add(origin),
        pointB: local.pointB.clone().add(origin),
        finalQuery: {
          ...query,
          closestPointA: query.closestPointA.clone().add(origin),
          closestPointB: query.closestPointB.clone().add(origin),
          simplex: query.simplex.map(v => ({
            ...v, pointA: v.pointA.clone().add(origin), pointB: v.pointB.clone().add(origin)
          }))
        }
      };
    }
  }
  return castInFrame(shapeA, motionA, shapeB, motionB, options);
}

// On each shifted axis all inputs have the same sign and lie within a
// factor of two. Subtracting the shared coordinate is then exact in Float64.
// Only change frames when the common part dwarfs the boxes and their spread.
function commonBoxOrigin(extent: number, positions: readonly VecN[]): VecN | undefined {
  const scale = 256 * extent;
  if (!positions[0]!.data.some(x => Math.abs(x) > scale)) return undefined;
  const origin = VecN.zero(4);
  let needsLocalFrame = false;
  for (let i = 0; i < 4; i++) {
    let low = Infinity, high = -Infinity;
    for (const position of positions) {
      low = Math.min(low, position.data[i]!);
      high = Math.max(high, position.data[i]!);
    }
    const nearest = low > 0 ? low : high < 0 ? high : 0;
    const magnitude = Math.abs(nearest);
    if (magnitude >= high - low) origin.data[i] = nearest;
    if (magnitude > Math.max(scale, 256 * (high - low))) needsLocalFrame = true;
  }
  return needsLocalFrame ? origin : undefined;
}

function boxRelativeTo(box: HyperboxSupportShape4, origin: VecN): HyperboxSupportShape4 {
  return new HyperboxSupportShape4(box.halfExtents,
    new TransformN(4, box.transform.rotation, box.center.sub(origin)));
}

function motionRelativeTo(motion: RigidCastMotion4, origin: VecN): RigidCastMotion4 {
  const { start, linearDisplacement, angularDisplacementWorld } = motion.trajectory;
  return { ...motion, trajectory: new RigidTrajectory4({
    start: new TransformN(4, start.rotation, start.position.clone().sub(origin)),
    linearDisplacement, angularDisplacementWorld
  }) };
}

function castInFrame(
  shapeA: SupportShapeN, motionA: RigidCastMotion4, shapeB: SupportShapeN, motionB: RigidCastMotion4,
  options: ConvexLinearCastOptionsN
): ConvexRigidCastResult4 {
  const resolved = resolveOptions(options, 'convexRigidCast4');
  const resolvedA = resolveMotion(shapeA, motionA, 'motionA');
  const resolvedB = resolveMotion(shapeB, motionB, 'motionB');
  if (
    resolvedA.angularSpeedBound === 0 &&
    resolvedB.angularSpeedBound === 0
  ) {
    const linear = convexLinearCastN(
      shapeA,
      resolvedA.trajectory.linearDisplacement,
      shapeB,
      resolvedB.trajectory.linearDisplacement,
      options
    );
    return {
      kind: 'rigid-convex',
      status: linear.status,
      reason: linear.reason,
      hit: linear.hit,
      time: linear.time,
      safeTime: linear.safeTime,
      distance: linear.distance,
      normal: linear.normal?.clone() ?? null,
      pointA: linear.pointA.clone(),
      pointB: linear.pointB.clone(),
      iterations: linear.iterations,
      gjkIterations: linear.gjkIterations,
      boundingRadiusA: resolvedA.boundingRadius,
      boundingRadiusB: resolvedB.boundingRadius,
      angularSpeedBoundA: 0,
      angularSpeedBoundB: 0,
      finalQuery: linear.finalQuery,
      ...(linear.trace
        ? {
            trace: linear.trace.map((entry) => ({
              iteration: entry.iteration,
              time: entry.time,
              distance: entry.distance,
              closingSpeedBound: entry.closingSpeed,
              advance: entry.advance
            }))
          }
        : {})
    };
  }
  const movedA = new RigidTrajectorySupportShape4(shapeA, resolvedA.trajectory);
  const movedB = new RigidTrajectorySupportShape4(shapeB, resolvedB.trajectory);
  const relativeDisplacement = resolvedA.trajectory.linearDisplacement.clone()
    .sub(resolvedB.trajectory.linearDisplacement);
  const angularClosingBound = resolvedA.angularSpeedBound *
    resolvedA.boundingRadius + resolvedB.angularSpeedBound *
    resolvedB.boundingRadius;
  const trace: RigidCastTraceEntry4[] | undefined = resolved.recordTrace
    ? []
    : undefined;
  let time = 0;
  let safeTime = 0;
  let previousNormal: VecN | null = null;
  let warmStart: GjkWarmStartN | undefined;
  let totalGjkIterations = 0;
  const ordinaryBoxes = isBuiltInBox(shapeA) && isBuiltInBox(shapeB);
  const faceBounds = ordinaryBoxes ? materialFaceBounds4(resolvedA, resolvedB, relativeDisplacement.length()) : undefined;
  const band = resolved.targetDistance + resolved.distanceTolerance;
  let previousBoxGap = false;
  let previousClearance = Infinity;
  let initialDistance = 0;
  let extendingOpenMotion = false;
  const gjkOptions = { ...resolved.gjkOptions, absoluteTolerance: resolved.distanceTolerance };
  let finalQuery: GjkResult | undefined;

  for (let iteration = 0; iteration <= resolved.maxIterations; iteration++) {
    movedA.setTime(time);
    movedB.setTime(time);
    const query = gjkDistance(movedA, movedB, {
      ...gjkOptions,
      ...(warmStart ? { warmStart } : {})
    });
    finalQuery = query;
    totalGjkIterations += query.iterations;
    if (iteration === 0) initialDistance = query.distance;
    const looseWitness = ordinaryBoxes && looseBoxWitness4(query, band);
    const initialBandPossible = time === 0 && looseWitness &&
      query.distance - query.termination.supportGap / query.distance <= band;
    const weakPlane = looseWitness && faceBounds && !coversWitnessStep4(movedA, movedB, shapeA, shapeB,
      faceBounds, query, relativeDisplacement, angularClosingBound, time, resolved);
    const duplicate = query.termination.reason === 'duplicate-support' && resolved.targetDistance === 0;
    const returningAtBand = extendingOpenMotion &&
      (query.intersects || query.distance <= band || (duplicate && query.status === 'iteration-limit'));
    const measuredGap = duplicate || weakPlane || initialBandPossible || returningAtBand
      ? boxSeparation4(movedA, movedB, query, resolvedA, resolvedB, band) : undefined;
    if (ordinaryBoxes && measuredGap && measuredGap.lower <= band && (weakPlane || initialBandPossible || returningAtBand)) {
      const witnessHere = () => boxBandWitness4(
        movedA.boxAtCurrentPose(shapeA), movedB.boxAtCurrentPose(shapeB), band, measuredGap.rounding);
      let witness = witnessHere();
      let witnessQuery = query;
      let witnessIteration = iteration;
      // At the tolerance boundary a rounded distance can read zero while the
      // material points still have a positive gap. On a return, look one
      // conservative speed step ahead for a pair that actually fits the band.
      // If that fails, keep the original query and iteration budget.
      if (!witness && returningAtBand && iteration < resolved.maxIterations && measuredGap.lower > 0) {
        const step = measuredGap.lower / measuredGap.speedBound;
        const next = time + step;
        if (step > resolved.timeTolerance && next > time && next <= 1) {
          movedA.setTime(next);
          movedB.setTime(next);
          witness = witnessHere();
          if (witness) {
            trace?.push({ iteration, time, distance: query.distance, closingSpeedBound: measuredGap.speedBound,
              separationLowerBound: measuredGap.lower, advance: step });
            time = next;
            witnessIteration++;
            witnessQuery = gjkDistance(movedA, movedB, { ...gjkOptions, warmStart: query.warmStart });
            totalGjkIterations += witnessQuery.iterations;
          } else {
            movedA.setTime(time);
            movedB.setTime(time);
          }
        }
      }
      if (witness) {
        trace?.push({ iteration: witnessIteration, time, distance: witnessQuery.distance, closingSpeedBound: null, advance: null });
        const initial = time === 0 && witness.interior;
        const hit = convexResult(initial ? 'initial-overlap' : 'impact', initial ? 'initial-overlap' : 'contact-band',
          true, time, time, measuredGap.axis, witnessIteration + 1, totalGjkIterations, witnessQuery, resolvedA, resolvedB, trace);
        return { ...hit, distance: witness.pointA.distanceTo(witness.pointB), pointA: witness.pointA, pointB: witness.pointB };
      }
      if (weakPlane) {
        trace?.push({ iteration, time, distance: query.distance, closingSpeedBound: null, advance: null,
          separationLowerBound: measuredGap.lower });
        return convexResult('indeterminate', 'advancement-stalled', null, null, safeTime, measuredGap.axis,
          iteration + 1, totalGjkIterations, query, resolvedA, resolvedB, trace);
      }
    }
    const boxGap = duplicate || weakPlane ? measuredGap : undefined;
    if (query.status === 'iteration-limit' && !(boxGap && boxGap.lower > resolved.distanceTolerance)) {
      trace?.push({
        iteration,
        time,
        distance: query.distance,
        closingSpeedBound: null,
        advance: null
      });
      return convexResult(
        'indeterminate',
        'gjk-iteration-limit',
        null,
        null,
        safeTime,
        previousNormal,
        iteration + 1,
        totalGjkIterations,
        query,
        resolvedA,
        resolvedB,
        trace
      );
    }
    if (!boxGap && (query.intersects || query.distance <= resolved.targetDistance + resolved.distanceTolerance)) {
      trace?.push({
        iteration,
        time,
        distance: query.intersects ? 0 : query.distance,
        closingSpeedBound: null,
        advance: null
      });
      const initial = time === 0 && query.intersects;
      return convexResult(
        initial ? 'initial-overlap' : 'impact',
        initial ? 'initial-overlap' : 'contact-band',
        true,
        time,
        time,
        query.normal ?? previousNormal,
        iteration + 1,
        totalGjkIterations,
        query,
        resolvedA,
        resolvedB,
        trace
      );
    }
    const normal = boxGap?.axis ?? query.normal;
    if (!normal) {
      throw new Error('convexRigidCast4: separated GJK result has no normal');
    }
    previousNormal = normal.clone();
    const closingSpeedBound = boxGap?.speedBound ??
      (-normal.dot(relativeDisplacement) + angularClosingBound);
    if (closingSpeedBound <= (boxGap ? 0 : resolved.speedTolerance)) {
      trace?.push({
        iteration,
        time,
        distance: query.distance,
        closingSpeedBound,
        advance: null
      });
      return convexResult(
        'miss',
        'separating-motion',
        false,
        null,
        1,
        normal,
        iteration + 1,
        totalGjkIterations,
        query,
        resolvedA,
        resolvedB,
        trace
      );
    }
    const clearance = (boxGap?.lower ?? query.distance) - resolved.targetDistance;
    const speedStep = clearance / closingSpeedBound;
    // Try the extra support calls if a stall repeats or the previous step
    // closed less than an eighth of the gap with most of the horizon ahead.
    // These thresholds schedule an attempt; only geometry admits a step.
    let intervalGap = previousBoxGap && resolved.targetDistance === 0 ? boxGap : undefined;
    if (query.status === 'separated' && resolved.targetDistance === 0 &&
        clearance >= 0.875 * previousClearance && speedStep < (1 - time) / 4) {
      intervalGap = boxSeparation4(movedA, movedB, query, resolvedA, resolvedB, resolved.distanceTolerance);
    }
    const interval = intervalGap && intervalGap.lower > resolved.distanceTolerance
      ? separatedBoxInterval(movedA, movedB, intervalGap, time, speedStep, resolved.distanceTolerance)
      : undefined;
    previousBoxGap = boxGap !== undefined;
    previousClearance = clearance;
    let advance = interval?.step ?? speedStep;
    // If the gap has opened and the current pace would exhaust the cast
    // budget, try a plane that turns with the box. The distance trend only
    // selects trials. A curvature bound decides every accepted interval.
    if (faceBounds && ordinaryBoxes && resolved.targetDistance === 0 && iteration >= 4 &&
        advance * Math.max(1, resolved.maxIterations - iteration) < 1 - time && query.status === 'separated' &&
        (extendingOpenMotion || query.distance >= initialDistance ||
          (iteration >= resolved.maxIterations / 2 && query.distance >= initialDistance / 2))) {
      movedA.setTime(time);
      movedB.setTime(time);
      const start = [movedA.boxAtCurrentPose(shapeA), movedB.boxAtCurrentPose(shapeB)] as const;
      // A failed long trial says nothing about its prefix. Shorten the
      // horizon and test the same material face at both ends of each trial.
      let step = 1 - time;
      for (let trial = 0; trial < 12 && step > advance; trial++, step *= 0.25) {
        movedA.setTime(time + step);
        movedB.setTime(time + step);
        const end = [movedA.boxAtCurrentPose(shapeA), movedB.boxAtCurrentPose(shapeB)] as const;
        if (boxFacesSeparateInterval4(start, end, faceBounds, step, band)) {
          if (step === 1 - time) {
            trace?.push({ iteration, time, distance: query.distance, closingSpeedBound, advance: step });
            return convexResult('miss', 'past-horizon', false, null, 1, normal,
              iteration + 1, totalGjkIterations, query, resolvedA, resolvedB, trace);
          }
          advance = step;
          extendingOpenMotion = true;
          break;
        }
      }
    }
    trace?.push({
      iteration,
      time,
      distance: query.distance,
      closingSpeedBound,
      advance,
      ...(boxGap ? { separationLowerBound: boxGap.lower } : {}),
      ...(interval && interval.step === advance ? { intervalSeparationLowerBound: interval.lower } : {})
    });
    if (!Number.isFinite(advance) || advance <= resolved.timeTolerance) {
      return convexResult(
        'indeterminate',
        'advancement-stalled',
        null,
        null,
        safeTime,
        normal,
        iteration + 1,
        totalGjkIterations,
        query,
        resolvedA,
        resolvedB,
        trace
      );
    }
    const nextTime = time + advance;
    if (nextTime > 1 + resolved.timeTolerance) {
      return convexResult(
        'miss',
        'past-horizon',
        false,
        null,
        1,
        normal,
        iteration + 1,
        totalGjkIterations,
        query,
        resolvedA,
        resolvedB,
        trace
      );
    }
    safeTime = time;
    time = Math.min(1, nextTime);
    warmStart = query.warmStart;
  }
  return convexResult(
    'indeterminate',
    'advancement-limit',
    null,
    null,
    safeTime,
    previousNormal,
    resolved.maxIterations + 1,
    totalGjkIterations,
    finalQuery!,
    resolvedA,
    resolvedB,
    trace
  );
}

/** Conservative rigid cast of one compact R4 support against a fixed plane. */
export function supportShapeHyperplaneRigidCast4(
  shape: SupportShapeN,
  motion: RigidCastMotion4,
  plane: HyperplaneColliderN,
  options: ConvexLinearCastOptionsN = {}
): HyperplaneRigidCastResult4 {
  if (shape.dim !== 4 || plane.dim !== 4) {
    throw new Error('supportShapeHyperplaneRigidCast4: shape and plane must be R4');
  }
  const resolved = resolveOptions(options, 'supportShapeHyperplaneRigidCast4');
  const resolvedMotion = resolveMotion(shape, motion, 'motion');
  const moved = new RigidTrajectorySupportShape4(
    shape,
    resolvedMotion.trajectory
  );
  const angularClosingBound = resolvedMotion.angularSpeedBound *
    resolvedMotion.boundingRadius;
  const trace: RigidCastTraceEntry4[] | undefined = resolved.recordTrace
    ? []
    : undefined;
  let time = 0;
  let safeTime = 0;
  let finalQuery: HyperplaneQueryResult | undefined;
  for (let iteration = 0; iteration <= resolved.maxIterations; iteration++) {
    moved.setTime(time);
    const query = querySupportShapeHyperplane(moved, plane, {
      tolerance: resolved.distanceTolerance
    });
    finalQuery = query;
    if (query.status === 'penetrating') {
      trace?.push({
        iteration,
        time,
        distance: 0,
        closingSpeedBound: null,
        advance: null
      });
      const initial = time === 0;
      return hyperplaneResult(
        initial ? 'initial-overlap' : 'impact',
        initial ? 'initial-overlap' : 'contact-band',
        true,
        time,
        time,
        iteration + 1,
        query,
        resolvedMotion,
        trace
      );
    }
    if (
      query.status === 'touching' ||
      query.signedDistance <= resolved.targetDistance + resolved.distanceTolerance
    ) {
      trace?.push({
        iteration,
        time,
        distance: query.distance,
        closingSpeedBound: null,
        advance: null
      });
      return hyperplaneResult(
        'impact',
        'contact-band',
        true,
        time,
        time,
        iteration + 1,
        query,
        resolvedMotion,
        trace
      );
    }
    const closingSpeedBound = -plane.normal.dot(
      resolvedMotion.trajectory.linearDisplacement
    ) + angularClosingBound;
    if (closingSpeedBound <= resolved.speedTolerance) {
      trace?.push({
        iteration,
        time,
        distance: query.distance,
        closingSpeedBound,
        advance: null
      });
      return hyperplaneResult(
        'miss',
        'separating-motion',
        false,
        null,
        1,
        iteration + 1,
        query,
        resolvedMotion,
        trace
      );
    }
    const advance = (query.signedDistance - resolved.targetDistance) /
      closingSpeedBound;
    trace?.push({
      iteration,
      time,
      distance: query.distance,
      closingSpeedBound,
      advance
    });
    if (!Number.isFinite(advance) || advance <= resolved.timeTolerance) {
      return hyperplaneResult(
        'indeterminate',
        'advancement-stalled',
        null,
        null,
        safeTime,
        iteration + 1,
        query,
        resolvedMotion,
        trace
      );
    }
    const nextTime = time + advance;
    if (nextTime > 1 + resolved.timeTolerance) {
      return hyperplaneResult(
        'miss',
        'past-horizon',
        false,
        null,
        1,
        iteration + 1,
        query,
        resolvedMotion,
        trace
      );
    }
    safeTime = time;
    time = Math.min(1, nextTime);
  }
  return hyperplaneResult(
    'indeterminate',
    'advancement-limit',
    null,
    null,
    safeTime,
    resolved.maxIterations + 1,
    finalQuery!,
    resolvedMotion,
    trace
  );
}

function materialFaceBounds4(
  motionA: ResolvedRigidCastMotion4, motionB: ResolvedRigidCastMotion4, relativeSpeed: number
) {
  const radius = motionA.geometricRadius + motionB.geometricRadius;
  const speed = relativeSpeed + motionA.angularSpeedBound * motionA.geometricRadius +
    motionB.angularSpeedBound * motionB.geometricRadius;
  const spin = Math.max(motionA.angularSpeedBound, motionB.angularSpeedBound);
  const acceleration = motionA.geometricRadius * motionA.angularSpeedBound ** 2 +
    motionB.geometricRadius * motionB.angularSpeedBound ** 2;
  const poseRounding = 64 * Number.EPSILON * Math.max(1, radius + speed +
    motionA.trajectory.start.position.length() + motionB.trajectory.start.position.length() +
    motionA.trajectory.linearDisplacement.length() + motionB.trajectory.linearDisplacement.length());
  return { radius, speed, spin, acceleration, poseRounding };
}

// Preserve an existing proposed step when a material face demonstrates
// separation over the entire interval. Restore both detached sampled poses
// before continuing the original cast.
function coversWitnessStep4(
  a: RigidTrajectorySupportShape4, b: RigidTrajectorySupportShape4,
  boxA: HyperboxSupportShape4, boxB: HyperboxSupportShape4,
  bounds: ReturnType<typeof materialFaceBounds4>,
  query: GjkResult, relative: VecN, angular: number, time: number,
  options: ResolvedRigidCastOptions4
): boolean {
  const closing = -query.normal!.dot(relative) + angular;
  const step = closing <= options.speedTolerance ? Infinity : (query.distance - options.targetDistance) / closing;
  const horizonMiss = step > 1 - time + options.timeTolerance;
  const dt = Math.min(1 - time, step);
  const target = options.targetDistance + (horizonMiss ? options.distanceTolerance : 0);
  const { speed, poseRounding } = bounds;
  // The GJK residual gives a lower bound along its simplex direction.
  // If even the worst material travel leaves clearance, no extra pose
  // evaluations are necessary.
  const lower = query.distance - Math.max(0, query.termination.supportGap) / query.distance;
  if (lower - speed * dt > target + poseRounding) return true;
  const start = [a.boxAtCurrentPose(boxA), b.boxAtCurrentPose(boxB)] as const;
  a.setTime(time + dt);
  b.setTime(time + dt);
  const end = [a.boxAtCurrentPose(boxA), b.boxAtCurrentPose(boxB)] as const;
  a.setTime(time);
  b.setTime(time);
  return boxFacesSeparateInterval4(start, end, bounds, dt, target);
}

interface BoxSeparation4 {
  axis: VecN;
  lower: number;
  rounding: number;
  speedBound: number;
  accelerationBound: number;
}

function boxSeparation4(
  a: RigidTrajectorySupportShape4, b: RigidTrajectorySupportShape4, query: GjkResult,
  motionA: ResolvedRigidCastMotion4, motionB: ResolvedRigidCastMotion4, tolerance: number
): BoxSeparation4 | undefined {
  if (!(a.source instanceof HyperboxSupportShape4 && b.source instanceof HyperboxSupportShape4)) return undefined;
  const speedBound = motionA.trajectory.linearDisplacement.distanceTo(motionB.trajectory.linearDisplacement) +
    motionA.angularSpeedBound * motionA.geometricRadius + motionB.angularSpeedBound * motionB.geometricRadius;
  const scale = (m: ResolvedRigidCastMotion4) =>
    m.trajectory.start.position.length() + m.trajectory.linearDisplacement.length() + m.geometricRadius;
  // Include how far a point can move per normalized time unit, since rounding
  // t + advance also perturbs the position at which the next query is made.
  const rounding = 64 * Number.EPSILON * Math.max(1, scale(motionA) + scale(motionB) + speedBound);
  // Use the witness direction only to choose a plane. Prove the gap using
  // actual extreme points, falling back to the box SAT axes if necessary.
  const difference = query.closestPointA.clone().sub(query.closestPointB);
  const distance = difference.length();
  let axis = distance > 0 ? difference.multiplyScalar(1 / distance) : VecN.basis(4, 0);
  let lower = projectedBoxGap(a, b, axis) - rounding;
  if (lower <= tolerance) {
    const sat = hyperboxSat4(a.boxAtCurrentPose(a.source), b.boxAtCurrentPose(b.source), { contactTolerance: 0 });
    axis = sat.axis;
    lower = projectedBoxGap(a, b, axis) - rounding;
  }
  return {
    axis,
    lower,
    rounding,
    speedBound,
    accelerationBound: projectedAcceleration(motionA, axis) + projectedAcceleration(motionB, axis)
  };
}

function projectedAcceleration(motion: ResolvedRigidCastMotion4, axis: VecN): number {
  // The centre travels linearly. For a material point at pivot radius R,
  // |n · Ω²r| ≤ R ||Ω|| |Ωn|, including a spin parallel to the face.
  const speed = motion.angularSpeedBound;
  const projected = motion.trajectory.angularDisplacementWorld.toSkewMatrix().applyTo(axis).length();
  return motion.geometricRadius * speed * (projected + 64 * Number.EPSILON * speed);
}

function projectedBoxGap(a: RigidTrajectorySupportShape4, b: RigidTrajectorySupportShape4, axis: VecN): number {
  return a.support(axis.clone().multiplyScalar(-1)).point.sub(b.support(axis).point).dot(axis);
}

function separatedBoxInterval(
  a: RigidTrajectorySupportShape4, b: RigidTrajectorySupportShape4, gap: BoxSeparation4,
  time: number, speedStep: number, tolerance: number
): { step: number; lower: number } | undefined {
  let step = 1 - time;
  let best: { step: number; lower: number } | undefined;
  // Leave enough clearance for a fresh support measurement at the next pose.
  const threshold = tolerance + 2 * gap.rounding;
  for (let trial = 0; trial < 3 && step > (best?.step ?? speedStep); trial++) {
    a.setTime(time + step);
    b.setTime(time + step);
    const end = projectedBoxGap(a, b, gap.axis) - gap.rounding;
    const curvature = gap.accelerationBound * step * step / 2;
    if (!Number.isFinite(curvature)) break;
    // Each material-pair gap is above its endpoint chord minus C s(1-s).
    // Taking endpoint minima over all pairs preserves that lower bound.
    const margin = 64 * Number.EPSILON * Math.max(1, Math.abs(gap.lower), Math.abs(end), curvature);
    const minimumAt = curvature > 0
      ? Math.min(1, Math.max(0, 0.5 + (gap.lower - end) / (2 * curvature)))
      : (end < gap.lower ? 1 : 0);
    const lowerAt = (s: number) =>
      (1 - s) * gap.lower + s * end - curvature * s * (1 - s) - margin;
    const minimum = lowerAt(minimumAt);
    if (minimum > threshold) return { step, lower: minimum };

    // The lower parabola decreases up to its minimum. Even when the entire
    // interval fails, its prefix can be certified without another pose query.
    let lo = 0;
    let hi = minimumAt;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (lowerAt(mid) > threshold) lo = mid;
      else hi = mid;
    }
    if (lo * step > (best?.step ?? speedStep)) {
      best = { step: lo * step, lower: lowerAt(lo) };
    }
    step = Math.sqrt(step * (best?.step ?? speedStep));
  }
  return best;
}

function resolveMotion(
  shape: SupportShapeN,
  motion: RigidCastMotion4,
  name: string
): ResolvedRigidCastMotion4 {
  const pivot = motion.trajectory.start.position;
  const inferred = supportShapeBoundingRadius4(shape, pivot);
  if (motion.boundingRadius === undefined && inferred === null) {
    throw new Error(
      `convex rigid cast: ${name}.boundingRadius is required for an opaque support shape`
    );
  }
  const boundingRadius = motion.boundingRadius ?? inferred!;
  if (!Number.isFinite(boundingRadius) || boundingRadius < 0) {
    throw new Error(
      `convex rigid cast: ${name}.boundingRadius must be finite and non-negative`
    );
  }
  if (
    inferred !== null &&
    boundingRadius < inferred - 1e-12 * Math.max(1, inferred)
  ) {
    throw new Error(
      `convex rigid cast: ${name}.boundingRadius ${boundingRadius} is smaller than inferred radius ${inferred}`
    );
  }
  const angularSpeedBound = angularVelocityOperatorNorm4(
    motion.trajectory.angularDisplacementWorld
  );
  return {
    trajectory: motion.trajectory,
    boundingRadius,
    geometricRadius: Math.max(inferred ?? 0, boundingRadius),
    angularSpeedBound
  };
}

function resolveOptions(
  options: ConvexLinearCastOptionsN,
  owner: string
): ResolvedRigidCastOptions4 {
  const maxIterations = options.maxIterations ?? 32;
  if (!Number.isSafeInteger(maxIterations) || maxIterations < 1) {
    throw new Error(`${owner}: maxIterations must be a positive integer`);
  }
  const resolved = {
    maxIterations,
    targetDistance: options.targetDistance ?? 0,
    distanceTolerance: options.distanceTolerance ?? 1e-12,
    timeTolerance: options.timeTolerance ?? 1e-12,
    speedTolerance: options.speedTolerance ?? 1e-14,
    gjkOptions: { ...options.gjkOptions },
    recordTrace: options.recordTrace ?? false
  };
  for (const name of [
    'targetDistance',
    'distanceTolerance',
    'timeTolerance',
    'speedTolerance'
  ] as const) {
    if (!Number.isFinite(resolved[name]) || resolved[name] < 0) {
      throw new Error(`${owner}: ${name} must be finite and non-negative`);
    }
  }
  return resolved;
}

function convexResult(
  status: LinearCastStatusN,
  reason: LinearCastReasonN,
  hit: boolean | null,
  time: number | null,
  safeTime: number,
  normal: VecN | null,
  iterations: number,
  gjkIterations: number,
  finalQuery: GjkResult,
  motionA: ResolvedRigidCastMotion4,
  motionB: ResolvedRigidCastMotion4,
  trace: RigidCastTraceEntry4[] | undefined
): ConvexRigidCastResult4 {
  return {
    kind: 'rigid-convex',
    status,
    reason,
    hit,
    time,
    safeTime,
    distance: finalQuery.distance,
    normal: normal?.clone() ?? null,
    pointA: finalQuery.closestPointA.clone(),
    pointB: finalQuery.closestPointB.clone(),
    iterations,
    gjkIterations,
    boundingRadiusA: motionA.boundingRadius,
    boundingRadiusB: motionB.boundingRadius,
    angularSpeedBoundA: motionA.angularSpeedBound,
    angularSpeedBoundB: motionB.angularSpeedBound,
    finalQuery,
    ...(trace ? { trace } : {})
  };
}

function hyperplaneResult(
  status: LinearCastStatusN,
  reason: HyperplaneRigidCastResult4['reason'],
  hit: boolean | null,
  time: number | null,
  safeTime: number,
  iterations: number,
  finalQuery: HyperplaneQueryResult,
  motion: ResolvedRigidCastMotion4,
  trace: RigidCastTraceEntry4[] | undefined
): HyperplaneRigidCastResult4 {
  return {
    kind: 'rigid-hyperplane',
    status,
    reason,
    hit,
    time,
    safeTime,
    distance: finalQuery.distance,
    normal: finalQuery.normal.clone(),
    pointOnShape: finalQuery.pointOnShape.clone(),
    pointOnPlane: finalQuery.pointOnPlane.clone(),
    featureId: finalQuery.featureId,
    iterations,
    boundingRadius: motion.boundingRadius,
    angularSpeedBound: motion.angularSpeedBound,
    finalQuery,
    ...(trace ? { trace } : {})
  };
}

/** Mutable rigid view used only within one cast. */
class RigidTrajectorySupportShape4 implements SupportShapeN {
  readonly source: SupportShapeN;
  readonly trajectory: RigidTrajectory4;
  private rotation = Rotor4.identity();
  private inverseRotation = Rotor4.identity();
  private pivot: VecN;

  constructor(source: SupportShapeN, trajectory: RigidTrajectory4) {
    this.source = source;
    this.trajectory = trajectory;
    this.pivot = trajectory.start.position.clone();
  }

  get dim(): number {
    return 4;
  }

  get center(): VecN {
    return this.transformPoint(this.source.center);
  }

  get polytopeTopology(): SupportShapeN['polytopeTopology'] {
    return this.source.polytopeTopology;
  }

  setTime(time: number): void {
    this.rotation = Rotor4.fromBivector(
      this.trajectory.angularDisplacementWorld.clone().scale(time)
    );
    this.inverseRotation = this.rotation.conjugate();
    this.pivot = this.trajectory.start.position.clone().add(
      this.trajectory.linearDisplacement.clone().multiplyScalar(time)
    );
  }

  support(direction: VecN): SupportVertexN {
    const localDirection = this.inverseRotation.applyToPoint(direction);
    const support = this.source.support(localDirection);
    return {
      point: this.transformPoint(support.point),
      featureId: support.featureId
    };
  }

  boxAtCurrentPose(box: HyperboxSupportShape4): HyperboxSupportShape4 {
    const start = box.transform.rotation;
    const orientation = start instanceof Rotor4
      ? this.rotation.multiply(start) : this.rotation.toMatrix().multiply(start);
    return new HyperboxSupportShape4(box.halfExtents, new TransformN(
      4, orientation, this.transformPoint(box.center)
    ));
  }

  resolveFeature(featureId: SupportFeatureId): SupportVertexN | undefined {
    const support = this.source.resolveFeature?.(featureId);
    if (!support) return undefined;
    return {
      point: this.transformPoint(support.point),
      featureId: support.featureId
    };
  }

  enumerateVertices(): readonly SupportVertexN[] | undefined {
    const vertices = this.source.enumerateVertices?.();
    return vertices?.map((support) => ({
      point: this.transformPoint(support.point),
      featureId: support.featureId
    }));
  }

  private transformPoint(point: VecN): VecN {
    return this.rotation.applyToPoint(
      point.clone().sub(this.trajectory.start.position)
    ).add(this.pivot);
  }
}

function vector4(
  value: VecN | ArrayLike<number>,
  name: string,
  owner: string
): VecN {
  const vector = value instanceof VecN ? value.clone() : new VecN(value);
  if (
    vector.dim !== 4 ||
    Array.from(vector.data).some((coordinate) => !Number.isFinite(coordinate))
  ) {
    throw new Error(`${owner}: ${name} must contain four finite coordinates`);
  }
  return vector;
}
