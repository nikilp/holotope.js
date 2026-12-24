# Collision queries

Support mappings, GJK distance, linear and rigid casts with time of impact, and the EPA penetration fallback.

## What these queries operate on

The rigid casts and pipelines below use support shapes and rigid poses.
For authored source triangles, use the separate exact sweep described here.

## Exact moving source triangles

`sweepSourceTriangles4(a, b, normal?)` finds the first intersection during
one affine step in four spatial dimensions. Each input carries a current
three-vertex source reference and two packed Float64 arrays of twelve
coordinates, in the reference's vertex order.

- Each triangle can have its own constant displacement. Its initial
  orientation and the other triangle's displacement can be independent.
- A supplied fixed normal can also cover triangles that deform within their
  respective parallel hyperplanes. Every vertex on a triangle must share
  its normal offset at each endpoint. Identical offsets throughout the
  step can leave later in-plane contact unresolved.
- A `hit` carries the earliest time in `[0, 1]` and weights on both source
  features as reduced BigInt fractions. Inputs are interpreted as exact
  binary64 values. Write numerators and denominators as strings for JSON.
- `clear` covers the whole pair interval. Treat `unresolved` as undecided.
  A caller can fall back to a separate safe-prefix query or stop and
  report the remaining interval. `invalid` means the caller must supply
  valid geometry, a current source reference or a usable normal.

The query reports geometric intersection for one pair. An authored sensor
can use the first hit, while collision impulses, world scheduling and
arbitrarily changing triangle orientations require their own algorithms.

### First contact and a clear pass

This uses the same triangle coordinates as the packed-consumer check.
Each endpoint has the vertex order of its source reference. Both blades
follow the same XYZ path. The decoy has an extra three units of `w`.

```ts
import { CellComplex, createSourceCellReferenceN, createSourceSimplexReferenceN } from '@holotope/core';
import { sweepSourceTriangles4 } from '@holotope/physics';

function triangleMotion(start: Float64Array, dx: number) {
  const group = { dim: 2, kind: 'simplex' as const, verticesPerCell: 3, indices: Uint32Array.of(0, 1, 2) };
  const complex = new CellComplex(4, start, [group]);
  return {
    reference: createSourceSimplexReferenceN(createSourceCellReferenceN(complex, group, 0)),
    start,
    end: start.map((v, i) => i % 4 === 0 ? v + dx : v)
  };
}

const latchSlot = triangleMotion(Float64Array.of(-1, -1, 0, 0, 1, -1, 0, 0, 0, 1, 0, 0), 0);
const bladeVertices = Float64Array.of(-2, -1, -1, -1, -2, -1, 1, -1, -2, 1, 0, 1);
const latchBlade = triangleMotion(bladeVertices, 4);
const result = sweepSourceTriangles4(latchSlot, latchBlade);
if (result.status === 'hit') {
  const fraction = ({ numerator, denominator }: typeof result.time) =>
    [String(numerator), String(denominator)];
  console.log(JSON.stringify({
    time: fraction(result.time), weightsA: result.weightsA.map(fraction), weightsB: result.weightsB.map(fraction)
  })); // time ["3","8"]
}
const latchDecoy = triangleMotion(bladeVertices.map((v, i) => i % 4 === 3 ? v + 3 : v), 4);
console.log(sweepSourceTriangles4(latchSlot, latchDecoy).status); // clear
const bent = { ...latchBlade, end: latchBlade.end.slice() };
bent.end[3] = bent.end[3]! + 0.25;
console.log(sweepSourceTriangles4(latchSlot, bent).status); // unresolved
console.log(sweepSourceTriangles4(latchSlot, latchBlade, [0, 0, 0, 0]).status); // invalid
```

<!-- doc-check: context -->

```ts
import type { Rotor4Track, TransformN, VecN } from '@holotope/core';
import type {
  ContactPipeline4,
  HyperplaneColliderN,
  PhysicsWorld4,
  SupportShapeN
} from '@holotope/physics';

declare const world: PhysicsWorld4;
declare const a: SupportShapeN;
declare const b: SupportShapeN;
declare const shapeA: SupportShapeN;
declare const shapeB: SupportShapeN;

// A linear cast sweeps one shape by a displacement; a rigid cast interpolates
// between two authored poses.
declare const displacementA: VecN;
declare const displacementB: VecN;
declare const fixedDt: number;
declare const floor: HyperplaneColliderN;
declare const previousPlatformPose: TransformN;
declare const nextPlatformPose: TransformN;
declare const rotationTrack: Rotor4Track;
declare const pipeline: ContactPipeline4;
```

