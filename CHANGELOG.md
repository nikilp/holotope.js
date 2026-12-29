# Changelog

## v0.0.36

### Three.js r188

`@holotope/three` now supports **Three.js r184 through r188**. The showcase
and packed consumer use `three@0.188.0`. Existing r184–r187 projects can
keep their current revision. The WebGPU slicer and both Julia evaluators
preserve explicit storage counts on revisions that use them.

- **TypeScript.** Pair r188 with `@types/three@0.188.0`. On TypeScript 5,
  install `@webgpu/types` and add it to `compilerOptions.types`. TypeScript
  6 and 7 include WebGPU in the DOM library, so omit that extra entry.
- **Lighting.** Review ambient and hemisphere fill, especially on glossy
  materials. [Three.js r188 changes their reflections](https://github.com/mrdoob/three.js/wiki/Migration-Guide#187--188).
  The lighting comparison found changes of up to 11/255 per channel on
  default Holotope materials and 74/255 on a glossy slice.
- **Geometry.** In headless Chrome on an Apple M4 Pro and SwiftShader,
  the sampled WebGPU slicer and Julia readbacks matched r187 on each
  backend. Both GPU slicers still differ from the CPU reference at one
  deliberate Float32 boundary in the [32-cut study](https://nikilp.github.io/holotope.js/slicer-study.html).
  Fixed slots remain the default and indirect drawing remains experimental.

## v0.0.35

### The polar lab

[Find a point that fits both shadows and still misses the body](https://nikilp.github.io/holotope.js/polar-lab.html).
Two 3D views show one six-coordinate point. Choose **Try a hidden miss**.
Each dot sits inside its own shadow, yet the point is outside the body.
Lower U to 0.500 and it enters. Rotate the observer, then compare a
section integral with a 4D moment. [The guide](https://github.com/nikilp/holotope.js/blob/v0.0.35/POLAR-LAB.md)
derives the picture and shows how to check an exported point.

- In `@holotope/core`, `liftCoordinateBlockN` replaces an axis with a cube
  or cross-polytope block. `polarChart3` computes orthogonal shadows and
  affine sections from a known polar pair. Its `gaugeAt` method identifies
  a source constraint that determines membership.
- `intersectSlabs4` builds a solid and its polar from bounded integer
  constraints. `dualFaceLattice4` and `polarVertices4` preserve the
  correspondence between source facets and polar vertices.
- `inertiaEllipsoidN` and `polarMomentSpectrumN` compare raw centered
  moments. `alignedDirection` follows an extremal direction through ties.
  `convexStatistics4` in `@holotope/physics` returns mass-normalized
  covariance and the isotropic constant. Unresolved inputs can throw.

### Measuring sections

[Trace a section triangle to its source tetrahedron, facet and polar vertex](https://nikilp.github.io/holotope.js/measure-4d.html)
in the 4D measurement lab. Sweep either solid, deform the pair, compare
direct and integrated volumes, and export JSON, CSV or an image.

- `ParallelSectionPlan4` in `@holotope/core` prepares one world-space
  snapshot for multiple parallel cuts. The lab and the
  [parallel sections](https://nikilp.github.io/holotope.js/parallel-sections.html)
  example both use it. Original tetrahedron and edge identities survive
  candidate filtering. Plans default to zero snap distance. Visual studies
  can set a distance explicitly in scene units.
- `convexSectionVolume3` and `convexSectionProfile4` measure closed convex
  sections, integrated volume and raw height moments.

### Foldwater

- [Guide a lantern ray through a curtain](https://nikilp.github.io/holotope.js/foldwater.html).
  Its skin uses `tetrahedralizeLoopSweep` to keep track of source
  triangles. `AxisPrismCastN` in `@holotope/physics` sweeps a union of
  indexed simplices along one axis against an obstacle bounded in two
  coordinates. A first contact retains the source simplex, edge and
  interpolation parameter.
- [Bellweaver](https://nikilp.github.io/holotope.js/bellweaver.html) lets
  you weave closed paths through a four-dimensional reef.
  `linkRoundSphereN` in `@holotope/core` computes the oriented link of a
  polygonal loop with a round codimension-two sphere. It detects contact
  and reports the contributing source edges.
- [The Nursery](https://nikilp.github.io/holotope.js/nursery.html) lets you
  shape a 4D reef, compare migrations with and without motion along W, and
  explore the result from inside. `EllipsoidGridN` tests body clearance
  and finds shortest paths for translating axis-aligned ellipsoids in
  finite cubical grids.
- [Living Reef](https://nikilp.github.io/holotope.js/ecology.html)
  simulates foraging, growth, theft and hatching in a 4D habitat. Compare
  two copies of a colony as you reshape one reef.
  `EllipsoidGridN.distances` gives the minimum number of legal face steps
  from one or more sources, with optional axis locks.

### Field guide

[Search the experiments by the question each one answers](https://nikilp.github.io/holotope.js/explore.html).
The guide shares its catalog with the multi-page and offline builds.

Three.js support is unchanged. `@holotope/three` declares
`>=0.184.0 <0.188.0`.

## v0.0.34

### Nine relations of E₈

[Pin a root and compare its partners](https://nikilp.github.io/holotope.js/e8-states.html?view=relations).
The five possible inner products split into nine groups when you also
consider the product of the squared distances in the two folds. Try roots
9 and 59 against root 1. Both pairs give a product of 1, but only the first
pair touches. Step through powers of the golden ratio to see why the
product stays fixed as the distances change.

Follow the same pair through the projections, the exact Gram matrix and
the byte that stores its inner product. The matrix packs all 57,600 entries
into 19,200 bytes.

### Duality and volume

[Choose a facet and find its polar vertex](https://nikilp.github.io/holotope.js/convex-duality.html)
on the tesseract, 16-cell, 5-cell or 24-cell. Stretch or shear the solid
and inspect both four-dimensional volumes, their product and the
mass-normalized covariance. The measurements come from the source solids
before projection.

### Geometry performance

- `icosianE8Data()` computes adjacency with bounded integer coordinates
  and shares one exact search across the two folds and their scaled shells.
  In two local runs on an Apple M4 Pro with Node 22, uncached construction
  fell from 12.6–13.0 ms in v0.0.33 to 1.85–1.89 ms. Every returned field
  matched, including edge order. Cached calls reuse the result as before.
- [Parallel sections](https://nikilp.github.io/holotope.js/parallel-sections.html)
  can now classify tetrahedra for up to eight ordered cuts in one pass.
  Each cut visits its candidate cells in source order and uses the existing
  Float64 slicer.

The public API and GPU defaults are unchanged.

## v0.0.33

### Parallel sections

[Slice one 4D body at up to eight heights](https://nikilp.github.io/holotope.js/parallel-sections.html).
Pick a face of the 16-cell, 600-cell or subdivided 120-cell to pin its
source tetrahedron. Sweep the planes, change their spacing or rotate the
body in 4D to follow that tetrahedron across the cuts.

The views share a single transform and a height range for each tetrahedron.
They skip cells safely beyond a plane and use the existing Float64 slicer
at the boundary. Orbiting the camera reuses the current sections.

### Geometry and rendering

- [Dimension Bridge](https://nikilp.github.io/holotope.js/dimension-bridge.html)
  shares world coordinates across views and refreshes the current cut before
  picking. The [cookbook](https://nikilp.github.io/holotope.js/docs/learn/cookbook.html#pick-a-moving-section-before-the-next-frame)
  shows how to recover a source point from a section.
- CPU slicing preserves small interior weights near edge endpoints, reducing
  coordinate error when a crossing parameter rounds to an endpoint.
- [Compare CPU and GPU geometry](https://nikilp.github.io/holotope.js/slicer-study.html)
  with matched cuts, projected edges and surfaces. Check geometry and
  download frame timings. Fixed slots remain the default GPU path and
  indirect drawing remains experimental.
- In the [compute example](https://nikilp.github.io/holotope.js/compute.html),
  pause rotation to orbit without recomputing either section. Turning the CPU
  reference back on refreshes it even when paused.

## v0.0.32

### Poincaré walk

In the [Poincaré walk](https://nikilp.github.io/holotope.js/poincare-walk.html),
swap two steps to see why one loop shrinks to a point and the other cannot.
Replay the contraction, export the route or follow the endpoint into the
[E₈ inspector](https://nikilp.github.io/holotope.js/e8.html).

`createPoincareCover()` in `@holotope/core` and `@holotope/core/polytope`
lifts face crossings to the 120-cell. Inspect each shared pentagon, its five
corner correspondences and a shortest route to each cell.
[Verify exported routes and the face gluing](https://github.com/nikilp/holotope.js/blob/v0.0.32/scripts/poincare/README.md).

### Geometry and rendering

- CPU simplex cuts reuse classifications within a cut. Ambiguous comparisons
  with the tolerance band use the exact binary values of the stored inputs.
- At extreme scales an interior crossing can have a Float64 parameter that
  rounds to 0 or 1. The slicers preserve the crossing position and compute
  its two source weights independently in these cases. Use the emitted
  positions for geometry when a single rounded parameter loses information.
- Packed 4D rotations reuse quaternion storage. Dense 4D matrix transforms
  apply translation in the same pass. Vector normalization handles scales
  where a squared norm or its reciprocal would overflow.
- `SlicedComplex3D` computes bounds over active vertices and limits WebGL
  updates to the active range after the initial upload. The E₈ inspector
  skips unchanged and hidden projections.
- Exact window constraints prune the AKN lattice search. The
  [AKN explorer](https://nikilp.github.io/holotope.js/akn.html) reuses the
  selected phason preset’s accepted points when you change the radius.

## v0.0.31

### Spectre tilings

The new `@holotope/core/tiling` entry point provides stable tile addresses
within a finite substitution, viewport queries, tight bounds on displayed
vertices and exact edge neighbours. [Walk the Spectre tiling](https://nikilp.github.io/holotope.js/spectre-walk.html)
to cross an edge and return to the same tile, even after panning or zooming.

### Interactive studies

- Pin a source facet in the [topology inspector](https://nikilp.github.io/holotope.js/topology-sections.html)
  and trace its triangles through two cuts of a 5-simplex boundary. Remove a
  facet and compare mod-2 homology at each stage.
- Pick the same root in either [E₈ projection](https://nikilp.github.io/holotope.js/e8.html)
  to see its 56 shell contacts and the exact E₈ distance to a projected near miss.
- Follow [eight roots through eight framed handles](https://nikilp.github.io/holotope.js/e8-plumbing.html).
  Compare the Gram and intersection matrices and carry a selection into the 240-root viewer.
- Trace a [density cell or velocity bin](https://nikilp.github.io/holotope.js/hard-disks.html)
  to the disks that contributed to it in a periodic gas. Pause and change
  the grid on the same frame.

## v0.0.30

### Physics

- Continuous collision detection skips repeat casts for a glome separating
  from an already-resolved interior face of an axis-aligned hyperbox. A later
  response replans motion, so the same pair can collide again within a step.
- A supported finite-face cast can report a contact-band event at the end of
  a step when the physical crossing falls just beyond it. A full safe prefix
  requires a clearance proof for the original motions.

## v0.0.29

### Physics

- A translating glome approaching the interior of an axis-aligned hyperbox
  face can now report a contact where the general convex cast previously
  returned an indeterminate result. The cast certifies its safe prefix on
  the original shapes and returns glome and box surface witnesses in either
  argument order. Edge, corner and initial-overlap cases continue through
  the general cast.

### WebGPU

- Corrected oblique hyperplane classification and projection in
  `SlicedComplexGPU`. The shader now reads the signed-distance and display
  coordinates from the same slice frame as the CPU renderer.
- Added an opt-in indirect-draw study to the compute-slicing showcase.
  It compares both GPU modes against the CPU slicer and measures completed
  frames on the current adapter. Fixed slots remain the default.

## v0.0.28

This release connects the Complex Maps and Hopf studies and strengthens
continuous collision queries for translating convex bodies.

### Geometry and showcase

- Hopf fibers preserve distinguishable near-pole bases and their existing
  sampling phase. Invalid base vectors, radii and segment counts are rejected.
- `hopfBasePoint` evaluates a homogeneous complex pair on the unit sphere.
  [Complex Maps](https://nikilp.github.io/holotope.js/complex-maps.html) follows
  the reciprocal through infinity and opens the corresponding Hopf fiber.
  The link retains tiny finite inputs even when the sphere displays them
  at the pole.

### Physics

- `convexLinearCastN` certifies `safeTime` with outward-rounded support bounds
  over the whole prefix. A contact sample can lie beyond that prefix. Custom
  support callbacks without a usable bound can return `indeterminate`.

### Documentation

- Updated the project overview and corrected the documentation homepage's
  quick start. Added recipes for [near-wall movement](https://nikilp.github.io/holotope.js/docs/learn/physics/collision.html#walk-along-an-authored-wall-inside-a-positive-skin),
  [object-level picking and fading across slices](https://nikilp.github.io/holotope.js/docs/learn/representation-provenance.html#pick-and-fade-one-object-in-a-combined-cpu-section),
  and [periodic traversal](https://nikilp.github.io/holotope.js/docs/learn/cookbook.html#use-a-periodic-world-coordinate-for-appearance-and-traversal).

## v0.0.27

This release adds an exact first-contact query for two supported families of
moving source triangles in four dimensions. All five Holotope packages
advance together.

### Physics

- `sweepSourceTriangles4` finds the first intersection during one affine
  step when each triangle translates by its own constant displacement.
  An optional fixed normal also covers in-plane deformation in parallel
  hyperplanes. The query distinguishes a witnessed hit, certified
  separation, invalid input, and unresolved motion. Hits retain both
  source references and return rational time and barycentric weights.
  Callers can use those witnesses for their own events and response.

### Showcase

- [The Hidden Latch](https://nikilp.github.io/holotope.js/moving-latch.html)
  compares two blades whose XYZ projections coincide throughout a step.
  Reveal the fourth coordinate, seek to the exact first touch, and replay
  the source-identified sensor event.
- [Complex Maps](https://nikilp.github.io/holotope.js/complex-maps.html)
  links a phase map to a pickable projection of the sampled 4D graph.
  Trace a loop for the square, reciprocal, or a local zeta window. The
  elementary maps check ambiguous turns and pole crossings over the
  whole loop. The zeta winding remains a sampled estimate.

## v0.0.26

This release adds signed boundaries for polygon meshes and exact comparisons
between two bounded Ammann–Kramer–Neri cuts. All five Holotope packages
advance together.

### Core

- `createSurfaceBoundary` constructs sparse edge-to-vertex and face-to-edge
  maps and their transposes from ordered polygon loops. Opposite traversals
  cancel on shared edges. Local vertex IDs preserve distinct seam banks even
  when the banks occupy the same position.
- `compareAKNTileCuts` reports retained, added and removed tile keys and
  six-integer lattice addresses over one shared coefficient box. It reports
  `boundary-hit` when either endpoint prevents a solid comparison. The key
  sets describe the endpoints of the shift.

### Showcase

- [Which Cubes Really Touch?](https://nikilp.github.io/holotope.js/facet-neighbours.html)
  supports drag to orbit, Option/Alt-drag through the hidden coordinate,
  and keyboard and touch controls. Send the selected quasicrystal tile to
  [The Switching Room](https://nikilp.github.io/holotope.js/akn.html?view=tiles)
  to open a section through its centre, then inspect it by lattice address.
- [The Loop Post](https://nikilp.github.io/holotope.js/torus-post.html)
  lets you compare the boundary of one square with a winding loop and a
  route interrupted by an open seam. Follow the route map to its uncut
  duoprism grid and return with the route and seams restored.
- [The Fog Crossing](https://nikilp.github.io/holotope.js/graded-phason.html)
  replays your winning dial settings on the game’s actual samples. Compare
  that trace with the same starting dial at zero correction.

## v0.0.25

This release adds source face ownership and solid Ammann–Kramer–Neri tiling.
All five Holotope packages advance together.

### Core

- `createFacetIncidenceN` indexes which source cells own each face. Use it
  with one homogeneous cell group or one authored face-lattice layer. It
  preserves distinct authored face IDs and reports every owner. Queries on
  this unsigned index depend on source connectivity, independent of the
  positions or projection used to draw the geometry.
- `aknTilePatch` assembles exact prolate and oblate rhombohedra in a finite
  six-dimensional coefficient box. Tile keys identify their lattice base
  and three axes across cuts. The corner rows reference one patch. The
  supported coefficient radii are 1–3. A cut with a boundary hit returns the
  source points and boundary count with status `boundary-hit`.

### Physics

- Source-simplex bending uses the shared facet index for hinge discovery.
  The hinge order and the handling of exposed and ambiguous faces follow
  the existing bending contract.

### Showcase

- [Which Cubes Really Touch?](https://nikilp.github.io/holotope.js/facet-neighbours.html)
  lets you predict a neighbour and cross a shared square on a tesseract.
- [The Switching Room](https://nikilp.github.io/holotope.js/akn.html?view=tiles)
  compares two fillings of the same quasicrystal shell. Pick a point in a
  section to inspect its source tile, lattice addresses and affine weights.
- [The Fog Crossing](https://nikilp.github.io/holotope.js/graded-phason.html)
  uses a harbour signal to introduce a position-dependent phase correction.
  [The Loop Post](https://nikilp.github.io/holotope.js/torus-post.html) follows
  a letter around a wrapped surface and lets you open either seam.

## v0.0.24

This release improves continuous contact between rotating 4D bodies and adds
Three.js r187 to the adapter’s tested peer range. All five packages advance
together. The implementation changes are in `@holotope/physics`.

### `@holotope/physics@0.0.24` — continuous collision and response

- **Each recorded impact accounts for its own response.** A substep lists pairs
  whose event produced no constraints in `unconsumedEventPairIds` and reports
  `partial`. An exhausted event budget takes precedence. This makes it possible
  to distinguish a detected impact from a pair that actually responded.
- **Rotating boxes can respond across a measured gap.** At zero standoff, a
  box/box or box/plane event can produce a zero-depth contact when its measured
  gap and rounding allowance fit both `castOptions.distanceTolerance` and
  `contactBridgeGap`. The latter defaults to `1e-8`. Set it to zero to disable
  bridging. A spinning box can now rebound in cases where it passed through a
  floor in 0.0.23. Unsupported contact routes still report their limitations.
- **Callers can retain a checked pose.** A rotating box pair that starts inside
  its contact band can reach the solver’s depth allowance before the end of
  the step. The default remainder policy reports this in
  `uncertifiedRemainderPairIds`. Set `remainderPolicy: 'stop'` to keep the
  checked prefix, then read `remainingPoseDt` for the time left. The synchronous
  `onBudgetStop` callback can grant more evaluations or events within the same
  force update.
- **Multiple impacts can share a response.** `poseIntervalsPerSubstep` permits
  additional sweeps between force updates. Pairs at an identical cast time share
  one solve and each consumes an event slot. Built-in boxes pressing the same
  body can also share a solve when geometry establishes a common crossing
  interval and each pair qualifies for a bridge at the earlier pose. The
  events retain their individual cast times. The check uses relative motion
  and local feature ordering. Two independently timed four-arm mechanisms now
  keep their grouped impacts, separate late hits and returning contacts after
  an eight-unit shift along W in the tested aligned and oblique setups.
- **Rigid casts distinguish more shallow crossings, returns and near misses.**
  Separating-axis bounds limit advances for rotating and translating boxes.
  Built-in boxes can evaluate distant geometry in a shared local frame and
  follow a separating face as it turns. Custom support maps keep their own
  geometry. An unresolved cast reports `indeterminate` together with its safe
  time. Translating glome pairs use their line of centres to resolve grazing
  approaches.

Code that constructs continuous-step result objects directly should include
the two new substep pair lists and the world result’s `remainingPoseDt`.
The budget callback argument type is exported as `ContactPipelineBudgetStop4`.

### `@holotope/three@0.0.24` — compatibility

- **This source's `three` peer range is `>=0.184.0 <0.188.0`**, widened from
  the `>=0.184.0 <0.187.0` that `0.0.23` declares. No adapter source changed;
  published versions keep the range they were released with.
- `pnpm check:three-compat` now drives one representative per claimed minor:
  `0.184.0`, `0.185.1`, `0.186.0` and `0.187.0`, from freshly packed artifacts,
  through the runtime and strict-TypeScript columns. `0.186.0` stays as the
  r186 representative because no `@types/three@0.186.1` is published. Other
  patch releases are claimed on their minor's representative.
- The development, showcase and packed-consumer reference moves to
  `three@0.187.0` and `@types/three@0.187.0`.
- r187 was admitted under the README's existing render rule. It rendered from
  freshly packed artifacts in a GPU-backed headless Chrome shell
  (`chrome-headless-shell` 153) on an Apple M4 Pro: ANGLE Metal for WebGL2 and
  `metal-3` for WebGPU. Both WebGL2 and WebGPU products ran, with CPU, GPU and
  oracle checks. The scenes also ran on SwiftShader from the workspace build.
  No headed (foreground) window, human or native input, Firefox, Safari,
  Windows, discrete GPU or mobile configuration was exercised.
- Upstream behaviour changes to know about (from three.js, not from this
  package):
  - Requesting both `logarithmicDepthBuffer` and `reversedDepthBuffer` now
    yields reversed depth only, with a warning. In r186 that combination
    inverted occlusion for built-in materials and the adapters alike.
  - Lit pixels can differ from r186 for both node and classic materials,
    including the adapters' default surface materials such as
    `ProjectedSurface3D`'s. The compared scenes were sphere grids across
    metalness and roughness 0.05–1, and the adapters' lit surfaces, under
    direct, hemisphere and PMREM light. PMREM-lit materials of both families
    changed visibly. Directly lit scenes matched exactly, except highlights on
    roughness-0.05 spheres, which shifted by up to 24/255. Hemisphere light
    changed by at most 1/255. Other lighting setups were not compared.

`@holotope/core`, `@holotope/experiment` and `@holotope/experiment-physics`
receive synchronized package versions. Their implementations and exports are unchanged.

## v0.0.23

All five packages are synchronized at `0.0.23`. This is a patch release: the
behavioural changes are contact corrections in `@holotope/physics`;
`@holotope/three` widens its tested `three` peer range to include r186;
`@holotope/core` documents an existing exact-coordinate contract in its
declarations without changing behaviour. `@holotope/experiment` and
`@holotope/experiment-physics` are version-synchronized only. No export is
added, removed, renamed or retyped against `0.0.22`. The guided experiences
published alongside are showcase-only and add no npm package surface.

### `@holotope/physics@0.0.23` — fixed

No option, default, tolerance, signature or exported type changes.

- **`contactTangentBasis4` reorthogonalizes.** When a contact normal lies
  close to a coordinate axis, one Gram-Schmidt pass left the tangent basis
  measurably off the contact plane (`t · n` up to about `9e-9`), so a box face
  nearly parallel to that plane was violated by the reconstruction itself, no
  constraint triple survived, and contact enumeration threw for a real
  touching pair. A second pass leaves `t · n` at or below `2e-25` for normals
  from `1e-6` off an axis to exactly axis-aligned.
- **`hyperboxSat4` evaluates nearly parallel axes before keeping one per
  direction.** Candidates within `duplicateEpsilon` of an earlier direction
  were dropped before evaluation, although their overlaps can differ far above
  the tie band; SAT could report a depth above the true minimum, overshoot
  into separation when aligning, and make the enumerator throw or return a
  patch of the wrong dimension — or discard the only separating axis. Every
  nondegenerate candidate is now evaluated (degenerate axes are still
  skipped), and each direction group keeps its most decisive member: a later
  member replaces the one held only when it is more decisive beyond a
  numerical tie band, so on a tie the earlier member — normally the facet that
  founded the direction — is kept. The groups are then compared under the
  same order and band. The diagnostic counts keep their meaning: groups are
  still anchored to the candidate that founded them.
- **SAT ties no longer drift with world position.** Each axis is evaluated
  from the projected centre offset and summed radii, and members of a group
  tie relative to the pair's own size. Previously, rounding of about
  `eps · |x|` let a cross-family copy displace the founding facet for exactly
  parallel pairs from offsets of about 100, and the contact patch lost its
  reference box.
- **Nearly parallel clip halfspaces are judged at the patch, not the world
  origin.** The clipper behind `hyperboxContactPatch4`,
  `polytopeContactPatch4` and so `HyperboxContactPipeline4` evaluated such a
  halfspace once at the foot of the world origin, an error of tilt × distance.
  A box resting on a floor at `x = -40` with a `5e-11` tilt threw "contact
  plane lies outside a supplied halfspace", while the same box at `+40` did
  not. Every input that returned before returns bit-identical output; the
  specific message is now raised only where it is a certificate.

#### Bounds that remain

These close the reproduced failures; they do not establish that contact
enumeration is robust in general. Stored centres still resolve only an ulp of
`|x|`, so far-coordinate precision remains limited, and resting behaviour,
generic halfspace and rollback limits are unchanged.

### `@holotope/three@0.0.23` — compatibility

- **The `three` peer range is `>=0.184.0 <0.187.0`**, widened from the
  `>=0.184.0 <0.186.0` that `0.0.22` declares. No adapter source changed.
- The range is sampled, not exhausted: CI drives one representative per
  claimed minor — `0.184.0`, `0.185.1` and `0.186.0` — from freshly packed
  artifacts through runtime and strict TypeScript checks, and fails if a
  claimed minor has none. Each row also rendered once in a real browser when it
  was admitted, on one configuration. Other patch releases are claimed on their
  minor's representative. The README tabulates exactly what ran.
- The development and packed-consumer reference moves to `three@0.186.0`.
- The README now distinguishes the range a source checkout declares from the
  range each published version declares; `npm view
  @holotope/three@<version> peerDependencies` shows the latter.

### `@holotope/core@0.0.23` — documented

Declaration documentation only; no runtime change and no changed point set.

- **`FlatNOptions` and `ExactHalfspace` state the numerator contract.**
  Projections, offsets and the coordinate a `ConvexWindow` classifies are
  undivided exact numerators; the denominators apply only when rendering
  Float64 coordinates. A window authored for true coordinates must have every
  bound multiplied by `perpendicularDenominator`, as the built-in
  `ammannBeenker`, `penrose`, `akn` and `elserSloane` windows already are.
  Regression tests in the repository pin the boundary behaviour.

### Showcase, documentation and release tooling

Not npm package surface.

- **One More Direction** and **The Hidden Direction** — guided section and
  hidden-direction contact experiences, with the classic instruments kept
  beside them, and new learning guides.
- The Pages build compiles the packages before the API reference, and checks
  by name that every cross-package reference page exists.
- The no-build CDN example pins the Three.js that the published adapter
  resolves against on jsDelivr, so the page loads one copy.
- The CDN example now follows the registry rather than the source version:
  it is deployed from `main` before a tag publishes anything, so it stays on
  the latest published release until a separate post-publication change moves
  it. The release preflight requires its pins to be the registry's `latest`.

### Unchanged in this release

### `@holotope/experiment@0.0.23`, `@holotope/experiment-physics@0.0.23`

Version-synchronized only. No substantive package change; their dependencies
on sibling packages move to `0.0.23`.

## v0.0.22

All five packages are synchronized at `0.0.22`. The substantive published
additions are in `@holotope/core` and `@holotope/physics`; `@holotope/three`,
`@holotope/experiment` and `@holotope/experiment-physics` are
version-synchronized with no substantive package change. The Flatland work in
this release is showcase-only and adds no npm package surface. The public
package surface is additive against `0.0.21`: 24 additions, nothing removed,
renamed or retyped.

### `@holotope/physics@0.0.22` — added

- **Mass properties for the two R4 solids you describe with numbers.**
  `massPropertiesOfHyperbox4(halfExtents, options?)` and
  `massPropertiesOfGlome4(radius, options?)` return the existing
  `MassProperties4` in closed form — volume, mass, centre and the source
  covariance `m hᵢ²/3` for a box, `m r²/6` for a ball — where previously the
  only route was to build a cell complex and integrate it, or to invent a
  diagonal by hand. An invented isotropic diagonal deletes free precession
  outright, because a body with no anisotropy left has nothing for the torque
  to act on.
- **The result is the canonical principal representation**, identical to what
  `massPropertiesFromConvexBoundary4` returns for the same solid: both paths
  share one finalization, so an analytic shape and the same shape integrated
  from its boundary cannot disagree about the frame, the moment order, or how
  a degenerate eigenspace is oriented.
- **The frame is the part to know about.** `principalSecondMoments` is ordered
  ascending and a box's second moment grows with its extent, so the principal
  frame is the authored axes **permuted so the half-extents ascend**.
  `RigidBody4.fromMassProperties` adopts `principalRotor` as the body's
  rotation, so a plainly attached `HyperboxCollider4` sharing that body must be
  given its half-extents **sorted ascending**, or the collision shape and the
  mass distribution describe two differently oriented boxes. Extents that
  already ascend need no sort, and a glome has no preferred axes at all.
- **Uniform solids only.** These describe homogeneous material. A collider is
  often a proxy for something whose mass is distributed otherwise — a hull
  around a dense core, a shell, an avatar whose handling is authored rather
  than physical — and for those the authored inertia is the right answer and
  these are not.
- No body/collider/source registry, ownership contract or lifecycle
  abstraction is introduced. The functions take numbers and return a record.

- **Exact 3D sections of moving 4D sources.** `sectionOfGlome4`,
  `sectionOfHyperbox4`, `sectionOfComplex4` and the dispatching
  `sectionOfSource4` take an authored source, a body pose and an affine
  hyperplane in R4 — any `⟨normal, x⟩ = offset`, not only `w = const` — and
  return the section expressed in that hyperplane's own R3 chart.
- **The caller never reconciles frames.** A body built from an authored box is
  posed in the box's *principal* frame, not the axes its half-extents were
  written in. The composition applies `pose ∘ (source → centred principal)` as
  one transform, once, into a private buffer, so no caller sorts extents,
  rebases vertices or composes a principal rotor to obtain the right section.
- **Results are a union**, because a plane and a solid can miss each other:
  `'empty'`, `'tangent'` (contact with no volume), `'ball'` (a glome's exact
  3-ball) and `'polyhedral'`. Every arm — empty included — carries
  `provenance` retaining the authored source **by reference**, the pose and the
  hyperplane. Boxes and complexes reach the released section machinery, so
  `parentCells` and `lineage` keep naming authored cells and vertices.
- **The source is never advanced.** Authored positions stay authoritative, so
  the same source backs any number of sections at any number of poses, and
  returning a body to an earlier pose reproduces its earlier section.

#### Bounds worth reading before you rely on them

- **`Section4Options.pose` is a body-frame pose**, not a world placement of the
  authored source. It maps the source's *centred principal* frame into the
  world, so the identity places a box in its principal axes — half-extents
  ascending — and moves an off-centre complex onto the origin, exactly as an
  unpositioned body would.
- **A supplied `massProperties` must be the frame the body was posed from.**
  Omit it and the frame is recomputed; for a box that recomputation is always
  the canonical signed permutation, which is what `fromMassProperties` used.
- **An analytic hyperbox accepts only frames a plainly attached collider can
  follow**: the signed permutations that sort those half-extents, with a zero
  centre of mass and ascending moments each associated with the extent its own
  column points at. A rotation inside a degenerate inertia eigenspace is a
  valid *inertia* basis and is refused here — 90° turns of a tied pair qualify,
  45° turns do not. `HyperboxCollider4` does accept a `localTransform`, but
  nothing tells this path about one, so a source needing an arbitrary frame
  belongs in a `ComplexSectionSource4`, whose authored coordinates carry the
  geometry a mass-property record cannot.
- **A polyhedral section is the exact region, with a triangulated vertex set.**
  It is produced through the tetrahedralized 3-boundary, so its vertices
  include crossings of internal edges and are not the minimal set a convex-hull
  formulation would give. The occupied region is exact either way.
- **`epsilon` is an absolute world length, and means different things on the
  two arms.** On a box or a complex it is a distance from the hyperplane; on a
  glome it is applied to the grazing depth `|d| − r`, so a ball reads as
  tangent while its section radius is still `√(2rε − ε²)` — about `5.1e-5` at
  `r = 1.3` and the default `ε = 1e-9`, not `1e-9`. A source authored at a very
  large or very small scale should set it.

### `@holotope/core@0.0.22` — added

- **`groupRepresentationCandidatesN(hits)` — how many sources one observation
  names.** A `RepresentationHitN` answers "what did I pick?"; a manipulation
  asks "which source may I act on?", and those come apart. Hand it every hit
  produced for one observation — one per renderer intersection, each adapted by
  the released adapter for the product it came from — and it reports zero, one
  or several sources, discriminated so a unique target is reachable without
  indexing into a list.
- **Target multiplicity is not point ambiguity.** `RepresentationHitN.ambiguity`
  describes whether a hit names more than one source *point* under the display
  map, and is a property of the map: a projection reads `projection-overlap`
  even where nothing overlaps, and an injective section chart reads `none` even
  where two source cells coincide. That last case is truthful and still costs
  something — the point really is unique while two cells remain candidates.
- **Candidates group by live object identity**: for a cell, its complex object,
  its group object and its ordinal within that group. Deliberately not
  `SourceCellIdN`, which is structural identity for regeneration boundaries and
  is byte-identical for two separately authored complexes.
- **It fails closed.** Every hit must resolve to an identity or the call
  throws, so no result can be narrowed to `unique` while a hit went
  unclassified; `hitCount` always equals the sum of the candidates' own counts,
  and `'none'` means the input was empty. The dispatch is exhaustive over
  `RepresentationSourceN`.
- **Retired topology is detected.** A cell's `SourceCellReferenceN` is
  inspected before it may name a candidate, and a retired one throws with its
  reason — an ordinal still points somewhere after the cell it named has
  changed, so a stale snapshot would otherwise merge with whatever now occupies
  that slot. This is a topology check, **not** a freshness check: a hit's pose
  and ambient point may still be out of date and nothing here notices.
- **Immutability is structural.** The result, its candidates array, each
  candidate record and each candidate's hits array are frozen, so the
  grouping's counts cannot drift; the hits, sources, complexes and fields
  reached through them stay caller-owned and untouched.
- It keeps no clock, version, registry or persistent state, does not map a
  renderer intersection back to the product that drew it, and chooses no
  candidate. Nearest-hit policy and freshness remain the caller's.

### Showcase

Showcase-only. None of this is an npm export.

- **A guided section and projection ladder**, built from authoritative library
  geometry rather than drawn to illustrate it: a cube passes through a plane,
  the flat shape is produced by `sectionSimplexGroupN` on the cube's own
  tetrahedralization, and every outline retains its source lineage.
- **Projection and section are shown as different losses.** A section is
  injective on what it keeps and loses *dimension*; a projection is many-to-one,
  so several source points share one image. The rung above repeats the pair one
  dimension up, with projected overlaps visible as overlaps.
- **The shading jump at offset zero was a sort, not a section.** Transparent
  objects were being ordered by a rule that changed as the plane crossed the
  centre; the section itself never jumped.
- **Scene transitions, claims, framing and controls corrected**: one canonical
  transition rather than several, claims that survive their own controls, a
  shadow framed to the shadow with aspect handled honestly, and a reachable
  neutral position on the controls.
- **The provenance browser paints one observation once.** It adapts every
  renderer intersection rather than the first, presents multiple candidates
  without choosing among them, reports point ambiguity separately from target
  multiplicity, and renders the source record and the readings in a single
  pass.
- **Flatland finds its tetrahedral source by a module-owned group key.** The
  cut asks the complex for that named group and validates it, rather than
  taking the first compatible group it finds.

### Unchanged in this release

### `@holotope/three@0.0.22`, `@holotope/experiment@0.0.22`, `@holotope/experiment-physics@0.0.22`

Version-synchronized only. No substantive package change.

## v0.0.21

All five packages are synchronized at `0.0.21`. The substantive change is a
**behavioural correction** in `@holotope/physics`; the other four packages are
version-synchronized with no substantive behavioural change. The public surface
is additive against `0.0.20`: one interface added, nothing removed, renamed or
retyped.

### `@holotope/physics@0.0.21` — fixed

- **An automatically selected warm-start base is now certified by the
  registered step filters before it is installed.** The released composition
  installed the minimizer base without consulting any filter: an unsigned
  contact law calls a far-side placement feasible with energy exactly zero, so
  `feasible-inertial-prediction` — and the default `inertial-prediction` —
  could begin the solve on the other side of an obstacle, the minimizer
  converged at that base with no line-search segment for the filters to
  certify, and the world applied the full crossing while the paired filter,
  asked independently about the same movement, answered `limited`.
- **The rule is generic composition, not a law-specific patch.** The
  anchor-to-prediction displacement is submitted to every registered filter as
  one segment: `safe` installs the exact prediction — the installed base
  coordinates are bit-identical to the previous behaviour — `limited` installs
  the certified prefix (the filter's published maximum step LENGTH, converted
  through the requested length exactly once), and `indeterminate` installs the
  authored anchor, so an uncertifiable automatic movement does not happen. The
  `feasible-inertial-prediction` chord search then runs within the certified
  movement, and may settle shorter still; a prefix of a certified prefix is
  certified.
- **Filter authors: your filter is now consulted once more per step, at a new
  scale.** The certification calls every registered filter's `evaluate` once
  before the base is installed, with `requestedStepLength` equal to the packed
  Euclidean norm of the anchor-to-prediction displacement — not the Armijo
  line-search parameter (historically the default `1`). The contract was
  always parametric in the caller's scale; a filter that hardcoded a constant
  for a `safe` echo instead of returning `context.requestedStepLength` now
  fails loudly (`a safe evaluation must preserve requestedStepLength`) with
  full state rollback, instead of silently passing at one caller's scale.
- **An inadmissible authored state no longer self-recovers through an
  automatic warm start.** Filters refuse to certify any segment from a start
  inside their open boundary, so a scene whose previous positions violate a
  registered law's domain now refuses every automatic warm start —
  including a retreat away from the obstacle — where the previous behaviour
  jumped to any endpoint-feasible prediction through the same uncertified
  mechanism that tunnelled. Repair such a state explicitly with
  `initialPositions`, the documented uncertified bypass.
- **Point feasibility and segment admissibility stay separate evidence.** The
  new `warmStartCertification` field on the step result carries the per-filter
  records, the outcome, and the requested and certified lengths, alongside the
  existing `feasibleBaseRecovery` point evidence, and the step diagnosis
  surfaces both.
- **Migration — `feasibleBaseRecovery` fractions are in the certified frame.**
  This follows from the correction above and is intentional, not a defect:
  whenever registered filters certify a `feasible-inertial-prediction` movement
  to anything short of `safe`, the chord recovery is rebased onto the certified
  movement, so it runs from the authored anchor to the **certified endpoint**
  rather than to the inertial prediction. Its `fraction` one therefore means
  *the target the recovery was given* — the certified prefix under a `limited`
  outcome, and **the authored anchor itself under `indeterminate`**, where
  `target-feasible` with fraction one means nothing moved at all. A
  `target-feasible` result no longer implies the prediction was installed.
- **Who must migrate, and to what.** Code that reconstructed a coordinate as
  `anchor + fraction × (prediction − anchor)`, or that pinned a particular
  historical numeric fraction, must change. That reconstruction still agrees
  under a `safe` certification, when no filter is registered, and wherever the
  reported fraction is zero — which names the anchor in every frame. For every
  nonzero fraction under any other outcome it is wrong, and it is worst under
  `indeterminate`, where it
  returns the full inertial prediction while the step in fact moved nothing —
  the very coordinate the certification exists to refuse. **Do not guard the
  old formula on `outcome === 'limited'`.** Read the coordinate instead of
  rebuilding it: `feasibleBaseRecovery.evaluation.coordinates` for the accepted
  coordinate (absent on the `anchor-refused` result, which accepted none), or
  `minimization.initial.coordinates` for the base the solve started from
  (`minimization.initialCoordinates` on the `initial-state-refused` terminal,
  which accepted no base evaluation). The repository's own packed-consumer
  fixture is the worked example — its warm-start check now asserts
  `target-feasible` and the certification outcome instead of the numeric
  fraction it previously pinned, because the target itself is now the certified
  endpoint.
- **Unchanged by design:** explicit `initialPositions` remain the
  authoritative, uncertified bypass; `previous-positions` moves nothing and
  certifies nothing; with no filter registered, behaviour is identical — the
  guarantee is scoped to the filters actually registered and driven, never a
  universal continuous-collision claim.

## v0.0.20

All five packages are synchronized at `0.0.20`. The substantive change is
**purely additive** and is in `@holotope/physics`; the other four packages are
version-synchronized with no substantive behavioural change. Nothing released
at `0.0.19` changed behaviour.

### `@holotope/physics@0.0.20` — added

- **Measure-weighted normal contact.**
  `compileXpbdSourceSimplexMeasureBarrierN` compiles one conservative force
  provider and its paired step filter for the energy
  `E(q) = mu0 * sum_j w_j * psi(d_j(q) - dmin)`, where `mu0` is the deforming
  cell's reference k-measure, `w_j` is a fixed equal-weight rule over `k + 1`
  distinct strictly interior nodes, `d_j` is the exact distance from node `j`
  to the opposing source simplex, and `psi` is the released clamped
  logarithmic barrier at order 1.
- **A contact now resists by the size of the touching feature rather than by
  the number of vertices describing it.** The released pair family's summed
  energy is discretization-defined — four cells under one contact carry four
  terms — and this law carries the measure once instead, so splitting a cell
  does not answer twice.
- **That is measure consistency, not invariance under subdivision.** The
  integrand is a nonlinear barrier of a distance field and the rule is a fixed
  finite quadrature, so subdivision moves the sample locations and normally
  changes the estimate. Subdivision is exactly additive only when the sampled
  barrier is constant over the cell. Measured on two legal refinements of one
  source region: a tilted cell split in half changes by about 27%, and an
  uneven split of a curved arrangement by about 44%.
- **The refinement sequence converges to the continuum integral**, measured at
  second order in the cell size against an independent composite
  Gauss--Legendre reference built from the released exact query and barrier,
  with the single-cell estimate about 28% below the continuum value. That is a
  measurement on a named fixture; no truncation bound is proved or claimed.
- **The measure is the rest one, read once from the binding's validated
  snapshot and frozen.** That is what makes the published forces the complete
  gradient of the published energy; a current-measure weight would give the
  energy a second path through the cell's own deformation. It also means only
  the rest cell must be non-degenerate — a cell that degenerates at a
  candidate is evaluated normally, because a node is a fixed affine
  combination of its vertices either way.
- **The quadrature is fixed and not authorable.** It is a reference measure,
  not a quadrature with a truncation bound: the energy is the weighted node
  sum, so a refined rule would be a different law rather than a closer
  approximation of this one.
- **`maximumDirectionError` is required, with no default**, following the
  released point--simplex barrier: the exact query publishes a direction
  enclosure and no universal radius is right for every scene.
- **The law's non-authorable state is exposed as no public property, option or
  API.** The compiled terms are frozen objects carrying exactly the members the
  released provider and filter interfaces require; everything else lives in
  closure. There is no rule option to pass and no rule, reference measure,
  obstacle snapshot or conservative scale property to overwrite.
- **That is a statement about the public surface, not about observability.**
  Same-realm JavaScript metaprogramming — numeric accessors installed on
  `Array.prototype` before compilation, or a replaced inherited operation —
  can observe otherwise-private arrays, including the static-obstacle snapshot,
  the fixed rule and a private particle partition. Those arrays are frozen, so
  once the intrinsic is restored they cannot be modified to change a later
  evaluation. Ephemeral per-call geometry can be observed too, and retaining or
  mutating it cannot affect later evaluations either. The guarantee is about
  consequence, not concealment.
- **The provider's published `particles` are excluded from that guarantee, by
  design.** They are the caller's own live inputs, deliberately public, and
  moving them changes later evaluations — that is what a contact term reading
  live state is for.
- **The paired step filter reads geometry only at the segment start.** The law
  measures unsigned distance and has no notion of side, so a segment can begin
  above the obstacle and end below it with both ends admissible; an endpoint
  check would certify the tunnel. The two-sided Lipschitz bound is a lower
  envelope over the whole segment, taken from one placement, and certifies
  against the worst node.
- **Eleven typed refusal reasons**, each raised as the released
  `XpbdPotentialDomainErrorN` carrying the term's `id` as its `lawId`,
  including one-to-one forwarding of every exact point--simplex publication
  failure. Authored configuration — a rest-degenerate cell, a rank-deficient
  static obstacle, an obstacle binding contributing a particle that is not
  kinematic — stays a permanent `Error` and never enters that channel.

## v0.0.19

All five packages are synchronized at `0.0.19`. The substantive change — a
**breaking pre-1.0 contract change** — is in `@holotope/physics`; the other
four packages are version-synchronized with no substantive behavioural
change.

### `@holotope/physics@0.0.19` — breaking

- **Replaced the all-orders clamped-log barrier evaluator with a graded
  evaluator at a required derivative order.** `evaluateClampedLogBarrier`,
  which always computed the energy and both derivatives, is replaced by
  `evaluateClampedLogBarrierAtOrderN(inputs, order)`. This is a breaking
  pre-1.0 change: every caller must now say what it needs.
- **Orders 0, 1 and 2 publish only their requested prefix.** Order 0 returns
  the energy; order 1 adds the first derivative; order 2 adds the second.
  There is no way to receive a derivative that was not requested, and no
  cost is paid for one. Order 0 performs 2 core operations, order 1 performs
  4, order 2 performs 7, and the inactive clamp performs none.
- **Availability is per component, and non-monotone.** Each requested
  component is graded on its own account as
  `{ available: true, value }` or
  `{ available: false, reason: 'outside-float64' }` — with no `value` key at
  all when unavailable, so reading a number off it is a type error rather
  than a `NaN`. An energy may round to zero while its curvature is healthy,
  and a curvature may leave Float64 while the energy is representable;
  neither direction implies the other, and no component is withheld because
  another was unavailable.
- **A correctly rounded zero is an answer, not a refusal.** When the barrier
  is active and a component's exact value rounds to Float64 zero, it is
  published as `{ available: true, value: 0 }`. The `active` flag is what
  separates that underflow statement from the clamp's exact zero at and
  above the activation coordinate.
- **Runtime order validation, with no default and no fail-open path.** The
  signature rejects a wrong order at the type level, but types erase: any
  `order` that is not strictly `0`, `1` or `2` on arrival — including an
  omitted argument, a boxed `new Number(1)`, `true` or `"1"` — throws
  `ClampedLogBarrierInputErrorN`. There is no coercion, truthiness check,
  clamp or fallback, and in particular no silent promotion to order 2.
- **One captured scalar triple governs validation, computation and
  evidence.** Each of `coordinate`, `activation` and `stiffness` is read from
  the caller's object exactly once, into a frozen compiler-owned snapshot;
  that snapshot is then the only input validated, computed from and
  published as `result.inputs`. An accessor- or Proxy-backed input can no
  longer make the three answers disagree, and the caller's own object is
  never frozen. A getter that throws escapes unchanged, before any
  validation, arithmetic or result object exists.
- **All released callers were migrated to their own required order.** The
  hyperplane, source-simplex, source-simplex-pair, convex-hull family,
  simplex-measure material and pair-friction providers each request exactly
  the order they consume.
- **Difficult underflow, overflow and subnormal regimes are handled without
  the old all-or-nothing refusal.** The core sums exponent-tracked terms at
  a common scale with a single final rounding per output, so regimes where
  the previous evaluator threw outright now return, with each component
  graded independently.
- **Assembled directional-product representability remains caller-owned.**
  A scalar component may be finite and nonzero while its product with a
  caller's direction underflows or overflows; the scalar result cannot
  observe that composition, and the caller owns the diagnostic.
- **The evaluator is materially slower per scalar call** than the one it
  replaces, on inputs where both return. This was an accepted trade for
  graded availability, correct subnormal rounding and no-throw semantics on
  the open domain. The documentation reports per-call absolutes measured on
  one local environment, with the CPU and runtime named, and deliberately
  **claims no portable multiplier**: the ratio depends strongly on the
  requested order, varies run to run on a single machine, and has not been
  measured across hardware or runtimes.

### Unchanged in this release

- The exact point–simplex boundary and the source-simplex work introduced in
  `v0.0.18` are intact and unmodified.
- P66 surface-integral contact is **not** part of this release.

### `@holotope/core@0.0.19`, `@holotope/experiment@0.0.19`, `@holotope/three@0.0.19`, `@holotope/experiment-physics@0.0.19`

- Version-synchronized with `@holotope/physics`. No substantive behavioural
  change.

## v0.0.18

All five packages are synchronized at `0.0.18`; the substantive additions and
breaking pre-1.0 contract changes are in `@holotope/physics`.

### `@holotope/physics@0.0.18`

- Added `evaluateExactPointSimplexResult` for a point against a segment,
  triangle or tetrahedron. It treats each supplied Float64 as its exact dyadic
  value, decides affine rank, the closest active face and exact zero without a
  fitted tolerance, and publishes one coherent, frozen Float64 witness with
  source-ordered weights and outward-rounded error bounds.
- Replaced the point source-simplex barrier's tolerance-driven projection
  authority with explicit
  `projected`, `zero`, `rank-deficient` and `uncertified` outcomes. Publication
  failures distinguish weight underflow, value overflow, value underflow and
  accuracy-bound overflow rather than silently choosing a witness or leaking
  an untyped arithmetic error.
- Migrated the point source-simplex barrier and its compiled family to that
  exact boundary for simplex dimensions 1–3. Publication uncertainty and a
  caller-authored direction-error policy now leave through named
  `XpbdPotentialDomainErrorN` reasons; equality with the policy is admitted,
  and construction requires a finite `maximumDirectionError` in `(0, 2)` on
  the exact arm.
- Re-derived the paired step filter from the segment's certified start state.
  It now performs one exact query rather than querying an uncertifiable
  endpoint, forwards an unpublishable start without fabricated `NaN` evidence,
  and attaches a certification only when a positive prefix was actually
  proved.
- Added public regression ownership for the historical negative-barycentric,
  ill-conditioned active-face and extreme-scale publication failures, plus
  barrier, Armijo, world-step, family and packed-consumer composition.

The direction enclosure is a bound on the unit direction, not on the final
force, so `maximumDirectionError` is intentionally caller policy rather than a
library default. Point–simplex barriers of dimensions 4–17 retain the legacy
Float64 projector and no exact evidence claim; at `k = 17`, one `evaluateAt()`
was measured at roughly 7.8–12.2 seconds and is suitable only for offline
study. The broader moving simplex-pair query remains experimental: its current
comparison bands are not similarity-invariant at extreme scales, and this
release does not claim mesh–mesh contact or self-contact.

## v0.0.17

All five packages are synchronized at `0.0.17`; the behavioural change is in
`@holotope/physics`. No public symbol was added, removed, renamed or retyped.

### `@holotope/physics@0.0.17`

- Reworked `evaluateSimplexSquaredMeasureN` to evaluate the embedded-simplex
  Gram determinant through the Cauchy–Binet sum of squared minors, with value
  gradients derived from the same minors. This improves the conditioning
  signature from the Gram route's approximately `epsilon * kappa^2` to
  approximately `epsilon * kappa`; the remaining loss is in forming the edge
  differences, upstream of the determinant calculation.
- Made every minor's rank decision exact for the supplied Float64 coordinates:
  power-of-two-scaled integer entries are evaluated with fraction-free `BigInt`
  elimination. Exactly rank-deficient cells return exactly zero measure and
  gradients without a fitted tolerance, while positive cells as small as the
  pinned `2^-46` triangle are no longer mistaken for rank loss.
- Took the minor magnitude from the exact determinant as well as its zero/nonzero
  decision. This restores vertex-order symmetry and removes data-dependent
  pivoting noise that changed one unsigned measure by `2.345x` under a harmless
  permutation.
- Added public regression coverage for exact rank loss, a nearby positive cell,
  embedding, reflection, reordering, power-of-two scaling, gradient covariance,
  and all three downstream degeneracy guards.

The exact predicate is unconditional, not a rare fallback. Its cost depends on
integer width: the independently reviewed worst case was `8.00x` the v0.0.16
evaluator at R7/k4 with at least 1,260 `BigInt` allocations. No value-only fast
path is claimed, and no conditioning threshold or public surface-measure
quadrature API is introduced in this release.

## v0.0.16

All five packages published at `0.0.16`; the substantive additions are in
`@holotope/three` and `@holotope/physics`.

### `@holotope/three@0.0.16`

- Widened the tested Three.js peer range to `>=0.184.0 <0.186.0`, while keeping
  development, showcase, declarations and CDN reproduction pinned exactly to
  `0.185.1`.
- Added a packed-artifact compatibility gate that strict-typechecks and
  runtime-drives both ends of that declared range, including WebGL and WebGPU
  entry points.

### `@holotope/physics@0.0.16`

- Added source-retained lagged pair friction: explicit lag preparation,
  consumption and rollback; a conservative objective for one frozen lag; typed
  reuse and configuration refusals; and a family over the v0.0.15 deformable
  feature-contact terms.
- Added a convergence-policy union separating the legacy packed-gradient norm
  from a maximum per-particle acceleration residual. Neither criterion is
  presented as universally superior; their scaling and refinement behaviour are
  deliberately different.
- Added length- and velocity-authored friction regularization, freezing the
  resolved length into each lag so a step cannot change its own objective.
- Fixed source-simplex-pair witness weights drifting by Float64 roundoff into an
  untyped coordinate-constructor exception.

Lagged friction in this release demonstrates sliding deceleration, not static
friction or sticking. Its effective coefficient follows contact-term
multiplicity and therefore mesh topology. It does not provide self-contact,
moving-obstacle friction or mesh-independent tuning.

## v0.0.15

All five packages published at `0.0.15`; the substantive additions are in
`@holotope/physics`.

### `@holotope/physics@0.0.15`

- Added `evaluateSourceSimplexPairDistanceN`: the exact closest-point distance
  between two source-retained simplex features in any dimension, returning a
  typed union rather than a number — `separated-unique` with a uniqueness gap,
  `separated-multiple` carrying **every** tied witness and no gradient,
  `zero-distance` with no invented normal, and `indeterminate` with its own
  residuals. Witness weights are reported in each source reference's own vertex
  order on both sides.
- Added `XpbdSourceSimplexPairBarrierN`, the clamped-log barrier over that
  certified distance, distributing force through the witness weights; tied
  witnesses, certified zero distance, uncertified comparisons and the open
  minimum each refuse by type instead of fabricating a force.
- Added `XpbdSourceSimplexPairBarrierStepFilterN`, a two-sided Lipschitz step
  filter that certifies a **conservative prefix** of a proposed segment. It is
  not a collision time, and the point-to-convex-set filter's convexity shortcut
  is deliberately not reused — pair distance under independently moving
  vertices is not convex in the step parameter.
- Added `compileXpbdSourceSimplexPairBarrierFamilyN`: one barrier and one paired
  filter per source cell of a deforming simplicial group against **one static**
  opposing feature. No self-contact, no mesh–mesh CCD, no moving-obstacle
  family, no friction.

### `@holotope/core@0.0.15`

- `createSourceSimplexReferenceN`'s vertex floor widened from two to one, so a
  0-simplex is a legitimate feature and vertex–face pairs are expressible.

Contact energy is a **sum over source cells**: when the closest approach falls on
a sub-feature shared by several cells, each of those cells contributes a term
naming the same witness at the same distance, so effective contact stiffness
follows local mesh topology. A stiffness tuned on one mesh does not transfer to
a refinement of it.

## v0.0.14

### `@holotope/core@0.0.14`

- Added the display-map taxonomy: `DisplayMap3D` as the contract a render
  product actually consumes, with `Projection` a type-identical specialization
  of it, plus `InvertibleDisplayMap3D` and the `isInvertibleDisplayMap3D`
  capability probe. Non-breaking by construction — no member was added,
  removed, renamed or retyped on `Projection` or its subtypes.
- Added `PlaneEmbedding3D`, the exact `[x, y] → [x, y, 0]` coordinate-plane
  embedding: injective, with a unique inverse on its `z = 0` image and a typed
  `off-image` status carrying the distance rather than a fabricated nearest
  point. It implements neither the fibre nor the homogeneous surface, because an
  embedding has no fibre to disclose.
- Added the `'plane-embedding'` lineage recipe kind behind a total
  `displayMapRecipe3` factory, leaving `projectionMapRecipeN`'s public union
  unchanged.
- Added sections of simplicial complexes by any RN hyperplane
  (`HyperplaneSliceN`, `sectionSimplexGroupN`) with ancestry that composes
  through chained cuts, so a twice-cut vertex still names original source
  vertices. Emitted section cells are oriented as the boundary of each parent's
  below-plane region, so reversing the hyperplane normal reverses the facing and
  oriented integrals accumulate instead of cancelling. The section diagnostics
  are a true partition:
  `sourceCells = sectioned + suppressedOnPlane + below + collapsed`.
- Added `maxCellDimension` to `createSimplex` and `createCrossPolytope`, so any
  simplicial face family can be authored up to the simplex's top cell. Defaults
  are byte-identical to before. A cross-polytope has no simplicial top cell and
  requesting one refuses by name; combinatorial explosions refuse
  arithmetically, with the offending numbers, before any allocation.

Authored cell groups are combinatorial and **unoriented** — render double-sided;
oriented boundaries come from `sectionSimplexGroupN`, which derives orientation
from geometry.

### `@holotope/three@0.0.14`

- Added `SectionChart3D` and `representationHitFromSectionChart`, rendering RN
  sections in their own chart with source evidence, plus two dimension-generic
  lineage recipes. Picks name the parent source cell exactly and carry each
  corner's affine ancestry; the recovered ambient point is reported
  `'approximate'`, never upgraded.
- Fixed `SectionChart3D`'s bounding volumes, which three.js computed over the
  whole padded position attribute rather than the live draw range: a section at
  x 40…41 reported a box containing the chart origin and a sphere far larger
  than the geometry. Both volumes are now maintained over exactly the live
  range, and an empty section reports explicitly empty volumes.

## v0.0.13

### `@holotope/physics@0.0.13`

- Graduated the source-retained convex-hull barrier family: one certified
  closest-point query per bound particle, source-retained witnesses, typed
  domain refusals, four-axis staleness detection, and a paired Lipschitz step
  filter whose result is a certificate rather than an impact time.
- Fixed GJK termination under equal and nearly tied supports.

The family's certificate is **per particle**, not surface disjointness: every
vertex can be legally outside a support while the material surface between them
passes through it.

### Showcase

- The source-linked sheet page was **withheld** from the built site: a certified
  audit showed the sheet surface passing through its support once it draped past
  that support's finite edge, with every vertex still legally outside. It stays
  out until surface-level contact exists to constrain it.

## v0.0.12

### `@holotope/physics@0.0.12`

- Added a world-scoped incremental-potential step
  (`stepXpbdIncrementalPotentialWorldN`) that compiles, minimizes and applies
  within one transaction, refusing stale particle state without mutating it.
- Added source-indexed simplex candidates and a **static** source-simplex AABB
  hierarchy for candidate selection — opt-in, and static-only: it refuses rather
  than silently rebuilding when its source moves.

Two solver paths now exist, and the documentation states which one owns the
world; the zero-interval rule is stated for both `XpbdWorldN` paths.

## v0.0.11

### `@holotope/core@0.0.11`

- Added rotation queries and directional bounds
  (`cellComplexBoundsAlongDirectionN` and the rotation-plane queries).
- Enforced vector and rigid-body runtime invariants that had been documented but
  unchecked.

### `@holotope/three@0.0.11`

- Validated edge styling inputs and documented slice frames.

## v0.0.10

### `@holotope/core@0.0.10`

- Added exact N-dimensional hyperrectangles, and admitted them as experiment
  sources.

### Showcase and documentation

- The flagship scenario is now declared as a typed experiment document and
  compiled from it, with picks traceable back to the compiled registry.
- Added the canonical source-retained dimension-bridge guide, and documented the
  chart resolver and the model/pane discovery seams.
- Corrected two overclaims in the hyperrectangle evidence, and exercised
  hyperrectangles from packed artifacts.

### Build

- Added a release preflight that checks CI for the exact commit being released.
- Pinned `@types/three` to the `three` revision it describes.

## v0.0.9

### `@holotope/core@0.0.9`

- Restated a representation hit as a claim a caller can act on, rather than a
  bare coordinate.
- Named the boundary facet a cuboid cell lies on.
- Fixed the lattice barrel, which did not export `phiRing`.

### Documentation and build

- Every fenced example on every learning page is now compiled on each run, and
  the cookbook's independent recipes are genuinely independent.
- The theory and physics pages were given the subjects their examples assume.
- Added a conformance build proving the packaged artifacts work outside this
  workspace, from freshly packed tarballs.
- `@holotope/experiment-physics` names its own directory in package metadata.

## v0.0.8

### `@holotope/physics@0.0.8`

**Breaking.** `XpbdIncrementalPotentialDirectionPolicyN.evaluate()` now returns
a discriminated outcome — a packed direction, a proposal carrying evidence, or
an explicit refusal — instead of `ArrayLike<number>` alone. Implementations
returning a bare packed direction are unaffected. Callers invoking `evaluate()`
directly and using the result as an array must narrow first.

- Added pure candidate-state evaluation for conservative RN force providers,
  including non-mutating simplex-family `evaluateAt()` and identity-based
  assembly of trial potential energy and mathematical gradients.
- Added a non-mutating RN inertial predictor plus a scaled Backward-Euler
  incremental objective that composes particle mass, prescribed coordinates,
  and candidate conservative providers without claiming a nonlinear solver.
- Added deterministic dynamic-particle coordinate packing and an auditable
  Armijo backtracking reference that recovers only typed constitutive-domain
  refusals and never applies accepted candidates to live state.
- Added a bounded, deterministic steepest-descent reference over packed
  incremental objectives, with complete accepted-iterate evidence and typed
  convergence, budget, line-search, and Float64-stall terminal states.
- Bound every minimization result to its exact compiled one-step problem and
  added atomic converged-result application with defensive live-state
  snapshots, fresh evidence verification, explicit velocity/force policy,
  typed expected refusals, and rollback around final provider failures.
- Added a transactional one-step wrapper that compiles, minimizes, and applies
  within a single boundary, refusing stale particle state without mutation.
- Added the compactly supported C2-clamped log barrier and an RN
  particle–hyperplane barrier potential over an open admissible domain, where
  contact is a typed range refusal rather than a large number.
- Added collision-free incremental-potential step filters that certify a
  requested particle-space segment, limit it to a strict prefix, or refuse —
  an indeterminate result being a refusal, never a missed collision.
- Added source-indexed particle–hyperplane barrier families that compile one
  barrier and one admissible-step filter per source vertex, so the two cannot
  drift apart, with per-vertex scalar policies.
- Added a matrix-free incremental-potential curvature reference: a centered
  gradient difference costing two evaluations regardless of coordinate count,
  usable as a differential oracle for the analytic path.
- Added exact analytic Hessian-vector composition over compiled providers,
  preflighting the complete authored provider list and naming every
  incapable provider before requesting any partial product.
- Added exact analytic curvature for the St. Venant–Kirchhoff, compressible
  Neo-Hookean, and C2-clamped lower-measure-barrier simplex laws. Products are
  translation invariant exactly, and the measure barrier contributes exactly
  zero outside its compact activation support.
- Added incremental-potential direction policies, including a mass-diagonal
  preconditioner. It turns the search direction only when free particles differ
  in mass; under uniform mass it rescales, and the line search owns step length.
- Added a bounded matrix-free Newton-direction reference: preconditioned
  conjugate gradients over the analytic objective product, refusing incomplete
  provider mixtures and non-positive curvature rather than returning a falsely
  certified direction.
- Added the Newton direction as a composable direction policy. A rejected
  curvature ray stays rejected and the minimization terminates as
  `direction-refused` with the rejected ray, product, quadratic form, and
  threshold retained. Continuing first-order past a refusal is authored, never
  inferred. Steepest descent remains the default everywhere.
- Fixed `EstimateEpaResult4` collapsing an absent error bound into zero, which
  reported an unbounded result as exact.
- Exported the value-policy type and other types that public signatures already
  named.

### `@holotope/core@0.0.8`

- Added exact window-pruned model-set enumeration. Choosing the strategy
  changes the work and never the answer: pruning rejects only coefficient
  prefixes whose every completion already lies outside a window halfspace, and
  equality is never pruned, so both strategies return identical points, order,
  and boundary classification.
- Re-orthogonalized `CameraN.lookAt()` after near-axis cancellation and made
  its strict frame proof deterministic across local and release runners.
- Exported types that public signatures already named.

### `@holotope/three@0.0.8`

- `SlicedComplex3D.update()` now rejects a transform whose dimension does not
  match its source complex, instead of producing a silently wrong section.
- Exported types that public signatures already named.

### `@holotope/experiment@0.0.8`

- Added the first inert `holotope.experiment/0` document contract for authored
  sources, models, representations, parameters, actions, observations,
  presentation panes, and backend requirements.
- Added bounded raw JSON intake that retains duplicate-key evidence and rejects
  prototype-sensitive keys, plus non-mutating structural and semantic
  validation with typed JSON-Pointer failures.
- Added canonical JSON preparation with stable dependency order, SHA-256
  document identity, an independent copied value, and deep freezing.
- Added headless compilation through explicit caller-supplied capabilities into
  a registry of live core objects. Documents can never name, request, or load a
  capability, and lineage is derived from the constructed object rather than
  from the descriptor.
- Added a document-level integer clock and an abstract compiled-model contract
  expressible in core types alone, so the registry can drive a model whose
  mathematics it does not depend on. A representation following a model
  compiles to a pose *binding* rather than a copied transform.
- Added the parameter and observation surface. Parameter state is read-through
  — the compiled object is the state — and a monotone revision counter bumps
  once per accepted mutation. Observation records are freshly computed and
  stamped with the revision and step they were computed at; staleness is a
  caller-side comparison, not a flag. Count observations report what a product
  actually emits, never an ideal-shape count.
- Added snapshots, traces, and replay. Numeric state travels as little-endian
  Float64 in base64 rather than JSON numbers, so signed zero and denormals
  survive. Restore is transactional and bound to `documentHash`; it sets the
  clock from the snapshot and bumps the revision. Replay re-executes recorded
  events through the public mutation paths. Only the `exact-cpu` replay level
  is emitted; the weaker levels are declared but not yet produced.

### `@holotope/experiment-physics@0.0.8`

- New package. Compiles `physics.model.rigid4` descriptors into live R4 rigid
  bodies driven by the document clock, and implements the model capability
  seams for field application, observation, and state capture/restore.
- The pose a representation reads is motion relative to where the source
  geometry was authored, not the body's principal frame, so it is exactly
  identity at rest and the source complex is never rebased.
- Kept as its own package so `@holotope/experiment` stays core-only and no
  physics consumer inherits an experiment dependency.

### Showcase

- Added a live code playground that runs each documented example beside its
  result, with alternative examples reachable and the viewport dropped when an
  example computes rather than draws.
- Fixed the section viewer reporting a bare zero for a cut lying outside the
  solid, a slider readout that changed width while dragging, and an embedded
  panel that clipped its last reading.

### Documentation

- Linked types borrowed across package boundaries, which previously rendered as
  plain text; an unresolvable link is now a build failure rather than a silently
  degraded name.
- Added a coverage-leverage report and per-package documented/total figures
  beside the regression gate.

## v0.0.7

### `@holotope/core@0.0.7`

- Added opt-in higher-dimensional cuboid cells to `createHypercube()` while
  retaining byte-stable legacy groups by default, plus dimension-generic Kuhn
  simplexization with parent-cell and permutation provenance.
- Added author-keyed structural source-cell ids with typed resolution across
  compatible complex regeneration and explicit topology-retirement evidence.
- Added independent map/lineage capability queries and an auditable Float64
  forward evaluator for affine sections, slice charts, coordinate projections,
  orthographic projection, and certified perspective branches.

### `@holotope/three@0.0.7`

- Kept the three.js adapter aligned with the synchronized workspace release;
  the representation products introduced in earlier releases remain the
  renderer boundary for the new mechanics and lineage consumers.

### `@holotope/physics@0.0.7`

- Added an atomic dimension-generic Float64 XPBD scalar-constraint kernel with
  physical compliance, total-multiplier force and residual diagnostics, typed
  zero-response evidence, and an exact RN distance consumer.
- Added a renderer-neutral RN point-mass world with semi-implicit prediction,
  XPBD projection, velocity reconstruction, substep force semantics, registered
  ownership, and atomic position/velocity/force rollback.
- Added an explicit `CellComplex` 1-cell-to-XPBD compiler that preserves source
  vertex and edge identity, keeps material policy separate from topology, and
  validates lineage before atomically writing simulated RN positions back.
- Added a dimension-generic unsigned simplex squared-measure evaluator and XPBD
  constraint based on Float64 Gram determinants and cofactor gradients, with
  explicit compliance units, embedded-dimensional parity, and typed zero-
  response behavior for collapsed simplices.
- Added signed full-dimensional simplex measure and XPBD equality coordinates
  with analytic cofactor gradients, reflection/inversion observability, and an
  explicit distinction from no-tunnelling barrier constraints.
- Added a provenance-preserving `CellComplex` simplex-family compiler that
  shares existing RN particles, separates source-derived rest geometry from
  live state, and atomically attaches structurally identified constraints.
- Added a full-dimensional cuboid-to-oriented-simplex compiler that retains
  parent structural identity and Kuhn-permutation provenance while sharing an
  existing RN particle binding and attaching constraints atomically.
- Added dimension-independent simplex metric deformation with rest/current
  Gram metrics, right Cauchy–Green and Green–Lagrange tensors, principal
  stretches, measure ratio, conditioning evidence, and explicit embedded vs
  full-dimensional orientation semantics.
- Added traced simplex material assembly, source-particle lumped masses, and
  dimension-independent StVK and compressible Neo-Hookean constitutive
  reference paths with auditable energy, stress, and force diagnostics.
- Added RN point-contact inequality projection and tangent friction response
  without imposing renderer or R4-only assumptions on the deformable layer.
- Added accepted-state adaptive stepping with continuous full-dimensional
  orientation and embedded-simplex measure guards, so rejected candidates do
  not leak partial state into the simulation.
- Added a smooth C2-clamped logarithmic lower-measure barrier with a shared
  positive-measure constitutive branch, analytic forces, and explicit active-
  set evidence.

### Showcase

- Routed the canonical source-to-simulation markers through the headless
  lineage evaluator and exposed resolvable structural source ids.
- Added the dimensional mechanics workbench, relating the same constitutive
  experiment across an embedded R3 body and a full R4 body with live invariant
  evidence.
- Improved the tesseract page so a selected projected cut and its exact affine
  cross-section expose their source-cell correspondence in both views.

### Documentation

- Added a package-responsibility mental model, task-oriented cookbook, and
  concise AI context covering the source-to-representation-to-simulation
  pipeline and its principal public interfaces.

## v0.0.6

### `@holotope/core@0.0.6`

- Kept the core API aligned with the synchronized workspace release; no public
  core API changed since 0.0.5.

### `@holotope/three@0.0.6`

- Kept the three.js adapter aligned with the synchronized workspace release;
  no public adapter API changed since 0.0.5.

### `@holotope/physics@0.0.6`

- Added branch-aware relative SO(4) coordinates, analytic exponential and
  logarithm Jacobians, and the exact angular-velocity operator norm.
- Added a shared one-to-six-row equality-block solver with explicit rank
  policy, basis-invariant bias, transported warm starts, and full diagnostics.
- Added distinct direction-preservation and planar-rotation policies classified
  by their SO(3) and SO(2) stabilizers rather than an ambiguous “4D hinge.”
- Added an oriented planar-rotation phase with explicit branch tokens,
  multi-turn unwrapping, half-turn ambiguity, and angular-rate diagnostics.
- Extended the small-block solver with an exact one-bounded active set,
  Schur-complement elimination, equality-preserving warm transport, and
  projected KKT diagnostics.
- Added torque-limited planar SO(2) motors and two-sided continuous-angle
  guardians that remain coupled to all five frame constraints.
- Added a six-row fixed-relative-frame orientation joint with invariant
  frame-local SO(4) error, exact analytic rate rows, explicit branch history,
  and typed cut-locus refusal.
- Added explicit world-left R4 screw trajectories, auditable support-shape
  radius inference, and conservative rigid compact/compact and compact/plane
  casts using the exact SO(4) angular operator norm.
- Added frozen Lie-midpoint body pose plans and connected those same plans to
  rotational continuous-event casting and advancement, retaining exact
  no-impact parity with ordinary free flight.
- Added pose-owning `KinematicBody4` segments and coherent pose-pair trajectory
  construction, connecting authored motion to collider synchronization,
  contact velocity, discrete stepping, swept broadphase, and rigid CCD.
- Added `KinematicTrackDriver4`, which samples authored `Rotor4Track` motion on
  the fixed physics clock and extracts coherent linear and angular velocities
  for contact and continuous-collision consumers.

### Showcase

- Added a canonical source-to-simulation bridge: one authoritative R4 body
  feeds perspective, coordinate-subspace, and exact affine-section views.
- Added cross-view source-backed selection, explicit source-edge coordinates,
  retained material-point motion, named section-incidence policy, and compact
  lineage, ambiguity, numerical, and conservation evidence.
- Retained the original tesseract projection/cross-section page as the simpler
  foundation and fallback.

## v0.0.5

### `@holotope/core@0.0.5`

- Added homogeneous orthographic and iterated-perspective maps with explicit
  validity domains, affine inverse fibres, and conditional projected-simplex
  lifts.
- Added renderer-independent representation lineage, lifecycle-aware in-memory
  source-cell references, and exact section-edge construction provenance.
- Added source-edge and source-simplex coordinates plus a deterministic
  Float64 linear-constraint solver with compatibility, rank, null-space,
  conditioning, and residual certificates.
- Added immutable named constraint systems for stable evidence composition,
  replacement, removal, and reproducible snapshots.

### `@holotope/three@0.0.5`

- Connected projected edges, projected surfaces, exact sections, sampled
  fields, and WebGPU field hits to the shared representation-lineage contract.
- Added conditional ambient-point recovery for valid projected segments and
  triangles while preserving global projection-overlap ambiguity separately.
- Extended exact sliced-complex products with source-edge interpolation records
  for every emitted vertex.

### `@holotope/physics@0.0.5`

- Added coupled R4 point joints and a reusable force-bounded scalar rigid-body
  constraint row.
- Added dimension-independent distance-coordinate geometry with R4 equality,
  closed-interval guardian, and force-limited motor policies.
- Added projected KKT residuals, explicit coincidence branches, persistent
  warm starting, and deterministic multi-row diagnostics.

### Showcase

- Extended the projection/cross-section entry point with a live source trace:
  the exact affine slice reports its recovered R4 point, while the projected
  view retains source identity and explicitly reports inverse ambiguity.
- Clarified the public design thesis around accountable composition of existing
  mathematics rather than isolated higher-dimensional effects.

## v0.0.4

### `@holotope/core@0.0.4`

- Added deterministic symmetric eigensystems and graph-Laplacian modes for any
  `CellComplex` 1-skeleton, including canonical handling of repeated
  eigenspaces.
- Added renderer-independent implicit-field ray records and distance-estimator
  audit utilities.
- Extended R4 rotor/bivector operations and slice-source provenance used by
  animation, mechanics, and representation tracing.

### `@holotope/three@0.0.4`

- Added a unified representation-hit contract across projected surfaces,
  exact cross-sections, sampled fields, and WebGPU render products.
- Added reusable field relief and fractal-palette products.
- Reworked quaternion and bicomplex Julia ray marching around a shared implicit
  field realization with settled supersampling and CPU/GPU differential data.

### `@holotope/physics@0.0.1`

- Introduced momentum-primary R4 rigid bodies, exact convex mass properties,
  fixed-step world integration, and renderer-neutral pose binding.
- Added dimension-independent support shapes, GJK distance, conservative swept
  broadphase, linear time-of-impact casts, and analytic infinite-plane casts.
- Added bounded R4 EPA penetration, compiled convex-polytope topology, complete
  polytope and hyperbox contact manifolds, exact smooth/mixed contact families,
  and capability-aware narrowphase dispatch.
- Added persistent normal response with a coupled three-dimensional tangent
  friction ball, mixed collider orchestration, and opt-in continuous event
  stepping with explicit rotational and kinematic fallbacks.

### Showcase

- Clarified which pages demonstrate reusable dimensional primitives, exact
  mathematical consumers, and renderer/compute validation.
- Added source-trace language to the projection/cross-section entry point.
- Added a torque-free R4 rigid-body page comparing embedded R3 motion with
  coupled six-plane R4 motion and exposing conservation signals.
- Upgraded quaternion and bicomplex field pages with adaptive ray realization,
  inspectable sampled products, parameter controls, and artistic palettes.

## v0.0.3

- Added exact lattice/model-set foundations, higher-dimensional field products,
  certified couplings, R4 scene graphs, instanced rendering, and rotation
  animation.

## v0.0.2

- Added guided showcase narratives and responsive per-page explanations.

## v0.0.1

- Initial N-dimensional geometry, projection, slicing, and three.js adapter
  release.
