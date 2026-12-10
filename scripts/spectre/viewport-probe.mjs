// Sanity check a small window in a root that would not fit in browser memory as a full mesh.
import { SpectreTiling } from '../../packages/core/dist/tiling/index.js';
import assert from 'node:assert/strict';
const depth = 10,
  tree = new SpectreTiling(depth);
const start = { root: 'Delta', depth, path: Array(depth).fill(1), leaf: 0 };
const tile = tree.tile(start),
  centre = [0, 0];
for (const [x, y] of tile.vertices) {
  centre[0] += x / 14;
  centre[1] += y / 14;
}
const [x, y] = centre;
const visible = tree.query([x - 10, y - 7.5, x + 10, y + 7.5], 256);
// Each regular metatile has seven regular children and one Mystic; a Mystic has six and one.
// At depth zero the Mystic is two physical tiles.
let regular = 1,
  pair = 2;
for (let d = 0; d < depth; d++) [regular, pair] = [7 * regular + pair, 6 * regular + pair];
assert.ok(visible.some((t) => JSON.stringify(t.address) === JSON.stringify(start)));
const next = tree.neighbour(start, 0);
assert.ok(next);
assert.deepEqual(tree.neighbour(next.address, next.edge), { address: start, edge: 0 });
console.log(
  JSON.stringify({
    depth,
    root: 'Delta',
    mathematicalLeafCount: regular,
    window: [20, 15],
    returnedTileBounds: visible.length,
    roundTrip: true
  })
);
