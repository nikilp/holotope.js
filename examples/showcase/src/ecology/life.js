import { EllipsoidGridN } from '@holotope/core';
import { id, position, limit, shape, cells, index } from '../nursery/tide.ts';

// The ecology advances one face step at a time. The two ends of the
// current sweep are committed; an edit can only change subsequent choices.
export const home = [-5, 0, 0, 0],
  den = [6, 0, 0, 0],
  day = 80,
  hatchCost = 3;
export const species = ['Pip', 'Luma', 'Mica', 'Ember', 'Tide', 'Fern', 'Opal', 'Dawn'];
export const colors = [
  '#6df8d7',
  '#ffcd78',
  '#a7aaff',
  '#ff7c70',
  '#eb9be4',
  '#aceda0',
  '#93ddfe',
  '#ffee9a'
];
export const habitats = ['Cradle reef', 'The hunting ground', 'Open lagoon'];
export const here = (a, b) => a.every((x, i) => x === b[i]);
export const at = (p, axis, d) => p.map((v, i) => v + (axis === i ? d : 0));
export const inside = (p) => p.every((x, i) => Math.abs(x) <= limit[i]);
export const neighbours = (p) => [0, 1, 2, 3].flatMap((k) => [-1, 1].map((d) => at(p, k, d))).filter(inside);
const taxicab = (a, b) => a.reduce((d, v, i) => d + Math.abs(v - b[i]), 0);
const hunterSize = [0.67, 0.67, 0.67, 0.67];
export function radii(a, stage = a.stage) {
  if (a.hunter) return hunterSize;
  const small = stage === 0 ? 0.29 : stage === 1 ? 0.38 : 0.44;
  const r = [small, small, small, small];
  r[a.axis] = [0.36, 0.48, 0.68][stage];
  return r;
}

function resident(i, p, axis) {
  return {
    i,
    name: species[i],
    axis,
    hunter: i === 3,
    p,
    next: p,
    stage: i === 3 ? 2 : 0,
    energy: 78,
    cargo: false,
    delivered: 0,
    meals: 0,
    robbed: 0,
    rest: 0,
    goal: null,
    mood: 'Waking',
    memory: {},
    avoid: {},
    track: [p],
    spark: -50,
    birth: 0,
    trend: [],
    stuck: false
  };
}
const blooms = [
  'Sun',
  'Pearl',
  'Iris',
  'Moon',
  'Dew',
  'Reed',
  'Fern',
  'Wave',
  'Mist',
  'Halo',
  'Opal',
  'Star'
];
const flower = (i, p) => ({ key: i, name: blooms[i], p, ripe: 0, visits: 0 });
export function notice(w, text, who = null, type = 'life', p = null) {
  w.log.unshift({ t: w.t, text, who, type, p });
  if (w.log.length > 90) w.log.pop();
}
export function create(level = 0) {
  const grid = new Uint8Array(cells);
  const w = {
    level,
    grid,
    t: 0,
    bank: 0,
    provider: 1,
    shares: 0,
    delivered: 0,
    thefts: 0,
    births: 0,
    edits: 0,
    log: [],
    animals: [
      resident(0, [-5, 0, -2, 0], 1),
      resident(1, [-5, 0, 2, 0], 3),
      resident(2, [-3, 0, 0, 0], 3),
      resident(3, den, 0)
    ],
    plants: [
      [5, 0, -2, 0],
      [5, 0, 2, 0],
      [3, 1, 0, -2],
      [4, -1, 3, 2]
    ].map((p, i) => flower(i, p)),
    focus: [0, 0, 2, 0],
    nextFlower: 4
  };
  const wall = (x) => {
    for (let i = 0; i < cells; i++) if (position(i)[0] === x) grid[i] = 1;
  };
  const hole = (p, axes = []) => {
    grid[id(p)] = 0;
    for (const a of axes) for (const k of [-1, 1]) grid[id(at(p, a, k))] = 0;
  };
  if (level === 0) {
    wall(0);
    hole([0, 0, -2, 0]);
    hole([0, 0, 2, 0]);
    hole([0, 0, 0, -2], [1]);
  } else if (level === 1) {
    wall(-1);
    wall(2);
    for (const x of [-1, 2]) {
      hole([x, 0, 0, 0], [1, 2, 3]);
      hole([x, 0, -3, 1], [3]);
      hole([x, 0, 3, -1], [1]);
    }
    w.focus = [-1, 0, 0, 0];
  } else w.focus = [0, 0, 0, 0];
  notice(w, 'The nursery wakes. Three young rays set out for food.');
  plan(w);
  return w;
}