## Convex support mappings and GJK

A support shape exposes the farthest point in any direction. This is a compact
renderer-independent contract: a convex vertex hull, a transformed hull, an
N-ball, and a rounded convex core can all participate in the same query without
being converted to a visible mesh or slice.

```ts
import { TransformN, VecN, createHypercube } from '@holotope/core';
import {
  ConvexHullSupportShapeN,
  TransformedSupportShapeN,
  gjkDistance
} from '@holotope/physics';

const hull = ConvexHullSupportShapeN.fromCellComplex(
  createHypercube({ dim: 4, size: 2 })
);
const a = new TransformedSupportShapeN(hull);
const b = new TransformedSupportShapeN(
  hull,
  new TransformN(4, undefined, new VecN([3, 0, 0, 0]))
);

const query = gjkDistance(a, b);
console.log(query.intersects); // false
console.log(query.distance);   // 1

// Rehydrate the previous feature simplex after a small coherent pose change.
const next = gjkDistance(a, b, { warmStart: query.warmStart });
```

`gjkDistance()` is dimension-generic; its active simplex contains at most
`n + 1` support points in $\mathbb{R}^n$. In addition to the boolean and distance it
returns closest points on both shapes, a separating normal, stable source
feature IDs, convex weights, a conditioning estimate, and an explicit
termination reason.

The result taxonomy separates a stable numerical *estimate* from a certified
*result*. `separated` is only ever reported with a support-gap certificate —
the projection optimality condition checked against the shape itself — and
`intersecting` with an origin-enclosure proof. A query that obtains neither
refuses explicitly: `iteration-limit` means the proof was not reached within
the compute budget, and its `distance` is the best current estimate, not a
claim. A distance that has merely stopped changing between iterations is never
converted into a separation.

Equal and nearly tied support directions — a probe on the symmetry axis of a
box, a lattice point over a regular face — terminate with the certificate:
when the support map repeats itself, the accumulated support set is
reprojected with certificate-aware selection, which decides configurations
whose per-iteration distance improvement is below Float64 comparison noise. A
proved fixpoint refuses immediately as `duplicate-support` rather than
spending the remaining budget re-entering the same state.

Vertex hulls can resolve those stable feature IDs at a new pose, so a result's
`warmStart` contains the terminating feature pairs and axis needed by the next
coherent query. Smooth and rounded supports cannot reconstruct a support point
from a feature ID alone; they reuse only the cached axis. The result reports
how many feature pairs were actually accepted, keeping the optimization
observable rather than implicit.

For geometry that retains exact integer or quadratic-ring feature coordinates,
`createExactRingGjkSignOracle()` can classify the barycentric signs which
select the active simplex face. The returned witness coordinates remain fast
Float64 values; the exact path certifies only the combinatorial branch. A shape
whose pose is not represented exactly must use the ordinary floating path
rather than claiming inherited exactness.

This is a query boundary, not collision response. A zero distance does not
provide penetration depth, a contact manifold, or an impulse. Those products
need distinct APIs because their numerical and physical guarantees differ from
closest-point GJK.

## Linear casts and time of impact

`convexLinearCastN()` promotes the distance kernel into a
dimension-independent first-impact query for two compact convex shapes moving
by fixed translations:

```ts
import {
  convexLinearCastN,
  supportShapeHyperplaneLinearCastN
} from '@holotope/physics';

const compactImpact = convexLinearCastN(
  shapeA,
  displacementA,
  shapeB,
  displacementB
);

const floorImpact = supportShapeHyperplaneLinearCastN(
  shapeA,
  displacementA,
  floor
);
```

For a compact pair, GJK proposes a direction and estimates the distance.
The cast bounds the support values of both shapes along that direction.
With fixed orientations, the resulting lower bound on the gap changes
linearly over the original displacements. The cast checks this bound over
the whole interval before extending its certified prefix.

Use `safeTime` when deciding how far it is safe to move. The interval
`[0, safeTime)` is certified outside `targetDistance`, the requested
standoff. The normalized `time` is the sampled contact fraction and can
lie after `safeTime` when a later sample witnesses contact after certified
advancement stalls. `distanceTolerance` is the tolerance for recognizing
contact at a sample.

For a glome approaching the interior of an axis-aligned hyperbox face, a
crossing just beyond the step can put the endpoint inside the contact band.
If the crossing is within `timeTolerance` of the endpoint and the endpoint
witnesses confirm contact within `distanceTolerance`, the cast can report
an impact at `time = 1`. It can also report `safeTime = 1` when outward
bounds prove the face gap stays strictly above the target throughout the step.

