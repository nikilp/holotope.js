import assert from 'node:assert/strict';
import {
  create,
  advance,
  edit,
  undoEdit,
  access,
  here,
  space,
  home,
  day,
  meet
} from '../src/ecology/life.js';
import { id, index, position } from '../src/nursery/tide.ts';

function runTo(w, t) {
  while (w.t < t) {
    advance(w);
    for (const a of w.animals) {
      const g = space(w, a).g;
      assert(g.fits(index(a.p)) && g.fits(index(a.next)), a.name + ' entered coral at ' + w.t);
      assert(a.next.reduce((d, x, i) => d + Math.abs(x - a.p[i]), 0) <= 1);
      assert(a.energy >= 0 && a.energy <= 100);
    }
  }
  return w;
}

// Two worlds identical in the entire W=0 section, not just the lagoon image.
const slice = (w) => w.grid.filter((_, i) => position(i)[3] === 0);
const control = runTo(create(), 45);
const mica = control.animals[2];
assert.equal(mica.stage, 2);
assert.equal(access(control, mica, 1).length, 4);
assert.equal(access(control, mica).length, 0);
assert(control.animals.some((a) => Object.values(a.avoid).some((until) => until > control.t)));
assert.equal(access(control, control.animals[0], 2).length, 4);
const open = structuredClone(control),
  tall = structuredClone(control),
  wide = structuredClone(control);
const patch = edit(open, open.focus, 'w');
assert.deepEqual(
  patch.diff.map(([i]) => position(i)),
  [
    [0, 0, 2, -1],
    [0, 0, 2, 1]
  ]
);
assert.deepEqual(slice(control), slice(open));
assert.deepEqual(open.animals, control.animals);
assert.equal(access(open, mica).length, 4);
assert.equal(access(open, open.animals[3]).length, 0); // From the nest
assert.equal(undoEdit(open, patch), null);
assert.deepEqual(control.grid, open.grid);
assert.equal(access(open, mica).length, 0);
edit(open, open.focus, 'w');
edit(tall, tall.focus, 'y');
assert.equal(access(tall, mica).length, 0);
edit(wide, wide.focus, 'gate');
assert.equal(access(wide, wide.animals[3]).length, 4);
for (const w of [control, open, wide]) runTo(w, 96);
assert.equal(control.births, 0);
assert.equal(open.births, 1);
assert.equal(open.animals[4].birth, 96);
assert.equal(open.animals[4].axis, open.provider);
assert.equal(open.animals[4].stage, 0);
assert.deepEqual([open.delivered, control.delivered], [9, 7]);
const restored = JSON.parse(
  JSON.stringify(open, (k, v) => (k === 'grid' ? Array.from(v) : v)),
  (k, v) => (k === 'grid' ? new Uint8Array(v) : v)
);
for (const w of [control, open, wide, restored]) runTo(w, 240);
assert.deepEqual(open, restored);
assert(control.shares > 0 && open.thefts > 0);
assert(open.animals.some((a) => Object.keys(a.lanes ?? {}).length));
assert.deepEqual([control.delivered, open.delivered, wide.delivered], [15, 28, 26]);
assert.deepEqual([open.thefts, wide.thefts], [3, 5]);
assert.equal(open.animals.length, 8);
runTo(open, 6 * day);
assert(open.births > 4 && open.animals.length === 8);

// Projected overlap is not eating, sharing or stealing.
const p = [2, 0, 0, 0],
  q = [2, 0, 0, 1];
assert(!meet({ p, from: p }, { p: q, from: q }));
assert(meet({ p, from: q }, { p: q, from: p }));
assert(meet({ p, from: p }, { p, from: q }));
const lagoon = create(2);
const pip = lagoon.animals[0],
  luma = lagoon.animals[1];
const { p: from, next: to } = pip;
assert(!here(from, to));
assert.match(edit(lagoon, to, 'seal'), /overlap/);
assert.match(edit(lagoon, home, 'seal'), /nest/);
const food = edit(lagoon, q, 'plant');
assert.equal(access(lagoon, pip).length, 5);
assert.equal(undoEdit(lagoon, food), null);
assert.equal(lagoon.plants.length, 4);
// Two equal arrival times and only one portion: the hungrier ray wins.
pip.next = luma.next = lagoon.plants[0].p;
pip.energy = 41;
luma.energy = 62;
advance(lagoon);
assert(pip.cargo && !luma.cargo);
assert(lagoon.plants[0].ripe > lagoon.t);
for (const site of [1, 2]) runTo(create(site), 2 * day);
console.log(
  'Passed: 4D clearance and encounters, safe editing, growth, competition, memory, sharing, theft, hatching, turnover and deterministic restore across the Cradle experiment.'
);