// The grid is replaced (never mutated) after each edit. Stationary goals
// share a field across bodies of the same size. Moving sources get a bounded cache.
const maps = new WeakMap();
export function space(w, a, stage = a.stage) {
  const radiiKey = radii(a, stage);
  if (!maps.has(w.grid)) maps.set(w.grid, new Map());
  const bucket = maps.get(w.grid),
    key = radiiKey.join();
  if (!bucket.has(key))
    bucket.set(key, { g: new EllipsoidGridN(shape, w.grid, radiiKey), fields: new Map() });
  return bucket.get(key);
}
export function field(w, a, goals, stage = a.stage) {
  const { g, fields } = space(w, a, stage);
  const key = goals.map(id).join();
  if (!fields.has(key)) {
    if (fields.size >= 32) fields.delete(fields.keys().next().value);
    fields.set(key, g.distances(goals.map(index)));
  }
  return fields.get(key);
}
export function access(w, a, stage = a.stage) {
  const dist = field(w, a, [home], stage);
  return w.plants.filter((f) => dist[id(f.p)] >= 0);
}
export const ripe = (w, f) => f.ripe <= w.t;
export function trail(w, a) {
  if (!a.goal) return [];
  const goal = field(w, a, [a.goal]),
    out = [a.p];
  let p = a.next;
  if (!here(p, a.p)) out.push(p);
  while (goal[id(p)] > 0) {
    const v = neighbours(p).find((q) => goal[id(q)] === goal[id(p)] - 1);
    if (!v) break;
    out.push(v);
    p = v;
  }
  return out;
}
function aim(w, a, target, mood, threat) {
  a.mood = mood;
  a.goal = target;
  a.next = a.p;
  if (!target) return;
  const d = field(w, a, [target]),
    remaining = d[id(a.p)];
  if (remaining <= 0) return;
  let cost = Infinity;
  for (const p of neighbours(a.p)) {
    const left = d[id(p)];
    if (left !== remaining - 1) continue;
    const depth = threat?.[id(p)] ?? -1;
    const danger = depth < 0 ? 0 : Math.max(0, 5 - depth);
    const seen = a.lanes?.[id(p)] ?? 0;
    const back = a.track.length > 1 && here(a.track.at(-2), p);
    const score = danger * 3 - Math.min(2, seen) * 0.4 + (back ? 0.03 : 0);
    if (score < cost) {
      cost = score;
      a.next = p;
    }
  }
}
function hunt(w, h, threat) {
  if (h.rest > 0 || w.t < 12) {
    aim(w, h, den, 'Resting');
    return;
  }
  const prey = w.animals
    .filter((a) => a.cargo && threat[id(a.p)] >= 0)
    .sort((a, b) => threat[id(a.p)] - threat[id(b.p)]);
  const victim = prey[0];
  if (victim && threat[id(victim.p)] <= 9) {
    if (h.target !== victim.i) {
      notice(w, 'Ember is tracking ' + victim.name + '’s catch.', h.i, 'hunt', victim.p);
      h.target = victim.i;
    }
    aim(w, h, victim.p, 'Chasing ' + victim.name);
    return;
  }
  h.target = null;
  const pool = w.plants.filter((f) => threat[id(f.p)] >= 0);
  if (!pool.length) {
    aim(w, h, null, 'Cut off');
    return;
  }
  const target = pool[Math.floor((w.t - 12) / 14) % pool.length];
  aim(w, h, target.p, 'Patrolling');
}
function forage(w, a, threat) {
  if (a.rest > 0) {
    aim(w, a, null, 'Resting');
    return;
  }
  if (a.cargo) {
    if (field(w, a, [home])[id(a.p)] < 0) {
      if (!a.stuck) notice(w, a.name + ' is stranded with food. Reopen a route home.', a.i, 'risk', a.p);
      a.stuck = true;
      aim(w, a, null, 'Stranded');
      return;
    }
    a.stuck = false;
    const range = threat[id(a.p)];
    aim(w, a, home, range >= 0 && range <= 3 ? 'Escaping' : 'Carrying food', threat);
    return;
  }
  const pool = w.plants.filter((f) => field(w, a, [f.p])[id(a.p)] >= 0);
  if (!pool.length) {
    if (!a.stuck) notice(w, a.name + ' can’t reach any blooms. Try a wider passage.', a.i, 'risk', a.p);
    a.stuck = true;
    aim(w, a, home, 'Cut off');
    return;
  }
  if (a.stuck) notice(w, a.name + ' found a passage to food again.', a.i, 'growth', a.p);
  a.stuck = false;
  let best = null,
    cost = Infinity;
  for (const f of pool) {
    const n = field(w, a, [f.p])[id(a.p)];
    const familiar = Math.min(3, a.memory[f.key] ?? 0);
    const danger = threat[id(f.p)];
    const risk = (a.avoid[f.key] ?? 0) > w.t ? 12 : danger >= 0 && danger < 3 ? 2 : 0;
    const crowded = w.animals.filter((b) => b !== a && !b.cargo && b.choice === f.key).length;
    const score = Math.max(n, f.ripe - w.t) + risk + 3 * crowded - familiar - (a.choice === f.key ? 2 : 0);
    if (score < cost) {
      cost = score;
      best = f;
    }
  }
  a.choice = best.key;
  const state = here(best.p, a.p) ? 'Waiting' : a.memory[a.choice] ? 'Revisiting' : 'Foraging';
  aim(w, a, best.p, state + ' · ' + best.name, threat);
}

