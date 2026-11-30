import type { CellGroup } from './cell-complex.js';
import type { FaceLattice, RaggedIndexBuffer } from './face-lattice.js';

/** Input to an unsigned, codimension-one ownership query. A group uses local cell ordinals.
 * For a lattice, both cells and facets use the original layer ordinals. */
export type FacetIncidenceSourceN =
  | { readonly group: CellGroup; readonly cornerOrder?: 'binary' | 'cyclic' }
  | { readonly lattice: FaceLattice; readonly cellDim: number };

/** An authored or inferred facet. Cell/vertex IDs always refer to source topology. */
export interface FacetOwnersN {
  /** Snapshot ordinal, or the original facet ID when a face lattice supplied it. */
  readonly id: number;
  /** Sorted source vertex IDs, not a polygon winding. */
  readonly vertices: readonly number[];
  /** Every incident cell, in ascending order. One owner means exposed in this input. */
  readonly owners: readonly number[];
}

/** Detached immutable snapshot. Reuse across poses; rebuild after topology edits. */
export interface FacetIncidenceN {
  /** Number of source cells in the selected group or layer. */
  readonly cellCount: number;
  /** All facet records, indexed by ID. Authored but unused facets have no owners. */
  readonly facets: readonly FacetOwnersN[];
  /** Facets of a source cell, in local enumeration order (authored order for a lattice). */
  facetsOf(cell: number): readonly number[];
  /** Every other cell sharing a facet, sorted and deduplicated. */
  neighboursOf(cell: number): readonly number[];
}

function fail(reason: string): never {
  throw new RangeError('createFacetIncidenceN: ' + reason);
}
function compare(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return a[i]! - b[i]!;
  }
  return a.length - b.length;
}
function validRow(row: number[], limit: number, what: string) {
  if (
    !row.length ||
    new Set(row).size !== row.length ||
    row.some((v) => !Number.isSafeInteger(v) || v < 0 || v >= limit)
  )
    fail('invalid ' + what);
  return row;
}
function rows(buf: RaggedIndexBuffer | undefined, what: string): number[][] {
  if (
    !buf ||
    !buf.offsets.length ||
    buf.offsets[0] !== 0 ||
    buf.offsets[buf.offsets.length - 1] !== buf.data.length
  )
    return fail('invalid ' + what);
  const out: number[][] = [];
  for (let i = 1; i < buf.offsets.length; i++) {
    const a = buf.offsets[i - 1]!,
      b = buf.offsets[i]!;
    if (b < a) fail('unordered offsets in ' + what);
    out.push(Array.from(buf.data.subarray(a, b)));
  }
  return out;
}

function finish(vertices: number[][], cellFacets: number[][]): FacetIncidenceN {
  const owners = vertices.map((): number[] => []);
  cellFacets.forEach((ids, cell) => ids.forEach((id) => owners[id]!.push(cell)));
  const facets = Object.freeze(
    vertices.map((v, id) =>
      Object.freeze({
        id,
        vertices: Object.freeze(v),
        owners: Object.freeze(owners[id]!)
      })
    )
  );
  const cells = cellFacets.map((ids) => Object.freeze(ids));
  function facetsOf(cell: number): readonly number[] {
    if (!Number.isSafeInteger(cell) || cell < 0 || cell >= cells.length) fail('cell out of range');
    return cells[cell]!;
  }
  return Object.freeze({
    cellCount: cells.length,
    facets,
    facetsOf,
    neighboursOf(cell: number): readonly number[] {
      const result = new Set<number>();
      for (const id of facetsOf(cell))
        for (const owner of facets[id]!.owners) {
          if (owner !== cell) result.add(owner);
        }
      return Object.freeze([...result].sort((a, b) => a - b));
    }
  });
}

/**
 * Indexes shared facets without consulting coordinates. In a face lattice the declared
 * boundary wins. For simplices omit each corner; binary cuboids fix each bit to 0 or 1.
 * Specify a cuboid's actual corner order explicitly: some existing 2D builders emit
 * cyclic quads. A polygon group already declares cyclic order. Coincident positions
 * with different vertex IDs never weld, and a diagonal is not a facet.
 *
 * @param source - One homogeneous group or a face lattice and its cell dimension.
 * @returns A read-only snapshot retaining all owners, including non-manifold ones.
 * @example
 * Find the six cells sharing a square with the first cube of a tesseract:
 * ```ts
 * const source = createHypercube({dim: 4, maxCellDimension: 3});
 * const group = source.cellsOfDim(3)[0];
 * if (!group) throw new Error('missing cubic cells');
 * const index = createFacetIncidenceN({group, cornerOrder: 'binary'});
 * index.neighboursOf(0).length; // 6
 * ```
 */
