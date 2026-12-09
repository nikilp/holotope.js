import { type MatN, Rotor4, TransformN, VecN, rotationMatrix } from '@holotope/core';
import {
  AxisAlignedBoundsN,
  SweepAndPruneCandidateProviderN,
  hyperboxBounds4,
  supportShapeBoundsN,
  sweptBoundsN,
  type BroadphaseCandidateProviderN,
  type BroadphaseDiagnosticsN,
  type BroadphaseProxyN
} from './broadphase.js';
import type { RigidMotion4 } from './contact-kinematics4.js';
import type { ContactMaterial4 } from './contact-material4.js';
import { HyperboxCollider4 } from './hyperbox-contact-pipeline4.js';
import type { HyperboxContactOptions4, HyperboxContactPatch4 } from './hyperbox-contact4.js';
import { HyperplaneColliderN } from './hyperplane-collider.js';
import { HyperboxSupportShape4, isBuiltInBox } from './hyperbox4.js';
import {
  convexLinearCastN,
  supportShapeHyperplaneLinearCastN,
  type ConvexLinearCastOptionsN,
  type ConvexLinearCastResultN,
  type HyperplaneLinearCastOptionsN,
  type HyperplaneLinearCastResultN
} from './linear-cast.js';
import { boxBridgeGap4, geometryRoundingEnvelope4, shareBoxCrossing4 } from './box-impact4.js';
import { recedingGlomeBoxFace4 } from './glome-box-face-cast.js';
import { hyperboxSat4 } from './hyperbox-sat4.js';
import {
  convexRigidCast4,
  supportShapeBoundingRadius4,
  supportShapeHyperplaneRigidCast4,
  type ConvexRigidCastResult4,
  type HyperplaneRigidCastResult4,
  type RigidCastMotion4
} from './rigid-cast4.js';
import type {
  HyperboxHyperplaneContactPatch4,
  MixedAnalyticContactOptions4
} from './mixed-contact4.js';
import {
  NarrowphaseDispatcherN,
  type NarrowphaseDispatchRequestN,
  type NarrowphaseDispatchResultN
} from './narrowphase-dispatcher.js';
import {
  ContactSolver4,
  contactConstraintFromSmoothPointPatch4,
  contactConstraintsFromHyperboxHyperplanePatch4,
  contactConstraintsFromHyperboxPatch4,
  contactConstraintsFromPolytopePatch4,
  contactConstraintsFromPolytopeHyperplanePatch4,
  type ContactConstraint4,
  type ContactParticipant4,
  type ContactSolveResult4,
  type ContactSolver4Options
} from './normal-contact-solver4.js';
import type { PolytopeContactPatch4 } from './polytope-contact4.js';
import type { PolytopeContactOptions4 } from './polytope-contact4.js';
import type {
  PolytopeHyperplaneContactOptions4,
  PolytopeHyperplaneContactPatch4
} from './polytope-plane-contact4.js';
import {
  KinematicBody4,
  applyKinematicBodyPosePlan4,
  planKinematicBodyPose4,
  type KinematicBodyPosePlan4
} from './kinematic-body4.js';
import {
  CompiledPolytopeSupportShapeN,
  compileConvexPolytopeTopologyN,
  type ConvexPolytopeTopologyN,
  type ConvexPolytopeTopologyOptionsN
} from './polytope-topology.js';
import { RigidBody4 } from './rigid-body4.js';
import {
  applyRigidBodyPosePlan4,
  planRigidBodyPose4,
  type RigidBodyPosePlan4
} from './rigid-body-pose-plan4.js';
import { RigidTrajectory4 } from './rigid-trajectory4.js';
import {
  GlomeSupportShapeN,
  TransformedSupportShapeN,
  supportShapeVerticesN,
  type SupportShapeN
} from './support-shape.js';
import type {
  SmoothContactOptionsN,
  SmoothPointContactPatchN
} from './smooth-contact.js';
import type { PhysicsWorld4 } from './world4.js';

/**
 * The response settings a collider contributes to a contact, separate from
 * its geometry. Two colliders meeting supply one of these each, and the
 * pipeline combines them into the material of the contact between them.
 */
export interface ContactColliderPolicy4 {
  /** Stable identity, used to match a contact to its predecessor across steps. */
  readonly id: string;
  /** Whether the collider is dynamic, kinematic, or static in a pair. */
  readonly participant: ContactParticipant4;
  /** Coulomb coefficient contributed to the combined friction of a pair. */
  friction: number;
  /** Restitution contributed to the combined bounce of a pair. */
  restitution: number;
  /** Bits identifying which layers this collider belongs to. */
  collisionGroup: number;
  /** Bits identifying which layers it will collide against; a pair is
   * considered only when each side's group intersects the other's mask. */
  collisionMask: number;
  /** When false the collider is skipped entirely, keeping its identity and
   * warm-start state for when it is re-enabled. */
  enabled: boolean;
  /** Republishes the collider's derived state after its shape or pose is
   * changed directly. */
  sync(): this;
}

const defaultPolytopeTopologyCache = new WeakMap<
  SupportShapeN,
  ConvexPolytopeTopologyN
>();

export interface GlomeCollider4Options {
  readonly id: string;
  readonly radius: number;
  /** Dynamic body, pose-owning kinematic body, velocity-only motion, or null. */
  readonly participant?: ContactParticipant4;
  /** Explicit world center for fixed or velocity-only participants. */
  readonly center?: VecN | ArrayLike<number>;
  /** Body-local center for a dynamic or pose-owning kinematic participant. */
  readonly localCenter?: VecN | ArrayLike<number>;
  readonly material?: ContactMaterial4;
  readonly collisionGroup?: number;
  readonly collisionMask?: number;
  readonly enabled?: boolean;
}

/** Finite R4 glome collider whose center can follow a rigid body. */
export class GlomeCollider4 implements ContactColliderPolicy4 {
  readonly id: string;
  readonly shape: GlomeSupportShapeN;
  readonly localCenter: VecN;
  friction: number;
  restitution: number;
  collisionGroup: number;
  collisionMask: number;
  enabled: boolean;
  private _participant: ContactParticipant4;
  private manualCenter: VecN;

  constructor(options: GlomeCollider4Options) {
    assertColliderId(options.id, 'GlomeCollider4');
    this.id = options.id;
    this._participant = options.participant ?? null;
    if (ownsColliderPose(this._participant) && options.center !== undefined) {
      throw new Error('GlomeCollider4: a body owns its world center');
    }
    if (!ownsColliderPose(this._participant) && options.localCenter !== undefined) {
      throw new Error(
        'GlomeCollider4: localCenter requires a dynamic body or pose-owning kinematic body'
      );
    }
    this.localCenter = vector4(options.localCenter, 'GlomeCollider4 localCenter');
    this.manualCenter = vector4(options.center, 'GlomeCollider4 center');
    this.shape = new GlomeSupportShapeN(this.manualCenter, options.radius);
    this.friction = options.material?.friction ?? 0.5;
    this.restitution = options.material?.restitution ?? 0;
    assertMaterial(this.friction, this.restitution, 'GlomeCollider4');
    this.collisionGroup = unsigned32(options.collisionGroup ?? 1, 'collisionGroup');
    this.collisionMask = unsigned32(
      options.collisionMask ?? 0xffff_ffff,
      'collisionMask'
    );
    this.enabled = options.enabled ?? true;
    this.sync();
  }

  get participant(): ContactParticipant4 {
    return this._participant;
  }

  setParticipant(participant: ContactParticipant4): this {
    if (ownsColliderPose(this._participant) && !ownsColliderPose(participant)) {
      this.manualCenter = this.shape.center.clone();
    }
    this._participant = participant;
    return this.sync();
  }

  setCenter(center: VecN | ArrayLike<number>): this {
    if (ownsColliderPose(this._participant)) {
      throw new Error('GlomeCollider4.setCenter: body center is authoritative');
    }
    this.manualCenter = vector4(center, 'GlomeCollider4 center');
    return this.sync();
  }

  setRadius(radius: number): this {
    if (!Number.isFinite(radius) || radius < 0) {
      throw new Error('GlomeCollider4.setRadius: radius must be finite and non-negative');
    }
    this.shape.radius = radius;
    return this;
  }

  sync(): this {
    const center = ownsColliderPose(this._participant)
      ? this._participant.rotation
          .applyToPoint(this.localCenter)
          .add(this._participant.position)
      : this.manualCenter;
    this.shape.center.data.set(center.data);
    return this;
  }
}

export interface PolytopeCollider4Options {
  readonly id: string;
  /** Full-dimensional local R4 support shape with stable vertex enumeration. */
  readonly source: SupportShapeN;
  /** Dynamic body, pose-owning kinematic body, velocity-only motion, or null. */
  readonly participant?: ContactParticipant4;
  /** Manual world pose for fixed/velocity-only colliders. Pose owners reject it. */
  readonly transform?: TransformN;
  /** Collider pose relative to a dynamic or kinematic body's root frame. */
  readonly localTransform?: TransformN;
  /** Reusable source incidence. Compiled once from `source` when omitted. */
  readonly topology?: ConvexPolytopeTopologyN;
  readonly topologyOptions?: ConvexPolytopeTopologyOptionsN;
  readonly material?: ContactMaterial4;
  readonly collisionGroup?: number;
  readonly collisionMask?: number;
  readonly enabled?: boolean;
}

/** Vertex-enumerable convex R4 polytope with explicit pose and response policy. */
export class PolytopeCollider4 implements ContactColliderPolicy4 {
  readonly id: string;
  readonly source: SupportShapeN;
  readonly shape: TransformedSupportShapeN;
  readonly topology: ConvexPolytopeTopologyN;
  readonly localTransform: TransformN;
  friction: number;
  restitution: number;
  collisionGroup: number;
  collisionMask: number;
  enabled: boolean;
  private _participant: ContactParticipant4;
  private manualTransform: TransformN;

  constructor(options: PolytopeCollider4Options) {
    assertColliderId(options.id, 'PolytopeCollider4');
    if (options.source.dim !== 4 || !supportShapeVerticesN(options.source)) {
      throw new Error(
        'PolytopeCollider4: source must be a vertex-enumerable R4 support shape'
      );
    }
    this.id = options.id;
    this.source = options.source;
    const cachedTopology = options.topologyOptions === undefined
      ? defaultPolytopeTopologyCache.get(options.source)
      : undefined;
    const suppliedTopology = options.topology
      ?? options.source.polytopeTopology
      ?? cachedTopology;
    const compilation = suppliedTopology
      ? null
      : compileConvexPolytopeTopologyN(options.source, options.topologyOptions);
    if (compilation && (compilation.status !== 'complete' || !compilation.topology)) {
      throw new Error(
        `PolytopeCollider4: topology compilation failed (${compilation.reason})`
      );
    }
    this.topology = suppliedTopology
      ?? compilation!.topology!;
    if (!suppliedTopology && options.topologyOptions === undefined) {
      defaultPolytopeTopologyCache.set(options.source, this.topology);
    }
    const topologicalSource = new CompiledPolytopeSupportShapeN(
      options.source,
      this.topology
    );
    this._participant = options.participant ?? null;
    if (ownsColliderPose(this._participant) && options.transform !== undefined) {
      throw new Error('PolytopeCollider4: a body owns its world transform');
    }
    this.localTransform = options.localTransform?.clone() ?? TransformN.identity(4);
    assertTransform4(this.localTransform, 'PolytopeCollider4 localTransform');
    this.manualTransform = options.transform?.clone() ?? TransformN.identity(4);
    assertTransform4(this.manualTransform, 'PolytopeCollider4 transform');
    this.shape = new TransformedSupportShapeN(topologicalSource);
    this.friction = options.material?.friction ?? 0.5;
    this.restitution = options.material?.restitution ?? 0;
    assertMaterial(this.friction, this.restitution, 'PolytopeCollider4');
    this.collisionGroup = unsigned32(options.collisionGroup ?? 1, 'collisionGroup');
    this.collisionMask = unsigned32(
      options.collisionMask ?? 0xffff_ffff,
      'collisionMask'
    );
    this.enabled = options.enabled ?? true;
    this.sync();
  }

  get participant(): ContactParticipant4 {
    return this._participant;
  }

  setParticipant(participant: ContactParticipant4): this {
    this._participant = participant;
    if (!ownsColliderPose(participant)) {
      this.manualTransform = this.shape.transform.compose(this.localTransform.inverse());
    }
    return this.sync();
  }

  setTransform(transform: TransformN): this {
    if (ownsColliderPose(this._participant)) {
      throw new Error('PolytopeCollider4.setTransform: body pose is authoritative');
    }
    assertTransform4(transform, 'PolytopeCollider4 transform');
    this.manualTransform = transform.clone();
    return this.sync();
  }

  sync(): this {
    const root = ownsColliderPose(this._participant)
      ? new TransformN(
        4,
        this._participant.rotation.clone(),
        this._participant.position.clone()
      )
      : this.manualTransform;
    this.shape.transform = root.compose(this.localTransform);
    return this;
  }
}

