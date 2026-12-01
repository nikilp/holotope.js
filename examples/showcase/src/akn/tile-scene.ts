import {
  aknTilePatch,
  compareAKNTileCuts,
  type AKNTileComparisonOptions,
  CellComplex,
  createFacetIncidenceN,
  HyperplaneSliceN,
  phiRing,
  sectionSimplexGroupN,
  simplexizeCuboidGroupN,
  type AKNTile,
  type AKNTilePatch,
  type CellGroup,
  type SectionSimplexGroupNResultN
} from '@holotope/core';
import { flipStudy } from '../facet-neighbour-model.js';

export type Cut = 'before' | 'after' | 'singular';
export const CUT_LABELS = { before: '(1, 1, 2)/7', after: '(2, 1, 2)/7', singular: '(0, 0, 0)' };
const offsets = {
  before: [phiRing.one, phiRing.one, phiRing.fromInt(2)],
  after: [phiRing.fromInt(2), phiRing.one, phiRing.fromInt(2)]
} as const;
const comparisonOptions: AKNTileComparisonOptions = offsets;
let difference: ReturnType<typeof compareAKNTileCuts> | undefined;
export function regularTileDifference() {
  return difference ??= compareAKNTileCuts(comparisonOptions);
}

const samples = new Map<Cut, AKNTilePatch>();

export function cutTilePatch(cut: Cut): AKNTilePatch {
  let patch = samples.get(cut);
  if (!patch) {
    patch =
      cut === 'singular'
        ? aknTilePatch()
        : aknTilePatch({ phasonOffsetSevenths: offsets[cut] });
    samples.set(cut, patch);
  }
  return patch;
}

export function createTileScene(cut: Cut, wholeBox: boolean) {
  const patch = cutTilePatch(cut);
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

function localTiles(tiles: readonly AKNTile[], points: AKNTilePatch['points'], after: boolean) {
  const study = flipStudy(after);
  const byCorners = new Map(tiles.map(tile => [
    tile.vertexRows.map(row => points[row]!.coefficients.join(',')).sort().join(';'), tile
  ]));
  return study.cells.map(rows => {
    // Join by the eight source addresses. The two views allocate rows independently.
    const corners = rows.map(row => study.labels[row]!).sort().join(';');
    const tile = byCorners.get(corners);
    if (!tile) throw Error('The finite AKN patch lost a reference cell');
    return tile;
  });
}

const studyTileKeys = new Map<boolean, readonly string[]>();
export function facetStudyTileKey(after: boolean, row: number): string {
  let keys = studyTileKeys.get(after);
  if (!keys) {
    const patch = cutTilePatch(after ? 'after' : 'before');
    if (patch.status !== 'regular-in-box') throw Error('Reference cut must be regular');
    keys = localTiles(patch.tiles, patch.points, after).map(tile => tile.key);
    studyTileKeys.set(after, keys);
  }
  return keys[row]!;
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
