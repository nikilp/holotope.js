/**
 * Headless entry point for the isolated consumer.
 *
 * Runs each check in order and exits non-zero on the first failure, so the
 * verifier reads a process status rather than parsing prose.
 */
import { SpectreTiling } from '@holotope/core/tiling';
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