export interface HyperplaneContactCollider4Options {
  readonly id: string;
  readonly normal: VecN | ArrayLike<number>;
  readonly offset?: number;
  /** Prescribed motion supplies velocity only; geometry remains explicit. */
  readonly participant?: RigidMotion4 | null;
  readonly material?: ContactMaterial4;
  readonly collisionGroup?: number;
  readonly collisionMask?: number;
  readonly enabled?: boolean;
}

/** Infinite R4 contact boundary kept outside compact-support broadphase. */
export class HyperplaneContactCollider4 implements ContactColliderPolicy4 {
  readonly id: string;
  private _shape: HyperplaneColliderN;
  friction: number;
  restitution: number;
  collisionGroup: number;
  collisionMask: number;
  enabled: boolean;
  private _participant: RigidMotion4 | null;

  constructor(options: HyperplaneContactCollider4Options) {
    assertColliderId(options.id, 'HyperplaneContactCollider4');
    if (
      options.participant instanceof RigidBody4 ||
      options.participant instanceof KinematicBody4
    ) {
      throw new Error(
        'HyperplaneContactCollider4: an infinite plane cannot have a pose-owning body'
      );
    }
    this.id = options.id;
    this._participant = options.participant ?? null;
    this._shape = plane4(options.normal, options.offset ?? 0);
    this.friction = options.material?.friction ?? 0.5;
    this.restitution = options.material?.restitution ?? 0;
    assertMaterial(this.friction, this.restitution, 'HyperplaneContactCollider4');
    this.collisionGroup = unsigned32(options.collisionGroup ?? 1, 'collisionGroup');
    this.collisionMask = unsigned32(
      options.collisionMask ?? 0xffff_ffff,
      'collisionMask'
    );
    this.enabled = options.enabled ?? true;
  }

  get participant(): RigidMotion4 | null {
    return this._participant;
  }

  get shape(): HyperplaneColliderN {
    return this._shape;
  }

  setParticipant(participant: RigidMotion4 | null): this {
    if (participant instanceof RigidBody4 || participant instanceof KinematicBody4) {
      throw new Error(
        'HyperplaneContactCollider4: an infinite plane cannot have a pose-owning body'
      );
    }
    this._participant = participant;
    return this;
  }

  setPlane(normal: VecN | ArrayLike<number>, offset = 0): this {
    this._shape = plane4(normal, offset);
    return this;
  }

  sync(): this {
    return this;
  }
}

export type CompactContactCollider4 =
  | HyperboxCollider4
  | GlomeCollider4
  | PolytopeCollider4;
export type ContactCollider4 = CompactContactCollider4 | HyperplaneContactCollider4;

/**
 * One pair the pipeline examined in a step, and what came of it.
 *
 * Detection and response are separate facts. `patch` says the two shapes
 * touch; `responded` says the solver was given something to do about it, and
 * a pair can be the first without being the second — two static colliders
 * meet and there is nothing to push apart. Counting contacts by `responded`
 * therefore undercounts, and counting collisions by `patch` overcounts the
 * work done.
 *
 * The friction and restitution here are the pair's, combined from what each
 * collider's policy contributed, rather than either collider's own.
 */
export interface ContactPipelinePair4 {
  /** Identity of the ordered pair, stable across steps for warm-starting. */
  readonly id: string;
  /** The first collider, in the order the pair was formed. */
  readonly colliderA: ContactCollider4;
  /** The second. */
  readonly colliderB: ContactCollider4;
  /** What the narrowphase established, including which capability answered. */
  readonly narrowphase: NarrowphaseDispatchResultN;
  /** The contact region, whose type follows from the pair of shapes;
   * `null` when they do not touch. */
  readonly patch:
    | HyperboxContactPatch4
    | PolytopeContactPatch4
    | PolytopeHyperplaneContactPatch4
    | HyperboxHyperplaneContactPatch4
    | SmoothPointContactPatchN
    | null;
  /** Coulomb coefficient for this pair, combined from both policies. */
  readonly friction: number;
  /** Restitution for this pair, likewise combined. */
  readonly restitution: number;
  /** Constraints this pair contributed, by id, for matching them next step. */
  readonly constraintIds: readonly string[];
  /** Whether it contributed any — equivalently, whether `constraintIds` is
   * non-empty. */
  readonly responded: boolean;
}

export interface ContactPipelineResult4 {
  readonly pairs: readonly ContactPipelinePair4[];
  readonly response: ContactSolveResult4;
  readonly colliderCount: number;
  readonly compactColliderCount: number;
  readonly hyperplaneColliderCount: number;
  /** Compact/compact plus compact/hyperplane pairs; plane/plane is excluded. */
  readonly possiblePairs: number;
  /** Compact candidates retained by broadphase plus every compact/plane pair. */
  readonly candidatePairs: number;
  readonly compactCandidatePairs: number;
  readonly hyperplaneCandidatePairs: number;
  readonly broadphaseRejectedPairs: number;
  /** Diagnostics cover only the finite compact-collider lane. */
  readonly broadphase: BroadphaseDiagnosticsN;
  readonly filteredPairs: number;
  readonly narrowphasePairs: number;
  readonly distancePairs: number;
  readonly unsupportedPairs: number;
  readonly contactPairs: number;
  readonly respondingPairs: number;
  readonly constraintCount: number;
  readonly retiredNarrowphasePairIds: readonly string[];
}

export interface ContactPipelineWorldStep4 {
  readonly substeps: readonly ContactPipelineResult4[];
  readonly final: ContactPipelineResult4;
}

const DEFAULT_CONTINUOUS_DISTANCE_TOLERANCE = 1e-12;
const worldsInBudgetCallback = new WeakSet<PhysicsWorld4>();

export interface ContactPipelineContinuousOptions4 {
  /**
   * Pose intervals per force-integrated substep. Each interval sweeps all
   * admitted pairs and resolves contacts before planning the next interval.
   * The event budget and each rotating pair's depth allowance span the
   * entire substep. Default 1.
   */
  readonly poseIntervalsPerSubstep?: number;
  /** Maximum impact-pair records per substep. All pairs sharing a response must fit together. Default 8. */
  readonly maxEventsPerSubstep?: number;
  /**
   * An unconsumed event within this many seconds of the scan start is also
   * reported in `indeterminatePairIds`. Default 1e-12. All positive intervals
   * are swept, including intervals shorter than this tolerance.
   */
  readonly timeTolerance?: number;
  /** Zero band for externally prescribed kinematic velocity. Default 1e-12. */
  readonly angularVelocityTolerance?: number;
  /** Conservative-advancement policy for compact/compact casts. */
  readonly castOptions?: ConvexLinearCastOptionsN;
  /**
   * Largest gap, in world units, at which a contact-band event's own
   * hyperbox/hyperbox or hyperbox/hyperplane pair is solved as touching.
   *
   * A rotating cast stops anywhere within its `distanceTolerance` band, while
   * the exact hyperbox routes call a pair touching only within their own
   * contact tolerance. When the event solve would see the pair as separated,
   * an upper bound on its gap is taken at the event pose: the distance between
   * GJK's witness points clamped into the two boxes, or the exact plane
   * distance, plus a declared rounding envelope (64 epsilon times the
   * coordinate magnitude). If that bound is at most
   * `min(castOptions.distanceTolerance, contactBridgeGap)`, the pair is
   * admitted to that solve and treated as touching on its real separating
   * axis with zero depth; the anchors keep the measured gap. A cap the bound
   * cannot resolve is refused. Default `1e-8`, the hyperbox manifold's
   * default vertex merge band, so a bridged contact is never offset by more
   * than that manifold already ignores. `0` turns the bridge off. A cast with
   * any positive `targetDistance` is never bridged.
   */
  readonly contactBridgeGap?: number;
  /**
   * Strict pose evaluations one remainder check may spend, including the two
   * endpoints. Projecting an already evaluated box pose onto a fixed axis
   * consumes no additional pose. A budget of 1 can therefore never certify.
   * Default 1024; must be a positive integer. Running out lists the pair in
   * `uncertifiedRemainderPairIds`.
   */
  readonly remainderCheckEvaluations?: number;
  /**
   * Policy for an uncertified rotating box/box or box/plane remainder.
   * Default `report` advances and lists the pair. With `stop`, all pose
   * owners advance only across the common certified prefix, and later
   * substeps are left unstarted. An event-limit also ends the call in this
   * mode. The normal force kick for each started substep has already run.
   */
  readonly remainderPolicy?: 'report' | 'stop';
  /**
   * In stop mode, inspect the live pose when an evaluation or event budget
   * runs out. Return a larger safe integer to continue this substep with
   * that budget. Each kind can be extended once per substep. A callback
   * must be synchronous and leave the world and pipeline untouched.
   */
  readonly onBudgetStop?: (stop: ContactPipelineBudgetStop4) => number | void;
}

/** A synchronous inspection of the world at a recoverable computational limit in a continuous step. */
export interface ContactPipelineBudgetStop4 {
  /** Which budget the caller can increase at this pose. */
  readonly reason: 'remainder-check' | 'event-limit';
  /** Zero-based index of the substep whose forces have already been integrated. */
  readonly substepIndex: number;
  /** Unadvanced pose time across the whole frame at this stop. */
  readonly remainingPoseDt: number;
  /** Current per-pair evaluation ceiling or maximum event count for this substep. */
  readonly budget: number;
  /** Pairs whose proposed span lacks a certificate, or all pairs at the next impact time. */
  readonly pairIds: readonly string[];
}

export type ContactPipelineContinuousStatus4 =
  | 'complete'
  | 'partial'
  | 'event-limit';

export interface ContactPipelineContinuousEvent4 {
  readonly pairId: string;
  /** Time from the beginning of this substep. */
  readonly time: number;
  /** Fraction of the remaining trajectory actually advanced to the shared response pose. */
  readonly remainingFraction: number;
  /** Original pair query, including the time it independently entered the contact band. */
  readonly cast: ContactPipelineContinuousCast4;
  /** Events resolved at the same pose share one solve result. */
  readonly solve: ContactPipelineResult4;
}

export type ContactPipelineContinuousCast4 =
  | ConvexLinearCastResultN
  | HyperplaneLinearCastResultN
  | ConvexRigidCastResult4
  | HyperplaneRigidCastResult4;

export interface ContactPipelineContinuousSubstep4 {
  readonly status: ContactPipelineContinuousStatus4;
  readonly requestedDt: number;
  readonly advancedDt: number;
  readonly remainingDt: number;
  readonly initial: ContactPipelineResult4;
  readonly events: readonly ContactPipelineContinuousEvent4[];
  readonly final: ContactPipelineResult4;
  readonly castPairs: number;
  /** One compact-collider swept-broadphase record per impact scan. */
  readonly sweptBroadphase: readonly BroadphaseDiagnosticsN[];
  /** Reserved for dynamic angular trajectories unsupported by a collider type. */
  readonly angularFallbackPairIds: readonly string[];
  readonly kinematicFallbackPairIds: readonly string[];
  readonly indeterminatePairIds: readonly string[];
  /**
   * Pairs with at least one recorded event whose own solve did not respond.
   *
   * After each event the pipeline looks up `event.pairId` in that event's
   * `solve.pairs`; a missing entry or `responded === false` lists the pair
   * here and makes the substep `partial`. A later response does not remove
   * an entry, and contacts of other pairs never count as consumption.
   * Reporting only: the pose, velocity and impulse sequence is unchanged, so
   * an unconsumed pair may still pass through within the substep.
   * Sorted and deduplicated.
   */
  readonly unconsumedEventPairIds: readonly string[];
  /**
   * Rotating hyperbox/hyperbox and hyperbox/hyperplane pairs whose proposed
   * motion could not be certified while CCD was not protecting them.
   *
   * A pair that starts a scan inside its contact band (an initial overlap or
   * a zero-time impact) gets no impact event. For a rotating hyperbox pair
   * the pipeline checks the proposed advance using the point-speed bound and a fixed-axis
   * bound on projected rotational acceleration. Both use strict SAT or plane
   * distances and a declared rounding envelope. The pair is listed and
   * the substep made `partial`, when the depth may exceed the reference
   * depth by more than the solver's `penetrationSlop`, or when
   * `remainderCheckEvaluations` runs out first. Under `remainderPolicy: 'stop'`
   * the list refers to the proposed span before clipping to the earliest
   * certified limit. The reference is the depth at the segment start. With
   * multiple pose intervals the first checked depth of that pair is retained
   * for the entire force substep. Other shape families are not checked.
   * Sorted and deduplicated.
   */
  readonly uncertifiedRemainderPairIds: readonly string[];
}

export interface ContactPipelineContinuousWorldStep4 {
  /**
   * Total unadvanced pose time in seconds, including unstarted substeps.
   * Forces have already been integrated over each started substep's
   * `requestedDt`. This value measures pose time and is not a fresh
   * force-integration interval.
   */
  readonly remainingPoseDt: number;
  readonly status: ContactPipelineContinuousStatus4;
  readonly substeps: readonly ContactPipelineContinuousSubstep4[];
  readonly final: ContactPipelineResult4;
}