function plan(w) {
  const h = w.animals[3];
  const threat = field(w, h, [h.p]);
  for (const a of w.animals) {
    if (a.hunter) hunt(w, h, threat);
    else forage(w, a, threat);
    if (a.energy < 12 && w.t % 2) {
      a.next = a.p;
      a.mood = 'Exhausted';
    }
  }
}
export const meet = (a, b) => here(a.p, b.p) || (here(a.from, b.p) && here(a.p, b.from));
function grow(w, a) {
  const target = Math.min(a.delivered, 2);
  if (a.stage >= target || !here(a.p, home)) return;
  if (!space(w, a, target).g.fits(index(a.p))) return;
  const old = access(w, a).length;
  a.stage = target;
  a.spark = w.t;
  const now = access(w, a).length;
  const stage = target === 1 ? 'a juvenile' : 'an adult';
  const note =
    old > now
      ? ' ' + (old - now) + (old - now === 1 ? ' bloom is' : ' blooms are') + ' now out of reach.'
      : '';
  notice(
    w,
    a.name + ' grew into ' + stage + ' (' + (a.axis === 1 ? 'taller in Y' : 'wider in W') + ').' + note,
    a.i,
    'growth',
    home
  );
}
function land(w, a) {
  if (!here(a.p, home)) return;
  if (a.cargo) {
    a.cargo = false;
    a.delivered++;
    w.delivered++;
    a.memory[a.choice] = (a.memory[a.choice] ?? 0) + 1;
    a.lanes ??= {};
    for (const [key] of Object.entries(a.trip ?? {})) a.lanes[key] = (a.lanes[key] ?? 0) + 1;
    if (a.stage === 2) {
      w.bank = Math.min(6, w.bank + 1);
      w.provider = a.axis;
    }
    a.rest = 3;
    a.energy = Math.min(100, a.energy + 8);
    a.spark = w.t;
    notice(
      w,
      a.name + ' brought food home.' + (a.stage === 2 ? ' A portion went to the nursery.' : ''),
      a.i,
      'meal',
      home
    );
    a.choice = null;
  }
  grow(w, a);
}
function share(w) {
  const rays = w.animals.filter((a) => !a.hunter);
  for (const a of rays) {
    if (a.energy >= 65) continue;
    const friend = rays.find((b) => b.energy > 88 && meet(a, b));
    if (friend) {
      a.energy += 23;
      friend.energy -= 23;
      friend.spark = a.spark = w.t;
      w.shares++;
      notice(w, friend.name + ' shared food with ' + a.name + '.', a.i, 'meal', a.p);
    }
  }
  // The family can sustain seven rays here. Once full, an older adult
  // returning to the nest can leave the colony to make room for a hatchling.
  if (w.bank < hatchCost || rays.filter((a) => a.stage === 2).length < 2) return;
  let i = w.animals.length;
  if (i >= species.length) {
    const elder = rays
      .filter((a) => a.stage === 2 && w.t - a.birth >= 4 * day && here(a.p, home))
      .sort((a, b) => a.birth - b.birth)[0];
    if (!elder) return;
    i = elder.i;
  }
  // Copy the axis of the latest adult provider, with a reproducible
  // variant on every third hatch. The geometry favours one or the other.
  const axis = w.births % 3 === 2 ? 4 - w.provider : w.provider;
  const baby = resident(i, home, axis);
  if (!space(w, baby).g.fits(index(home))) return;
  if (w.animals[i]) {
    notice(w, w.animals[i].name + ' left to start a new colony.', i, 'life', home);
    baby.name = species[i] + ' ' + (w.births + 1);
  }
  w.bank -= hatchCost;
  w.births++;
  baby.birth = baby.spark = w.t;
  baby.rest = 2;
  w.animals[i] = baby;
  notice(w, baby.name + ' hatched! Its fins will spread in ' + (axis === 1 ? 'Y.' : 'W.'), i, 'growth', home);
}

