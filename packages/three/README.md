# @holotope/three

three.js adapter for [`@holotope/core`](https://www.npmjs.com/package/@holotope/core):
turns explicit projections and cross-sections of N-dimensional geometry into
ordinary three.js objects.

Picking remains connected to the source through `RepresentationHitN` and the
`representationHitFrom*` adapters. Projected segments and triangles retain
Float64 homogeneous depth and validity, allowing a perspective-correct exact
lift on the selected source simplex when it is valid and nondegenerate. This
does not erase global projection overlap. Affine slices return exact ambient
points and retain each emitted vertex's source edge and interpolation
parameter; sampled and raymarched fields declare their approximation and
first-hit policies. The common hit and lineage vocabulary is defined in core,
with this package re-exporting the types.

- `ProjectedEdges3D` — the projected 1-skeleton as `LineSegments`
- `ProjectedSurface3D` — the projected 2-faces as a translucent `Mesh`
- `SlicedComplex3D` — the exact 4D cross-section, with per-triangle picking provenance
- `SectionChart3D` — any RN section drawn in its own chart (points, segments, or coherently wound triangles), with parent cells and original-source affine ancestry on every pick
- `SampledSlicedField3D` — deterministic implicit-field sampling plus an inspectable approximate mesh
- `DragRotation4D` — pointer controls for rotating through hidden planes
- `@holotope/three/webgpu` — `ProjectedEdgesGPU` (vertex-shader 4D projection) and
  `SlicedComplexGPU` (WGSL compute-shader slicing), `QuaternionJuliaGPU`
  and `BicomplexJuliaGPU` (packed-point field evaluation), plus
  `RaymarchedQuaternionJulia3D` and `RaymarchedBicomplexJulia3D`
  (adaptive fragment-stage slicing) for `WebGPURenderer`

## Tested three.js compatibility

`@holotope/three@0.0.36` declares **`>=0.184.0 <0.189.0`** for its `three` peer dependency.
On npm, v0.0.24 through v0.0.35 declare `>=0.184.0 <0.188.0` and
`@holotope/three@0.0.23` declares `>=0.184.0 <0.187.0`, so install each with a
`three` inside its own range. `npm view @holotope/three@<version> peerDependencies`
shows any published version's own range.
The source range is *tested*, not inferred from semver, and it is not a promise
about revisions that do not exist yet.

**A range is wider than the sample that supports it.** The range claims a
continuum; the table below lists the exact revisions that were actually run.
Every **minor** in the range has a driven representative, and
`pnpm check:three-compat` fails if one does not — but the revisions in this
table are the only ones exercised. A patch release inside a covered minor is
claimed on its minor's representative and on upstream's patch-release
discipline. That is an inference, not a measurement, and this table should not
be read as a per-patch guarantee.

| revision | driven | runtime (import, adapters, pick, bundle) | real-browser render | strict TypeScript (`skipLibCheck: false`) |
| --- | --- | --- | --- | --- |
| r182 and earlier | — | **not supported** — `three/tsl` lacks node functions the WebGPU entry imports | — | — |
| 0.183.0 | P57 | passes | WebGL2 + WebGPU | **blocked**: `@types/three@0.183.0` references a `RenderPipeline.js` it does not ship |
| 0.183.1 | P57 | passes | WebGL2 + WebGPU | passes |
| 0.183.2 | P57 | passes | WebGL2 + WebGPU | **blocked**: no `@types/three@0.183.2` is published |
| **0.184.0** | **CI, every run** | passes | WebGL2 + WebGPU (P57) | passes |
| **0.185.0** | P57 | passes | WebGL2 + WebGPU | passes |
| **0.185.1** | **CI, every run** | passes | WebGL2 + WebGPU | passes |
| **0.186.0** | **CI, every run** | passes | WebGL2 + WebGPU | passes |
| **0.187.0** | **CI, every run** | passes | WebGL2 + WebGPU (packed; GPU-backed headless Chrome, Apple M4 Pro — see below) | passes |
| **0.188.0** | **CI, every run** | passes | WebGL2 + WebGPU (Apple M4 Pro and SwiftShader) | passes with the setup below |

**Strict TypeScript on r188.** Install `@types/three@0.188.0` alongside
`three@0.188.0`. With TypeScript 5, install `@webgpu/types` as a dev dependency
and append `"@webgpu/types"` to `compilerOptions.types`, preserving existing
entries. TypeScript 6 and 7 include WebGPU in the DOM library. Omit the
extra entry there to avoid conflicting declarations.

CI tests TypeScript 5.9.3 and 6.0.3 across the five current rows and 7.1.2
from r186 on. With 7.1.2 alone, the r184 TSL declarations produced TS2590
and the r185.1 declarations timed out. For those two rows use 5.9.3 or 6.0.3.

The r183 patches are excluded from the supported range for a **declaration
packaging** reason rather than a runtime one, and because a supported range
must be contiguous: `0.183.2` sits between two typed revisions with no
declarations at all. Every r183 row rendered a real WebGL *and* WebGPU frame
with no console output.

The render column records **one-off measurements** at admission. CI checks
the runtime lifecycle, bundle and types. Browser measurements use Chrome
on an Apple GPU with additional software rendering checks as noted below.
`WebGLRenderer` is WebGL2-only across this whole window, so "WebGL2" is what
that column means. The compute-backed WebGPU products (`SlicedComplexGPU` and
the other `*GPU` adapters) have **no WebGL fallback** and cannot have one —
compute shaders have none — so a WebGL2 tick never covers them. No Firefox,
Safari, Windows, discrete-GPU or mobile configuration has been exercised.

### r188 rendering

Headless Chrome 159 on an Apple M4 Pro and SwiftShader produced identical
WebGPU readbacks across r187 and r188 on each backend for three slicer
inputs and 4,096 samples of each Julia field. The two GPU slicers agreed
on all 32 study cuts. Both retain the same Float32 threshold case as
r187, where one tiny triangle survives only on the GPU against the
study's CPU reference. Keep CPU geometry for authoritative picks.

The [Three.js lighting changes](https://github.com/mrdoob/three.js/wiki/Migration-Guide#187--188)
can affect existing scenes. Under ambient light the largest channel change
in the default-material comparison was 11/255 on WebGL2 and 4/255 on
WebGPU. A glossy slice reached 74/255 and 59/255 respectively. The same
scenes with only a directional light matched exactly. Review ambient and
hemisphere fill if you depend on the old appearance.

### r187 rendering

The `0.187.0` row was admitted under the same rule, with details worth
stating. It rendered from freshly packed artifacts in a GPU-backed headless
Chrome shell (`chrome-headless-shell` 153) on an Apple M4 Pro: ANGLE Metal for
WebGL2, and a `metal-3` WebGPU adapter that is not a fallback adapter. The
tarballs were installed into an isolated consumer, and every module the page
loaded was checked byte for byte against them and against `three@0.187.0`.
Both WebGL2 and WebGPU products rendered, including the compute slicer checked
against the CPU slicer and raymarched depth checked against an analytic
occlusion oracle. The same scenes also ran on SwiftShader from the workspace
build, and the built showcase pages loaded without errors on both
configurations. No headed (foreground) window,
human or native input, Firefox, Safari, Windows, discrete GPU or mobile
configuration was exercised for this row.

Two upstream behaviours differ from `0.186.0`.

- **Log plus reversed depth.** Requesting both `logarithmicDepthBuffer` and
  `reversedDepthBuffer` now gives reversed depth only, with a warning. That
  combination drew inverted occlusion in `0.186.0`, built-in materials
  included, and the adapters follow the renderer.
- **Lit pixels.** Lit pixels can differ from `0.186.0` for both node materials
  (`WebGPURenderer`) and classic materials (`WebGLRenderer`), including the
  adapters' default surface materials such as `ProjectedSurface3D`'s. The
  compared scenes were grids of spheres across metalness and roughness 0.05–1,
  and the adapters' lit surfaces, under direct lights, hemisphere light and
  PMREM environment lighting.
  - Under PMREM, both material families changed visibly.
  - Directly lit scenes matched exactly, except the highlights on very smooth
    (roughness 0.05) spheres, which shifted by up to 24/255.
  - Hemisphere-only light changed by at most 1/255.

  Other lighting setups were not compared, and whether these changes are
  improvements is not judged here.

### Development reference

`0.188.0` is the exact reproducibility reference — the version this repository
develops, bundles, and runs packed-consumer conformance on. The no-build CDN
example is pinned differently, on purpose: it imports this adapter as
published, so it uses the `three` that jsDelivr resolves the published version
against, which follows the peer range that version was published with. A peer *window* and a reproducibility *anchor* are different
objects, and widening the first does not move the second; this anchor moved
because the reference was deliberately advanced, not to follow the range.

CI drives the matrix (`0.184.0`, `0.185.1`, `0.186.0`, `0.187.0`, `0.188.0` — one
representative per claimed minor) from freshly packed artifacts on every run —
`pnpm check:three-compat` — and drives **both columns** at each revision: a
live runtime lifecycle *and* a strict TypeScript
compile of a composition of both entry points against that revision's own
published declarations (`strict`, `skipLibCheck: false`,
`exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`). The
strict-TypeScript column is the one this table's exclusions turn on, so it is
checked at the declared **minimum**, not only at the pinned reference. A
revision whose declarations are unpublished fails the guard rather than
skipping it, and a run that reaches the runtime column without the typecheck
fails its own postcondition.

**[Live showcase](https://nikilp.github.io/holotope.js/)** ·
**[Repository & docs](https://github.com/nikilp/holotope.js)**

```ts
import { PerspectiveProjection, TransformN, createHypercube, rotationFromPlanes } from '@holotope/core';
import { ProjectedEdges3D } from '@holotope/three';

const edges = new ProjectedEdges3D(
  createHypercube({ dim: 4, size: 2 }),
  new PerspectiveProjection({ fromDim: 4, viewDistance: 4 })
);
scene.add(edges.object);
// per frame:
edges.update(new TransformN(4, rotationFromPlanes(4, [{ i: 0, j: 3, angle: t }])));

// pointLocal is expressed in edges.object's local representation frame.
const lift = edges.liftSegmentPoint(segmentIndex, pointLocal);
if (lift.kind === 'exact') {
  console.log(lift.point, lift.sourceWeights);
}
```

MIT © Nikolay Petrov