export interface ContactPipeline4Options {
  readonly solver?: ContactSolver4;
  readonly solverOptions?: ContactSolver4Options;
  readonly candidateProvider?: BroadphaseCandidateProviderN<CompactContactCollider4>;
  readonly narrowphaseDispatcher?: NarrowphaseDispatcherN;
  readonly hyperboxContactOptions?: HyperboxContactOptions4;
  readonly smoothContactOptions?: SmoothContactOptionsN;
  readonly mixedContactOptions?: MixedAnalyticContactOptions4;
  readonly polytopeContactOptions?: Omit<PolytopeContactOptions4, 'epaOptions'>;
  readonly polytopeHyperplaneContactOptions?: Omit<
    PolytopeHyperplaneContactOptions4,
    'polytopeMargin'
  >;
  /** Extra compact AABB expansion beyond query tolerances. Default 0. */
  readonly broadphasePadding?: number;
  readonly mixFriction?: (frictionA: number, frictionB: number) => number;
  readonly mixRestitution?: (restitutionA: number, restitutionB: number) => number;
  readonly pairFilter?: (
    colliderA: ContactCollider4,
    colliderB: ContactCollider4
  ) => boolean;
}

/**
 * Deterministic mixed-shape R4 contact orchestration.
 *
 * Finite hyperboxes, vertex polytopes, and glomes share the configured N-D
 * broadphase. Infinite hyperplanes use a separate exhaustive compact/plane
 * lane. The capability dispatcher decides whether each admitted pair yields
 * distance, exact deep contact, or an explicit unsupported result.
 */
export class ContactPipeline4 {
  readonly solver: ContactSolver4;
  readonly candidateProvider: BroadphaseCandidateProviderN<CompactContactCollider4>;
  readonly narrowphaseDispatcher: NarrowphaseDispatcherN;
  readonly hyperboxContactOptions: HyperboxContactOptions4;
  readonly smoothContactOptions: SmoothContactOptionsN;
  readonly mixedContactOptions: MixedAnalyticContactOptions4;
  readonly polytopeContactOptions: Omit<PolytopeContactOptions4, 'epaOptions'>;
  readonly polytopeHyperplaneContactOptions: Omit<
    PolytopeHyperplaneContactOptions4,
    'polytopeMargin'
  >;
  readonly broadphasePadding: number;
  private readonly colliders = new Map<string, ContactCollider4>();
  private inBudgetCallback = false;
  private readonly mixFriction: (frictionA: number, frictionB: number) => number;
  private readonly mixRestitution: (
    restitutionA: number,
    restitutionB: number
  ) => number;
  private readonly pairFilter: (
    colliderA: ContactCollider4,
    colliderB: ContactCollider4
  ) => boolean;

  constructor(options: ContactPipeline4Options = {}) {
    if (options.solver && options.solverOptions) {
      throw new Error('ContactPipeline4: provide solver or solverOptions, not both');
    }
    this.solver = options.solver ?? new ContactSolver4(options.solverOptions);
    this.candidateProvider =
      options.candidateProvider ??
      new SweepAndPruneCandidateProviderN<CompactContactCollider4>();
    this.narrowphaseDispatcher =
      options.narrowphaseDispatcher ?? new NarrowphaseDispatcherN();
    this.hyperboxContactOptions = { ...options.hyperboxContactOptions };
    this.smoothContactOptions = { ...options.smoothContactOptions };
    this.mixedContactOptions = { ...options.mixedContactOptions };
    this.polytopeContactOptions = { ...options.polytopeContactOptions };
    this.polytopeHyperplaneContactOptions = {
      ...options.polytopeHyperplaneContactOptions
    };
    const extraPadding = options.broadphasePadding ?? 0;
    if (!Number.isFinite(extraPadding) || extraPadding < 0) {
      throw new Error('ContactPipeline4: broadphasePadding must be finite and non-negative');
    }
    this.broadphasePadding = Math.max(
      this.hyperboxContactOptions.contactTolerance ?? 1e-12,
      this.smoothContactOptions.tolerance ?? 1e-12,
      this.mixedContactOptions.tolerance ?? 1e-12,
      this.polytopeContactOptions.clipTolerance ?? 1e-9
    ) + extraPadding;
    this.mixFriction = options.mixFriction ?? geometricMean;
    this.mixRestitution = options.mixRestitution ?? Math.max;
    this.pairFilter = options.pairFilter ?? (() => true);
  }

  get size(): number {
    return this.colliders.size;
  }

  addCollider(collider: ContactCollider4): this {
    const existing = this.colliders.get(collider.id);
    if (existing && existing !== collider) {
      throw new Error(`ContactPipeline4: duplicate collider ID ${collider.id}`);
    }
    this.colliders.set(collider.id, collider);
    return this;
  }

  removeCollider(colliderOrId: ContactCollider4 | string): this {
    const id = typeof colliderOrId === 'string' ? colliderOrId : colliderOrId.id;
    this.colliders.delete(id);
    return this;
  }

  getCollider(id: string): ContactCollider4 | undefined {
    return this.colliders.get(id);
  }

  sync(): this {
    for (const collider of this.colliders.values()) collider.sync();
    return this;
  }

  solve(dt: number): ContactPipelineResult4 {
    return this.solveWithBridges(dt);
  }

  /**
   * Assemble the discrete constraints once, applying any pair-local bridges
   * measured at the current event pose.
   */
  private solveWithBridges(
    dt: number,
    bridges?: ReadonlyMap<string, BridgedEvent4>
  ): ContactPipelineResult4 {
    if (!Number.isFinite(dt) || dt <= 0) {
      throw new Error('ContactPipeline4.solve: dt must be finite and positive');
    }
    const active = Array.from(this.colliders.values())
      .filter((collider) => collider.enabled)
      .sort((left, right) => compareIds(left.id, right.id));
    for (const collider of active) {
      assertColliderPolicy(collider);
      collider.sync();
    }
    const compact = active.filter(isCompactCollider);
    const hyperplanes = active.filter(isHyperplaneContactCollider);
    const proxies: BroadphaseProxyN<CompactContactCollider4>[] = compact.map(
      (collider) => ({
        id: collider.id,
        bounds: collider instanceof HyperboxCollider4
          ? hyperboxBounds4(collider.shape, this.broadphasePadding)
          : supportShapeBoundsN(collider.shape, this.broadphasePadding),
        value: collider
      })
    );
    const broadphaseResult = this.candidateProvider.compute(proxies);
    const compactCandidates = resolveCompactCandidates(compact, broadphaseResult.pairs);
    const candidates: [ContactCollider4, ContactCollider4][] = [...compactCandidates];
    for (const finite of compact) {
      for (const plane of hyperplanes) candidates.push(canonicalColliderPair(finite, plane));
    }
    if (bridges?.size) {
      // Broadphase padding can be narrower than a verified event-pair gap.
      const present = new Set(candidates.map(([a, b]) => contactPairId4(a.id, b.id)));
      for (const [id, bridge] of bridges) {
        if (!present.has(id)) candidates.push(canonicalColliderPair(bridge.colliderA, bridge.colliderB));
      }
    }
    candidates.sort(compareColliderPairs);

    const compactPossiblePairs = unorderedPairCount(compact.length);
    const hyperplaneCandidatePairs = compact.length * hyperplanes.length;
    const possiblePairs = compactPossiblePairs + hyperplaneCandidatePairs;
    const broadphase = normalizedBroadphaseDiagnostics(
      this.candidateProvider.id,
      compact.length,
      compactPossiblePairs,
      compactCandidates.length,
      broadphaseResult.diagnostics
    );

    let filteredPairs = 0;
    const admitted: [ContactCollider4, ContactCollider4][] = [];
    for (const pair of candidates) {
      if (!collisionMasksAdmit(pair[0], pair[1]) || !this.pairFilter(pair[0], pair[1])) {
        filteredPairs++;
      } else {
        admitted.push(pair);
      }
    }
    const requests: NarrowphaseDispatchRequestN[] = admitted.map(
      ([colliderA, colliderB]) => {
        const pairId = contactPairId4(colliderA.id, colliderB.id);
        const tolerance = bridges?.get(pairId)?.contactTolerance ?? null;
        return {
          pairId,
          shapeA: colliderA.shape,
          shapeB: colliderB.shape,
          mode: 'best',
          // The event-pose bound applies only to the pair that supplied it.
          hyperboxOptions: tolerance === null
            ? this.hyperboxContactOptions
            : { ...this.hyperboxContactOptions, contactTolerance: tolerance },
          smoothContactOptions: this.smoothContactOptions,
          mixedContactOptions: tolerance === null
            ? this.mixedContactOptions
            : { ...this.mixedContactOptions, tolerance },
          polytopeOptions: this.polytopeContactOptions,
          polytopeHyperplaneOptions: this.polytopeHyperplaneContactOptions
        };
      }
    );
    const dispatched = this.narrowphaseDispatcher.dispatchBatch(requests);
    const pairById = new Map(
      admitted.map((pair) => [contactPairId4(pair[0].id, pair[1].id), pair])
    );
    const constraints: ContactConstraint4[] = [];
    const pairs: ContactPipelinePair4[] = [];
    let distancePairs = 0;
    let unsupportedPairs = 0;
    let contactPairs = 0;
    let respondingPairs = 0;
    for (const narrowphase of dispatched.results) {
      const pair = pairById.get(narrowphase.pairId);
      if (!pair) throw new Error('ContactPipeline4: dispatcher returned an unknown pair');
      const [colliderA, colliderB] = pair;
      const friction = this.mixFriction(colliderA.friction, colliderB.friction);
      const restitution = this.mixRestitution(
        colliderA.restitution,
        colliderB.restitution
      );
      assertMaterial(friction, restitution, 'ContactPipeline4 material mixer');
      if (
        narrowphase.kind === 'distance' ||
        narrowphase.kind === 'shallow-contact' ||
        narrowphase.kind === 'penetration'
      ) {
        distancePairs++;
      }
      if (narrowphase.kind === 'unsupported') unsupportedPairs++;
      const patch = contactPatch(narrowphase);
      const canRespond =
        patch !== null &&
        (colliderA.participant instanceof RigidBody4 ||
          colliderB.participant instanceof RigidBody4);
      const pairConstraints = canRespond
        ? constraintsFromPatch(
            narrowphase,
            colliderA.participant,
            colliderB.participant,
            friction,
            restitution
          )
        : [];
      if (patch) contactPairs++;
      if (pairConstraints.length > 0) respondingPairs++;
      constraints.push(...pairConstraints);
      pairs.push({
        id: narrowphase.pairId,
        colliderA,
        colliderB,
        narrowphase,
        patch,
        friction,
        restitution,
        constraintIds: pairConstraints.map(({ id }) => id),
        responded: pairConstraints.length > 0
      });
    }
    const response = this.solver.solve(constraints, dt);
    return {
      pairs,
      response,
      colliderCount: active.length,
      compactColliderCount: compact.length,
      hyperplaneColliderCount: hyperplanes.length,
      possiblePairs,
      candidatePairs: candidates.length,
      compactCandidatePairs: compactCandidates.length,
      hyperplaneCandidatePairs,
      broadphaseRejectedPairs: compactPossiblePairs - compactCandidates.length,
      broadphase,
      filteredPairs,
      narrowphasePairs: admitted.length,
      distancePairs,
      unsupportedPairs,
      contactPairs,
      respondingPairs,
      constraintCount: constraints.length,
      retiredNarrowphasePairIds: dispatched.retiredPairIds
    };
  }

  private assertFrameAvailable(world: PhysicsWorld4): void {
    if (this.inBudgetCallback || worldsInBudgetCallback.has(world)) {
      throw new Error('ContactPipeline4: cannot start a frame inside an active budget callback for this world or pipeline');
    }
  }

  stepWorld(
    world: PhysicsWorld4,
    dt: number,
    substeps = 1
  ): ContactPipelineWorldStep4 {
    this.assertFrameAvailable(world);
    const kinematicBodies = collectKinematicBodies4(this.colliders.values());
    for (const body of kinematicBodies) planKinematicBodyPose4(body, dt);
    const results: ContactPipelineResult4[] = [];
    world.step(dt, substeps, (substepDt) => {
      results.push(this.solve(substepDt));
      for (const body of kinematicBodies) {
        applyKinematicBodyPosePlan4(
          planKinematicBodyPose4(body, substepDt),
          1
        );
      }
    });
    this.sync();
    return { substeps: results, final: results[results.length - 1]! };
  }