For two translating glomes, their facing support points lie on the line
between their centres. The cast seeds GJK along this line at each sampled
pose, including when an oblique flight changes its direction. It uses the
radial normal to measure the closing speed even when the witnesses near a
grazing contact almost coincide. An explicit GJK search direction still takes
precedence for the distance query.

Results distinguish `impact`, `initial-overlap`, `miss`, and `indeterminate`.
A miss records whether motion cannot close the current separating plane or the
first possible impact lies beyond the supplied displacement. Either miss
requires a proof through the end of the interval. GJK budget exhaustion,
advancement stagnation and advancement-budget exhaustion preserve the prefix
already proved. The bounds use built-in shape data or a complete vertex
enumeration. An opaque support callback alone can report initial contact,
but a separated start can yield `indeterminate` with `safeTime: 0` because
the callback supplies no bound on numerical support error.

An infinite plane remains outside compact GJK.
`supportShapeHyperplaneLinearCastN()` evaluates its minimum-support feature
once and solves the signed-distance motion analytically, including a plane whose
normal lies along a hidden coordinate.

### Walk along an authored wall inside a positive skin

A cast that begins inside the requested skin reports contact at time zero.
An application can allow sliding and retreat against an infinite plane by
querying the signed start gap with `querySupportShapeHyperplane()` and using
the normal's projection of the displacement to track that gap over the move.
For a compact wall, first verify the initial support point projects inside
the actual face, so the plane gap equals the initial distance to the wall.

For each such wall, use the smaller of the requested skin and the start gap
as that move's required clearance. If the gap is decreasing, cap the fraction
of the displacement at the clearance threshold. For tangent or separating
motion the same face permits the full displacement. Use a conservative bound
on the gap and its rate, and take the smallest fraction across all obstacles.
Multiplying the original displacement by one fraction preserves an existing
constraint on its direction. Treat actual overlap or an unverified finite
face separately. The recipe applies to the stated authored faces.

## Explicit R4 rigid trajectories and casts

`RigidTrajectory4` declares one normalized world-left screw path:

```text
p(t) = p0 + t delta_p
R(t) = exp(t Delta_Omega) R0.
```

`convexRigidCast4()` and `supportShapeHyperplaneRigidCast4()` advance along
that declared path. For a support shape enclosed by pivot radius `r`, the
angular contribution to any material point's speed is bounded by
`angularVelocityOperatorNorm4(Delta_Omega) * r`. In R4 that operator norm is
computed exactly from the paired-bivector split, so the conservative step uses
a mathematical bound rather than sampled support velocities.

`supportShapeBoundingRadius4()` infers auditable radii for glomes, rounded and
transformed built-ins, and vertex-enumerable shapes. An opaque support function
must supply its bound explicitly; a supplied value smaller than an inferable
radius is refused. Zero-angular casts delegate to the existing linear cast and
preserve its status, time, witnesses, iteration counts, and trace semantics.
Pure rotation is therefore a supported query even when both endpoint samples
are separated.

When GJK repeats a support point and cannot settle the distance, a zero-standoff
cast between two rotating or translating 4D boxes can still prove that they are
apart. It measures the gap between their extreme points along the witness
direction, then tries the box separating axes if that direction is inconclusive.
Only a positive gap above the distance tolerance and the rounding allowance
can advance the search. When supports repeatedly stall, or an ordinary distance
step makes little progress near a graze, the cast can use a longer interval.
It projects both boxes' angular acceleration onto one fixed axis and bounds the
gap throughout the interval using the endpoint gaps and that curvature bound.
If the bound dips below tolerance partway through, the cast can still use the
opening portion where it stays above tolerance. The next query checks the actual
boxes again. This protects short crossings between two separated poses.

Two boxes turning together can move apart along one of their own faces while
the gap along a fixed world axis remains small. If short steps threaten to
exhaust the cast budget, a zero-standoff cast can follow that face. It checks
both endpoint gaps and bounds how far the gap can bend between them. A gap
that opens and then closes can therefore produce a later impact in the same
sweep. When the initial distance estimate is loose, points on the actual
boxes can also establish that they already start within the contact tolerance.

