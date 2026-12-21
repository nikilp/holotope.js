/**
 * Triangulate the product of a triangle mesh with a cyclic sample sequence.
 * Each mesh vertex carries a loop of vertex IDs, or one ID repeated for a
 * collapsed fibre. Sorting the three station indices fixes a common diagonal
 * on both sides of each shared edge, including the wrap to sample zero.
 *
 * This builds unoriented connectivity, independent of embedding dimension.
 * Repeated-index tetrahedra are omitted. Coordinates are not inspected: the
 * caller is responsible for winding, closure, nonzero volume and avoiding
 * self-intersections. A completely collapsed triangle emits no tetrahedra.
 *
 * @param triangles - Packed triples of distinct zero-based station indices.
 * @param loops - Disjoint, consistently phased loops of equal length (at least three).
 * @returns Packed Uint32 tetrahedra and the original triangle index for each one.
 * @example
 * ```ts
 * // Three collapsed rim stations and one triangular loop inside them.
 * const skin = tetrahedralizeLoopSweep(
 *   [0, 1, 3, 1, 2, 3, 2, 0, 3],
 *   [[0, 0, 0], [1, 1, 1], [2, 2, 2], [3, 4, 5]]
 * );
 * console.log(skin.indices.length / 4); // 9
 * ```
 */
export function tetrahedralizeLoopSweep(
  triangles: ArrayLike<number>,
  loops: readonly ArrayLike<number>[]
): { indices: Uint32Array; tetToTriangle: Uint32Array } {
  const size = loops[0]?.length ?? 0;
  if (
    !Number.isSafeInteger(size) ||
    size < 3 ||
    !Number.isSafeInteger(triangles.length) ||
    triangles.length < 0 ||
    triangles.length % 3 !== 0
  )
    throw new RangeError('Invalid loop or triangle count');
  const seen = new Set<number>();
  for (const loop of loops) {
    if (loop.length !== size) throw new RangeError('Unequal loop lengths');
    const collapsed = loop[0] === loop[1];
    for (let i = 0; i < size; i++) {
      const id = loop[i]!;
      if (!Number.isInteger(id) || id < 0 || id > 0xffffffff)
        throw new RangeError('Invalid vertex ID');
      if (collapsed && i > 0) {
        if (id !== loop[0]) throw new RangeError('Partially collapsed loop');
        continue;
      }
      if (seen.has(id)) throw new RangeError('Repeated vertex ID outside a collapsed loop');
      seen.add(id);
    }
  }
  const cells: number[] = [],
    owners: number[] = [];
  for (let i = 0; i < triangles.length; i += 3) {
    const ids = [triangles[i]!, triangles[i + 1]!, triangles[i + 2]!].sort((a, b) => a - b);
    if (
      ids.some((k) => !Number.isInteger(k) || k < 0 || k >= loops.length) ||
      ids[0] === ids[1] ||
      ids[1] === ids[2]
    )
      throw new RangeError('Invalid triangle station');
    const a = loops[ids[0]!]!,
      b = loops[ids[1]!]!,
      c = loops[ids[2]!]!;
    const start = cells.length;
    for (let k = 0; k < size; k++) {
      const n = (k + 1) % size;
      if (c[k] !== c[n]) cells.push(a[k]!, b[k]!, c[k]!, c[n]!);
      if (b[k] !== b[n]) cells.push(a[k]!, b[k]!, b[n]!, c[n]!);
      if (a[k] !== a[n]) cells.push(a[k]!, a[n]!, b[n]!, c[n]!);
    }
    for (let j = start; j < cells.length; j += 4) owners.push(i / 3);
  }
  return { indices: Uint32Array.from(cells), tetToTriangle: Uint32Array.from(owners) };
}
