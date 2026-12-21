import assert from 'node:assert/strict';
import { EllipsoidGridN } from '@holotope/core';
import {
  habitat,
  shape,
  id,
  position,
  limit,
  stamp,
  changes,
  sample,
  evaluate
} from '../src/nursery/tide.ts';

function toggle(b, g, p) {
  const next = stamp(g, b, p, !g[id(p)]);
  assert.ok(next, 'Within edit budget at ' + p);
  return next;
}
function verify(b, g, lock = false) {
  const plan = evaluate(g, b, lock);
  for (const trip of plan.routes) {
    if (!trip.path) continue;
    assert.deepEqual(trip.path[0], trip.a.start);
    assert.deepEqual(trip.path.at(-1), trip.a.goal);
    const grid = new EllipsoidGridN(shape, g, trip.a.size);
    for (const [i, p] of trip.path.entries()) {
      assert.ok(grid.fits(p.map((v, j) => v + limit[j])));
      if (lock) assert.equal(p[3], 0);
      if (i)
        assert.equal(
          p.reduce((sum, v, j) => sum + Math.abs(v - trip.path[i - 1][j]), 0),
          1
        );
      const t = trip.a.delay + i / trip.a.speed;
      const { pos } = sample(trip, t);
      assert.ok(pos.every((x, j) => Math.abs(x - p[j]) < 1e-10));
    }
    const last = sample(trip, trip.arrival);
    assert.equal(last.phase, trip.a.hunter ? 'breach' : 'home');
    assert.ok(
      last.pos.every((x, j) => Math.abs(x - (trip.a.hunter ? trip.a.goal : trip.a.start)[j]) < 1e-10)
    );
  }
  return plan;
}
const first = habitat(0);
first.reef.forEach((_, i) => assert.equal(id(position(i)), i));
assert.ok(verify(first, first.reef, true).won);
const attack = verify(first, first.reef);
assert.ok(!attack.safe);
assert.deepEqual(
  attack.threat.path.find((p) => p[0] === 0),
  [0, 0, 0, 2]
);
assert.equal(stamp(first.reef, first, [-5, 0, 0, 0], true), null);
const solutions = [
  [[0, 0, 0, 2]],
  [[0, 0, 1, 0]],
  [
    [0, 1, -3, -1],
    [0, -1, 3, 2]
  ],
  [
    [2, 0, 1, 0],
    [2, 0, 1, -2]
  ],
  [
    [-2, 1, -2, 0],
    [-2, -1, -2, 0],
    [2, 1, -2, -3],
    [2, -1, -2, -3],
    [-2, 0, -1, 1],
    [-2, 1, 3, -1]
  ]
];
for (const [level, moves] of solutions.entries()) {
  const b = habitat(level);
  let g = b.reef;
  for (const p of moves) {
    assert.equal(verify(b, g).won, false);
    g = toggle(b, g, p);
  }
  const plan = verify(b, g);
  assert.equal(plan.won, true, b.name);
  assert.equal(changes(g, b.reef), b.budget);
  assert.equal(stamp(g, b, [3, 0, 3, 1], true), null);
  assert.deepEqual(toggle(b, toggle(b, g, moves[0]), moves[0]), g);
  console.log(
    b.name,
    plan.routes.map((r) => (r.path ? r.path.length - 1 : 'sealed'))
  );
}

for (let seed = 1; seed <= 128; seed++) {
  const b = habitat(5, seed);
  let g = b.reef;
  for (let i = 0; i < 3; i++) {
    const [x, y, z, w] = evaluate(g, b).threat.path.find((p) => p[0] === -2);
    g = toggle(b, g, [x, y, z === 3 ? z - 1 : z + 1, w]);
  }
  assert.ok(verify(b, g).won, 'Wild reef ' + seed);
}
const open = habitat(6);
let wall = open.reef;
for (let z = -4; z <= 4; z++) wall = stamp(wall, open, [0, 0, z, 0], true, true);
assert.deepEqual(
  verify(open, wall).routes.map((r) => !!r.path),
  [false, false, false]
);
wall = toggle(open, wall, [0, 0, 0, 0]);
assert.deepEqual(
  verify(open, wall).routes.map((r) => !!r.path),
  [true, false, false]
);
for (const w of [-1, 1]) wall = toggle(open, wall, [0, 0, 0, w]);
assert.ok(verify(open, wall).won);
console.log('Passed: W lock, 5 reefs, 128 seeded reefs and body-specific passage in Open water.');
