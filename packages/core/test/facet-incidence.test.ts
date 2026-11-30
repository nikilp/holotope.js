import { describe, expect, it } from 'vitest';
import {
  buildRagged,
  createFacetIncidenceN,
  createHypercube,
  type CellGroup,
  type FaceLattice
} from '@holotope/core';
const simplices = (dim: number, indices: number[]): CellGroup => ({
  kind: 'simplex',
  dim,
  verticesPerCell: dim + 1,
  indices: Uint32Array.from(indices)
});

describe('source facet ownership', () => {
  it('finds the six genuine neighbours of every tesseract cell without consulting positions', () => {
    const c = createHypercube({ dim: 4, maxCellDimension: 3 }),
      g = c.cellsOfDim(3)[0]!;
    const index = createFacetIncidenceN({ group: g, cornerOrder: 'binary' });
    expect(index.facets).toHaveLength(24);
    expect(index.facets.every((f) => f.owners.length === 2)).toBe(true);
    for (let i = 0; i < 8; i++) {
      const source = new Set(g.indices.slice(i * 8, i * 8 + 8));
      const independent = Array.from({ length: 8 }, (_, j) => j).filter(
        (j) => [...g.indices.slice(j * 8, j * 8 + 8)].filter((v) => source.has(v)).length === 4
      );
      expect(index.neighboursOf(i)).toEqual(independent);
      expect(independent).toHaveLength(6);
    }
    c.positions.fill(0);
    g.indices.fill(0);
    expect(index.neighboursOf(3)).toHaveLength(6);
    expect(() => index.facetsOf(-1)).toThrow();
    expect(() => index.neighboursOf(8)).toThrow();
  });
  it('retains one, two and three owners; orders vertex numbers numerically', () => {
    const group = simplices(2, [11, 2, 3, 2, 11, 4, 11, 2, 12, 4, 11, 13]);
    const s = createFacetIncidenceN({ group });
    expect(s.facets.filter((f) => f.vertices[0] === 2).map((f) => f.vertices)).toEqual([
      [2, 3],
      [2, 4],
      [2, 11],
      [2, 12]
    ]);
    expect(s.facets.find((f) => f.vertices.join() === '2,11')!.owners).toEqual([0, 1, 2]);
    expect(s.neighboursOf(1)).toEqual([0, 2, 3]);
    expect(s.facets.find((f) => f.vertices.join() === '3,11')!.owners).toEqual([0]);
    expect(s.facets.find((f) => f.vertices.join() === '4,11')!.owners).toEqual([1, 3]);
  });
  it('distinguishes cyclic quads from binary cuboids and refuses an ambiguous declaration', () => {
    const group: CellGroup = {
      kind: 'cuboid',
      dim: 2,
      verticesPerCell: 4,
      indices: Uint32Array.of(0, 1, 3, 2)
    };
    const faces = (how: 'binary' | 'cyclic') =>
      createFacetIncidenceN({ group, cornerOrder: how }).facets.map((f) => f.vertices.join());
    expect(faces('cyclic')).toEqual(['0,1', '0,2', '1,3', '2,3']);
    expect(faces('binary')).not.toEqual(faces('cyclic'));
    expect(() => createFacetIncidenceN({ group })).toThrow(/order/);
    expect(
      createFacetIncidenceN({ group: { ...group, kind: 'polygon' } }).facets.map((f) =>
        f.vertices.join()
      )
    ).toEqual(faces('cyclic'));
  });
  it('does not weld authored facets with identical vertices but distinct IDs', () => {
    const layer = (vs: number[][]) => ({
      vertices: buildRagged(vs),
      typeId: new Uint16Array(vs.length)
    });
    const L: FaceLattice = {
      rank: 3,
      vertexCount: 4,
      layers: [
        undefined,
        layer([
          [0, 1],
          [1, 2],
          [2, 0],
          [0, 1],
          [1, 3],
          [3, 0]
        ]),
        layer([
          [0, 1, 2],
          [0, 1, 3]
        ])
      ],
      boundary: [
        undefined,
        undefined,
        buildRagged([
          [0, 1, 2],
          [3, 4, 5]
        ])
      ]
    };
    const detached = createFacetIncidenceN({ lattice: L, cellDim: 2 });
    expect(detached.neighboursOf(0)).toEqual([]);
    const joined = createFacetIncidenceN({
      lattice: {
        ...L,
        boundary: [
          undefined,
          undefined,
          buildRagged([
            [0, 1, 2],
            [0, 4, 5]
          ])
        ]
      },
      cellDim: 2
    });
    expect(joined.neighboursOf(1)).toEqual([0]);
    expect(joined.facets[3]!.owners).toEqual([]);
    const edgeBoundary = buildRagged([
      [1, 0],
      [2, 1],
      [0, 2],
      [1, 0],
      [3, 1],
      [0, 3]
    ]);
    expect(
      createFacetIncidenceN({
        lattice: { ...L, boundary: [undefined, edgeBoundary] },
        cellDim: 1
      }).facetsOf(0)
    ).toEqual([1, 0]);
    const edges = createFacetIncidenceN({ lattice: L, cellDim: 1 });
    expect(edges.facets[0]!.owners).toEqual([0, 2, 3, 5]);
  });
  it('refuses malformed tuples and incidence instead of fabricating neighbours', () => {
    expect(() => createFacetIncidenceN({ group: simplices(2, [0, 0, 1]) })).toThrow();
    expect(() => createFacetIncidenceN({ group: simplices(2, [0, 1]) })).toThrow();
    expect(createFacetIncidenceN({ group: simplices(1, []) }).facets).toEqual([]);
    const layer = { vertices: buildRagged([[0, 1, 2]]), typeId: new Uint16Array(1) };
    expect(() =>
      createFacetIncidenceN({
        lattice: { rank: 3, vertexCount: 3, layers: [undefined, layer, layer], boundary: [] },
        cellDim: 2
      })
    ).toThrow(/boundary/);
  });
});