  /**
   * Opt-in event-driven rigid CCD followed by the existing discrete solver.
   *
   * Every scan and pose advance shares one frozen trajectory per dynamic or
   * pose-owning kinematic body. Centered glomes retain the linear fast
   * path; velocity-only prescribed motion remains a `partial` fallback.
   */
  stepWorldContinuous(
    world: PhysicsWorld4,
    dt: number,
    substeps = 1,
    options: ContactPipelineContinuousOptions4 = {}
  ): ContactPipelineContinuousWorldStep4 {
    this.assertFrameAvailable(world);
    if (!Number.isFinite(dt) || dt <= 0) {
      throw new Error(
        'ContactPipeline4.stepWorldContinuous: dt must be finite and positive'
      );
    }
    if (!Number.isSafeInteger(substeps) || substeps < 1) {
      throw new Error(
        'ContactPipeline4.stepWorldContinuous: substeps must be a positive integer'
      );
    }
    const resolved = resolveContinuousOptions(options);
    const onBudgetStop = options.onBudgetStop;
    if (onBudgetStop !== undefined && typeof onBudgetStop !== 'function') {
      throw new Error('ContactPipeline4.stepWorldContinuous: onBudgetStop must be a function');
    }
    const kinematicBodies = collectKinematicBodies4(this.colliders.values());
    for (const body of kinematicBodies) planKinematicBodyPose4(body, dt);
    for (const collider of this.colliders.values()) {
      if (
        collider.participant instanceof RigidBody4 &&
        !world.bodies.includes(collider.participant)
      ) {
        throw new Error(
          `ContactPipeline4.stepWorldContinuous: dynamic collider ${collider.id} body is not in the world`
        );
      }
    }

    const requestedDt = dt / substeps;
    const intervalCount = resolved.poseIntervalsPerSubstep;
    const firstIntervalDt = requestedDt / intervalCount;
    if (intervalCount > 1 && (requestedDt < intervalCount * Number.MIN_VALUE ||
        requestedDt - firstIntervalDt === requestedDt)) {
      throw new Error('ContactPipeline4.stepWorldContinuous: pose intervals exceed time resolution');
    }
    const results: ContactPipelineContinuousSubstep4[] = [];
    let callbackFailure: { error: unknown } | undefined;
    const askForBudget = (stop: ContactPipelineBudgetStop4): number => {
      this.inBudgetCallback = true;
      worldsInBudgetCallback.add(world);
      const { budget } = stop;
      try {
        const next = onBudgetStop?.(stop);
        return typeof next === 'number' && Number.isSafeInteger(next) && next > budget
          ? next : budget;
      } catch (error) {
        // Finish at the same pose as a declined extension and retire frame forces.
        callbackFailure = { error };
        return budget;
      } finally {
        worldsInBudgetCallback.delete(world);
        this.inBudgetCallback = false;
      }
    };
    for (let substep = 0; substep < substeps; substep++) {
      world.integrateVelocities(requestedDt);
      this.sync();
      let intervalDt = firstIntervalDt;
      let intervalEnd = intervalDt;
      const initial = this.solve(intervalDt);
      let poseSolve = initial;
      let eventsAtPose: readonly ContinuousImpact4[] = [];
      const events: ContactPipelineContinuousEvent4[] = [];
      const angularFallbackPairIds = new Set<string>();
      const kinematicFallbackPairIds = new Set<string>();
      const indeterminatePairIds = new Set<string>();
      const unconsumedEventPairIds = new Set<string>();
      const uncertifiedRemainderPairIds = new Set<string>();
      const sweptBroadphase: BroadphaseDiagnosticsN[] = [];
      let castPairs = 0;
      let advancedDt = 0;
      let remainingDt = intervalDt;
      let laterIntervals = intervalCount - 1;
      const referenceDepths = intervalCount > 1 ? new Map<string, number>() : undefined;
      const translationCarry = intervalCount > 1 ? new Map<RigidBody4, TranslationCarry4>() : undefined;
      let eventLimit = false;
      let poseClipped = false;
      let eventBudget = resolved.maxEventsPerSubstep;
      let checkBudget = resolved.remainderCheckEvaluations;
      const unstartedDt = (substeps - substep - 1) * requestedDt;

      while (remainingDt > 0) {
        const posePlans = planContinuousPoses4(
          world,
          this.colliders.values(),
          remainingDt, translationCarry
        );
        const scan = this.scanContinuousImpacts(
          remainingDt,
          resolved,
          posePlans,
          poseSolve,
          eventsAtPose,
          requestedDt
        );
        sweptBroadphase.push(scan.broadphase);
        castPairs += scan.castPairs;
        for (const id of scan.angularFallbackPairIds) angularFallbackPairIds.add(id);
        for (const id of scan.kinematicFallbackPairIds) kinematicFallbackPairIds.add(id);
        for (const id of scan.indeterminatePairIds) indeterminatePairIds.add(id);
        const requiredEvents = events.length + scan.impacts.length;
        if (requiredEvents > eventBudget) {
          if (onBudgetStop && resolved.remainderPolicy === 'stop' && eventBudget === resolved.maxEventsPerSubstep) {
            eventBudget = askForBudget({ reason: 'event-limit', substepIndex: substep,
              remainingPoseDt: remainingDt + (requestedDt - intervalEnd) + unstartedDt,
              budget: eventBudget, pairIds: scan.impacts.map(impact => impact.pairId) });
          }
          if (requiredEvents > eventBudget) {
            eventLimit = true;
            break;
          }
        }
        const fraction = scan.impactFraction;
        let observedFraction = 0;
        const canExtendCheck = onBudgetStop && checkBudget === resolved.remainderCheckEvaluations;
        const advanceFraction = this.checkedAdvanceFraction(
          scan.inBandRotatingPairs, posePlans, fraction, resolved.remainderPolicy, checkBudget,
          uncertifiedRemainderPairIds, canExtendCheck ? (prefix, pairIds) => {
            observedFraction = prefix;
            if (remainingDt * prefix > 0) {
              applyContinuousPosePlans4(posePlans, prefix);
              this.sync();
            }
            checkBudget = askForBudget({ reason: 'remainder-check', substepIndex: substep,
              remainingPoseDt: remainingDt * (1 - prefix) + (requestedDt - intervalEnd) + unstartedDt,
              budget: checkBudget, pairIds });
            return checkBudget;
          } : undefined, referenceDepths
        );
        poseClipped = advanceFraction < fraction;
        const advanceDt = remainingDt * advanceFraction;
        // Carries are computed for a whole frozen plan. A fractional event
        // or stop ends that run of full translations.
        if (advanceFraction !== 1) translationCarry?.clear();
        if (advanceDt > 0) {
          if (advanceFraction !== observedFraction) {
            applyContinuousPosePlans4(posePlans, advanceFraction);
            this.sync();
          }
          advancedDt += advanceDt;
          remainingDt = poseClipped ? remainingDt * (1 - advanceFraction) : remainingDt - advanceDt;
          if (intervalCount > 1 && remainingDt === 0) advancedDt = intervalEnd;
        }
        // A future impact on this scan must never be solved at a clipped pose.
        if (poseClipped) break;
        if (scan.impacts.length > 0) {
          const bridges = new Map<string, BridgedEvent4>();
          for (const impact of scan.impacts) {
            const bridge = this.bridgeEvent(impact, resolved);
            if (bridge) bridges.set(impact.pairId, bridge);
          }
          const solve = this.solveWithBridges(intervalDt, bridges);
          poseSolve = solve;
          eventsAtPose = scan.impacts;
          const respondingIds = new Set<string>();
          if (solve.contactPairs > 0) {
            for (const pair of solve.pairs) {
              if (pair.responded) respondingIds.add(pair.id);
            }
          }
          for (const { pairId, cast } of scan.impacts) {
            events.push({ pairId, time: advancedDt, remainingFraction: fraction, cast, solve });
            // Consumption is per pair, even when other contacts in this solve responded.
            if (!respondingIds.has(pairId)) {
              unconsumedEventPairIds.add(pairId);
              if (advanceDt <= resolved.timeTolerance) indeterminatePairIds.add(pairId);
            }
          }
        } else if (laterIntervals > 0) {
          poseSolve = this.solve(intervalDt);
          eventsAtPose = [];
        }
        if (remainingDt === 0 && laterIntervals > 0) {
          laterIntervals--;
          const nextEnd = requestedDt * ((intervalCount - laterIntervals) / intervalCount);
          intervalDt = nextEnd - intervalEnd;
          intervalEnd = nextEnd;
          remainingDt = intervalDt;
        }
      }
      remainingDt += requestedDt - intervalEnd;
      this.sync();
      const final = this.solve(intervalDt);
      const hasFallback =
        angularFallbackPairIds.size > 0 ||
        kinematicFallbackPairIds.size > 0 ||
        indeterminatePairIds.size > 0 ||
        unconsumedEventPairIds.size > 0 ||
        uncertifiedRemainderPairIds.size > 0;
      const status: ContactPipelineContinuousStatus4 = eventLimit
        ? 'event-limit'
        : hasFallback
          ? 'partial'
          : 'complete';
      results.push({
        status,
        requestedDt,
        advancedDt,
        remainingDt,
        initial,
        events,
        final,
        castPairs,
        sweptBroadphase,
        angularFallbackPairIds: Array.from(angularFallbackPairIds).sort(compareIds),
        kinematicFallbackPairIds: Array.from(kinematicFallbackPairIds).sort(compareIds),
        indeterminatePairIds: Array.from(indeterminatePairIds).sort(compareIds),
        unconsumedEventPairIds: Array.from(unconsumedEventPairIds).sort(compareIds),
        uncertifiedRemainderPairIds: Array.from(uncertifiedRemainderPairIds).sort(compareIds)
      });
      if (poseClipped || (eventLimit && resolved.remainderPolicy === 'stop')) break;
    }
    world.clearAccumulators();
    this.sync();
    if (callbackFailure) throw callbackFailure.error;
    const status: ContactPipelineContinuousStatus4 = results.some(
      ({ status }) => status === 'event-limit'
    )
      ? 'event-limit'
      : results.some(({ status }) => status === 'partial')
        ? 'partial'
        : 'complete';
    return {
      status,
      substeps: results,
      remainingPoseDt: results.reduce((sum, step) => sum + step.remainingDt, (substeps - results.length) * requestedDt),
      final: results[results.length - 1]!.final
    };
  }

