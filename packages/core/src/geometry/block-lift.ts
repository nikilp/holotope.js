/**
 * Replace one coordinate of a reflection-symmetric polytope by a norm
 * on a new block. For a vertex (x,t) add all (x,|t| b) with b a vertex
 * of the unit norm ball. The convex hull of the result is exactly
 * {(x,z): (x, ||z||) belongs to the source}. The returned generators
 * may include redundant points. Other coordinates retain their order;
 * the new block is appended. Values are not scaled by the dimension.
 *
 * Without reflection symmetry in the selected axis this constructs the
 * lift of the convex hull of the input and its reflection. For a polar
 * pair with that symmetry, use infinity on one side and one on the other.
 * See https://arxiv.org/abs/2612.28784, §9 for a three-coordinate example.
 *
 * @param positions - Packed source generators, one point per dimension-sized group.
 * @param dimension - Input dimension.
 * @param axis - Zero-based coordinate to replace.
 * @param block - Number of coordinates in the replacement block (1 to 12).
 * @param norm - 'infinity' for a cube, 'one' for a cross-polytope.
 * @returns Packed generators in dimension dimension − 1 + block, with exact duplicates removed.
 */
export function liftCoordinateBlockN(
  positions: Float64Array,
  dimension: number,
  axis: number,
  block: number,
  norm: 'infinity' | 'one'
): Float64Array {
  if (
    !Number.isSafeInteger(dimension) ||
    dimension < 1 ||
    !positions.length ||
    positions.length % dimension !== 0 ||
    !positions.every(Number.isFinite)
  )
    throw new RangeError('Expected finite packed source points');
  if (
    !Number.isInteger(axis) ||
    axis < 0 ||
    axis >= dimension ||
    !Number.isInteger(block) ||
    block < 1 ||
    block > 12
  )
    throw new RangeError('Invalid axis or block size');
  if (norm !== 'infinity' && norm !== 'one') throw new RangeError('Unknown block norm');
  const seen = new Set<string>(),
    output: number[] = [];
  for (let i = 0; i < positions.length; i += dimension) {
    const t = Math.abs(positions[i + axis]!);
    const base = Array.from(positions.subarray(i, i + dimension));
    base.splice(axis, 1);
    const key = base.join(',') + ':' + t;
    if (seen.has(key)) continue;
    seen.add(key);
    const count = t === 0 ? 1 : norm === 'infinity' ? 2 ** block : 2 * block;
    for (let k = 0; k < count; k++) {
      for (const x of base) output.push(x);
      for (let j = 0; j < block; j++) {
        const sign =
          norm === 'infinity' ? (k & (1 << j) ? 1 : -1) : j === k >> 1 ? (k & 1 ? 1 : -1) : 0;
        output.push(t === 0 ? 0 : t * sign);
      }
    }
  }
  return Float64Array.from(output);
}