For nearby built-in hyperboxes far from the world origin, the rotating
zero-standoff cast subtracts a common origin from the box centres and motion
pivots before evaluating the sweep. This preserves small gaps that would
otherwise be rounded away while constructing world-space supports. Returned
witness points are in world coordinates. At very large coordinates, rounding
those points can make their apparent separation differ from the distance
computed in the local frame. Positions already rounded on input retain that
uncertainty. Boxes with custom support or vertex methods keep their supplied
geometry in the original coordinate frame.

With `recordTrace`, `separationLowerBound` records the gap used at a stalled
query and `intervalSeparationLowerBound` records the bound on a longer step
when one succeeds. For rotating built-in boxes, the cast also checks whether
a converged GJK witness has enough precision to justify the proposed motion.
The residual divided by the witness distance measures how much smaller the
projected gap could be. If needed, a moving box face can establish separation
throughout the proposed step. Otherwise the cast uses a measured support-plane
gap to limit travel. A pair of points verified inside their respective boxes
can establish entry into the distance band. When this recovers a contact,
`pointA`, `pointB` and `distance` use that witness pair and `finalQuery`
retains the original GJK result. Translating built-in boxes use the same
witness check. Their gap projected on a fixed axis changes linearly, so
the endpoint gaps bound the whole proposed translation. An unresolved
check returns the last safe prefix.
Very shallow grazing contacts, large coordinate offsets, or a small iteration
budget can still return `indeterminate`. In that case `safeTime` gives the
certified prefix. Positive-standoff and zero-angular casts keep their existing
distance-query behavior.

`planRigidBodyPose4()` freezes the exact momentum-derived Lie-midpoint
generator used by `PhysicsWorld4.integratePoses()`. Applying any normalized
sample of that plan is absolute, so collision queries and body advancement can
share one trajectory without accumulating interpolation drift.

`rigidTrajectoryFromTransforms4(start, end)` constructs the matching principal
screw segment from two coherent poses. A relative central inversion is refused
because two endpoints do not select a unique SO(4) logarithm; an animation
driver must subdivide there or author the generator explicitly.

`KinematicBody4` attaches physical time to one such segment. It owns position
and orientation for collider synchronization and exposes

```text
v = delta_p / duration
omega = Delta_Omega / duration
```

for contact response, but it has no mass and never receives an impulse.
Successive `planKinematicBodyPose4()` calls return exact suffixes of the
authored segment, and absolute application advances both its pose and elapsed
time. A replacement segment must begin at the current pose, while an overrun
is refused before the physics world is mutated.

```ts
const driver = KinematicBody4.fromTransforms(
  previousPlatformPose,
  nextPlatformPose,
  fixedDt
);
const platform = new HyperboxCollider4({
  id: 'platform',
  halfExtents: [2, 0.25, 1, 1],
  participant: driver
});
pipeline.addCollider(platform);
```

`KinematicTrackDriver4` is the renderer-independent bridge from authored
animation to those physical segments. It samples a position function and a
`Rotor4Track` at fixed clock boundaries, creates a persistent
`KinematicBody4`, and installs the next segment only after the current one is
exhausted:

```ts
import { Rotor4Track } from '@holotope/core';
import { KinematicTrackDriver4 } from '@holotope/physics';

const trackDriver = new KinematicTrackDriver4({
  fixedStep: 1 / 120,
  positionAt: (time) => [Math.sin(time), 0, 0, 0],
  rotationTrack
});

pipeline.addCollider(new HyperboxCollider4({
  id: 'animated-platform',
  halfExtents: [2, 0.25, 1, 1],
  participant: trackDriver.body
}));

pipeline.stepWorldContinuous(world, trackDriver.fixedStep);
trackDriver.advanceSegment();
```

Each accepted boundary is sampled once. The cached end pose of one segment is
the next segment's start, so stateful animation samplers cannot produce a seam
by being asked twice for the same clock time. Continuous collision may split
and replay suffixes of the frozen segment without resampling animation. A
sampler failure, malformed position, discontinuous body pose, or relative
central inversion is refused before the driver clock or body trajectory is
changed. The fixed step must be fine enough to represent the intended authored
path between its endpoint samples; no endpoint-only adapter can infer hidden
turns across a branch cut.

`ContactPipeline4.stepWorldContinuous()` is the opt-in rigid R4 event loop. It
integrates forces into velocity once per substep, advances poses to the earliest
certified linear or rotational impact, invokes the existing complete
manifold/impulse path at that pose, and continues through a bounded number of
events. The scan includes positive impact times below the pipeline's
`timeTolerance` and short remainders after earlier collisions. A fast body
can move a significant distance in either. At the earliest positive cast
fraction, all pairs reporting exactly that fraction enter one contact solve.
Each pair gets a separate event in stable pair-ID order. The events share
the same `solve` object and its aggregate impulse.

