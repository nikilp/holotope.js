/**
 * Headless entry point for the isolated consumer.
 *
 * Runs each check in order and exits non-zero on the first failure, so the
 * verifier reads a process status rather than parsing prose.
 */
import { observeSimplex } from './observe-simplex.js';
import { SpectreTiling } from '@holotope/core/tiling';
import { createPoincareCover } from '@holotope/core/polytope';
import {
  authoredDimensionBridge,
  featurePairContact,
  movingSourceTriangleContact,
  laggedPairFriction,
  measureWeightedContact,
  measureContactRuntimePrivacy,
  measureContactInheritedReceiverPrivacy,
  warmStartSegmentCertification,
  certifiedConvexQuery,
  convexHullContact,
  barrierInputSnapshot,
  barrierOrderGuard,
  exactPointSimplexQuery,
  dimensionGenericSection,
  experimentProbe,
  geometryComposition,
  planeEmbeddingComposition,
  sectionChartRender,
  hyperrectangleComposition,
  physicsComposition,
  representationClaims,
  slipVelocityRegularization,
  stationarityCriterion
} from './checks.js';

const checks: readonly [name: string, run: () => void | Promise<void>][] = [
  ['observeSimplex', observeSimplex],
  ['poincareCover', () => {
    const cover = createPoincareCover();
    const step = cover.cross(0, 0);
    if (cover.cross(step.to, step.entry).to !== 0 || cover.lift([0, 1, 6, 7])[4] === 0) {
      throw new Error('Packed cover lost a face gluing or the nontrivial commutator');
    }
  }],
  ['spectreSubpath', () => {
    const atlas = new SpectreTiling(0, 'Gamma');
    const leaves = atlas.query(atlas.bounds);
    if (leaves.length !== 2 || atlas.tile(leaves[1]!.address).address.leaf !== 1) {
      throw new Error('Packed Spectre entry point did not resolve the Mystic pair');
    }
  }],
  ['certifiedConvexQuery', certifiedConvexQuery],
  ['barrierInputSnapshot', barrierInputSnapshot],
  ['barrierOrderGuard', barrierOrderGuard],
  ['exactPointSimplexQuery', exactPointSimplexQuery],
  ['convexHullContact', convexHullContact],
  ['geometryComposition', geometryComposition],
  ['dimensionGenericSection', dimensionGenericSection],
  ['sectionChartRender', sectionChartRender],
  ['planeEmbeddingComposition', planeEmbeddingComposition],
  ['authoredDimensionBridge', authoredDimensionBridge],
  ['featurePairContact', featurePairContact],
  ['movingSourceTriangleContact', movingSourceTriangleContact],
  ['laggedPairFriction', laggedPairFriction],
  ['measureWeightedContact', measureWeightedContact],
  ['measureContactRuntimePrivacy', measureContactRuntimePrivacy],
  ['measureContactInheritedReceiverPrivacy', measureContactInheritedReceiverPrivacy],
  ['warmStartSegmentCertification', warmStartSegmentCertification],
  ['slipVelocityRegularization', slipVelocityRegularization],
  ['stationarityCriterion', stationarityCriterion],
  ['representationClaims', representationClaims],
  ['experimentProbe', experimentProbe],
  ['physicsComposition', physicsComposition],
  ['hyperrectangleComposition', hyperrectangleComposition]
];

for (const [name, run] of checks) {
  await run();
  console.log(`ok  ${name}`);
}
console.log(`\n${checks.length} headless check(s) passed.`);