function steal(w, h) {
  if (h.rest > 0 || w.t <= 12) return;
  const a = w.animals.find((r) => r.cargo && meet(h, r));
  if (!a) return;
  a.cargo = false;
  a.robbed++;
  w.thefts++;
  a.avoid[a.choice] = w.t + 2 * day;
  a.memory[a.choice] = 0;
  a.choice = null;
  a.rest = 2;
  h.energy = Math.min(100, h.energy + 34);
  h.meals++;
  h.rest = 18;
  h.target = null;
  a.spark = h.spark = w.t;
  notice(w, 'Ember stole ' + a.name + '’s food. ' + a.name + ' is wary of that bloom.', a.i, 'hunt', a.p);
}
function harvest(w) {
  // A bloom holds one portion. Low-energy animals win simultaneous claims.
  for (const f of w.plants) {
    if (!ripe(w, f)) continue;
    const diners = w.animals.filter((a) => !a.hunter && !a.cargo && !a.rest && here(a.p, f.p));
    if (!diners.length) continue;
    diners.sort((a, b) => a.energy - b.energy || a.i - b.i);
    const a = diners.shift();
    f.ripe = w.t + (w.t % day < day / 2 ? 22 : 31);
    f.visits++;
    a.choice = f.key;
    a.cargo = true;
    a.energy = Math.min(100, a.energy + 21);
    a.meals++;
    a.spark = w.t;
    a.trip = {};
    notice(
      w,
      a.name + ' fed at ' + f.name + '.' + (diners.length ? ' ' + diners[0].name + ' missed out.' : ''),
      a.i,
      'meal',
      a.p
    );
  }
}
export function advance(w) {
  w.t++;
  for (const a of w.animals) {
    a.from = a.p;
    a.p = a.next;
    a.rest = Math.max(0, a.rest - 1);
    a.energy = Math.max(0, a.energy - (here(a.from, a.p) ? 0.36 : 0.87));
    if (a.hunter && here(a.p, den)) a.energy = Math.min(100, a.energy + 2);
    if (!here(a.p, a.from)) {
      a.track.push(a.p);
      if (a.track.length > 14) a.track.shift();
      if (a.cargo && Math.abs(a.p[0]) <= 2) a.trip[id(a.p)] = true;
    }
  }
  const h = w.animals[3];
  steal(w, h);
  for (const a of w.animals) if (!a.hunter) land(w, a);
  harvest(w);
  share(w);
  plan(w);
  for (const a of w.animals) {
    if (w.t % 4 === 0) {
      a.trend.push([a.energy, a.stage]);
      if (a.trend.length > 40) a.trend.shift();
    }
  }
}
export const stampShapes = { cell: [], w: [3], y: [1], gate: [1, 2, 3] };
export function footprint(p, tool) {
  return [p, ...(stampShapes[tool] ?? []).flatMap((k) => [at(p, k, -1), at(p, k, 1)])].filter(inside);
}
export function blockers(w, grid) {
  const trial = { grid };
  return w.animals.filter((a) => {
    const { g } = space(trial, a);
    return !g.fits(index(a.p)) || !g.fits(index(a.next));
  });
}
export function blocked(w, grid) {
  if (grid[id(home)] || grid[id(den)]) return 'Keep the nest and den clear.';
  if (w.plants.some((f) => grid[id(f.p)])) return 'A bloom grows here. Remove it first.';
  const stuck = blockers(w, grid);
  if (stuck.length) return 'That would overlap ' + stuck[0].name + '’s body or its next step.';
  return null;
}
// Return a reversible change to habitat only. No event has permission
// to move an animal, un-eat a meal or rewrite any earlier action.
export function edit(w, p, tool) {
  if (!inside(p) || p.length !== 4 || !p.every(Number.isInteger)) return 'Outside the lagoon.';
  if (tool === 'plant') {
    const old = w.plants.find((f) => here(f.p, p));
    if (old) {
      if (w.plants.length === 1) return 'Keep at least one bloom.';
      const slot = w.plants.indexOf(old);
      w.plants.splice(slot, 1);
      return record(w, { plant: old, slot }, 'Removed ' + old.name + ' bloom.', p);
    }
    if (w.plants.length >= 10) return 'Ten blooms already. Remove one first.';
    if (w.grid[id(p)] || here(p, home) || here(p, den))
      return 'Plant in open water away from the nest and den.';
    const key = w.nextFlower++;
    const f = flower(key, p);
    f.name = blooms.find((n) => w.plants.every((v) => v.name !== n));
    w.plants.push(f);
    return record(w, { remove: f.key }, 'Planted ' + f.name + ' bloom.', p);
  }
  const grid = w.grid.slice();
  const solid = tool === 'seal';
  const diff = [];
  for (const q of footprint(p, tool)) {
    const j = id(q);
    if (grid[j] !== Number(solid)) {
      diff.push([j, grid[j]]);
      grid[j] = Number(solid);
    }
  }
  if (!diff.length) return solid ? 'Coral already grows here.' : 'That passage is already open.';
  const message = blocked(w, grid);
  if (message) return message;
  w.grid = grid;
  return record(
    w,
    { diff },
    solid ? 'Grew a coral cell.' : 'Opened ' + diff.length + ' coral cell' + (diff.length > 1 ? 's.' : '.'),
    p
  );
}
function record(w, undo, text, p) {
  w.edits++;
  notice(w, text, null, 'edit', p);
  return undo;
}
export function undoEdit(w, undo) {
  if (undo.diff) {
    const grid = w.grid.slice();
    for (const [i, v] of undo.diff) grid[i] = v;
    const msg = blocked(w, grid);
    if (msg) return msg;
    w.grid = grid;
  } else if (undo.plant) w.plants.splice(undo.slot, 0, undo.plant);
  else w.plants = w.plants.filter((f) => f.key !== undo.remove);
  w.edits++;
  notice(w, 'Last habitat change reversed. Time moves on.', null, 'edit');
  return null;
}