Two rotating box pairs pressing the same dynamic body can produce slightly
different cast times for one contact under a change of world orientation.
Each pair must qualify for the zero-standoff contact bridge at the earlier
frozen pose using its own clamped gap witnesses, with a rounding allowance
for the original pivot and its planned motion. Both must fit the bridge cap
in relative surface travel between their reported times. With at most eight
machine epsilons of time difference per force substep and at most
`64 * Number.EPSILON` times each pair's summed pivot radii in relative travel,
the pipeline can share the response directly.

Centered boxes can also report different entry times within the same distance
band. For nearby reports the pipeline can check both free paths for a physical
crossing in one narrow interval. It evaluates each pair in the translating
frame of its first pivot, using the relative starting position and relative
displacement from the frozen trajectories. A moving separating face must
keep each pair apart up to the lower endpoint. The bound accounts for the face turning and
for changes of supporting vertex. At the upper endpoint, a vertex of one box
must lie strictly inside the other by more than the rounding allowance.
Across that entire interval, relative travel in each pair must fit the
smaller of the bridge cap and `1024 * Number.EPSILON` times its summed pivot
radii. A grazing touch or edge crossing without this evidence keeps its
cast order. The solver still responds at the earlier measured bridge pose.
Within the distance tolerance, independent cast-entry order can differ from
the order of exact physical contact.

Every added pair must share a dynamic body
with an original earliest pair. A refused intervening event ends the group.
The group reserves one budget slot per pair before advancing. Each event's
`remainingFraction` identifies the common response pose and `cast.time`
preserves the fraction independently reported by its own cast.

Other distinct impacts stay in time order, even within `timeTolerance`. An unconsumed
event within `timeTolerance` seconds of a scan's start also lists that pair in
`indeterminatePairIds`. The search continues for other events within the
usual event budget. Each remaining interval gets one frozen pose plan per dynamic or
pose-owning kinematic body;
the selected cast and actual pose advance consume those same plans. After
response changes dynamic momentum, only the remainder is replanned; prescribed
motion continues on its authored path. Ordinary `stepWorld()` advances the same
kinematic bodies once per discrete substep. The continuous result is `partial`
whenever velocity-only prescribed motion or an indeterminate cast falls back,
when a recorded event was not consumed, or when an unprotected rotating
hyperbox remainder could not be certified; an exhausted event budget reports
the unadvanced remainder and takes precedence. The default `remainderPolicy`
is `'report'`, which lets a `partial` substep advance its full interval.

For a rotating contact that lasts while other objects approach, use
`poseIntervalsPerSubstep` to set the number of regular collision checks
inside each force update. For example, four pose intervals in one 1/60 s
substep sweep up to 1/240 s at a time. Each sweep considers all admitted
pairs. A hit inside an interval changes the velocities used for its
remaining motion. Contacts are also solved at interval boundaries. The
solver uses the pose interval's duration for its contact bias.

Forces still integrate once per substep. The event budget covers every
interval in it. With multiple intervals the pipeline measures allowed
depth growth from the first checked pose of each rotating box pair in
that substep. This prevents each interval from spending the same depth
allowance again. More intervals cost additional sweeps and solves.
`event.time` is measured from the start of the force substep, and
`event.remainingFraction` is relative to the current sweep.

When a rotating pair stops at its depth allowance, the two budgets answer
different questions. Increasing `remainderCheckEvaluations` checks the same
motion more closely. Increasing `poseIntervalsPerSubstep` lets contact
impulses change that motion sooner. In a frictionless test with two arms
pressing a moving box, a proposed pose reached 5.038 mm of overlap against a
5 mm allowance. More evaluations located the stop more precisely. Doubling
the pose intervals from 64 to 128 let the saved contact finish the second.
The required cadence depends on the geometry and velocities. A four-arm
example makes the distinction visible. Three arms reach a hub together, the
fourth arrives slightly later, and one of the original arms strikes the hub
again. Both 128 and 256 pose intervals resolve all five impacts. Over the
one-second step, 128 stops at the 5 mm penetration allowance and 256 finishes
with the same allowance. When choosing a cadence for a scene, replay at twice
the pose rate and compare impact order, timing and body poses at the same
elapsed time.

Across full pose intervals the pipeline carries small translation roundoff
forward while a dynamic body's velocity stays constant. The swept bounds,
casts and pose advance use the same corrected displacement. A fractional
advance clears the carry. In a two-hub test, translating the slower four-arm
mechanism eight units along W preserves its three-way impact, delayed fourth
arm and subsequent return, including when the whole setup is rotated.