  private scanContinuousImpacts(
    remainingDt: number,
    options: ResolvedContinuousOptions4,
    posePlans: ReadonlyMap<ContinuousPoseOwner4, ContinuousPosePlan4>,
    poseSolve: ContactPipelineResult4,
    eventsAtPose: readonly ContinuousImpact4[],
    substepDt: number
  ): ContinuousImpactScan4 {
    const active = Array.from(this.colliders.values())
      .filter((collider) => collider.enabled)
      .sort((left, right) => compareIds(left.id, right.id));
    const compact = active.filter(isCompactCollider);
    const hyperplanes = active.filter(isHyperplaneContactCollider);
    const targetDistance = options.castOptions.targetDistance ?? 0;
    const distanceTolerance = options.castOptions.distanceTolerance ?? DEFAULT_CONTINUOUS_DISTANCE_TOLERANCE;
    const bridgeCap = Math.min(distanceTolerance, options.contactBridgeGap);
    const clockWindow = Math.min(1, 8 * Number.EPSILON * (substepDt / remainingDt));
    // The wider search only nominates hits for a geometric crossing check.
    const fractionWindow = targetDistance === 0 && bridgeCap > 0
      ? Math.max(clockWindow, Math.sqrt(Number.EPSILON)) : 0;
    const padding = Math.max(this.broadphasePadding, targetDistance + distanceTolerance);
    const proxies: BroadphaseProxyN<CompactContactCollider4>[] = compact.map(
      (collider) => ({
        id: collider.id,
        bounds: sweptColliderBounds4(
          collider,
          ownsColliderPose(collider.participant)
            ? posePlans.get(collider.participant)!.trajectory.linearDisplacement
            : colliderLinearDisplacement4(collider, remainingDt),
          padding
        ),
        value: collider
      })
    );
    const broadphaseResult = this.candidateProvider.compute(proxies);
    const compactCandidates = resolveCompactCandidates(
      compact,
      broadphaseResult.pairs
    );
    const candidates: [ContactCollider4, ContactCollider4][] = [
      ...compactCandidates
    ];
    for (const finite of compact) {
      for (const plane of hyperplanes) {
        candidates.push(canonicalColliderPair(finite, plane));
      }
    }
    candidates.sort(compareColliderPairs);
    const broadphase = normalizedBroadphaseDiagnostics(
      this.candidateProvider.id,
      compact.length,
      unorderedPairCount(compact.length),
      compactCandidates.length,
      broadphaseResult.diagnostics
    );
    const angularFallbackPairIds = new Set<string>();
    const kinematicFallbackPairIds = new Set<string>();
    const indeterminatePairIds = new Set<string>();
    const inBandRotatingPairs: InBandPair4[] = [];
    let castPairs = 0;
    const impacts: ContinuousImpact4[] = [];
    let earliest = Infinity;
    const respondingAtStart = new Set<string>();
    for (const pair of poseSolve.pairs) {
      if (pair.responded) respondingAtStart.add(pair.id);
    }

    for (const [colliderA, colliderB] of candidates) {
        if (
          !collisionMasksAdmit(colliderA, colliderB) ||
          !this.pairFilter(colliderA, colliderB)
        ) continue;
        const pairId = contactPairId4(colliderA.id, colliderB.id);
        if (hasUnmanagedKinematicMotion(colliderA, options.angularVelocityTolerance) ||
            hasUnmanagedKinematicMotion(colliderB, options.angularVelocityTolerance)) {
          kinematicFallbackPairIds.add(pairId);
          continue;
        }
        const dynamicA = colliderA.participant instanceof RigidBody4;
        const dynamicB = colliderB.participant instanceof RigidBody4;
        if (!dynamicA && !dynamicB) continue;

        const requiresRigidCast = hasPlannedGeometricAngularMotion(colliderA, posePlans) ||
          hasPlannedGeometricAngularMotion(colliderB, posePlans);
        let cast: ContactPipelineContinuousCast4;
        if (!requiresRigidCast) {
          const displacementA = colliderPlannedDisplacement4(colliderA, posePlans);
          const displacementB = colliderPlannedDisplacement4(colliderB, posePlans);
          // This proof expires at the next solve. Each scan starts with that
          // pose's responding pairs and the newly planned displacements.
          if (targetDistance === 0 && respondingAtStart.has(pairId) &&
              recedingResponseFace4(colliderA, colliderB, displacementA, displacementB, posePlans,
                distanceTolerance, this.solver.penetrationSlop)) continue;
          cast = castLinearPair4(colliderA, displacementA, colliderB, displacementB, options.castOptions);
          // A zero-time tolerance-band result may still have an open gap.
          // Resolve that gap on the same straight trajectories before skipping it.
          if (cast.time === 0 && !respondingAtStart.has(pairId) &&
              (distanceTolerance > 0 || targetDistance > 0) &&
              (cast.kind !== 'hyperplane' || cast.distance > 0) &&
              displacementA.data.some((value, axis) => value !== displacementB.data[axis])) {
            const physicalOptions = {
              ...options.castOptions,
              targetDistance: 0,
              distanceTolerance: Math.min(distanceTolerance, DEFAULT_CONTINUOUS_DISTANCE_TOLERANCE)
            };
            let physical = cast;
            if (physicalOptions.distanceTolerance < distanceTolerance || targetDistance > 0) {
              physical = castLinearPair4(colliderA, displacementA, colliderB, displacementB, physicalOptions);
            }
            if (physical.time === 0 && physicalOptions.distanceTolerance > 0) {
              physical = castLinearPair4(colliderA, displacementA, colliderB, displacementB, {
                ...physicalOptions, distanceTolerance: 0
              });
            }
            if (targetDistance === 0) {
              cast = physical;
            } else if (physical.status === 'indeterminate' ||
                (physical.status === 'impact' && physical.time !== null && physical.time > 0)) {
              // The pair is already in the caller's standoff band. Preserve
              // its event semantics and report the unprotected physical sweep.
              indeterminatePairIds.add(pairId);
            }
          }
        } else if (isHyperplaneContactCollider(colliderA)) {
          if (!isCompactCollider(colliderB)) {
            throw new Error('ContactPipeline4: plane/plane CCD pair escaped filtering');
          }
          cast = supportShapeHyperplaneRigidCast4(
            colliderB.shape, colliderRigidCastMotion4(colliderB, posePlans), colliderA.shape, options.castOptions
          );
        } else if (isHyperplaneContactCollider(colliderB)) {
          cast = supportShapeHyperplaneRigidCast4(
            colliderA.shape, colliderRigidCastMotion4(colliderA, posePlans), colliderB.shape, options.castOptions
          );
        } else {
          cast = convexRigidCast4(
            colliderA.shape, colliderRigidCastMotion4(colliderA, posePlans),
            colliderB.shape, colliderRigidCastMotion4(colliderB, posePlans), options.castOptions
          );
        }
        castPairs++;
        if (requiresRigidCast && targetDistance === 0 && (cast.status === 'indeterminate' ||
            (cast.status === 'impact' && cast.time !== 0 && respondingAtStart.has(pairId)))) {
          const gap = glomeBoxSweepGapBounds4(colliderA, colliderB, posePlans);
          if (gap && (gap.lower > distanceTolerance || (respondingAtStart.has(pairId) &&
              gap.upper < 0 && gap.lower >= -this.solver.penetrationSlop))) continue;
        }
        if (cast.status === 'indeterminate') {
          indeterminatePairIds.add(pairId);
          continue;
        }
        const startsInBand =
          cast.status === 'initial-overlap' ||
          (cast.status === 'impact' && cast.time === 0);
        if (startsInBand && requiresRigidCast && isHyperboxRoutePair4(colliderA, colliderB)) {
          inBandRotatingPairs.push({ pairId, colliderA, colliderB });
          // The cast's overlap classification uses its distance band. A pair
          // that received no contact can still have a positive flight to make.
          // Keep the original depth check, even when a tighter cast finds it.
          const contactTolerance = this.hyperboxContactOptions.contactTolerance ?? 1e-12;
          if (targetDistance === 0 && distanceTolerance > contactTolerance &&
              !respondingAtStart.has(pairId) && !eventsAtPose.some(event => event.pairId === pairId) &&
              colliderA instanceof HyperboxCollider4 && colliderB instanceof HyperboxCollider4) {
            const gap = hyperboxSat4(colliderA.shape, colliderB.shape, this.hyperboxContactOptions).separation;
            if (gap > contactTolerance + geometryRoundingEnvelope4(colliderA.shape, colliderB.shape)) {
              const physical = convexRigidCast4(
                colliderA.shape, colliderRigidCastMotion4(colliderA, posePlans),
                colliderB.shape, colliderRigidCastMotion4(colliderB, posePlans),
                { ...options.castOptions, distanceTolerance: contactTolerance }
              );
              if (physical.status === 'impact' && physical.time !== null && physical.time > 0) cast = physical;
            }
          }
        }
        if (cast.status !== 'impact' || cast.time === null || cast.time <= 0) continue;
        if (cast.time < earliest) {
          if (earliest - cast.time > fractionWindow) impacts.length = 0;
          earliest = cast.time;
        }
        if (cast.time - earliest <= fractionWindow) impacts.push({ pairId, colliderA, colliderB, cast });
    }
    const first = impacts.filter(impact => impact.cast.time === earliest);
    if (first.length < impacts.length) {
      const later = impacts.filter(impact => impact.cast.time! > earliest &&
        impact.cast.time! - earliest <= fractionWindow);
      this.collectSharedBoxImpacts(first, later, earliest, posePlans, bridgeCap, clockWindow);
    }
    return {
      impactFraction: impacts.length ? earliest : 1,
      impacts: first.sort((a, b) => compareIds(a.pairId, b.pairId)),
      inBandRotatingPairs,
      castPairs,
      broadphase,
      angularFallbackPairIds: Array.from(angularFallbackPairIds),
      kinematicFallbackPairIds: Array.from(kinematicFallbackPairIds),
      indeterminatePairIds: Array.from(indeterminatePairIds)
    };
  }

  /** A later hit needs an original earliest partner and its own bridge at the response pose. */
  private collectSharedBoxImpacts(
    first: ContinuousImpact4[], later: ContinuousImpact4[], time: number,
    plans: ReadonlyMap<ContinuousPoseOwner4, ContinuousPosePlan4>, cap: number, clockWindow: number
  ): void {
    if (later.length === 0 || cap <= 0) return;
    const anchors = first.slice();
    const sweeps = new Map<ContinuousImpact4, BoxImpactSweep4 | null>();
    const sweep = (impact: ContinuousImpact4): BoxImpactSweep4 | null => {
      if (sweeps.has(impact)) return sweeps.get(impact)!;
      const { colliderA: a, colliderB: b, cast } = impact;
      let result: BoxImpactSweep4 | null = null;
      if (cast.kind === 'rigid-convex' && cast.reason === 'contact-band' &&
          a instanceof HyperboxCollider4 && b instanceof HyperboxCollider4 &&
          isBuiltInBox(a.shape) && isBuiltInBox(b.shape)) {
        const worldStart: BoxImpactSweep4['start'] = [hyperboxShapeAt4(a, plans, time), hyperboxShapeAt4(b, plans, time)];
        const stepA = colliderPlannedDisplacement4(a, plans), stepB = colliderPlannedDisplacement4(b, plans);
        const travelA = cast.angularSpeedBoundA * cast.boundingRadiusA;
        const travelB = cast.angularSpeedBoundB * cast.boundingRadiusB;
        const radius = cast.boundingRadiusA + cast.boundingRadiusB;
        const pivot = (c: HyperboxCollider4) => ownsColliderPose(c.participant)
          ? plans.get(c.participant)!.trajectory.start.position : c.shape.center;
        const pivotA = pivot(a), pivotB = pivot(b);
        // The evaluated centres alone can hide cancellation between a large
        // starting pivot and its displacement into the contact pose.
        const poseRounding = 64 * Number.EPSILON * (pivotA.length() + pivotB.length() +
          stepA.length() + stepB.length() + radius + travelA + travelB);
        const gap = boxBridgeGap4(...worldStart, this.hyperboxContactOptions, cap - poseRounding, cast);
        if (gap !== undefined && gap + poseRounding <= cap) {
          const centered = [a, b].every(box => box.localTransform.position.data.every(x => x === 0));
          // The bridge above uses the actual world pose. For the crossing proof
          // translate both centered boxes with A's pivot. Relative centres are
          // formed from the frozen scan inputs before sampling the paths.
          const separation = pivotB.clone().sub(pivotA);
          const travel = stepB.sub(stepA);
          const at = (t: number): BoxImpactSweep4['start'] => [
            hyperboxShapeAt4(a, plans, t, centered ? VecN.zero(4) : undefined),
            hyperboxShapeAt4(b, plans, t, centered ? separation.clone().add(travel.clone().multiplyScalar(t)) : undefined)
          ];
          result = {
            at, start: centered ? at(time) : worldStart, radius,
            // Subtracting represented inputs rounds relative to the difference.
            // Include both terms even when they cancel near the sampled time.
            poseRounding: 64 * Number.EPSILON * (separation.length() + travel.length() + radius + travelA + travelB),
            speed: travel.length() + travelA + travelB,
            spin: Math.max(cast.angularSpeedBoundA, cast.angularSpeedBoundB),
            acceleration: travelA * cast.angularSpeedBoundA + travelB * cast.angularSpeedBoundB,
            centered
          };
        }
      }
      sweeps.set(impact, result);
      return result;
    };
    later.sort((a, b) => a.cast.time! - b.cast.time!);
    // Never chain approximate ties or advance past an intervening event.
    // Each equal-time batch is admitted in full before taking the next one.
    for (let start = 0; start < later.length;) {
      let end = start + 1;
      const nextTime = later[start]!.cast.time!;
      while (end < later.length && later[end]!.cast.time === nextTime) end++;
      const batch = later.slice(start, end);
      const interval = nextTime - time;
      for (const hit of batch) {
        const sharesBody = (anchor: ContinuousImpact4) =>
          [hit.colliderA.participant, hit.colliderB.participant].some(body =>
            body instanceof RigidBody4 && (body === anchor.colliderA.participant || body === anchor.colliderB.participant));
        const joins = anchors.some(anchor => {
          if (!sharesBody(anchor)) return false;
          const a = sweep(anchor), b = sweep(hit);
          if (!a || !b || interval * Math.max(a.speed, b.speed) > cap) return false;
          if (interval <= clockWindow && [a, b].every(pair =>
            interval * pair.speed <= 64 * Number.EPSILON * pair.radius)) return true;
          return shareBoxCrossing4(a, b, time, cap);
        });
        if (!joins) return;
      }
      for (const hit of batch) first.push(hit);
      start = end;
    }
  }

  /**
   * The bridge decision for one contact-band event, at the event pose.
   *
   * Applies only to hyperbox/hyperbox and hyperbox/hyperplane pairs that the
   * unbridged route would call separated, and never when the cast has a
   * positive `targetDistance` (a standoff is a gap, not a contact). The
   * decision uses an upper bound on the true gap, never the cast's distance
   * or a tolerance-rounded GJK distance: for two boxes, the distance between
   * GJK's or the rigid cast's witness points, each clamped into its own box
   * at the response pose (any such pair bounds the gap); for a plane, the exact
   * support distance. Both include a rounding allowance. Built-in boxes can
   * retry the witness measurement in a local frame if the world allowance
   * alone fits the cap. The pair is
   * bridged only if that bound is at most
   * `min(castOptions.distanceTolerance, contactBridgeGap)`; a cap the bound
   * cannot resolve is not bridged. The box/box route uses the checked
   * upper bound as its SAT tolerance. The plane route uses its support gap.
   */
  private bridgeEvent(
    impact: ContinuousImpact4,
    options: ResolvedContinuousOptions4
  ): BridgedEvent4 | null {
    const { cast, colliderA, colliderB } = impact;
    if (cast.status !== 'impact' || cast.reason !== 'contact-band') return null;
    if (!isHyperboxRoutePair4(colliderA, colliderB)) return null;
    if ((options.castOptions.targetDistance ?? 0) > 0) return null;
    const cap = Math.min(
      options.castOptions.distanceTolerance ?? DEFAULT_CONTINUOUS_DISTANCE_TOLERANCE,
      options.contactBridgeGap
    );
    let contactTolerance: number;
    let gapUpperBound: number;
    if (colliderA instanceof HyperboxCollider4 && colliderB instanceof HyperboxCollider4) {
      const gap = boxBridgeGap4(colliderA.shape, colliderB.shape, this.hyperboxContactOptions, cap,
        cast.kind === 'rigid-convex' ? cast : undefined);
      if (gap === undefined) return null;
      gapUpperBound = gap;
      // A different, nearly tied SAT axis can measure a slightly wider gap
      // when the contact tolerance changes. Both projections are bounded by
      // the distance between these witnesses, including its rounding margin.
      contactTolerance = gapUpperBound;
    } else {
      const box = (colliderA instanceof HyperboxCollider4 ? colliderA : colliderB) as HyperboxCollider4;
      const plane = (colliderA instanceof HyperboxCollider4 ? colliderB : colliderA).shape as HyperplaneColliderN;
      contactTolerance = hyperboxPlaneDistance4(box.shape, plane);
      if (contactTolerance <= (this.mixedContactOptions.tolerance ?? 1e-12)) return null;
      gapUpperBound = contactTolerance + geometryRoundingEnvelope4(box.shape, plane);
    }
    if (!(gapUpperBound <= cap)) return null;
    return { pairId: impact.pairId, colliderA, colliderB, contactTolerance };
  }

