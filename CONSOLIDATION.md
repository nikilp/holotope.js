# One library, many experiments

The entry to the collection is **explore.html** (the ZIP opens the same guide as **index.html**). The original illustrated atlas is still the curated introduction. Existing page URLs and fragment links stay valid. The guide groups work by the question it lets someone answer. It lists current studies, tools and earlier instruments separately. Search matches titles, questions, short activities and filenames; the query and trail survive a reload.

## The code boundary

Reusable mathematics belongs in a package if a caller can specify its inputs, meaning, failure cases and numerical limits without naming an exhibit. An experiment can supply the first real caller. Rendering motifs, narrative, species rules and study-specific choices belong in the showcase. Sharing code across two games does not by itself make it a public geometry API.

| Where it was needed | Reusable implementation now in the packages | What stays with the exhibit |
| --- | --- | --- |
| Duality, measurement and the polar lab | core: dualFaceLattice4 and polarVertices4; physics: convexStatistics4 | The four presets, camera, selections and error presentation |
| Measurement lab and 6D lift | core: convexSectionVolume3 and convexSectionProfile4 (piecewise cubics, one-sided limits, raw moments) | Adaptive display sampling, shell graphs and coordinate selection |
| Linked 6D slices | core: liftCoordinateBlockN and polarChart3 (orthogonal shadows, affine sections and frame transforms of a known polar pair) | Two complementary triples, the shared point, sweep, constrained rotations and shell handoff |
| Polar lab | core: intersectSlabs4, polarMomentSpectrumN including alignedDirection, inertiaEllipsoidN and the existing continuous HyperplaneSlice4 frame | Families, slider resolution, educational reference text and file format |
| Lantern ray and its appearances in the other worlds | core: tetrahedralizeLoopSweep (with source triangle ownership); physics: AxisPrismCastN | Station layout, fin profile, stroke, receptor and the particular gates |
| Bellweaver | core: linkRoundSphereN | Level design, score and sound; the approximate HUD chord never decides a catch |
| Nursery and Living Reef | core: EllipsoidGridN | Reef bounds, maps, planning policy, food, growth, memory and the encounter rules |

The prism cast, sphere linking and grid search were already library features in the earlier updates. This iteration moves out the older polar, volume, covariance and skin routines and adds the new slab and matrix queries. The demos use the package exports, including the original duality and measurement studies. The loop sweep supplies connectivity only; it does not certify an arbitrary creature as an embedded solid. Grid clearance applies to the model ellipsoids and lattice moves, not every point of a decorative mesh. Game encounters use a discrete rule.

## Remaining work, in order

1. **Share the world code privately first.** The later games still import water, animal artwork, HUD and reef coordinates from sibling demos. Put the shared renderer, scalar formatting and controls in a showcase world module. Move the centered grid addressing out of Nursery when another habitat needs a different origin or extent. Preserve the serialized layout of existing replays.
2. **Extract the next mathematical contract when it has a second meaningful use.** For creatures, a generic material map can reuse slice edge IDs and weights during a deformation only while the crossings and interpolation weights remain valid. Test a changed W coordinate that forces invalidation before promoting that path.
3. **Converge on shared experiments, not one giant scene.** Give a small study and an inhabited world the same versioned source, observation and replay format. First target: inspect one recorded reef crossing in a locked slice, a free projection and a clearance query. Keep seed, edits and stable entity IDs fixed. Verify that changing the observer never changes the simulation.
4. **Graduate archived studies deliberately.** The five older standalone pages are preserved in the distribution and are not silently reclassified as current library clients. Port the inverse-view study first, using a fixture for ambiguous lifts. Treat the historical RTX page as a record, not a fresh device measurement. The source-linked sheet is deliberately development-only until its surface contact model is sound.

## Adding a study

Create the HTML entry in examples/showcase and its model and view under src. Add one step to src/catalog.ts, using the stable filename without the extension. The same list supplies Vite inputs and the guide. The CDN sample is the sole public HTML copy. Keep the independent publication census in test/source-linked-sheet.test.ts up to date, as well as any intentional hand-curated cards in index.html. test/catalog.test.ts verifies coverage, uniqueness and preview paths. Do not register the withdrawn sheet.

Run the workspace build and tests, then build:examples. In examples/showcase, build:offline produces dist-offline from the same entries. check:offline exercises the search, narrow layout, local page loads and both AKN modes in an offline Chromium session. It does not assert GPU performance or replace interaction tests. The package-only historical entries are enabled by data-archive on the guide; their paths are relative to offline/archive/.
