/**
 * Tested Three.js compatibility guard.
 *
 *   node scripts/check-three-compatibility.mjs [--keep]
 *
 * `@holotope/three` declares a peer range, and a range is a claim. This drives
 * that claim from **freshly packed artifacts** at both ends of it:
 *
 *   - the declared minimum supported revision, and
 *   - the exact reproducibility reference the repository develops against.
 *
 * Both are installed into consumers created outside every workspace, and each
 * must clear TWO independent columns:
 *
 *   - **runtime**: import both entry points, exercise the four CPU adapters
 *     through a real lifecycle, resolve a real `Raycaster` pick, and prove that
 *     exactly one Three copy backs the adapters and the application; and
 *   - **strict TypeScript**: compile a composition of both entry points against
 *     that revision's own published declarations under `strict`,
 *     `skipLibCheck: false`, `exactOptionalPropertyTypes` and
 *     `noUncheckedIndexedAccess`, once with each compiler in `COMPILERS`.
 *
 * The second column is the one the whole r183 exclusion turns on, so it is
 * driven at the declared **minimum**, not only at the pinned reference. An
 * install that merely succeeds proves nothing and is never accepted as
 * evidence, and neither does a row that skipped a column: each row must report
 * both `runtimeDriven` and `typechecked`, and the guard fails if either is
 * missing — a revision whose declarations are unavailable is a failure, not a
 * skip.
 *
 * A RANGE AND A MATRIX ARE DIFFERENT SIZES, and the difference is the point.
 * The range is a claim over a continuum of published revisions; the matrix is a
 * finite sample of it. This guard enforces the strongest sample that is
 * decidable offline - **one driven revision per MINOR the range claims** - and
 * it enforces nothing finer. A green run therefore means "every minor in the
 * declared range has a revision that cleared both columns", NOT "every patch
 * release in the range was exercised". Patch releases inside a covered minor
 * are claimed on the evidence of their minor's representative and on upstream's
 * own patch-release discipline, which is an inference, not a measurement. Say
 * that where the range is published; do not let a table of ticks imply more.
 *
 * The revisions driven here are the *tested* sample. They are not a promise
 * about revisions that do not exist yet: a wider peer range may only follow a
 * wider measured matrix (P57 Track V drove r183.0-r185.1 to set this one).
 *
 * The sample is the range's two ends PLUS `RETAINED_REVISIONS`. Deriving it
 * from the ends alone was enough only while the interior was empty: the moment
 * the reference moves forward past a minor the range still claims, that minor
 * stops being driven and the claim over it goes unmeasured, silently. Retaining
 * it is not belt-and-braces - a minor inside a declared range with no row in
 * this matrix is an unsupported claim, whatever the ends report. The coverage
 * guard below is what makes that sentence enforced rather than merely asserted:
 * a hand-maintained list nobody checks fails open the first time it is edited.
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packPublicPackages } from './pack-public-packages.mjs';

const REPO = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const KEEP = process.argv.includes('--keep');

/** Read from the manifests so the guard cannot drift from the claim. */
const adapter = JSON.parse(
  fs.readFileSync(path.join(REPO, 'packages/three/package.json'), 'utf8')
);
const peerRange = adapter.peerDependencies.three;
const readme = fs.readFileSync(path.join(REPO, 'packages/three/README.md'), 'utf8');
const described = /`@holotope\/three@([\d.]+)` declares \*\*`([^`]+)`\*\*/.exec(readme);
if (described?.[1] !== adapter.version || described[2] !== peerRange) {
  console.error('check-three-compatibility: update the README’s current package version and declared Three.js range');
  process.exit(2);
}
const minimum = />=\s*([\d.]+)/.exec(peerRange)?.[1];
const reference = JSON.parse(
  fs.readFileSync(path.join(REPO, 'examples/showcase/package.json'), 'utf8')
).dependencies.three;

if (minimum === undefined) {
  console.error(`check-three-compatibility: cannot read a minimum from "${peerRange}"`);
  process.exit(2);
}

/**
 * Revisions that stay in the matrix after the reference moves off them.
 *
 * Every entry must lie inside the declared peer range; the guard checks that
 * below rather than trusting the list, so a range narrowed past one of these
 * fails loudly instead of quietly driving a revision it no longer claims.
 */
// 0.186.0, not 0.186.1, represents 0.186.x: no `@types/three@0.186.1` is
// published, and each row requires declarations of the same version.
const RETAINED_REVISIONS = ['0.185.1', '0.186.0', '0.187.0'];

const REVISIONS = [...new Set([minimum, ...RETAINED_REVISIONS, reference])];

/** `MAJOR.MINOR.PATCH` -> parts, or `undefined` for anything else. */
const parse = (revision) => {
  const parts = String(revision).split('.').map(Number);
  if (parts.length !== 3 || parts.some((part) => !Number.isInteger(part) || part < 0)) {
    return undefined;
  }
  const [major, minor, patch] = parts;
  return { major, minor, patch };
};
/** Cheap semver-ish ordering over the parsed parts. */
const order = (revision) => {
  const at = parse(revision);
  if (at === undefined) {
    console.error(
      `check-three-compatibility: cannot read a MAJOR.MINOR.PATCH revision from "${revision}"`
    );
    process.exit(2);
  }
  return at.major * 1e8 + at.minor * 1e4 + at.patch;
};
const upperBound = /<\s*([\d.]+)/.exec(peerRange)?.[1];
for (const retained of RETAINED_REVISIONS) {
  const insideLowerBound = order(retained) >= order(minimum);
  const insideUpperBound = upperBound === undefined || order(retained) < order(upperBound);
  if (!insideLowerBound || !insideUpperBound) {
    console.error(
      `check-three-compatibility: retained revision ${retained} is outside the ` +
      `declared range "${peerRange}". Drop it from RETAINED_REVISIONS in the same ` +
      'change that narrows the range, so the matrix and the claim stay the same set.'
    );
    process.exit(2);
  }
}

/**
 * The MINORS the declared range claims.
 *
 * `<X.Y.0` excludes every `X.Y.*`, so the last claimed minor is `Y - 1`;
 * `<X.Y.3` claims `X.Y.0 … X.Y.2`, so it is `Y`. An unbounded range claims
 * revisions that do not exist yet and no finite matrix can cover it, which is
 * why the absence of an upper bound is a failure here rather than a pass.
 */
function claimedMinors(lowest, highestExclusive) {
  const low = parse(lowest);
  const high = parse(highestExclusive);
  if (low === undefined || high === undefined || low.major !== high.major) return undefined;
  const last = high.patch > 0 ? high.minor : high.minor - 1;
  const minors = [];
  for (let minor = low.minor; minor <= last; minor++) minors.push(minor);
  return { major: low.major, minors };
}

const claimed = upperBound === undefined ? undefined : claimedMinors(minimum, upperBound);
if (claimed === undefined) {
  console.error(
    `check-three-compatibility: cannot enumerate the minors that "${peerRange}" claims. ` +
    'The range needs a `>=MAJOR.MINOR.PATCH` and a `<MAJOR.MINOR.PATCH` with the same ' +
    'major, because an unbounded or cross-major claim cannot be covered by any finite matrix.'
  );
  process.exit(2);
}
/**
 * COVERAGE: every claimed minor must have a driven representative.
 *
 * This is the direction the previous version of this guard did not check. It
 * only verified that each retained revision lay *inside* the range - true and
 * useless when the list is emptied, because `{minimum, reference}` alone stays
 * green while the minors between them go unmeasured. Deleting `0.185.1` from
 * `RETAINED_REVISIONS` under `>=0.184.0 <0.187.0` did exactly that: exit 0,
 * 0.185.x claimed and driven by nothing. So does moving the reference forward
 * over a minor without retaining it. Both now fail here.
 */
const drivenMinors = new Set(REVISIONS.map((revision) => parse(revision)?.minor));
const uncovered = claimed.minors.filter((minor) => !drivenMinors.has(minor));
if (uncovered.length > 0) {
  console.error(
    `\ncheck-three-compatibility: the declared range "${peerRange}" claims ` +
    `${claimed.major}.${uncovered.join('.x, ' + claimed.major + '.')}.x, and the matrix ` +
    `(${REVISIONS.join(', ')}) drives no revision from ` +
    `${uncovered.length === 1 ? 'that minor' : 'those minors'}.\n\n` +
    'A minor inside the range with no row here is an unsupported claim. Either add a\n' +
    'published revision from it to RETAINED_REVISIONS and let this guard drive it, or\n' +
    'narrow the range so the claim and the matrix describe the same interval. Never\n' +
    'delete the coverage requirement to make this pass.\n'
  );
  process.exit(2);
}

REVISIONS.sort((left, right) => order(left) - order(right));
console.log(
  `check-three-compatibility: peer range "${peerRange}", reference ${reference}; ` +
  `driving ${REVISIONS.join(', ')} - one representative per claimed minor ` +
  `(${claimed.major}.${claimed.minors.join('.x, ' + claimed.major + '.')}.x). ` +
  'This samples the range; it does not exercise every patch release in it.'
);

const TYPED_DRIVE = `import * as THREE from 'three';
import { Matrix4, Raycaster, Vector3, Vector4, MeshStandardMaterial } from 'three';
import {
  CellComplex,
  HyperplaneSlice4,
  HyperplaneSliceN,
  PerspectiveProjection,
  PlaneEmbedding3D,
  TransformN,
  VecN,
  type CellGroup,
  type DisplayMap3D
} from '@holotope/core';
import {
  ProjectedEdges3D,
  ProjectedSurface3D,
  SectionChart3D,
  SlicedComplex3D,
  representationHitFromProjectedEdge,
  representationHitFromProjectedSurface,
  representationHitFromSectionChart,
  type RepresentationIntersection3D,
  type SectionChart3DOptions
} from '@holotope/three';