  private checkedAdvanceFraction(
    pairs: readonly InBandPair4[],
    plans: ReadonlyMap<ContinuousPoseOwner4, ContinuousPosePlan4>,
    fraction: number,
    policy: 'report' | 'stop',
    budget: number,
    uncertified: Set<string>,
    extend?: (prefix: number, pairIds: string[]) => number,
    referenceDepths?: Map<string, number>
  ): number {
    if (pairs.length === 0) return fraction;
    const unresolved = [];
    let prefix = fraction;
    for (const pair of pairs) {
      const check = this.remainderPrefixes(pair, plans, fraction, budget, policy, referenceDepths);
      const state = check.next();
      if (state.value < fraction) {
        unresolved.push({ pairId: pair.pairId, check, state });
        prefix = Math.min(prefix, state.value);
      }
    }
    // A finished check at the earliest limit cannot advance on more budget.
    if (policy === 'stop' && prefix < fraction && extend &&
        !unresolved.some(({ state }) => state.done && state.value === prefix)) {
      const nextBudget = extend(prefix, unresolved.map(item => item.pairId));
      if (nextBudget > budget) {
        prefix = fraction;
        for (const item of unresolved) {
          if (!item.state.done) item.state = item.check.next(nextBudget);
          prefix = Math.min(prefix, item.state.value);
        }
      }
    }
    for (const { pairId, state } of unresolved) {
      if (state.value < fraction) uncertified.add(pairId);
    }
    return policy === 'stop' ? prefix : fraction;
  }

  /**
   * Read-only certificate that an in-band rotating hyperbox pair does not
   * penetrate beyond budget over `[0, fraction]` of the frozen plans.
   *
   * sigma(t), the signed distance (negative = depth), changes no faster than
   * L = sum of each moving side's `pointSpeedBound(boundingRadius)`, so on
   * [a, b] it is at least (sigma(a) + sigma(b) - L (b - a)) / 2. Geometry is
   * strict and independent of the routes' contact tolerances: box SAT runs
   * with `contactTolerance: 0` (exact depth when overlapping, a lower bound on
   * the gap when separated) and the plane distance is exact; every evaluated
   * value is lowered by `geometryRoundingEnvelope4`. If that test is too loose,
   * a fixed-axis chord bound uses the same two poses. Intervals are bisected
   * against `-(max(0, depth at the start) + penetrationSlop)`. Reporting
   * can end at the first observed violation. Stopping refines the earliest
   * unresolved interval until the budget or floating-point resolution is exhausted.
   * A yield suspends only for budget. Continuing that check retains its original
   * radius, depth floor, endpoints and traversal stack. Every evaluation,
   * the two endpoints included, counts against `remainderCheckEvaluations`,
   * so a budget of 1 can never certify positive motion. Fresh
   * support shapes are posed from the plans; no body, collider, cache or plan
   * is touched.
   */
  private *remainderPrefixes(
    pair: InBandPair4,
    plans: ReadonlyMap<ContinuousPoseOwner4, ContinuousPosePlan4>,
    fraction: number,
    poseBudget: number,
    policy: 'report' | 'stop',
    referenceDepths?: Map<string, number>
  ): Generator<number, number, number> {
    if (!(fraction > 0)) return 0;
    const { colliderA, colliderB } = pair;
    const box = colliderA instanceof HyperboxCollider4 ? colliderA : colliderB;
    const other = box === colliderA ? colliderB : colliderA;
    if (!(box instanceof HyperboxCollider4) ||
        !(other instanceof HyperboxCollider4 || isHyperplaneContactCollider(other))) return 0;
    let lipschitz = 0;
    let motionScale = 0;
    const rotations: { generator: MatN; magnitude: number; radius: number }[] = [];
    for (const moving of [box, other]) {
      if (!(moving instanceof HyperboxCollider4)) continue;
      if (!ownsColliderPose(moving.participant)) continue;
      const plan = plans.get(moving.participant);
      if (!plan) return 0;
      const trajectory = plan.trajectory;
      const pivot = trajectory.start.position;
      const radius = supportShapeBoundingRadius4(moving.shape, pivot);
      if (radius === null) return 0;
      lipschitz += trajectory.pointSpeedBound(radius);
      // Account for the pivot even if a large local collider offset nearly
      // cancels its world coordinates at an endpoint.
      const scale = pivot.length() + trajectory.linearDisplacement.length() + radius;
      motionScale += scale;
      const angular = trajectory.angularDisplacementWorld;
      const magnitude = Math.hypot(...angular.coeffs);
      if (magnitude > 0) rotations.push({
        generator: angular.toSkewMatrix(), magnitude,
        radius: radius + 64 * Number.EPSILON * Math.max(1, scale)
      });
    }

    let evaluations = 0;
    const evaluate = (time: number): RemainderSample4 => {
      evaluations++;
      const a = hyperboxShapeAt4(box, plans, time);
      if (other instanceof HyperboxCollider4) {
        const b = hyperboxShapeAt4(other, plans, time);
        const sat = hyperboxSat4(a, b, { contactTolerance: 0 });
        const value = sat.signedAxisDistance;
        const envelope = geometryRoundingEnvelope4(a, b);
        return { time, a, b, axis: sat.axis, value, envelope, lower: value - envelope };
      }
      const plane = other.shape;
      const value = hyperboxPlaneDistance4(a, plane);
      const envelope = geometryRoundingEnvelope4(a, plane);
      return { time, a, b: null, axis: plane.normal, value, envelope, lower: value - envelope };
    };
    const first = evaluate(0);
    // Keep the first checked depth across pose intervals so subdividing
    // cannot renew a pair's penetration allowance.
    const origin = referenceDepths?.get(pair.pairId) ?? Math.max(0, -(first.value + first.envelope));
    referenceDepths?.set(pair.pairId, origin);
    const floor = -(origin + this.solver.penetrationSlop);
    if (evaluations >= poseBudget) poseBudget = yield 0;
    const last = evaluate(fraction);
    if (policy === 'report' && last.lower < floor) return 0;
    const intervalIsCertified = (left: RemainderSample4, right: RemainderSample4): boolean => {
      if (right.lower < floor) return false;
      const width = right.time - left.time;
      if ((left.lower + right.lower - lipschitz * width) / 2 >= floor) return true;

      // Keep the left endpoint's escape direction fixed. A linear centre
      // has no curvature. For a rotating material point, the projected
      // acceleration is bounded by R |Ω² n| <= R ||Ω|| |Ω n|. The norm
      // of the six bivector coefficients bounds the operator norm of Ω.
      // Each projected material-point gap lies above its chord minus M h²/8.
      // Taking the smallest gap preserves that bound across support switches.
      const n = left.axis;
      let rightAlong = right.lower;
      if (right.b) {
        const minimumA = right.a.support(n.clone().multiplyScalar(-1)).point;
        const maximumB = right.b.support(n).point;
        rightAlong = n.dot(minimumA.sub(maximumB)) - right.envelope;
      }
      let curvature = 0;
      for (const { generator, magnitude, radius } of rotations) {
        const projected = generator.applyTo(n).length() + 64 * Number.EPSILON * magnitude;
        curvature += radius * magnitude * projected;
      }
      const chordLower = Math.min(left.lower, rightAlong) - curvature * width * width / 8
        - 64 * Number.EPSILON * Math.max(1, motionScale);
      return chordLower >= floor;
    };

    // Visit intervals left to right. At the first unresolved interval,
    // [0, left.time] is certified, even on budget exhaustion. A safe
    // island after an unresolved gap cannot extend that prefix.
    const pending: [RemainderSample4, RemainderSample4][] = [[first, last]];
    while (pending.length > 0) {
      const [left, right] = pending.pop()!;
      if (intervalIsCertified(left, right)) continue;
      const time = (left.time + right.time) / 2;
      if (time <= left.time || time >= right.time) return left.time;
      if (evaluations >= poseBudget) poseBudget = yield left.time;
      const middle = evaluate(time);
      if (policy === 'report' && middle.lower < floor) return left.time;
      pending.push([middle, right], [left, middle]);
    }
    return fraction;
  }

  reset(): void {
    this.solver.reset();
    this.candidateProvider.reset?.();
    this.narrowphaseDispatcher.reset();
  }
}

interface ResolvedContinuousOptions4 {
  readonly poseIntervalsPerSubstep: number;
  readonly remainderPolicy: 'report' | 'stop';
  readonly maxEventsPerSubstep: number;
  readonly timeTolerance: number;
  readonly angularVelocityTolerance: number;
  readonly castOptions: ConvexLinearCastOptionsN;
  readonly contactBridgeGap: number;
  readonly remainderCheckEvaluations: number;
}

/** Internal frozen geometry and motion bounds supplied by the impact scheduler. */
export interface BoxImpactSweep4 {
  readonly start: readonly [HyperboxSupportShape4, HyperboxSupportShape4];
  readonly at: (fraction: number) => BoxImpactSweep4['start'];
  readonly radius: number;
  /** Bounds on relative material-point speed and acceleration per cast fraction. */
  readonly speed: number;
  readonly acceleration: number;
  readonly spin: number;
  readonly poseRounding: number;
  readonly centered: boolean;
}

interface ContinuousImpact4 {
  readonly pairId: string;
  readonly colliderA: ContactCollider4;
  readonly colliderB: ContactCollider4;
  readonly cast: ContactPipelineContinuousCast4;
}

interface RemainderSample4 {
  readonly time: number;
  readonly a: HyperboxSupportShape4;
  readonly b: HyperboxSupportShape4 | null;
  readonly axis: VecN;
  readonly value: number;
  readonly envelope: number;
  readonly lower: number;
}

interface InBandPair4 {
  readonly pairId: string;
  readonly colliderA: ContactCollider4;
  readonly colliderB: ContactCollider4;
}

interface BridgedEvent4 {
  readonly pairId: string;
  readonly colliderA: ContactCollider4;
  readonly colliderB: ContactCollider4;
  /** Pair-local tolerance for the narrowphase at this event pose. */
  readonly contactTolerance: number;
}

interface ContinuousImpactScan4 {
  readonly impactFraction: number;
  readonly impacts: readonly ContinuousImpact4[];
  readonly inBandRotatingPairs: readonly InBandPair4[];
  readonly castPairs: number;
  readonly broadphase: BroadphaseDiagnosticsN;
  readonly angularFallbackPairIds: readonly string[];
  readonly kinematicFallbackPairIds: readonly string[];
  readonly indeterminatePairIds: readonly string[];
}

function isHyperboxRoutePair4(colliderA: ContactCollider4, colliderB: ContactCollider4): boolean {
  const boxA = colliderA instanceof HyperboxCollider4;
  const boxB = colliderB instanceof HyperboxCollider4;
  return (boxA && (boxB || isHyperplaneContactCollider(colliderB))) ||
    (boxB && isHyperplaneContactCollider(colliderA));
}

/** Exact signed distance from a box to the allowed side of a plane. */
function hyperboxPlaneDistance4(box: HyperboxSupportShape4, plane: HyperplaneColliderN): number {
  const support = box.support(plane.normal.clone().multiplyScalar(-1));
  return plane.normal.dot(support.point) - plane.offset;
}

/** A fresh box shape at normalized plan time `time`, as sync would pose it. */
function hyperboxShapeAt4(
  collider: HyperboxCollider4,
  plans: ReadonlyMap<ContinuousPoseOwner4, ContinuousPosePlan4>,
  time: number,
  centeredPivot?: VecN
): HyperboxSupportShape4 {
  const participant = collider.participant;
  if (!ownsColliderPose(participant)) {
    return centeredPivot === undefined ? collider.shape : new HyperboxSupportShape4(
      collider.shape.halfExtents, new TransformN(4, collider.shape.transform.rotation, centeredPivot)
    );
  }
  const plan = plans.get(participant)!;
  const pose = plan.trajectory.poseAt(time);
  const root = new TransformN(4, (pose.rotation as Rotor4).clone().normalize(), centeredPivot ?? pose.position);
  return new HyperboxSupportShape4(collider.shape.halfExtents, root.compose(collider.localTransform));
}

/** Match the just-solved pose to the centers and face orientation that the
 * integrator will actually translate. Offset pivots can round differently
 * when the root translation is applied before composing the local offset. */
