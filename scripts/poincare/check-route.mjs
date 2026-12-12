// Independently replay an exported walk against the built core. No DOM,
// projection, showcase reducer or choice of spanning tree is used here.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { create600Cell, createPoincareCover } from '../../packages/core/dist/index.js';

const key = (a, b, c) => [a, b, c].sort((x, y) => x - y).join(',');
const triangles = create600Cell().cellsOfDim(2)[0].indices;
const faces = new Set();
for (let i = 0; i < triangles.length; i += 3)
  faces.add(key(triangles[i], triangles[i + 1], triangles[i + 2]));
const cover = createPoincareCover();
const letters = 'ABCDEFabcdef';

export function verifyRoute(record) {
  const { schema, word, cells, end, crossings, balance, shortest, moves } = record;
  assert.equal(schema, 'holotope.poincare-walk/1');
  assert.match(word, /^[A-Fa-f]{0,32}$/);
  assert.ok(Array.isArray(crossings) && Array.isArray(moves));
  assert.equal(crossings.length, word.length);
  const counts = [0, 0, 0, 0, 0, 0];
  const path = [0];
  for (let i = 0; i < word.length; i++) {
    const f = letters.indexOf(word[i]);
    const seam = cover.cross(path.at(-1), f);
    assert.deepEqual(crossings[i], seam, 'incorrect seam at step ' + (i + 1));
    path.push(seam.to);
    counts[f % 6] += f < 6 ? 1 : -1;
  }
  assert.deepEqual(balance, counts);
  assert.deepEqual(cells, path);
  assert.equal(end, path.at(-1));
  assert.equal(
    shortest,
    cover
      .shortestWord(end)
      .map((f) => letters[f])
      .join('')
  );

  if (end !== 0) {
    assert.equal(moves.length, 0, 'an open lift cannot contract');
    return 'Open lift: endpoint ' + end + ' (noncontractible).';
  }
  // Replay with a stack of edge/triangle checks over the original cell IDs.
  for (const { kind, at, via } of moves) {
    const insert = kind === 'expand';
    assert.ok(insert || kind === 'shortcut' || kind === 'backtrack', 'unknown move');
    assert.ok(
      Number.isInteger(at) && at > 0 && at < path.length - (insert ? 0 : 1),
      'invalid move index'
    );
    assert.ok(Number.isInteger(via) && via >= 0 && via < 120, 'invalid cell');
    if (!insert) assert.equal(path[at], via, 'wrong intermediate cell');
    const a = path[at - 1],
      b = path[at + (insert ? 0 : 1)];
    if (kind === 'backtrack') {
      assert.equal(a, b, 'not a backtrack');
      path.splice(at, 2);
    } else {
      assert.ok(faces.has(key(a, via, b)), 'no such 600-cell triangle');
      if (insert) path.splice(at, 0, via);
      else path.splice(at, 1);
    }
  }
  assert.deepEqual(path, [0], 'incomplete contraction');
  return 'Closed lift: ' + moves.length + ' checked moves to cell 0.';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.ok(process.argv.length > 2, 'Usage: node scripts/poincare/check-route.mjs file.json [...]');
  for (const file of process.argv.slice(2)) {
    const record = JSON.parse(await readFile(file, 'utf8'));
    console.log(file, verifyRoute(record));
  }
}