A glome can remain a few nanometres inside a rotating box while the generic
cast reports another hit. For centered colliders at zero target distance,
the pipeline can bound the glome–box gap over the entire proposed motion.
If a pair already responded and stays in shallow overlap within
`penetrationSlop`, it uses no additional event slot. A lower bound above
`distanceTolerance` can also resolve an uncertain cast as separated.
If the bounds permit an exit and return, the pipeline keeps the cast result.

An event is consumed when its own pair responds in the solve at the event
pose: `event.solve.pairs` contains `event.pairId` with `responded === true`.
Another pair's contact in that solve does not count, and a later response does
not clear an earlier miss. Each pair with an unconsumed event is listed once in
the substep's sorted `unconsumedEventPairIds`. This is reporting only. Poses,
velocities and impulses are exactly what they would be without it, so an
unconsumed pair can still pass through within the substep; `responded` means
a response route produced constraints, not that penetration was prevented.

A rotating cast stops anywhere within its `distanceTolerance` band, while the
exact hyperbox routes call a pair touching only within their own contact
tolerance (`1e-12` by default). For a hyperbox/hyperbox or hyperbox/hyperplane
event that the event solve would see as separated, the pipeline bounds the
real gap from above at the event pose. For two boxes it uses the distance
between GJK's witness points after clamping each into its own box: any pair of
points of the two boxes is at least as far apart as the boxes. For a box and a
plane it uses the exact support distance. The cast's own reported distance,
the SAT separation (a lower bound) and GJK's tolerance-rounded distance never
decide.

The world-coordinate bound adds a declared rounding envelope, `64 * Number.EPSILON * max(1, M)`.
`M` is the combined magnitude of the two shapes at the event pose: for each box,
the norm of its world centre plus the sum of its four half extents, and for a
plane, the absolute value of its offset. It is not a world radius. A large box
near the origin raises `M` just as a small box far from it does. The pair is
admitted to that solve, and treated as touching at its measured separation,
only if

```text
gap bound + 64 * Number.EPSILON * max(1, M) <= min(castOptions.distanceTolerance, contactBridgeGap)
```

When that sum exceeds the cap for two built-in boxes, a second measurement
can use the first box’s centre as its origin. It clamps both witnesses again
in that frame and includes the local rounding envelope plus an allowance for
subtracting the two centres. The world-coordinate envelope by itself must
still fit the cap. A pair for which neither measurement fits is refused.
Here `gap bound` is the upper bound above. `contactBridgeGap`
defaults to `1e-8`, the box manifold's own vertex merge band, and
`castOptions.distanceTolerance` defaults to `1e-12`, so with every default the
effective cap is `1e-12`. The bridge therefore depends on the effective cap and
on the coordinate scale of the measurement.

As a rough guide, assuming a gap much smaller than the cap, `M` can reach
about `cap / (64 * Number.EPSILON)`, roughly `7e13 * cap`. That is about 70
with every default, and correspondingly more for wider caps. One
measured case moved the spinning floor box of the tests, together with its
floor, by `(1, -3, 2, 4)` times a scale. A tuned band of `1e-10` still bridged
at scale `1e2` but not at `1e3`, and a band of `1e-8` bridged at `1e4` but not
at `1e6`. A refused event stays unconsumed and its substep `partial`. These
figures are examples, not bounds for other shapes or poses, and the bridge is
not translation-invariant.
The envelope is a declared allowance for rounding, not a formal floating-point
proof.

The contact lies on the real separating axis with zero depth, and its anchors
keep the gap. A zero-depth contact gets no positional bias, so with
restitution at most 1 its normal impulse cannot add energy. Other contacts in
the same solve that carry Baumgarte bias can. Larger gaps are never bridged,
and neither is any cast with a positive `targetDistance`, however small: a
standoff is a gap by request.

A detected impact still goes unconsumed when its gap exceeds that cap or the
pair has no response route, as for a glome and a general vertex polytope.

For a translating pair, a cast can report contact at time zero while there is
still a physical gap. When the bodies have relative motion and their pair
supplied no contact response at that pose, the pipeline checks again at a
zero target distance with the numerical band capped at `1e-12`. If the start
is still inside that band, it checks again with zero distance tolerance. With
an ordinary contact target, a positive physical impact goes through the event
solver. With an explicit positive standoff, the original band remains active.
A later physical crossing or an inconclusive strict sweep lists the pair in
`indeterminatePairIds`. A separating sweep adds no event.