function recedingResponseFace4(
  a: ContactCollider4, b: ContactCollider4, da: VecN, db: VecN,
  plans: ReadonlyMap<ContinuousPoseOwner4, ContinuousPosePlan4>, tolerance: number, slop: number
): boolean {
  const ball = a instanceof GlomeCollider4 ? a : b;
  const box = a instanceof GlomeCollider4 ? b : a;
  if (!(ball instanceof GlomeCollider4) || !(box instanceof HyperboxCollider4)) return false;
  for (const collider of [ball, box]) {
    const owner = collider.participant;
    if (!owner) continue;
    if (!ownsColliderPose(owner)) return false;
    const plan = plans.get(owner)!;
    const offset = collider instanceof GlomeCollider4 ? collider.localCenter : collider.localTransform.position;
    const center = collider.shape.center;
    if (offset.data.some(x => x !== 0) ||
        !plan.trajectory.start.position.data.every((x, i) => x === center.data[i])) return false;
    if (collider instanceof HyperboxCollider4) {
      if (plan.trajectory.angularDisplacementWorld.coeffs.some(x => x !== 0)) return false;
      // poseAt normalizes the start rotor; the rebuilt box must still be aligned.
      if (!hyperboxShapeAt4(collider, plans, 0).worldAxes().every((axis, i) =>
        axis.data.every((x, j) => x === Number(i === j)))) return false;
    }
  }
  return recedingGlomeBoxFace4(ball.shape, box.shape, a === ball ? da : db, a === ball ? db : da,
    tolerance, slop);
}

/**
 * Enclose the signed glome/box gap throughout a frozen scan. Only centered
 * colliders have the relative linear center path used below. If the center
 * could enter the box core, only the upper bound is available.
 */
function glomeBoxSweepGapBounds4(
  a: ContactCollider4,
  b: ContactCollider4,
  plans: ReadonlyMap<ContinuousPoseOwner4, ContinuousPosePlan4>
): { lower: number; upper: number } | undefined {
  const ball = a instanceof GlomeCollider4 ? a : b;
  const box = a instanceof GlomeCollider4 ? b : a;
  if (!(ball instanceof GlomeCollider4) || !(box instanceof HyperboxCollider4) ||
      ball.localCenter.lengthSq() !== 0 || box.localTransform.position.lengthSq() !== 0 ||
      !ownsColliderPose(box.participant)) return undefined;
  // The box API accepts slightly nonorthogonal input. Distances from
  // orthogonal slab coordinates need a frame accurate to our roundoff scale.
  if (rotationMatrix(box.localTransform.rotation).orthogonalityError() > 8 * Number.EPSILON ||
      rotationMatrix(box.shape.transform.rotation).orthogonalityError() > 8 * Number.EPSILON) return undefined;
  const path = plans.get(box.participant)!.trajectory;
  const ballStep = colliderPlannedDisplacement4(ball, plans);
  const relativeStep = ballStep.clone().sub(path.linearDisplacement);
  const start = ball.shape.center.clone().sub(box.shape.center);
  const end = start.clone().add(relativeStep);
  const reach = Math.max(start.length(), end.length());
  const travel = relativeStep.length();
  const angular = path.angularDisplacementWorld;
  const generator = angular.toSkewMatrix();
  const scale = Math.max(1, ball.shape.radius, ball.shape.center.length(), box.shape.center.length(),
    ballStep.length(), path.linearDisplacement.length(),
    ...box.shape.halfExtents);
  const rounding = 128 * Number.EPSILON * scale * (1 + Math.hypot(...angular.coeffs)) ** 2;
  const axes = box.shape.worldAxes();
  const endAxes = hyperboxShapeAt4(box, plans, 1).worldAxes();
  const lower = new Float64Array(4), upper = new Float64Array(4);
  for (let i = 0; i < 4; i++) {
    // q(t) = n(t)·d(t), with n' = Ωn and d linear. The second derivative
    // is bounded by |Ω²n| max|d| + 2|Ωn| |d'|. The norms of Ωⁿn are
    // constant along this rotation. A chord on [0,1] errs by at most M/8.
    const axis = axes[i]!;
    const spin = generator.applyTo(axis);
    const curvature = generator.applyTo(spin).length() * reach + 2 * spin.length() * travel;
    const q0 = axis.dot(start), q1 = endAxes[i]!.dot(end);
    // The derivative differs from the chord slope by at most M/2.
    // A strict slope of either sign then puts both extrema at the endpoints.
    const monotone = Math.abs(q1 - q0) > curvature / 2 + 4 * rounding;
    const slack = (monotone ? 0 : curvature / 8) + rounding;
    const lo = Math.min(q0, q1) - slack, hi = Math.max(q0, q1) + slack;
    const extent = box.shape.halfExtents[i]!;
    lower[i] = Math.max(0, lo - extent, -hi - extent);
    upper[i] = Math.max(0, hi - extent, -lo - extent);
  }
  const minDistance = Math.hypot(...lower) - rounding;
  return {
    lower: minDistance > 0 ? minDistance - ball.shape.radius - rounding : -Infinity,
    upper: Math.hypot(...upper) - ball.shape.radius + rounding
  };
}

function sweptColliderBounds4(
  collider: CompactContactCollider4,
  displacement: VecN,
  padding: number
): AxisAlignedBoundsN {
  const start = collider instanceof HyperboxCollider4
    ? hyperboxBounds4(collider.shape, padding)
    : supportShapeBoundsN(collider.shape, padding);
  const participant = collider.participant;
  if (!participant || !hasGeometricAngularMotion(collider)) {
    return sweptBoundsN(start, displacement);
  }

  // AABB-corner radius is deliberately conservative: every point in the
  // starting shape lies inside this pivot-centered ball, and arbitrary rigid
  // rotation preserves that radius. Sweeping the ball with the pivot covers
  // unsupported angular trajectories without pretending to solve them.
  const pivot = participant instanceof RigidBody4
    ? participant.position
    : participant.center;
  let radiusSquared = 0;
  for (let axis = 0; axis < 4; axis++) {
    const reach = Math.max(
      Math.abs(start.min[axis]! - pivot.data[axis]!),
      Math.abs(start.max[axis]! - pivot.data[axis]!)
    );
    radiusSquared += reach * reach;
  }
  const radius = Math.sqrt(radiusSquared);
  const min = new Float64Array(4);
  const max = new Float64Array(4);
  for (let axis = 0; axis < 4; axis++) {
    min[axis] = pivot.data[axis]! - radius;
    max[axis] = pivot.data[axis]! + radius;
  }
  return sweptBoundsN(new AxisAlignedBoundsN(min, max), displacement);
}

function colliderLinearDisplacement4(
  collider: ContactCollider4,
  dt: number
): VecN {
  const participant = collider.participant;
  if (!participant) return new VecN(4);
  const velocity = participant instanceof RigidBody4
    ? participant.linearVelocity
    : participant.linearVelocity;
  return velocity.clone().multiplyScalar(dt);
}

type ContinuousPoseOwner4 = RigidBody4 | KinematicBody4;
type ContinuousPosePlan4 = RigidBodyPosePlan4 | KinematicBodyPosePlan4;

interface TranslationCarry4 { velocity: VecN; error: VecN }

function planContinuousPoses4(
  world: PhysicsWorld4,
  colliders: Iterable<ContactCollider4>,
  duration: number,
  translationCarry?: Map<RigidBody4, TranslationCarry4>
): ReadonlyMap<ContinuousPoseOwner4, ContinuousPosePlan4> {
  const plans = new Map<ContinuousPoseOwner4, ContinuousPosePlan4>();
  for (const body of world.bodies) {
    const plan = planRigidBodyPose4(body, duration);
    if (translationCarry) compensatePlannedTranslation4(plan, translationCarry);
    plans.set(body, plan);
  }
  for (const body of collectKinematicBodies4(colliders)) {
    plans.set(body, planKinematicBodyPose4(body, duration));
  }
  return plans;
}

/** Carry the roundoff of consecutive full intervals into their frozen paths.
 * A velocity change starts a new path on that axis. Limit the correction to
 * sqrt(epsilon) of the requested travel so a sub-resolution displacement or
 * a very short next interval cannot inherit a materially different speed. */
function compensatePlannedTranslation4(plan: RigidBodyPosePlan4, carries: Map<RigidBody4, TranslationCarry4>): void {
  const body = plan.body;
  const carry = carries.get(body) ?? { velocity: body.linearVelocity.clone(), error: VecN.zero(4) };
  const step = plan.trajectory.linearDisplacement.data;
  for (let i = 0; i < 4; i++) {
    const p = body.position.data[i]!, velocity = body.linearVelocity.data[i]!;
    const error = carry.error.data[i]!;
    if (velocity === carry.velocity.data[i] && Math.abs(error) <= Math.sqrt(Number.EPSILON) * Math.abs(step[i]!)) {
      step[i] = step[i]! + error;
    }
    const d = step[i]!, end = p + d;
    // FastTwoSum, with the larger magnitude first, recovers the residual
    // of exactly the addition poseAt(1) will perform.
    carry.error.data[i] = Math.abs(p) >= Math.abs(d) ? d - (end - p) : p - (end - d);
    carry.velocity.data[i] = velocity;
  }
  carries.set(body, carry);
}

function applyContinuousPosePlans4(
  plans: ReadonlyMap<ContinuousPoseOwner4, ContinuousPosePlan4>,
  time: number
): void {
  for (const plan of plans.values()) {
    if (plan.body instanceof KinematicBody4) {
      applyKinematicBodyPosePlan4(plan as KinematicBodyPosePlan4, time);
    } else {
      applyRigidBodyPosePlan4(plan as RigidBodyPosePlan4, time);
    }
  }
}

function colliderRigidCastMotion4(
  collider: CompactContactCollider4,
  plans: ReadonlyMap<ContinuousPoseOwner4, ContinuousPosePlan4>
): RigidCastMotion4 {
  const participant = collider.participant;
  if (ownsColliderPose(participant)) {
    const plan = plans.get(participant);
    if (!plan) {
      throw new Error(
        `ContactPipeline4: dynamic collider ${collider.id} has no pose plan`
      );
    }
    if (
      collider instanceof GlomeCollider4 &&
      collider.localCenter.lengthSq() === 0
    ) {
      return {
        trajectory: new RigidTrajectory4({
          start: plan.trajectory.start,
          linearDisplacement: plan.trajectory.linearDisplacement,
          angularDisplacementWorld: new Float64Array(6)
        })
      };
    }
    return { trajectory: plan.trajectory };
  }
  return {
    trajectory: new RigidTrajectory4({
      start: new TransformN(
        4,
        Rotor4.identity(),
        collider.shape.center.clone()
      ),
      linearDisplacement: new Float64Array(4),
      angularDisplacementWorld: new Float64Array(6)
    })
  };
}

function hasPlannedGeometricAngularMotion(
  collider: ContactCollider4,
  plans: ReadonlyMap<ContinuousPoseOwner4, ContinuousPosePlan4>
): boolean {
  if (!isCompactCollider(collider)) return false;
  if (
    collider instanceof GlomeCollider4 &&
    collider.localCenter.lengthSq() === 0
  ) return false;
  const participant = collider.participant;
  if (!ownsColliderPose(participant)) return false;
  const plan = plans.get(participant);
  if (!plan) {
    throw new Error(
      `ContactPipeline4: dynamic collider ${collider.id} has no pose plan`
    );
  }
  return squaredCoefficients(
    plan.trajectory.angularDisplacementWorld.coeffs
  ) > 0;
}

function colliderPlannedDisplacement4(
  collider: ContactCollider4,
  plans: ReadonlyMap<ContinuousPoseOwner4, ContinuousPosePlan4>
): VecN {
  const participant = collider.participant;
  if (!ownsColliderPose(participant)) return new VecN(4);
  const plan = plans.get(participant);
  if (!plan) {
    throw new Error(
      `ContactPipeline4: collider ${collider.id} has no pose plan`
    );
  }
  return plan.trajectory.linearDisplacement.clone();
}

function hasGeometricAngularMotion(
  collider: CompactContactCollider4
): boolean {
  if (
    collider instanceof GlomeCollider4 &&
    collider.localCenter.lengthSq() === 0
  ) return false;
  const participant = collider.participant;
  if (!participant) return false;
  const coefficients = participant instanceof RigidBody4
    ? participant.angularVelocityWorld().coeffs
    : participant.angularVelocityWorld.coeffs;
  return squaredCoefficients(coefficients) > 0;
}

