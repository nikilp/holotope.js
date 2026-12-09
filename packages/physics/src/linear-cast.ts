import { TransformN, VecN } from '@holotope/core';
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
  GlomeSupportShapeN,
  type SupportFeatureId,
  type SupportShapeN,
  type SupportVertexN
} from './support-shape.js';
import { boxBandWitness4, geometryRoundingEnvelope4, looseBoxWitness4 } from './box-impact4.js';
import { HyperboxSupportShape4, isBuiltInBox } from './hyperbox4.js';
import { hyperboxSat4 } from './hyperbox-sat4.js';
import { glomeBoxFaceImpact4 } from './glome-box-face-cast.js';
import { createLinearCastPrefix } from './linear-cast-prefix.js';

export type LinearCastStatusN =
  | 'impact'
  | 'initial-overlap'
  | 'miss'
  | 'indeterminate';

export type LinearCastReasonN =
  | 'contact-band'
  | 'initial-overlap'
  | 'separating-motion'
  | 'past-horizon'
  | 'gjk-iteration-limit'
  | 'advancement-stalled'
  | 'advancement-limit';

export interface ConvexLinearCastOptionsN {
  /** Maximum conservative-advancement steps. Default 32. */
  readonly maxIterations?: number;
  /** Report impact at this non-negative separation. Default 0. */
  readonly targetDistance?: number;
  /** World-space contact band. Default 1e-12. */
  readonly distanceTolerance?: number;
  /** Normalized sweep-fraction progress band. Default 1e-12. */
  readonly timeTolerance?: number;
  /** Closing-speed zero band in displacement units. Default 1e-14. */
  readonly speedTolerance?: number;
  /** GJK policy reused at every sampled pose. Warm starts are managed internally. */
  readonly gjkOptions?: Omit<
    GjkOptions,
    'absoluteTolerance' | 'warmStart' | 'signOracle'
  >;
  /** Retain one compact record per advancement step. Default false. */
  readonly recordTrace?: boolean;
}

export interface LinearCastTraceEntryN {
  readonly iteration: number;
  readonly time: number;
  readonly distance: number;
  readonly closingSpeed: number | null;
  /** Fraction to the next sampled pose, which may extend past the safe prefix. */
  readonly advance: number | null;
}

export interface ConvexLinearCastResultN {
  readonly kind: 'convex';
  readonly status: LinearCastStatusN;
  readonly reason: LinearCastReasonN;
  readonly hit: boolean | null;
  /** Sampled contact fraction in [0,1], or null when no impact was found. */
  readonly time: number | null;
  /** Interval [0, safeTime) is certified outside targetDistance. */
  readonly safeTime: number;
  readonly distance: number;
  /** Last separating normal from B toward A; null for an initial overlap. */
  readonly normal: VecN | null;
  readonly pointA: VecN;
  readonly pointB: VecN;
  readonly iterations: number;
  readonly gjkIterations: number;
  readonly finalQuery: GjkResult;
  readonly trace?: readonly LinearCastTraceEntryN[];
}

export interface HyperplaneLinearCastOptionsN {
  /** Report impact at this non-negative separation. Default 0. */
  readonly targetDistance?: number;
  /** World-space contact band. Default 1e-12. */
  readonly distanceTolerance?: number;
  /** Normalized sweep-fraction band. Default 1e-12. */
  readonly timeTolerance?: number;
  /** Closing-speed zero band in displacement units. Default 1e-14. */
  readonly speedTolerance?: number;
}

/**
 * Result of casting a convex shape against a hyperplane under translation
 * alone. Without rotation the closing speed is constant, so the cast is
 * solved rather than advanced: it always decides, and neither an
 * indeterminate status nor an iteration-limit reason can occur. `hit` is
 * therefore a plain boolean, unlike its rigid counterparts.
 */
