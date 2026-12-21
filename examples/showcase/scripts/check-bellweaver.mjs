import assert from 'node:assert/strict';
import { home, bays, remix } from '../src/bellweaver/bays.js';
import { weave, aperture } from '../src/bellweaver/loom.ts';
import { tug } from '../src/bellweaver/pull.js';
import { project, lens } from '../src/bellweaver/optics.js';

// Independent solutions use legal clicks, never condition the scoring logic.
// Even indices move XY, odd indices move ZW. Null skips one chart.
const paths = [
  [
    [0, 0.2],
    [0, 1.8],
    [-2.7, 1.2],
  ],
  [null, [0, 0], [0, 0.2], [0, 1.8], [-2.6, 1]],
  [null, [-0.9, -1.6], [-1.4, 0.5], [-0.9, 1.6], [1.4, -0.4], [0.9, 1.6], null, [0.9, -1.6]],
  [null, [0.6, 0.4], [2.6, -0.2], [0.6, -2.1]],
  [null, [-1.1, 0.2], [-1.6, -0.4], [-1.1, 1.6], [2.6, 0.2], [0.9, 0.1], [1, -1.3], [0.8, -1.8]],
  [
    null,
    [0.7, -1.4],
    [-0.9, 0.9],
    [0.7, 0.2],
    [-2.7, 1.4],
    [0.7, -1.4],
    [-0.9, 0.9],
    [0.7, 0.2],
    [1.7, -0.8],
    [-0.2, 1.6],
    [0.4, -1.4],
    [-1.4, -0.4],
  ],
];

function play(bay, moves) {
  let p = home;
  const route = [p];
  for (const [j, a] of moves.entries()) {
    if (!a) continue;
    assert.ok(a.every((v) => Math.abs(v) <= 3.2 && Number.isInteger(v * 10)));
    const q = j % 2 ? [...p.slice(0, 2), ...a] : [...a, ...p.slice(2)];
    if (!q.every((v, i) => v === p[i])) route.push(q);
    p = q;
  }
  const score = weave(route, bay.bells);
  assert.deepEqual(
    score.map((r) => r.count),
    bay.bells.map((b) => b.goal),
    bay.name + ' ' + bay.seed,
  );
  if (bay.par) assert.ok(route.length - 1 <= bay.par);
  for (const [i, r] of score.entries())
    for (const hit of r.hits) {
      const b = bay.bells[i],
        v = hit.point.map((v, j) => v - b.center[j]);
      assert.ok(Math.hypot(...v) < b.radius);
      assert.ok(Math.abs(v.reduce((a, x, j) => a + x * b.normal[j], 0)) < 1e-11);
    }
  const pull = tug(route, bay.bells);
  const { point, scale, bell, edge } = pull.first;
  assert.ok(scale > 0 && scale < 1);
  const b = bay.bells[bell];
  const d = point.map((v, j) => v - b.center[j]);
  assert.ok(Math.abs(Math.hypot(...d) - b.radius) < 1e-9);
  assert.ok(Math.abs(d.reduce((a, x, j) => a + x * b.normal[j], 0)) < 1e-9);
  const end = pull.at(1),
    a = end[edge],
    z = end[(edge + 1) % end.length];
  const dist = (x, y) => Math.hypot(...x.map((v, j) => v - y[j]));
  assert.ok(Math.abs(dist(a, point) + dist(point, z) - dist(a, z)) < 1e-9);
  assert.deepEqual(
    weave(pull.at(0.9999), bay.bells).map((r) => r.count),
    bay.bells.map((b) => b.goal),
  );
  return route;
}
const routes = bays.map((b, i) => play(b, paths[i]));
const flat = routes[0].map(([x, y, z]) => [x, y, z, home[3]]);
assert.equal(tug(flat, bays[0].bells).first, null);
const shadow = lens(0.94, 0.35, 0);
assert.deepEqual(
  routes[0].map((p) => project(shadow, p)),
  flat.map((p) => project(shadow, p)),
);
assert.equal(weave(flat, bays[0].bells)[0].count, 0);
const cancel = routes[0].slice(0, 3).concat([[2.7, -1.2, 0, 1.8]]);
assert.deepEqual(
  weave(cancel, bays[0].bells)[0].hits.map((h) => h.sign),
  [1, -1],
);
assert.equal(aperture(bays[0].bells[0], home, 2), null);
assert.equal(aperture(bays[0].bells[0], routes[0][1], 2).r, 1.65);

// A local meridian in the tide chart links one bell. At its XY centre
// no other generated bell can reach that chart. Retrace the approach.
// These deliberately long paths do not prescribe the player's solution.
const round = (v) => Math.round(v * 10) / 10;
for (let seed = 1; seed <= 128; seed++) {
  const bay = remix(seed),
    moves = [];
  for (const b of bay.bells) {
    const [x, y, z, w] = b.center,
      [, , u, v] = b.normal;
    const l = Math.hypot(u, v);
    const at = (s, t) => [round(z + (s * u - t * v) / l), round(w + (s * v + t * u) / l)];
    const d = 0.45 * b.goal;
    moves.push(
      null,
      at(-d, 0),
      [x, y],
      at(d, 0),
      null,
      at(d, 1.5),
      null,
      at(-d, 1.5),
      null,
      at(-d, 0),
      home.slice(0, 2),
      home.slice(2),
    );
  }
  play(bay, moves);
}
console.log('All 6 scores, 128 remixed reefs, crossing witnesses and the matched XYZ shadows passed.');