/**
 * Strict-TypeScript composition of BOTH published entry points.
 *
 * This file exists to be compiled, not run: the runtime drive lives beside it.
 * It is compiled under \`strict\`, \`skipLibCheck: false\`,
 * \`exactOptionalPropertyTypes\` and \`noUncheckedIndexedAccess\`, so it fails if
 * the installed \`three\` declarations disagree with what \`@holotope/three\`
 * publishes — which is exactly the column the peer range's minimum claims.
 *
 * Every indexed read is guarded, because \`noUncheckedIndexedAccess\` is one of
 * the flags under test and silently non-null-asserting it away would hide the
 * very disagreement this is here to catch.
 */

function requireGroup(complex: CellComplex, at: number): CellGroup {
  const group = complex.groups[at];
  if (group === undefined) throw new Error(\`typed-drive: no group \${at}\`);
  return group;
}

function hypercube(): CellComplex {
  const positions: number[] = [];
  for (let corner = 0; corner < 16; corner++) {
    for (let axis = 0; axis < 4; axis++) {
      positions.push((corner >> axis) & 1 ? 1 : -1);
    }
  }
  const edges: number[] = [];
  const triangles: number[] = [];
  for (let corner = 0; corner < 16; corner++) {
    for (let axis = 0; axis < 4; axis++) {
      const other = corner ^ (1 << axis);
      if (other > corner) edges.push(corner, other);
      for (let second = axis + 1; second < 4; second++) {
        const b = corner ^ (1 << axis);
        const c = corner ^ (1 << second);
        if (b > corner && c > corner) triangles.push(corner, b, c);
      }
    }
  }
  return new CellComplex(4, Float64Array.from(positions), [
    { dim: 1, verticesPerCell: 2, kind: 'simplex', indices: Uint32Array.from(edges) },
    { dim: 2, verticesPerCell: 3, kind: 'simplex', indices: Uint32Array.from(triangles) }
  ]);
}

/** Typed composition of the ordinary entry point. */
export function composeMainEntryPoint(): number {
  const complex = hypercube();
  const projection = new PerspectiveProjection({ fromDim: 4, viewDistance: 4 });

  const material = new THREE.LineBasicMaterial({ color: 0xffffff });
  const edges = new ProjectedEdges3D(complex, projection, { material });
  edges.update(new TransformN(4, undefined, new VecN([0.25, 0, 0, 0])));
  const edgeAttribute = edges.geometry.getAttribute('position');
  const edgeCount = edgeAttribute.count;

  const surface = new ProjectedSurface3D(complex, projection);
  surface.object.updateMatrixWorld(true);
  const surfaceHits = new Raycaster(
    new Vector3(0, 0, 12), new Vector3(0, 0, -1), 0.01, 200
  ).intersectObject(surface.object, true);
  const firstSurfaceHit = surfaceHits[0];
  let surfaceAmbientDim = 0;
  if (firstSurfaceHit !== undefined) {
    const intersection: RepresentationIntersection3D = firstSurfaceHit;
    surfaceAmbientDim = representationHitFromProjectedSurface(surface, intersection).ambientDim;
  }

  // The R2 display map: a DisplayMap3D that is not a Projection.
  const square = new CellComplex(2, Float64Array.from([0, 0, 2, 0, 2, 2, 0, 2]), [
    { dim: 1, verticesPerCell: 2, kind: 'simplex', indices: Uint32Array.from([0, 1, 1, 2, 2, 3, 3, 0]) }
  ]);
  const embedding: DisplayMap3D = new PlaneEmbedding3D();
  const embedded = new ProjectedEdges3D(square, embedding);
  embedded.object.updateMatrixWorld(true);
  const embeddedHits = new Raycaster(
    new Vector3(1, 0, 5), new Vector3(0, 0, -1), 0.01, 100
  ).intersectObject(embedded.object, true);
  const firstEmbeddedHit = embeddedHits[0];
  let embeddedStatus = 'none';
  if (firstEmbeddedHit !== undefined) {
    embeddedStatus = representationHitFromProjectedEdge(embedded, firstEmbeddedHit)
      .ambientPointStatus;
  }

  const solid = new CellComplex(4, Float64Array.from([
    0, 0, 0, -2, 6, 0, 0, 2, 0, 6, 0, 2, 0, 0, 6, 2, 3, 3, 3, 2
  ]), [{
    dim: 3, verticesPerCell: 4, kind: 'simplex',
    indices: Uint32Array.from([0, 1, 2, 3, 0, 1, 2, 4, 0, 1, 3, 4, 0, 2, 3, 4])
  }]);
  const slice4 = HyperplaneSlice4.axisAligned(3, 0);
  const sliced = new SlicedComplex3D(solid, slice4);
  slice4.offset = 40;
  sliced.update();
  const emptied = sliced.geometry.drawRange.count;

  const tetra = new CellComplex(4, Float64Array.from([
    0, 0, 0, -1, 2, 0, 0, 1, 0, 2, 0, 1, 0, 0, 2, 1
  ]), [{ dim: 3, verticesPerCell: 4, kind: 'simplex', indices: Uint32Array.from([0, 1, 2, 3]) }]);
  const chartOptions: SectionChart3DOptions = { material: new MeshStandardMaterial() };
  const chart = new SectionChart3D(
    tetra, requireGroup(tetra, 0), HyperplaneSliceN.axisAligned(4, 3, 0), chartOptions
  );
  chart.object.updateMatrixWorld(true);
  const chartHits = new Raycaster(
    new Vector3(0.4, 0.4, 10), new Vector3(0, 0, -1), 0.01, 100
  ).intersectObject(chart.object, true);
  const firstChartHit = chartHits[0];
  let chartAmbiguity = 'none';
  if (firstChartHit !== undefined) {
    chartAmbiguity = representationHitFromSectionChart(chart, {
      point: firstChartHit.point,
      faceIndex: firstChartHit.faceIndex ?? 0
    }).ambiguity;
  }
  const box = chart.geometry.boundingBox;
  const boxIsEmpty = box === null ? true : box.isEmpty();

  edges.dispose();
  surface.dispose();
  embedded.dispose();
  sliced.dispose();
  chart.dispose();
  material.dispose();

  return edgeCount + surfaceAmbientDim + emptied + (boxIsEmpty ? 0 : 1) +
    embeddedStatus.length + chartAmbiguity.length;
}

/** Typed composition of the WebGPU/TSL entry point. */
export async function composeWebgpuEntryPoint(): Promise<number> {
  const gpu = await import('@holotope/three/webgpu');
  const frame = new Matrix4();
  gpu.sliceToGpuUniforms(HyperplaneSlice4.axisAligned(3, 0.25), frame);
  const rotation = new Matrix4();
  const translation = new Vector4();
  gpu.transformToGpuUniforms(new TransformN(4), rotation, translation);

  const complex = hypercube();
  const edgesGpu = new gpu.ProjectedEdgesGPU(complex, { viewDistance: 4 });
  const object = edgesGpu.object;
  edgesGpu.dispose();

  const firstElement = frame.elements[0] ?? 0;
  const firstRotation = rotation.elements[0] ?? 0;
  return firstElement + firstRotation + translation.length() + (object === undefined ? 0 : 1);
}

export const composedRevision: string = THREE.REVISION;
`;

const DRIVE = `
import * as THREE from 'three';
import { Raycaster, Vector3 } from 'three';
import { CellComplex, HyperplaneSlice4, HyperplaneSliceN, PerspectiveProjection } from '@holotope/core';
import {
  ProjectedEdges3D, ProjectedSurface3D, SectionChart3D, SlicedComplex3D,
  representationHitFromProjectedSurface, representationHitFromSectionChart
} from '@holotope/three';

const fail = (message) => { throw new Error('three-compat: ' + message); };

const positions = [];
for (let corner = 0; corner < 16; corner++) {
  for (let axis = 0; axis < 4; axis++) positions.push((corner >> axis) & 1 ? 1 : -1);
}
const edges = [];
const triangles = [];
for (let corner = 0; corner < 16; corner++) {
  for (let axis = 0; axis < 4; axis++) {
    const other = corner ^ (1 << axis);
    if (other > corner) edges.push(corner, other);
    for (let second = axis + 1; second < 4; second++) {
      const b = corner ^ (1 << axis);
      const c = corner ^ (1 << second);
      if (b > corner && c > corner) triangles.push(corner, b, c);
    }
  }
}
const hypercube = new CellComplex(4, Float64Array.from(positions), [
  { dim: 1, verticesPerCell: 2, kind: 'simplex', indices: Uint32Array.from(edges) },
  { dim: 2, verticesPerCell: 3, kind: 'simplex', indices: Uint32Array.from(triangles) }
]);

// 1. Edges: live draw, and one Three copy behind adapter and application.
const edgeProduct = new ProjectedEdges3D(
  hypercube, new PerspectiveProjection({ fromDim: 4, viewDistance: 4 })
);
if (edgeProduct.geometry.getAttribute('position').count === 0) {
  fail('ProjectedEdges3D drew nothing');
}
if (!(edgeProduct.geometry instanceof THREE.BufferGeometry)) {
  fail('the adapter and the application hold different Three copies');
}
if (!(edgeProduct.object instanceof THREE.Object3D)) fail('object is a foreign Object3D');
edgeProduct.dispose();

// 2. Surface: a real pick with representation evidence.
const surface = new ProjectedSurface3D(
  hypercube, new PerspectiveProjection({ fromDim: 4, viewDistance: 6 })
);
surface.object.updateMatrixWorld(true);
const hits = new Raycaster(new Vector3(0, 0, 12), new Vector3(0, 0, -1), 0.01, 200)
  .intersectObject(surface.object, true);
if (hits.length === 0) fail('ProjectedSurface3D was not pickable');
const surfaceHit = representationHitFromProjectedSurface(surface, hits[0]);
if (surfaceHit.ambientDim !== 4) fail('the surface hit did not report R4');
if (surfaceHit.source.kind !== 'cell') fail('the surface hit named no source cell');
surface.dispose();

// 3. Sliced complex: non-empty, empty, refilled.
const solid = new CellComplex(4, Float64Array.from([
  0, 0, 0, -2, 6, 0, 0, 2, 0, 6, 0, 2, 0, 0, 6, 2, 3, 3, 3, 2
]), [{ dim: 3, verticesPerCell: 4, kind: 'simplex',
  indices: Uint32Array.from([0, 1, 2, 3, 0, 1, 2, 4, 0, 1, 3, 4, 0, 2, 3, 4]) }]);
const slice4 = HyperplaneSlice4.axisAligned(3, 0);
const sliced = new SlicedComplex3D(solid, slice4);
if (sliced.geometry.drawRange.count === 0) fail('SlicedComplex3D drew nothing');
slice4.offset = 40;
sliced.update();
if (sliced.geometry.drawRange.count !== 0) fail('SlicedComplex3D did not empty');
slice4.offset = 0;
sliced.update();
if (sliced.geometry.drawRange.count === 0) fail('SlicedComplex3D did not refill');
sliced.dispose();

// 4. Section chart: live-range bounds after a move, and a pick there.
const tetra = new CellComplex(4, Float64Array.from([
  0, 0, 0, -1, 2, 0, 0, 1, 0, 2, 0, 1, 0, 0, 2, 1
]), [{ dim: 3, verticesPerCell: 4, kind: 'simplex', indices: Uint32Array.from([0, 1, 2, 3]) }]);
const chart = new SectionChart3D(
  tetra, tetra.groups[0], HyperplaneSliceN.axisAligned(4, 3, 0)
);
if (chart.geometry.drawRange.count === 0) fail('SectionChart3D drew nothing');
for (let vertex = 0; vertex < tetra.vertexCount; vertex++) {
  tetra.positions[vertex * 4] += 40;
}
chart.update();
if (chart.geometry.boundingBox.min.x < 39.5) {
  fail('SectionChart3D bounds included padded capacity');
}
chart.object.updateMatrixWorld(true);
const chartHits = new Raycaster(new Vector3(40.4, 0.4, 10), new Vector3(0, 0, -1), 0.01, 100)
  .intersectObject(chart.object, true);
if (chartHits.length === 0) fail('SectionChart3D was not pickable at its moved position');
const chartHit = representationHitFromSectionChart(chart, {
  point: chartHits[0].point, faceIndex: chartHits[0].faceIndex ?? 0
});
if (chartHit.ambientPointStatus !== 'approximate') {
  fail('the section hit did not qualify its ambient point');
}
chart.dispose();

// 5. The WebGPU entry point imports and converts without a device.
const gpu = await import('@holotope/three/webgpu');
for (const name of ['ProjectedEdgesGPU', 'SlicedComplexGPU', 'RaymarchedField3D',
  'sliceToGpuUniforms', 'transformToGpuUniforms']) {
  if (gpu[name] === undefined) fail('@holotope/three/webgpu is missing ' + name);
}
const frame = new THREE.Matrix4();
gpu.sliceToGpuUniforms(HyperplaneSlice4.axisAligned(3, 0.25), frame);
if (frame.elements.every((value) => value === 0)) fail('sliceToGpuUniforms wrote nothing');

// 6. The compute slicer's storage nodes carry their element counts wherever
// the revision takes one. Through r187 a node built from a type string and no
// count reports zero elements and shares its identity with every other node
// over the same attribute; r188 removed the parameter. The nodes are built
// without a device, so this reads what the packed adapter handed to Three.
const slicedGpu = new gpu.SlicedComplexGPU(solid, slice4);
const storageNodes = [];
slicedGpu.computeNode.traverse((node) => {
  if (node.isStorageBufferNode === true) storageNodes.push(node);
});
if (storageNodes.length !== 3) {
  fail('expected the compute slicer to bind 3 storage buffers, found ' + storageNodes.length);
}
const takesCount = Number(THREE.REVISION) < 188;
for (const node of storageNodes) {
  const expected = takesCount ? node.value.count : 0;
  if (node.bufferCount !== expected) {
    fail('a ' + node.nodeType + ' storage node reports ' + node.bufferCount +
      ' element(s) on r' + THREE.REVISION + ', expected ' + expected);
  }
}
slicedGpu.dispose();

console.log('three-compat ok revision=' + THREE.REVISION);
`;

const packOut = path.join(REPO, '.packed-three-compat');
fs.rmSync(packOut, { recursive: true, force: true });
const packed = packPublicPackages(packOut);

/**
 * The compilers the strict column runs under: one per TypeScript major a
 * consumer can be on. Pinned so the guard's own compilers cannot drift with
 * the workspace.
 *
 * `from` is the first revision a compiler is driven on. TypeScript 7 starts at
 * 0.186.0 because it cannot check the two older declaration packages on their
 * own, with no Holotope code in the program: on `@types/three@0.185.1` it does
 * not finish, and on `@types/three@0.184.0` it rejects `three/tsl` with TS2590.
 */
const COMPILERS = [
  { version: '5.9.3', from: minimum },
  { version: '6.0.3', from: minimum },
  { version: '7.1.2', from: '0.186.0' }
];
const TYPESCRIPT_VERSIONS = COMPILERS.map((compiler) => compiler.version);
const majorOf = (version) => Number(version.split('.')[0]);
const compilersFor = (revision) => COMPILERS
  .filter((compiler) => order(revision) >= order(compiler.from))
  .map((compiler) => compiler.version);
if (compilersFor(reference).length !== COMPILERS.length) {
  console.error('check-three-compatibility: every compiler must be driven at the reference.');
  process.exit(1);
}

/**
 * The first revision whose published declarations name WebGPU globals they
 * do not declare. `@types/three@0.188.0` types
 * `WebGPURendererParameters.context` as `GPUCanvasContext`, declares no such
 * name and depends on nothing that does; earlier revisions carry local
 * stand-ins. TypeScript 6 and later ship the WebGPU globals in `lib.dom`. An
 * earlier compiler needs `@webgpu/types`, added by the consumer and listed in
 * `types`.
 *
 * Both directions are measured. From this revision on, a compiler before 6
 * must fail without the package, for that reason alone, and pass with it. At
 * the reference, a compiler from 6 on must reject the package beside its own
 * `lib.dom`. A requirement that upstream has since removed therefore fails
 * here instead of surviving in the README.
 */
const AMBIENT_WEBGPU_FROM = '0.188.0';
const WEBGPU_TYPES_VERSION = '0.1.74';
const AMBIENT_WEBGPU_ERROR =
  /@types\/three\/.*error TS2304: Cannot find name 'GPU[A-Za-z]+'\./;

/** A compile that has not finished by now is a failure, not a wait. */
const COMPILE_LIMIT_MS = 240_000;

/** Process groups of the compilers still running. */
const compiling = new Set();
const stopCompilers = () => {
  for (const group of compiling) {
    try { process.kill(-group, 'SIGKILL'); } catch { /* already gone */ }
  }
};
process.on('exit', stopCompilers);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(1));

/**
 * Compile one project of a consumer with one pinned compiler.
 *
 * The compiler leads its own process group. From TypeScript 7 on, `tsc` is a
 * launcher for a native compiler, and stopping the launcher alone leaves that
 * compiler running. The limit and an interrupted run both end the whole group.
 */
function compile(consumer, compiler, project) {
  return new Promise((resolve) => {
    const child = spawn(
      'node',
      [path.join('node_modules', `typescript-${compiler}`, 'bin', 'tsc'), '-p', project],
      { cwd: consumer, detached: true, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    compiling.add(child.pid);
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    let expired = false;
    const limit = setTimeout(() => {
      expired = true;
      try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ }
    }, COMPILE_LIMIT_MS);
    const settle = (result) => {
      clearTimeout(limit);
      compiling.delete(child.pid);
      resolve(result);
    };
    child.on('error', (error) => settle({ ok: false, diagnostics: [String(error)] }));
    child.on('close', (code) => {
      if (expired) {
        settle({
          ok: false,
          diagnostics: [`did not finish within ${COMPILE_LIMIT_MS / 1000} s and was stopped`]
        });
      } else if (code === 0) {
        settle({ ok: true, diagnostics: [] });
      } else {
        const diagnostics = output.split('\n').filter((line) => /error TS\d+/.test(line));
        // A compiler that could not start reports no diagnostic; keep its output.
        settle({ ok: false, diagnostics: diagnostics.length > 0 ? diagnostics : [output.trim()] });
      }
    });
  });
}

const failures = [];
/** One entry per revision that cleared BOTH columns. */
const completed = [];
for (const revision of REVISIONS) {
  const consumer = fs.mkdtempSync(path.join(os.tmpdir(), `holotope-three-${revision}-`));
  // Both columns must be positively recorded. A row cannot pass by falling
  // through a branch that never typechecked: `completed` is written only after
  // both flags are asserted, and the summary re-asserts them at the end.
  let typechecked = false;
  let runtimeDriven = false;
  try {
    const vendored = path.join(consumer, 'vendor');
    fs.mkdirSync(vendored, { recursive: true });
    const dependencies = { three: revision };
    for (const entry of packed.packed) {
      const local = path.join(vendored, path.basename(entry.tarball));
      fs.copyFileSync(entry.tarball, local);
      dependencies[entry.name] = `file:./vendor/${path.basename(local)}`;
    }
    fs.writeFileSync(path.join(consumer, 'package.json'), JSON.stringify({
      name: `holotope-three-compat-${revision.replace(/\./g, '-')}`,
      private: true,
      type: 'module',
      dependencies,
      // The declaration package is pinned to the SAME version as the runtime.
      // If that exact version is unpublished, the install fails and the row
      // fails with it — which is the correct outcome, because a revision with
      // no usable declarations does not clear the strict-TypeScript column.
      devDependencies: {
        '@types/three': revision,
        // Inert unless a project lists it in `types`.
        '@webgpu/types': WEBGPU_TYPES_VERSION,
        ...Object.fromEntries(TYPESCRIPT_VERSIONS.map(
          (version) => [`typescript-${version}`, `npm:typescript@${version}`]
        ))
      },
      pnpm: { overrides: { ...dependencies } }
    }, null, 2) + '\n');
    fs.writeFileSync(path.join(consumer, 'drive.mjs'), DRIVE);
    fs.writeFileSync(path.join(consumer, 'typed-drive.ts'), TYPED_DRIVE);
    const project = (types) => JSON.stringify({
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'bundler',
        strict: true,
        skipLibCheck: false,
        exactOptionalPropertyTypes: true,
        noUncheckedIndexedAccess: true,
        verbatimModuleSyntax: true,
        isolatedModules: true,
        noEmit: true,
        types
      },
      files: ['typed-drive.ts']
    }, null, 2) + '\n';
    fs.writeFileSync(path.join(consumer, 'tsconfig.json'), project([]));
    fs.writeFileSync(
      path.join(consumer, 'tsconfig.webgpu-types.json'), project(['@webgpu/types'])
    );
    execFileSync('pnpm', ['install', '--ignore-workspace', '--no-frozen-lockfile'], {
      cwd: consumer, stdio: 'pipe', encoding: 'utf8'
    });
    const installed = JSON.parse(fs.readFileSync(
      path.join(consumer, 'node_modules/three/package.json'), 'utf8'
    )).version;
    if (installed !== revision) {
      throw new Error(`resolved three ${installed}, requested ${revision}`);
    }
    // --- column 1: strict TypeScript against this revision's declarations ---
    const installedTypes = JSON.parse(fs.readFileSync(
      path.join(consumer, 'node_modules/@types/three/package.json'), 'utf8'
    )).version;
    if (installedTypes !== revision) {
      throw new Error(
        `resolved @types/three ${installedTypes}, requested ${revision}; the ` +
        'strict-TypeScript column must use this revision\'s own declarations'
      );
    }
    const compilers = compilersFor(revision);
    const compiledWith = [];
    for (const compiler of compilers) {
      const plain = await compile(consumer, compiler, 'tsconfig.json');
      const needsAmbientWebgpu =
        order(revision) >= order(AMBIENT_WEBGPU_FROM) && majorOf(compiler) < 6;
      if (!needsAmbientWebgpu) {
        if (!plain.ok) {
          throw new Error(`TypeScript ${compiler}: ${plain.diagnostics.join('\n')}`);
        }
        compiledWith.push(compiler);
        continue;
      }
      if (plain.ok) {
        throw new Error(
          `TypeScript ${compiler} compiled @types/three@${revision} without ` +
          '@webgpu/types. The requirement recorded in AMBIENT_WEBGPU_FROM no longer ' +
          'holds: correct it and the README in the same change.'
        );
      }
      const unrelated = plain.diagnostics.filter((line) => !AMBIENT_WEBGPU_ERROR.test(line));
      if (unrelated.length > 0) {
        throw new Error(
          `TypeScript ${compiler} without @webgpu/types fails for another reason: ` +
          unrelated.join('\n')
        );
      }
      const supplied = await compile(consumer, compiler, 'tsconfig.webgpu-types.json');
      if (!supplied.ok) {
        throw new Error(
          `TypeScript ${compiler} with @webgpu/types@${WEBGPU_TYPES_VERSION}: ` +
          supplied.diagnostics.join('\n')
        );
      }
      compiledWith.push(`${compiler} with @webgpu/types`);
    }
    if (revision === reference) {
      for (const compiler of compilers.filter((version) => majorOf(version) >= 6)) {
        if ((await compile(consumer, compiler, 'tsconfig.webgpu-types.json')).ok) {
          throw new Error(
            `TypeScript ${compiler} accepted @webgpu/types@${WEBGPU_TYPES_VERSION} beside ` +
            'its own lib.dom. The README tells consumers on TypeScript 6 and later to ' +
            'leave the package out: correct it in the same change.'
          );
        }
      }
    }
    typechecked = compiledWith.length === compilers.length;
    if (!typechecked) {
      throw new Error(`internal: ${compiledWith.length} of ${compilers.length} compilers recorded`);
    }

    // --- column 2: the live runtime drive ---
    const output = execFileSync('node', ['drive.mjs'], {
      cwd: consumer, stdio: 'pipe', encoding: 'utf8'
    });
    if (!output.includes('three-compat ok')) {
      throw new Error(`drive produced no success line: ${output.slice(0, 300)}`);
    }
    runtimeDriven = true;
    console.log(
      `check-three-compatibility: ${revision} - strict tsc ok ` +
      `(@types/three@${installedTypes}; TypeScript ${compiledWith.join(', ')}) - ${output.trim()}`
    );
    if (!typechecked || !runtimeDriven) {
      throw new Error(
        `internal: row finished with typechecked=${typechecked} ` +
        `runtimeDriven=${runtimeDriven}; both columns are required`
      );
    }
    completed.push({ revision, typechecked, runtimeDriven });
  } catch (error) {
    const detail = [error.stdout, error.stderr, error.message]
      .map((part) => String(part ?? '')).filter(Boolean).join('\n');
    failures.push(
      `${revision} (strict tsc ${typechecked ? 'ok' : 'NOT REACHED'}, ` +
      `runtime ${runtimeDriven ? 'ok' : 'NOT REACHED'}): ${detail.slice(0, 900)}`
    );
  } finally {
    if (!KEEP) fs.rmSync(consumer, { recursive: true, force: true });
  }
}

if (failures.length > 0) {
  console.error('\ncheck-three-compatibility: the declared peer range is not supported:\n');
  for (const failure of failures) console.error(`  ${failure}\n`);
  console.error(
    'Either the peer range over-claims, or a genuine regression landed.\n' +
    'Narrow the range with the measurement that justifies it - never widen a\n' +
    'range to make this pass.\n'
  );
  process.exit(1);
}
// The guard's own postcondition. If a future edit ever makes the typecheck
// conditional, this fails rather than quietly reporting a green runtime-only
// run — which is precisely the gap the P57 review found in the previous
// version of this script.
const missing = REVISIONS.filter((revision) => !completed.some(
  (row) => row.revision === revision && row.typechecked && row.runtimeDriven
));
if (missing.length > 0) {
  console.error(
    '\ncheck-three-compatibility: internal — these revisions did not record ' +
    `both columns: ${missing.join(', ')}\n`
  );
  process.exit(1);
}
console.log(
  `\ncheck-three-compatibility: ${REVISIONS.length} tested revision(s) pass ` +
  'both the strict-TypeScript and runtime columns, covering every minor the ' +
  `range claims (${claimed.major}.${claimed.minors.join('.x, ' + claimed.major + '.')}.x). ` +
  'Patch releases other than these were not exercised.'
);