export function createFacetIncidenceN(source: FacetIncidenceSourceN): FacetIncidenceN {
  if ('lattice' in source) {
    const { lattice: L, cellDim: k } = source;
    if (
      !Number.isSafeInteger(L.vertexCount) ||
      L.vertexCount < 0 ||
      L.vertexCount > 2 ** 32 - 1 ||
      !Number.isSafeInteger(L.rank)
    )
      fail('invalid face lattice size');
    if (!Number.isSafeInteger(k) || k < 1 || k >= L.rank) fail('cellDim outside face lattice');
    const parent = rows(L.layers[k]?.vertices, 'cell layer');
    parent.forEach((row) => validRow(row, L.vertexCount, 'cell vertices'));
    if (k === 1) {
      if (parent.some((v) => v.length !== 2)) fail('edge must have two vertices');
      const endpoints = L.boundary[1] ? rows(L.boundary[1], 'edge boundary') : parent;
      if (
        endpoints.length !== parent.length ||
        endpoints.some(
          (v, i) => v.length !== 2 || v[0] === v[1] || !v.every((x) => parent[i]!.includes(x))
        )
      ) {
        fail('edge boundary must agree with its vertices');
      }
      return finish(
        Array.from({ length: L.vertexCount }, (_, i) => [i]),
        endpoints
      );
    }
    const facets = rows(L.layers[k - 1]?.vertices, 'facet layer').map((v) =>
      validRow(v, L.vertexCount, 'facet vertices').sort((a, b) => a - b)
    );
    const incidence = rows(L.boundary[k], 'authored boundary');
    if (incidence.length !== parent.length) fail('boundary/cell count mismatch');
    incidence.forEach((ids, c) => {
      validRow(ids, facets.length, 'boundary IDs');
      const set = new Set(parent[c]);
      for (const id of ids)
        if (facets[id]!.some((v) => !set.has(v))) fail('facet vertices outside owner');
    });
    return finish(facets, incidence);
  }
  const { group: g, cornerOrder } = source,
    d = g.dim,
    n = g.verticesPerCell;
  if (
    !Number.isSafeInteger(d) ||
    d < 1 ||
    !Number.isSafeInteger(n) ||
    n < 2 ||
    g.indices.length % n !== 0
  )
    fail('invalid cell dimension, arity or incomplete tuple');
  if (g.kind === 'simplex') {
    if (n !== d + 1 || cornerOrder !== undefined) fail('simplex needs d+1 corners and no order option');
  } else if (g.kind === 'cuboid') {
    if (d > 30 || n !== 2 ** d || !(cornerOrder === 'binary' || (cornerOrder === 'cyclic' && d === 2)))
      fail('declare binary cuboid order, or cyclic order for a quad');
  } else if (g.kind === 'polygon') {
    if (d !== 2 || n < 3 || (cornerOrder !== undefined && cornerOrder !== 'cyclic'))
      fail('expected a cyclic polygon');
  } else fail('unsupported cell kind');
  const known = new Map<string, number>(),
    vertices: number[][] = [],
    cellFacets: number[][] = [];
  for (let base = 0; base < g.indices.length; base += n) {
    const v = validRow(Array.from(g.indices.subarray(base, base + n)), 2 ** 32, 'cell vertices'),
      ids: number[] = [];
    function add(face: number[]) {
      face.sort((a, b) => a - b);
      const key = face.join(',');
      let id = known.get(key);
      if (id === undefined) {
        id = vertices.length;
        known.set(key, id);
        vertices.push(face);
      }
      ids.push(id);
    }
    if (g.kind === 'simplex') for (let i = 0; i < n; i++) add(v.filter((_, j) => i !== j));
    else if (g.kind === 'polygon' || cornerOrder === 'cyclic')
      for (let i = 0; i < n; i++) add([v[i]!, v[(i + 1) % n]!]);
    else
      for (let bit = 0; bit < d; bit++)
        for (let side = 0; side < 2; side++) add(v.filter((_, j) => ((j >>> bit) & 1) === side));
    cellFacets.push(ids);
  }
  // Stable tuple order, independent of traversal and numeric digit count.
  const order = vertices.map((_, i) => i).sort((a, b) => compare(vertices[a]!, vertices[b]!));
  const newId = new Uint32Array(order.length);
  order.forEach((old, i) => {
    newId[old] = i;
  });
  return finish(
    order.map((i) => vertices[i]!),
    cellFacets.map((ids) => ids.map((i) => newId[i]!))
  );
}
