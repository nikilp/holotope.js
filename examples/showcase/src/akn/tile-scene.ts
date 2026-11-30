import {
  aknTilePatch,
  CellComplex,
  createFacetIncidenceN,
  HyperplaneSliceN,
  phiRing,
  sectionSimplexGroupN,
  simplexizeCuboidGroupN,
  type AKNTile,
  type CellGroup,
  type SectionSimplexGroupNResultN
} from '@holotope/core';
import { flipStudy } from '../facet-neighbour-model.js';

export type Cut = 'before' | 'after' | 'singular';
export const CUT_LABELS = { before: '(1, 1, 2)/7', after: '(2, 1, 2)/7', singular: '(0, 0, 0)' };
const samples = new Map<Cut, ReturnType<typeof aknTilePatch>>();

export function createTileScene(cut: Cut, wholeBox: boolean) {
  let patch = samples.get(cut);
  if (!patch) {
    patch =
      cut === 'singular'
        ? aknTilePatch()
        : aknTilePatch({
            phasonOffsetSevenths: [
              phiRing.fromInt(cut === 'after' ? 2 : 1),
              phiRing.one,
              phiRing.fromInt(2)
            ]
          });
    samples.set(cut, patch);
  }
  if (patch.status === 'boundary-hit') return patch;
  const points = patch.points;
  const tiles = wholeBox ? patch.tiles : localTiles(patch.tiles, points, cut === 'after');
  const cuboids: CellGroup = {
    dim: 3,
    kind: 'cuboid',
    verticesPerCell: 8,
    indices: Uint32Array.from(tiles.flatMap((tile) => tile.vertexRows))
  };
  const incidence = createFacetIncidenceN({ group: cuboids, cornerOrder: 'binary' });
  const tets = simplexizeCuboidGroupN(cuboids, { maxOutputCells: 5000 });
  const complex = new CellComplex(
    3,
    Float64Array.from(points.flatMap((point) => Array.from(point.parallel))),
    [tets.simplexGroup]
  );
  return { ...patch, tiles, incidence, tets, complex };
}

function localTiles(
  tiles: readonly AKNTile[],
  points: ReturnType<typeof aknTilePatch>['points'],
  after: boolean
) {
  const study = flipStudy(after);
  // Match the independent 16-corner witness to the exact full-box assembler.
  const wanted = new Set(
    study.cells.map((rows) =>
      rows
        .map((row) => study.labels[row]!)
        .sort()
        .join(';')
    )
  );
  const local = tiles.filter((tile) =>
    wanted.has(
      tile.vertexRows
        .map((row) => points[row]!.coefficients.join(','))
        .sort()
        .join(';')
    )
  );
  if (local.length !== wanted.size) throw Error('The finite AKN patch lost a reference cell');
  return local;
}

export type SolidScene = Extract<ReturnType<typeof createTileScene>, { status: 'regular-in-box' }>;
export function tileSection(scene: SolidScene, normal: readonly number[], offset: number) {
  const section = sectionSimplexGroupN({
    complex: scene.complex,
    group: scene.tets.simplexGroup,
    slice: new HyperplaneSliceN({ normal, offset })
  });
  const tileRows = section.parentCells.map((tet) => scene.tets.sourceCellIndices[tet]!);
  return { section, tileRows };
}

/** Compose a picked triangle's barycentrics with the source-affine rows of its vertices. */
export function sourceWeights(
  section: SectionSimplexGroupNResultN,
  triangle: number,
  barycentrics: readonly number[]
) {
  const { lineage } = section;
  const rows = new Map<number, number>();
  for (let local = 0; local < 3; local++) {
    const vertex = section.cells[3 * triangle + local]!;
    for (let i = lineage.offsets[vertex]!; i < lineage.offsets[vertex + 1]!; i++) {
      const source = lineage.sourceVertices[i]!;
      rows.set(source, (rows.get(source) ?? 0) + barycentrics[local]! * lineage.weights[i]!);
    }
  }
  return [...rows].filter(([, weight]) => Math.abs(weight) > 1e-12).sort(([a], [b]) => a - b);
}