export interface HyperplaneLinearCastResultN {
  /** Discriminant, for narrowing a union of cast results. */
  readonly kind: 'hyperplane';
  readonly status: Exclude<LinearCastStatusN, 'indeterminate'>;
  readonly reason: Exclude<
    LinearCastReasonN,
    'gjk-iteration-limit' | 'advancement-stalled' | 'advancement-limit'
  >;
  /** Whether the shape reaches the plane within the cast. */
  readonly hit: boolean;
  /** Time of impact, `null` on a miss. */
  readonly time: number | null;
  /** Motion is proven contact-free up to here. */
  readonly safeTime: number;
  /** Signed separation at the final query; negative once the shape crosses. */
  readonly distance: number;
  /** The plane's unit normal. */
  readonly normal: VecN;
  /** Deepest point of the shape toward the plane, in world coordinates. */
  readonly pointOnShape: VecN;
  /** Its projection onto the plane. */
  readonly pointOnPlane: VecN;
  /** Which support feature `pointOnShape` came from, for warm-starting. */
  readonly featureId: SupportFeatureId;
  /** The support query the result was read from. */
  readonly finalQuery: HyperplaneQueryResult;
}

interface ResolvedConvexCastOptionsN {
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

interface ResolvedHyperplaneCastOptionsN {
  targetDistance: number;
  distanceTolerance: number;
  timeTolerance: number;
  speedTolerance: number;
}

/**
 * Dimension-independent linear shape cast for two compact convex bodies.
 *
 * The input vectors are complete displacements over one normalized interval,
 * not velocities. Separating planes bound the certified prefix. If numerical
 * advancement stalls at a contact, a later sample may witness impact without
 * extending that prefix. Rotation is a separate trajectory problem.
 */
export function convexLinearCastN(
  shapeA: SupportShapeN,
  displacementA: VecN | ArrayLike<number>,
  shapeB: SupportShapeN,
  displacementB: VecN | ArrayLike<number>,
  options: ConvexLinearCastOptionsN = {}
): ConvexLinearCastResultN {
  if (shapeA.dim !== shapeB.dim) {
    throw new Error(
      `convexLinearCastN: shape dimensions differ (${shapeA.dim} vs ${shapeB.dim})`
    );
  }
  const dim = shapeA.dim;
  const deltaA = finiteVector(displacementA, dim, 'displacementA', 'convexLinearCastN');
  const deltaB = finiteVector(displacementB, dim, 'displacementB', 'convexLinearCastN');
  const relativeDisplacement = deltaA.clone().sub(deltaB);
  const resolved = resolveConvexOptions(options);
  const movedA = new OffsetSupportShapeN(shapeA);
  const movedB = new OffsetSupportShapeN(shapeB);
  const boxes = isBuiltInBox(shapeA) && isBuiltInBox(shapeB);
  const band = resolved.targetDistance + resolved.distanceTolerance;
  const glomeSupport = GlomeSupportShapeN.prototype.support;
  const glomes = shapeA instanceof GlomeSupportShapeN && shapeA.support === glomeSupport &&
    shapeB instanceof GlomeSupportShapeN && shapeB.support === glomeSupport;
  const trace: LinearCastTraceEntryN[] | undefined = resolved.recordTrace
    ? []
    : undefined;
  // Explicit GJK seeds and iteration budgets retain the general search.
  if ((shapeA instanceof GlomeSupportShapeN || shapeB instanceof GlomeSupportShapeN) &&
      resolved.gjkOptions.initialDirection === undefined && resolved.gjkOptions.maxIterations === undefined) {
    const face = glomeBoxFaceImpact4(shapeA, shapeB, deltaA, deltaB, resolved, time => {
      movedA.setOffset(deltaA, time);
      movedB.setOffset(deltaB, time);
      return [movedA, movedB];
    });
    if (face) {
      trace?.push(
        { iteration: 0, time: 0, distance: face.initialGap, closingSpeed: face.closingSpeed, advance: face.time },
        { iteration: 1, time: face.time, distance: face.query.distance, closingSpeed: null, advance: null }
      );
      return convexResult('impact', 'contact-band', true, face.time, face.safeTime,
        face.normal, 2, face.query.iterations, face.query, trace);
    }
  }
  let time = 0;
  let safeTime = 0;
  let certifyPrefix: ReturnType<typeof createLinearCastPrefix> | undefined;
  let previousNormal: VecN | null = null;
  let warmStart: GjkWarmStartN | undefined;
  let totalGjkIterations = 0;
  let finalQuery: GjkResult | undefined;

  for (let iteration = 0; iteration <= resolved.maxIterations; iteration++) {
    movedA.setOffset(deltaA, time);
    movedB.setOffset(deltaB, time);
    // The facing supports of two glomes lie on their current line of centres.
    // An oblique flight rotates this direction even under pure translation.
    const facing = glomes ? movedB.center.sub(movedA.center) : null;
    const centreDistance = facing?.length() ?? 0;
    const radial = facing && centreDistance > 0 && Number.isFinite(centreDistance)
      ? facing.clone().multiplyScalar(-1 / centreDistance)
      : null;
    const query = gjkDistance(movedA, movedB, {
      ...resolved.gjkOptions,
      absoluteTolerance: resolved.distanceTolerance,
      ...(facing && radial && resolved.gjkOptions.initialDirection === undefined ? { initialDirection: facing } : {}),
      ...(warmStart ? { warmStart } : {})
    });
    finalQuery = query;
    totalGjkIterations += query.iterations;
    if (query.status === 'iteration-limit') {
      trace?.push({
        iteration,
        time,
        distance: query.distance,
        closingSpeed: null,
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
        trace
      );
    }
    if (query.intersects) {
      trace?.push({
        iteration,
        time,
        distance: 0,
        closingSpeed: null,
        advance: null
      });
      const initial = time === 0;
      return convexResult(
        initial ? 'initial-overlap' : 'impact',
        initial ? 'initial-overlap' : 'contact-band',
        true,
        time,
        safeTime,
        initial ? query.normal : radial ?? query.normal ?? previousNormal,
        iteration + 1,
        totalGjkIterations,
        query,
        trace
      );
    }
    if (query.distance <= resolved.targetDistance + resolved.distanceTolerance) {
      trace?.push({
        iteration,
        time,
        distance: query.distance,
        closingSpeed: null,
        advance: null
      });
      return convexResult(
        'impact',
        'contact-band',
        true,
        time,
        safeTime,
        radial ?? query.normal ?? previousNormal,
        iteration + 1,
        totalGjkIterations,
        query,
        trace
      );
    }

    // Subtracting nearly coincident witnesses loses the radial direction at a
    // grazing contact. The centre separation still has the scale of the radii.
    let normal = radial ?? query.normal;
    if (!normal) {
      throw new Error('convexLinearCastN: separated GJK result has no normal');
    }
    let closingSpeed = -normal.dot(relativeDisplacement);
    let speedTolerance = resolved.speedTolerance;
    let clearance = query.distance - resolved.targetDistance;
    if (boxes && looseBoxWitness4(query, band)) {
      const a = new HyperboxSupportShape4(shapeA.halfExtents, new TransformN(4, shapeA.transform.rotation, movedA.center));
      const b = new HyperboxSupportShape4(shapeB.halfExtents, new TransformN(4, shapeB.transform.rotation, movedB.center));
      const axis = hyperboxSat4(a, b, { contactTolerance: 0 }).axis;
      const motionRounding = 64 * Number.EPSILON * (shapeA.center.length() + shapeB.center.length() +
        deltaA.length() + deltaB.length());
      const lower = axis.dot(a.support(axis.clone().multiplyScalar(-1)).point.sub(b.support(axis).point)) -
        geometryRoundingEnvelope4(a, b) - motionRounding;
      const projectedClosing = -axis.dot(relativeDisplacement);
      const proposed = closingSpeed <= speedTolerance ? Infinity : clearance / closingSpeed;
      const target = proposed > 1 - time + resolved.timeTolerance ? band : resolved.targetDistance;
      // Fixed orientations make the signed gap along this axis affine.
      // Preserve the existing step if the entire interval is separated.
      if (!(lower - Math.max(0, projectedClosing) * Math.min(proposed, 1 - time) > target)) {
        if (!(lower > band)) {
          const witness = boxBandWitness4(a, b, band, motionRounding);
          trace?.push({ iteration, time, distance: query.distance, closingSpeed: null, advance: null });
          if (!witness) return convexResult('indeterminate', 'advancement-stalled', null, null, safeTime,
            axis, iteration + 1, totalGjkIterations, query, trace);
          const initial = time === 0 && witness.interior;
          const hit = convexResult(initial ? 'initial-overlap' : 'impact', initial ? 'initial-overlap' : 'contact-band',
            true, time, safeTime, initial ? null : axis, iteration + 1, totalGjkIterations, query, trace);
          return { ...hit, distance: witness.pointA.distanceTo(witness.pointB), pointA: witness.pointA, pointB: witness.pointB };
        }
        normal = axis;
        clearance = lower - resolved.targetDistance;
        closingSpeed = projectedClosing;
        speedTolerance = 0;
      }
    }
    previousNormal = normal.clone();
    certifyPrefix ??= createLinearCastPrefix(shapeA, shapeB, deltaA, deltaB, resolved.targetDistance);
    const certifiedEnd = certifyPrefix(normal, safeTime);
    const separating = closingSpeed <= speedTolerance;
    const proposed = separating ? Infinity : time + clearance / closingSpeed;
    if (certifiedEnd === 1 && (separating || proposed > 1 + resolved.timeTolerance)) {
      trace?.push({
        iteration,
        time,
        distance: query.distance,
        closingSpeed,
        advance: null
      });
      return convexResult(
        'miss',
        separating ? 'separating-motion' : 'past-horizon',
        false,
        null,
        1,
        normal,
        iteration + 1,
        totalGjkIterations,
        query,
        trace
      );
    }
    const nextCertifiedTime = Math.min(proposed, certifiedEnd);
    // A distance witness can be slightly above the true gap even at the
    // limit of a separating-plane proof. Inspect one later pose for contact
    // without promoting it to safe motion or chaining unproved probes.
    const probe = nextCertifiedTime - time <= resolved.timeTolerance &&
      time === safeTime && safeTime > 0 && closingSpeed > 0;
    const nextTime = probe ? Math.min(1, time + clearance / closingSpeed) : nextCertifiedTime;
    const advance = nextTime - time;
    trace?.push({
      iteration,
      time,
      distance: query.distance,
      closingSpeed,
      advance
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
        trace
      );
    }
    safeTime = Math.max(safeTime, Math.min(nextTime, certifiedEnd));
    time = nextTime;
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
    trace
  );
}

/** Exact linear cast of one compact support shape against a static plane. */
export function supportShapeHyperplaneLinearCastN(
  shape: SupportShapeN,
  displacement: VecN | ArrayLike<number>,
  plane: HyperplaneColliderN,
  options: HyperplaneLinearCastOptionsN = {}
): HyperplaneLinearCastResultN {
  if (shape.dim !== plane.dim) {
    throw new Error(
      `supportShapeHyperplaneLinearCastN: shape dimension ${shape.dim} != plane dimension ${plane.dim}`
    );
  }
  const delta = finiteVector(
    displacement,
    shape.dim,
    'displacement',
    'supportShapeHyperplaneLinearCastN'
  );
  const resolved = resolveHyperplaneOptions(options);
  const initial = querySupportShapeHyperplane(shape, plane, {
    tolerance: resolved.distanceTolerance
  });
  if (initial.status === 'penetrating') {
    return hyperplaneResult(
      'initial-overlap',
      'initial-overlap',
      true,
      0,
      0,
      initial
    );
  }
  if (
    initial.status === 'touching' ||
    initial.signedDistance <= resolved.targetDistance + resolved.distanceTolerance
  ) {
    return hyperplaneResult('impact', 'contact-band', true, 0, 0, initial);
  }
  const closingSpeed = -plane.normal.dot(delta);
  if (closingSpeed <= resolved.speedTolerance) {
    return hyperplaneResult(
      'miss',
      'separating-motion',
      false,
      null,
      1,
      initial
    );
  }
  const impactTime =
    (initial.signedDistance - resolved.targetDistance) / closingSpeed;
  if (impactTime > 1 + resolved.timeTolerance) {
    return hyperplaneResult(
      'miss',
      'past-horizon',
      false,
      null,
      1,
      initial
    );
  }
  const time = Math.max(0, Math.min(1, impactTime));
  const moved = new OffsetSupportShapeN(shape);
  moved.setOffset(delta, time);
  const finalQuery = querySupportShapeHyperplane(moved, plane, {
    tolerance: resolved.distanceTolerance
  });
  return hyperplaneResult('impact', 'contact-band', true, time, time, finalQuery);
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
  trace: LinearCastTraceEntryN[] | undefined
): ConvexLinearCastResultN {
  return {
    kind: 'convex',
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
    finalQuery,
    ...(trace ? { trace } : {})
  };
}

function hyperplaneResult(
  status: HyperplaneLinearCastResultN['status'],
  reason: HyperplaneLinearCastResultN['reason'],
  hit: boolean,
  time: number | null,
  safeTime: number,
  finalQuery: HyperplaneQueryResult
): HyperplaneLinearCastResultN {
  return {
    kind: 'hyperplane',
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
    finalQuery
  };
}

function resolveConvexOptions(
  options: ConvexLinearCastOptionsN
): ResolvedConvexCastOptionsN {
  const maxIterations = options.maxIterations ?? 32;
  if (!Number.isSafeInteger(maxIterations) || maxIterations < 1) {
    throw new Error('convexLinearCastN: maxIterations must be a positive integer');
  }
  const values = resolveCommonOptions(options, 'convexLinearCastN');
  return {
    maxIterations,
    ...values,
    gjkOptions: { ...options.gjkOptions },
    recordTrace: options.recordTrace ?? false
  };
}

function resolveHyperplaneOptions(
  options: HyperplaneLinearCastOptionsN
): ResolvedHyperplaneCastOptionsN {
  return resolveCommonOptions(options, 'supportShapeHyperplaneLinearCastN');
}

function resolveCommonOptions(
  options: HyperplaneLinearCastOptionsN,
  owner: string
): ResolvedHyperplaneCastOptionsN {
  const resolved = {
    targetDistance: options.targetDistance ?? 0,
    distanceTolerance: options.distanceTolerance ?? 1e-12,
    timeTolerance: options.timeTolerance ?? 1e-12,
    speedTolerance: options.speedTolerance ?? 1e-14
  };
  for (const [name, value] of Object.entries(resolved)) {
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(`${owner}: ${name} must be finite and non-negative`);
    }
  }
  return resolved;
}

function finiteVector(
  value: VecN | ArrayLike<number>,
  dim: number,
  name: string,
  owner: string
): VecN {
  const vector = value instanceof VecN ? value.clone() : new VecN(value);
  if (
    vector.dim !== dim ||
    Array.from(vector.data).some((coordinate) => !Number.isFinite(coordinate))
  ) {
    throw new Error(`${owner}: ${name} must contain ${dim} finite coordinates`);
  }
  return vector;
}

/** Mutable translated view used only within one cast. */
class OffsetSupportShapeN implements SupportShapeN {
  readonly source: SupportShapeN;
  private readonly offset: VecN;

  constructor(source: SupportShapeN) {
    this.source = source;
    this.offset = new VecN(source.dim);
  }

  get dim(): number {
    return this.source.dim;
  }

  get center(): VecN {
    return this.source.center.clone().add(this.offset);
  }

  get polytopeTopology(): SupportShapeN['polytopeTopology'] {
    return this.source.polytopeTopology;
  }

  setOffset(displacement: VecN, time: number): void {
    for (let axis = 0; axis < this.dim; axis++) {
      this.offset.data[axis] = displacement.data[axis]! * time;
    }
  }

  support(direction: VecN): SupportVertexN {
    const support = this.source.support(direction);
    return {
      point: support.point.clone().add(this.offset),
      featureId: support.featureId
    };
  }

  resolveFeature(featureId: SupportFeatureId): SupportVertexN | undefined {
    const support = this.source.resolveFeature?.(featureId);
    if (!support) return undefined;
    return {
      point: support.point.clone().add(this.offset),
      featureId: support.featureId
    };
  }

  enumerateVertices(): readonly SupportVertexN[] | undefined {
    const vertices = this.source.enumerateVertices?.();
    return vertices?.map((support) => ({
      point: support.point.clone().add(this.offset),
      featureId: support.featureId
    }));
  }
}