When at least one of two hyperboxes rotates, a cast can report an initial
overlap while the boxes still have a gap. If
the pair supplied no contact and had no event at this pose, the pipeline
checks the separating axis. When the gap exceeds the box contact tolerance
plus the rounding allowance, it can retry a wider-band cast at the tighter
box tolerance. Only a positive-time impact on the current trajectories enters
the event queue. This refinement applies at zero target distance. It also
works just after another impact has changed a shared body's velocity.

For rotating hyperbox/hyperbox and hyperbox/hyperplane pairs that start
inside the cast band, the pipeline checks the segment it actually advances,
including the flight to any recovered impact. The check is read-only. The signed distance
changes no faster than the sum of each moving side's
`RigidTrajectory4.pointSpeedBound` at its bounding radius. The check computes
it strictly: box SAT with a zero contact tolerance, whatever the routes'
`hyperboxContactOptions` or `mixedContactOptions` say, and the exact plane
distance. Both are exact while overlapping, and each value is lowered by the
same rounding envelope. A route tolerance of 0.3, for example, still lets the
solver treat a 0.26 m overlap as touching, but the check sees the 0.26 m.
If the whole-body speed bound is too loose, the check keeps the contact normal
from the left endpoint fixed and measures the gap in that direction at the
right endpoint. Translation along a straight path has zero curvature. Each
rotating point contributes a bounded projected acceleration about its body's
pivot, including any local collider offset. On an interval of normalized
width `h`, the smallest of the two endpoint gaps minus `M h² / 8` bounds the
whole interval from below, where `M` bounds the sum of these accelerations.
The bound holds across changes of supporting vertex. The check bisects only
when both bounds are too loose. It either certifies that the depth never exceeds its
depth at the segment start by more than the solver's `penetrationSlop`, or
finds a deeper pose, or spends `remainderCheckEvaluations` (default 1024). Every
evaluation counts, the two at the segment's ends included, so a budget of 1
never certifies. The last two outcomes list the pair in
`uncertifiedRemainderPairIds` and make the substep `partial`. The check bounds
growth during unprotected motion, not depth already present when the segment
starts. With the default policy, a listed pair may pass through. Glome,
polytope and non-rotating pairs are not checked, and
neither are kinematic velocity-only fallbacks, which are already reported.

Centered glomes use linear casts. Compact pairs use GJK, while a translating
shape against a plane has an analytic impact time. Supported dynamic and
kinematic hyperboxes, polytopes, and offset glomes use rigid casts, and the
legacy angular-fallback list remains empty for those trajectories.

Compact candidates are pruned with swept axis-aligned bounds. For a starting
box `[min,max]` and complete translation `d`, `sweptBoundsN()` takes the hull of
the start and end intervals independently on every axis. That box contains
every intermediate translated shape, so overlap is only a necessary condition:
the broadphase may admit extra casts but cannot declare an impact or reject a
true linearly swept contact. Infinite planes remain on the analytic exhaustive
lane. Angular motion is enclosed by a conservative ball about its rigid pivot
before narrowphase casting. Each continuous
substep retains one `sweptBroadphase` diagnostic record per event scan, and the
`AllPairsCandidateProviderN` remains selectable as the differential oracle.

### Stopping a rotating box at a certified pose

Pass `remainderPolicy: 'stop'` to move every dynamic and prescribed pose by
the longest **common prefix the checks certified** for the proposed motion.
If the budget runs out at the start, the prefix can be zero even for safe
motion. A later safe endpoint cannot bridge an unresolved part of the path.
Earlier impact responses stand. Any impact beyond the stop stays unprocessed.
An exhausted event budget also stops the substep.
Other causes of a `partial` result, including an indeterminate cast, can
still leave zero remaining pose time. Inspect the substep's pair lists to
see what the step established.

Read `result.remainingPoseDt` for the total unadvanced pose time in seconds,
including substeps that never started. Each started substep integrates gravity,
force and torque for its entire requested duration before advancing poses.
Frame force accumulators are cleared on return. Starting a fresh step for
`remainingPoseDt` under gravity can therefore apply acceleration twice over
part of the interval.

