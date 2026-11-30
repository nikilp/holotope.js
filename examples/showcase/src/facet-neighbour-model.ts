import {
  createAKNModelSet,
  createFacetIncidenceN,
  createHypercube,
  cuboidCellFacetN,
  phiRing,
  type CellGroup,
  type FacetIncidenceN
} from '@holotope/core';
import { FLIP_AXES, FLIP_BASE } from './akn/flip-witness.js';

export interface Study {
  readonly points: number[][];
  readonly labels: string[];
  readonly cells: number[][];
  readonly names: string[];
  readonly index: FacetIncidenceN;
}
function assemble(points: number[][], labels: string[], cells: number[][], names: string[]): Study {
  const group: CellGroup = {
    dim: 3,
    kind: 'cuboid',
    verticesPerCell: 8,
    indices: Uint32Array.from(cells.flat())
  };
  return {
    points,
    labels,
    cells,
    names,
    index: createFacetIncidenceN({ group, cornerOrder: 'binary' })
  };
}
export function tesseractStudy(): Study {
  const shape = createHypercube({ dim: 4, size: 2, maxCellDimension: 3 }),
    cubes = shape.cellsOfDim(3)[0]!;
  const cells = Array.from({ length: cubes.indices.length / 8 }, (_, i) =>
    Array.from(cubes.indices.slice(8 * i, 8 * i + 8))
  );
  const points = Array.from({ length: shape.vertexCount }, (_, i) => Array.from(shape.getPosition(i)));
  const names = cells.map((_, i) => {
    const f = cuboidCellFacetN(shape, cubes, i)!;
    return 'XYZW'[f.axis] + (f.sign > 0 ? '+' : '−');
  });
  return assemble(
    points,
    points.map((_, i) => 'v' + i),
    cells,
    names
  );
}
// One interior coordinate 4-cube. Evaluate all 16 lattice sites and eight possible
// cubic faces from the shipped exact model; no precomputed ownership or result table.
export function flipStudy(after: boolean): Study {
  const axes = FLIP_AXES;
  const model = createAKNModelSet({
    phasonOffsetSevenths: [phiRing.fromInt(after ? 2 : 1), phiRing.one, phiRing.fromInt(2)]
  });
  const points: number[][] = [],
    labels: string[] = [],
    ok: boolean[] = [];
  for (let mask = 0; mask < 16; mask++) {
    const addr: bigint[] = [...FLIP_BASE];
    axes.forEach((j, b) => {
      if (mask & (1 << b)) addr[j]! += 1n;
    });
    const lattice = model.lattice.point(addr),
      loc = model.window.classify(model.flat.projectPerpendicular(lattice));
    if (loc === 'boundary') throw Error('Reference endpoint on a window boundary');
    ok.push(loc === 'inside');
    labels.push(addr.join(','));
    points.push(model.flat.projectParallel(lattice).map(phiRing.toNumber));
  }
  const cells: number[][] = [],
    names: string[] = [];
  for (let axis = 0; axis < 4; axis++)
    for (let side = 0; side < 2; side++) {
      const ids = points.map((_, i) => i).filter((i) => ((i >> axis) & 1) === side);
      if (ids.every((id) => ok[id])) {
        cells.push(ids);
        names.push('e' + axes[axis] + (side ? ' upper' : ' lower'));
      }
    }
  return assemble(points, labels, cells, names);
}
export function shellKeys(study: Study): string[] {
  return study.index.facets
    .filter((f) => f.owners.length === 1)
    .map((f) =>
      f.vertices
        .map((i) => study.labels[i]!)
        .sort()
        .join(';')
    )
    .sort();
}
