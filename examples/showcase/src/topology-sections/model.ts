import {
  CellComplex,
  createSimplex,
  createFacetIncidenceN,
  HyperplaneSliceN,
  sectionSimplexGroupN,
  VecN
} from '@holotope/core';
import type { CellGroup, SectionSimplexGroupNResultN } from '@holotope/core';

/** Small fixture oracle over F₂. Counts the closure of the actual top simplices;
 * grazing / unused display vertices are not cells of this chain complex. */
export function measure(g: CellGroup) {
  const w = g.verticesPerCell;
  if (g.kind !== 'simplex' || w < 2 || w > 5 || g.indices.length > 1200)
    throw Error('Only small simplicial fixtures are supported.');
  const layers = Array.from({ length: w }, () => new Map<string, number>());
  for (let i = 0; i < g.indices.length; i += w) {
    const v = Array.from(g.indices.subarray(i, i + w)).sort((a, b) => a - b);
    if (v.length !== w || new Set(v).size !== w || layers[w - 1]!.has(v.join()))
      throw Error('Invalid top simplex');
    for (let mask = 1; mask < 2 ** w; mask++) {
      const f = v.filter((_, j) => mask & (1 << j)),
        layer = layers[f.length - 1]!,
        key = f.join();
      if (!layer.has(key)) layer.set(key, layer.size);
    }
  }
  const ranks = [0];
  let prior: bigint[] = [];
  for (let k = 1; k < w; k++) {
    const piv = new Map<bigint, bigint>(),
      cols: bigint[] = [];
    for (const key of layers[k]!.keys()) {
      const v = key.split(',');
      let c = 0n,
        twice = 0n;
      for (let j = 0; j < v.length; j++) {
        const id = layers[k - 1]!.get(v.filter((_, i) => i !== j).join())!;
        c ^= 1n << BigInt(id);
        if (k > 1) twice ^= prior[id]!;
      }
      if (twice) throw Error('Boundary squared is nonzero');
      cols.push(c);
      while (c) {
        const bit = c & -c,
          p = piv.get(bit);
        if (p === undefined) {
          piv.set(bit, c);
          break;
        }
        c ^= p;
      }
    }
    ranks.push(piv.size);
    prior = cols;
  }
  ranks.push(0);
  const f = layers.map((m) => m.size);
  const boundary = createFacetIncidenceN({ group: g }).facets.filter((x) => x.owners.length === 1);
  return { f, betti: f.map((n, k) => n - ranks[k]! - ranks[k + 1]!), boundary };
}
const groupOf = (s: SectionSimplexGroupNResultN): CellGroup => ({
  kind: 'simplex',
  dim: s.cellDim,
  verticesPerCell: s.verticesPerCell,
  indices: s.cells
});
const plane = (v: number[], offset: number) => new HyperplaneSliceN({ normal: new VecN(v), offset });
export function inspectSections(removed = -1, offset = 0.031) {
  if (!Number.isInteger(removed) || removed < -1 || removed > 5 || !Number.isFinite(offset))
    throw Error('Invalid controls');
  const c = createSimplex({ dim: 5, maxCellDimension: 4 }),
    src = c.cellsOfDim(4)[0]!;
  const ids = Array.from({ length: 6 }, (_, i) => i).filter((i) => i !== removed);
  const g: CellGroup = {
    ...src,
    indices: Uint32Array.from(ids.flatMap((i) => Array.from(src.indices.subarray(5 * i, 5 * i + 5))))
  };
  const a = sectionSimplexGroupN({ complex: c, group: g, slice: plane([1, 2, 3, 4, 5], 0.017) });
  const mid = groupOf(a),
    chart = new CellComplex(4, a.chartPositions, [mid]);
  const b = sectionSimplexGroupN({
    complex: chart,
    group: mid,
    slice: plane([2, 3, 1, 4], offset),
    lineage: a.lineage
  });
  const tri = groupOf(b);
  const parents = Uint32Array.from(b.parentCells, (tetra) => ids[a.parentCells[tetra]!]!);
  return {
    a,
    b,
    source: g,
    ids,
    parents,
    stats: [measure(g), measure(mid), measure(tri)],
    pinnedFacet(parent: number) {
      if (!Number.isInteger(parent) || parent < 0 || parent >= 6) throw Error('Invalid source facet');
      if (!ids.includes(parent)) return { kind: 'removed' as const, triangles: [] };
      const triangles: number[] = [];
      parents.forEach((id, triangle) => {
        if (id === parent) triangles.push(triangle);
      });
      return { kind: triangles.length ? 'present' as const : 'missed' as const, triangles };
    },
    trace: (triangle: number) => {
      if (!Number.isInteger(triangle) || triangle < 0 || triangle >= b.cellCount)
        throw Error('Invalid triangle');
      const tetra = b.parentCells[triangle]!, parent = parents[triangle]!;
      const weights = Array.from(tri.indices.subarray(triangle * 3, triangle * 3 + 3), (v) => {
        const l = b.lineage,
          lo = l.offsets[v]!,
          hi = l.offsets[v + 1]!;
        return Array.from(l.sourceVertices.subarray(lo, hi), (id, i) => ({
          id,
          weight: l.weights[lo + i]!
        }));
      });
      return { triangle, tetra, parent, weights };
    }
  };
}