To resume a budget-limited step, supply a synchronous `onBudgetStop`
callback. It runs at the certified pose, while the frame still owns its
forces and trajectories. Inspect `reason`, `pairIds` and `remainingPoseDt`.
Return a larger integer to extend that budget or return nothing to stop.
Each substep can extend its pose-evaluation budget once and its event budget
once. The new evaluation ceiling counts samples already taken. The check
retains its original depth allowance. Each pending pair uses one event slot.
If a group sharing one response pose exceeds the remaining budget, the
callback receives every pair ID in that group before any pose advances to it.
Grant enough slots for the entire group to resume at its cast time.

Treat the scene as read-only inside the callback. On a completed substep,
the next substep integrates its forces normally. If more computation still
cannot establish safe motion, the call returns the certified pose and the
remaining time. A physical intervention at that point is a separate decision.

In this example the bar hits a fixed block at 0.393889 s. A first budget of
32 evaluations pauses the bar at 0.455447 s. Extending it to 1024 advances
the bar to 0.496483 s, where the 5 mm growth allowance is reached. Run the example from the
repository root after building the packages with
`node --experimental-strip-types examples/showcase/src/spinning-bar-pose-stop.ts`.

<<< ../../../examples/showcase/src/spinning-bar-pose-stop.ts

## General R4 penetration

`epaPenetration4()` continues an intersecting GJK query into the Minkowski
difference and returns one ordered minimum-translation witness for
full-dimensional compact convex shapes in R4:

```ts
import { epaPenetration4 } from '@holotope/physics';

const penetration = epaPenetration4(a, b, { recordTrace: true });
if (penetration.status === 'penetrating') {
  console.log(penetration.penetrationDepth, penetration.normal);
  console.log(penetration.lowerBound, penetration.upperBound);
}
```

The R4 expansion polytope has tetrahedral boundary facets. Removing its visible
facets exposes a horizon that must be a closed triangle surface; the
implementation verifies that every horizon edge occurs exactly twice before it
adds replacement tetrahedra. The terminating facet retains its four support
feature pairs and barycentric weights, so the ordered witnesses on A and B are
auditable. The selected facet distance is an inner-polytope lower bound, the
support plane is an upper bound, and `errorBound` exposes the remaining gap.

The returned `EpaPointContactPatch4` is intentionally a structural point
witness, not a persistent contact manifold. It is useful for minimum-translation
queries and for seeding later feature extraction, but it does not claim the
stable multi-point information needed by a stack solver. Rank-deficient input,
invalid horizons, degeneracies, and exhausted budgets return `indeterminate`
without manufacturing a normal. Smooth analytic families should use their
exact contact routes; a faceted EPA approximation of a smooth Minkowski boundary
can require substantially more expansion.

## Sweep a nonconvex mesh through a channel

Use `AxisPrismCastN` for a gate that occupies an interval on each of two axes and spans all the rest. For example, a 4D animal swims along Z past a curtain limited in Z and W, while its fins wave in X and Y. A single convex hull would seal gaps between the fins. This query treats each input simplex separately and returns the original cell, edge and interpolation weight on impact.

```ts
import { AxisPrismCastN } from '@holotope/physics';

const body = new AxisPrismCastN(
  4, Float64Array.of(0, 0, -2, -2, 0, 0, 2, 2), Uint32Array.of(0, 1), 2
);
const result = body.cast({
  axis: 2, transverseAxis: 3, from: -5, to: 5,
  interval: [-1, 1], transverseInterval: [-1, 1]
});
if (result.status === 'impact') {
  // offset = -2; fraction = 0.3; contact inside the original edge
  console.log(result.offset, result.witness);
}
```

The constructor snapshots vertex positions and simplex indices; use four indices per tetrahedron. For each cell, clip to the transverse strip. The extrema along the travel axis occur at retained vertices or edge crossings with a strip boundary. The resulting translation interval blocks only this cell. First contact across cells costs O(cells × simplexSize²) with no time sampling. The returned witness names the first source simplex in a tie.

This is a Float64 query for a **union of simplices**, not a solid inferred from its boundary. A stationary query reports initial overlap with the open obstacle, or clear. A transverse graze permits sliding; inward motion that reaches a face at its endpoint reports an impact. Tolerance is absolute and defaults to zero. Cells that barely graze the transverse strip can slide within the band. At a potentially overlapping start, the query checks penetration against the prism inset on both axes. This covers shallow corner contacts without shifting a later impact. A collapsed interval raises a range error. Rescale the coordinates if the two bounds round to the same value. Update the snapshot if either active coordinate deforms. Motion in the other coordinates is immaterial because the prism is unbounded there. Alternating two casts traces a staircase, not a simultaneous diagonal move. No general rigid-body response, rotation, friction or depenetration is implied.