function resolveContinuousOptions(
  options: ContactPipelineContinuousOptions4
): ResolvedContinuousOptions4 {
  const poseIntervalsPerSubstep = options.poseIntervalsPerSubstep ?? 1;
  if (!Number.isSafeInteger(poseIntervalsPerSubstep) || poseIntervalsPerSubstep < 1) {
    throw new Error('ContactPipeline4.stepWorldContinuous: poseIntervalsPerSubstep must be a positive integer');
  }
  const maxEventsPerSubstep = options.maxEventsPerSubstep ?? 8;
  if (!Number.isSafeInteger(maxEventsPerSubstep) || maxEventsPerSubstep < 1) {
    throw new Error(
      'ContactPipeline4.stepWorldContinuous: maxEventsPerSubstep must be a positive integer'
    );
  }
  const timeTolerance = options.timeTolerance ?? 1e-12;
  const angularVelocityTolerance = options.angularVelocityTolerance ?? 1e-12;
  for (const [name, value] of [
    ['timeTolerance', timeTolerance],
    ['angularVelocityTolerance', angularVelocityTolerance]
  ] as const) {
    if (!Number.isFinite(value) || value < 0) {
      throw new Error(
        `ContactPipeline4.stepWorldContinuous: ${name} must be finite and non-negative`
      );
    }
  }
  const castOptions: ConvexLinearCastOptionsN = {
    distanceTolerance: DEFAULT_CONTINUOUS_DISTANCE_TOLERANCE,
    ...options.castOptions
  };
  if (
    castOptions.maxIterations !== undefined &&
    (!Number.isSafeInteger(castOptions.maxIterations) || castOptions.maxIterations < 1)
  ) {
    throw new Error(
      'ContactPipeline4.stepWorldContinuous: castOptions.maxIterations must be a positive integer'
    );
  }
  for (const name of [
    'targetDistance',
    'distanceTolerance',
    'timeTolerance',
    'speedTolerance'
  ] as const) {
    const value = castOptions[name];
    if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
      throw new Error(
        `ContactPipeline4.stepWorldContinuous: castOptions.${name} must be finite and non-negative`
      );
    }
  }
  const contactBridgeGap = options.contactBridgeGap ?? 1e-8;
  if (!Number.isFinite(contactBridgeGap) || contactBridgeGap < 0) {
    throw new Error(
      'ContactPipeline4.stepWorldContinuous: contactBridgeGap must be finite and non-negative'
    );
  }
  const remainderCheckEvaluations = options.remainderCheckEvaluations ?? 1024;
  if (!Number.isSafeInteger(remainderCheckEvaluations) || remainderCheckEvaluations < 1) {
    throw new Error(
      'ContactPipeline4.stepWorldContinuous: remainderCheckEvaluations must be a positive integer'
    );
  }
  const remainderPolicy = options.remainderPolicy === undefined ? 'report' : options.remainderPolicy;
  if (remainderPolicy !== 'report' && remainderPolicy !== 'stop') {
    throw new Error("ContactPipeline4.stepWorldContinuous: remainderPolicy must be 'report' or 'stop'");
  }
  return {
    poseIntervalsPerSubstep,
    remainderPolicy,
    maxEventsPerSubstep,
    timeTolerance,
    angularVelocityTolerance,
    castOptions,
    contactBridgeGap,
    remainderCheckEvaluations
  };
}

function castLinearPair4(
  a: ContactCollider4, deltaA: VecN,
  b: ContactCollider4, deltaB: VecN,
  options: ConvexLinearCastOptionsN
): ConvexLinearCastResultN | HyperplaneLinearCastResultN {
  if (isHyperplaneContactCollider(a)) {
    if (!isCompactCollider(b)) throw new Error('ContactPipeline4: plane/plane CCD pair escaped filtering');
    return supportShapeHyperplaneLinearCastN(b.shape, deltaB, a.shape, hyperplaneCastOptions(options));
  }
  if (isHyperplaneContactCollider(b)) {
    return supportShapeHyperplaneLinearCastN(a.shape, deltaA, b.shape, hyperplaneCastOptions(options));
  }
  return convexLinearCastN(a.shape, deltaA, b.shape, deltaB, options);
}

function hyperplaneCastOptions(
  options: ConvexLinearCastOptionsN
): HyperplaneLinearCastOptionsN {
  return {
    ...(options.targetDistance !== undefined
      ? { targetDistance: options.targetDistance }
      : {}),
    ...(options.distanceTolerance !== undefined
      ? { distanceTolerance: options.distanceTolerance }
      : {}),
    ...(options.timeTolerance !== undefined
      ? { timeTolerance: options.timeTolerance }
      : {}),
    ...(options.speedTolerance !== undefined
      ? { speedTolerance: options.speedTolerance }
      : {})
  };
}

function hasUnmanagedKinematicMotion(
  collider: ContactCollider4,
  tolerance: number
): boolean {
  const participant = collider.participant;
  if (
    !participant ||
    participant instanceof RigidBody4 ||
    participant instanceof KinematicBody4
  ) return false;
  return participant.linearVelocity.lengthSq() > tolerance ** 2 ||
    squaredCoefficients(participant.angularVelocityWorld.coeffs) > tolerance ** 2;
}

function squaredCoefficients(coefficients: ArrayLike<number>): number {
  let squared = 0;
  for (let index = 0; index < coefficients.length; index++) {
    squared += coefficients[index]! ** 2;
  }
  return squared;
}

/** Stable, delimiter-safe ID for any canonically ordered R4 collider pair. */
export function contactPairId4(colliderIdA: string, colliderIdB: string): string {
  assertColliderId(colliderIdA, 'contactPairId4');
  assertColliderId(colliderIdB, 'contactPairId4');
  const [left, right] = compareIds(colliderIdA, colliderIdB) <= 0
    ? [colliderIdA, colliderIdB]
    : [colliderIdB, colliderIdA];
  return `${left.length}:${left}|${right.length}:${right}`;
}

function contactPatch(
  result: NarrowphaseDispatchResultN
): HyperboxContactPatch4 | PolytopeContactPatch4 | PolytopeHyperplaneContactPatch4 | HyperboxHyperplaneContactPatch4 | SmoothPointContactPatchN | null {
  if (result.kind !== 'deep-manifold') return null;
  return result.query.patch;
}

function constraintsFromPatch(
  result: NarrowphaseDispatchResultN,
  participantA: ContactParticipant4,
  participantB: ContactParticipant4,
  friction: number,
  restitution: number
): readonly ContactConstraint4[] {
  if (result.kind !== 'deep-manifold' || !result.query.patch) return [];
  if (result.algorithm === 'hyperbox4') {
    return contactConstraintsFromHyperboxPatch4(
      result.query.patch,
      participantA,
      participantB,
      { pairId: result.pairId, friction, restitution }
    );
  }
  if (result.algorithm === 'polytope4') {
    return contactConstraintsFromPolytopePatch4(
      result.query.patch,
      participantA,
      participantB,
      { pairId: result.pairId, friction, restitution }
    );
  }
  if (result.algorithm === 'hyperbox-hyperplane4') {
    return contactConstraintsFromHyperboxHyperplanePatch4(
      result.query.patch,
      participantA,
      participantB,
      { pairId: result.pairId, friction, restitution }
    );
  }
  if (result.algorithm === 'polytope-hyperplane4') {
    return contactConstraintsFromPolytopeHyperplanePatch4(
      result.query.patch,
      participantA,
      participantB,
      { pairId: result.pairId, friction, restitution }
    );
  }
  return [contactConstraintFromSmoothPointPatch4(
    result.query.patch,
    participantA,
    participantB,
    { pairId: result.pairId, friction, restitution }
  )];
}

function resolveCompactCandidates(
  active: readonly CompactContactCollider4[],
  pairs: readonly {
    readonly proxyA: BroadphaseProxyN<CompactContactCollider4>;
    readonly proxyB: BroadphaseProxyN<CompactContactCollider4>;
  }[]
): [CompactContactCollider4, CompactContactCollider4][] {
  const byId = new Map(active.map((collider) => [collider.id, collider]));
  const seen = new Set<string>();
  const resolved: [CompactContactCollider4, CompactContactCollider4][] = [];
  for (const { proxyA, proxyB } of pairs) {
    if (proxyA.id === proxyB.id) {
      throw new Error('ContactPipeline4: candidate provider returned a self pair');
    }
    const colliderA = byId.get(proxyA.id);
    const colliderB = byId.get(proxyB.id);
    if (!colliderA || !colliderB) {
      throw new Error('ContactPipeline4: candidate provider returned an unknown proxy');
    }
    const pair: [CompactContactCollider4, CompactContactCollider4] =
      compareIds(colliderA.id, colliderB.id) <= 0
        ? [colliderA, colliderB]
        : [colliderB, colliderA];
    const id = contactPairId4(pair[0].id, pair[1].id);
    if (seen.has(id)) {
      throw new Error(`ContactPipeline4: duplicate candidate pair ${id}`);
    }
    seen.add(id);
    resolved.push(pair);
  }
  resolved.sort(compareColliderPairs);
  return resolved;
}

function canonicalColliderPair<A extends ContactCollider4, B extends ContactCollider4>(
  first: A,
  second: B
): [ContactCollider4, ContactCollider4] {
  return compareIds(first.id, second.id) <= 0
    ? [first, second]
    : [second, first];
}

function compareColliderPairs(
  left: readonly [ContactCollider4, ContactCollider4],
  right: readonly [ContactCollider4, ContactCollider4]
): number {
  return compareIds(left[0].id, right[0].id) || compareIds(left[1].id, right[1].id);
}

function isCompactCollider(
  collider: ContactCollider4
): collider is CompactContactCollider4 {
  return (
    collider instanceof HyperboxCollider4 ||
    collider instanceof GlomeCollider4 ||
    collider instanceof PolytopeCollider4
  );
}

function ownsColliderPose(
  participant: ContactParticipant4
): participant is RigidBody4 | KinematicBody4 {
  return participant instanceof RigidBody4 || participant instanceof KinematicBody4;
}

function collectKinematicBodies4(
  colliders: Iterable<ContactCollider4>
): readonly KinematicBody4[] {
  const bodies = new Set<KinematicBody4>();
  for (const collider of colliders) {
    if (collider.participant instanceof KinematicBody4) {
      bodies.add(collider.participant);
    }
  }
  return Array.from(bodies);
}

function assertTransform4(transform: TransformN, owner: string): void {
  if (
    transform.dim !== 4 ||
    Array.from(transform.position.data).some((value) => !Number.isFinite(value))
  ) {
    throw new Error(`${owner}: expected a finite R4 transform`);
  }
  const matrix = transform.rotation instanceof Rotor4
    ? transform.rotation.toMatrix()
    : transform.rotation;
  if (
    Array.from(matrix.data).some((value) => !Number.isFinite(value)) ||
    matrix.orthogonalityError() > 1e-10 ||
    Math.abs(matrix.determinant() - 1) > 1e-9
  ) {
    throw new Error(`${owner}: rotation must be proper orthonormal`);
  }
}

function isHyperplaneContactCollider(
  collider: ContactCollider4
): collider is HyperplaneContactCollider4 {
  return collider instanceof HyperplaneContactCollider4;
}

function collisionMasksAdmit(
  colliderA: ContactCollider4,
  colliderB: ContactCollider4
): boolean {
  return (
    ((colliderA.collisionMask & colliderB.collisionGroup) >>> 0) !== 0 &&
    ((colliderB.collisionMask & colliderA.collisionGroup) >>> 0) !== 0
  );
}

function assertColliderPolicy(collider: ContactCollider4): void {
  assertMaterial(collider.friction, collider.restitution, `ContactPipeline4 ${collider.id}`);
  unsigned32(collider.collisionGroup, `${collider.id} collisionGroup`);
  unsigned32(collider.collisionMask, `${collider.id} collisionMask`);
}

function assertColliderId(id: string, owner: string): void {
  if (id.length === 0) throw new Error(`${owner}: id must not be empty`);
}

function assertMaterial(friction: number, restitution: number, owner: string): void {
  if (!Number.isFinite(friction) || friction < 0) {
    throw new Error(`${owner}: friction must be finite and non-negative`);
  }
  if (!Number.isFinite(restitution) || restitution < 0 || restitution > 1) {
    throw new Error(`${owner}: restitution must be in [0, 1]`);
  }
}

function unsigned32(value: number, name: string): number {
  if (!Number.isSafeInteger(value) || value < 0 || value > 0xffff_ffff) {
    throw new Error(`ContactPipeline4: ${name} must be an unsigned 32-bit integer`);
  }
  return value >>> 0;
}

function vector4(
  value: VecN | ArrayLike<number> | undefined,
  name: string
): VecN {
  const vector = value instanceof VecN
    ? value.clone()
    : new VecN(value ?? new Float64Array(4));
  if (
    vector.dim !== 4 ||
    Array.from(vector.data).some((coordinate) => !Number.isFinite(coordinate))
  ) {
    throw new Error(`${name} must contain four finite coordinates`);
  }
  return vector;
}

function plane4(normal: VecN | ArrayLike<number>, offset: number): HyperplaneColliderN {
  const plane = new HyperplaneColliderN(normal, offset);
  if (plane.dim !== 4) {
    throw new Error('HyperplaneContactCollider4: normal must contain four coordinates');
  }
  return plane;
}

function geometricMean(left: number, right: number): number {
  return Math.sqrt(left * right);
}

function compareIds(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function unorderedPairCount(count: number): number {
  return (count * (count - 1)) / 2;
}

function normalizedBroadphaseDiagnostics(
  providerId: string,
  proxyCount: number,
  possiblePairs: number,
  candidatePairs: number,
  source: BroadphaseDiagnosticsN
): BroadphaseDiagnosticsN {
  return {
    providerId,
    proxyCount,
    possiblePairs,
    candidatePairs,
    rejectedPairs: possiblePairs - candidatePairs,
    axis: source.axis,
    primaryAxisOverlaps: source.primaryAxisOverlaps,
    secondaryAxisTests: source.secondaryAxisTests,
    sortSwaps: source.sortSwaps,
    reusedOrder: source.reusedOrder
  };
}
