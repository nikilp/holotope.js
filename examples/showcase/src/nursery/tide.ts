import { EllipsoidGridN, type GridPassageN } from '@holotope/core';

import type { P, Resident, Bay } from './model.js';
export const limit: P = [7, 2, 4, 3];
export const shape = limit.map((r) => 2 * r + 1);
export const cells = shape.reduce((a, b) => a * b);
export const id = ([x, y, z, w]: P) => x + 7 + 15 * (y + 2 + 5 * (z + 4 + 9 * (w + 3)));
export const position = (i: number): P =>
  limit.map((r, k) => {
    const n = shape[k]!,
      x = i % n;
    i = Math.floor(i / n);
    return x - r;
  }) as P;
export const index = (p: P) => p.map((x, i) => x + limit[i]!);
const inside = (p: P) => p.every((v, i) => Math.abs(v) <= limit[i]!);
export const editable = (p: P) => inside(p) && Math.abs(p[0]) <= 3;
const small: P = [0.41, 0.34, 0.42, 0.38],
  broad: P = [0.45, 0.36, 0.44, 0.68],
  tall: P = [0.45, 0.68, 0.43, 0.38];
const hunter: P = [0.67, 0.67, 0.67, 0.67];

function cast(): Resident[] {
  return [
    {
      name: 'Pip',
      start: [-5, 0, -1, 0],
      goal: [5, 0, -2, 0],
      color: '#79f9e2',
      size: small,
      hunter: false,
      speed: 1.9,
      delay: 0
    },
    {
      name: 'Luma',
      start: [-5, 0, 1, 0],
      goal: [5, 0, 2, 0],
      color: '#ffc86f',
      size: broad,
      hunter: false,
      speed: 1.9,
      delay: 0.65
    },
    {
      name: 'Hunter',
      start: [6, 0, 0, 0],
      goal: [-5, 0, 0, 0],
      color: '#ff786c',
      size: hunter,
      hunter: true,
      speed: 1.52,
      delay: 6
    }
  ];
}
export const levels = [
  'The hidden breach',
  'Growing wings',
  'The fork',
  'Deep water',
  'The last watch',
  'Wild reef',
  'Open water'
];
export function habitat(level: number, seed = 1): Bay {
  const reef = new Uint8Array(cells),
    actors = cast();
  const bay: Bay = {
    reef,
    actors,
    name: levels[level]!,
    text: '',
    budget: 1,
    pin: [0, 0, 0, 0],
    duration: 24,
    seed
  };
  function wall(x: number) {
    for (let i = 0; i < cells; i++) if (position(i)[0] === x) reef[i] = 1;
  }
  function open(x: number, y: number, z: number, w: number, axes: number[] = []) {
    const p: P = [x, y, z, w];
    reef[id(p)] = 0;
    for (const axis of axes)
      for (const d of [-1, 1]) {
        const q = p.slice() as P;
        q[axis] = q[axis]! + d;
        if (inside(q)) reef[id(q)] = 0;
      }
  }
  const hole = [1, 2, 3];
  if (level === 0) {
    wall(0);
    open(0, 0, 0, 2, hole);
    open(0, 0, -2, 0, [3]);
    bay.text = 'The nursery looks safe in 3D. Stop the hunter without cutting off the two feeding routes.';
  }
  if (level === 1) {
    wall(0);
    open(0, 0, 0, 0, hole);
    actors[0]!.size = tall;
    bay.text =
      'One opening serves everyone. Pip needs room along Y; Luma needs it along W. Leave both their wings clear.';
  }
  if (level === 2) {
    wall(0);
    open(0, 1, -2, -1, hole);
    open(0, -1, 2, 2, hole);
    actors[0]!.size = tall;
    bay.pin = [0, 1, -2, -1];
    bay.budget = 2;
    bay.text = 'Two mouths lead through the ridge. The hunter will switch routes after your first edit.';
  }
  if (level === 3) {
    wall(-2);
    wall(2);
    open(-2, 0, -1, 1, hole);
    open(2, 0, 1, -1);
    actors[0]!.size = tall;
    bay.budget = 2;
    bay.pin = [2, 0, 1, -1];
    bay.text = 'The far ridge has sealed around a pinhole. Carve two cells to let both youngsters through.';
    // Pip can use an existing vertical passage in a different lane.
    open(2, 0, -2, 1, [1]);
  }
  if (level === 4) {
    wall(-2);
    wall(2);
    open(-2, 0, -2, 1, hole);
    open(-2, 1, 2, -1, hole);
    open(2, 0, -2, -2, hole);
    open(2, -1, 2, 1, hole);
    actors[0]!.size = tall;
    actors[1]!.size = [0.45, 0.76, 0.4, 0.76];
    bay.budget = 6;
    bay.pin = [-2, 0, -2, 1];
    bay.text =
      'Luma now needs the four diagonal corners of a Y–W opening as well. Widen one passage in each ridge, then block the hunter.';
    for (const x of [-2, 2]) {
      const w = x < 0 ? 1 : -2;
      for (const y of [-1, 1]) open(x, y, -2, w + 1);
    }
    bay.duration = 29;
  }
  if (level === 5) {
    let rng = bay.seed >>> 0;
    const rnd = () => (rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 4294967296;
    const pick = (n: number) => Math.floor(rnd() * (n * 2 + 1)) - n;
    for (const x of [-2, 2]) {
      wall(x);
      for (const z of [-3, 0, 3]) {
        const y = pick(1),
          w = pick(2);
        open(x, y, z, w, hole);
        if (z === 0 && x < 0) bay.pin = [x, y, z, w];
      }
    }
    actors[0]!.size = tall;
    bay.budget = 3;
    bay.duration = 32;
    bay.text = 'Two ridges, six openings. Find a design that works with only three changes.';
  }
  if (level === 6) {
    bay.budget = Infinity;
    bay.duration = 30;
    bay.text =
      'Shape a bay of your own. Grow or carve freely. Stamp whole Y–W columns to build a ridge, then cut a passage.';
  }
  return bay;
}

export function trace(grid: EllipsoidGridN, a: Resident, lockW = false) {
  const route: GridPassageN | null = grid.route(index(a.start), index(a.goal), lockW ? [3] : []);
  if (!route) return null;
  return route.points.map((p) => p.map((x, i) => x - limit[i]!) as P);
}
export function evaluate(reef: Uint8Array, bay: Bay, lockW = false) {
  const routes = bay.actors.map((a) => {
    const grid = new EllipsoidGridN(shape, reef, a.size);
    const path = trace(grid, a, lockW);
    const arrival = path ? a.delay + ((path.length - 1) * (a.hunter ? 1 : 2)) / a.speed : Infinity;
    return { a, path, arrival, grid };
  });
  const threat = routes.find((r) => r.a.hunter)!;
  const end = Math.min(bay.duration, threat.arrival);
  const fed = routes.filter((r) => !r.a.hunter && r.arrival <= end);
  const safe = threat.arrival > bay.duration;
  return { routes, end, threat, safe, fed, won: safe && fed.length === 2 };
}
export type Plan = ReturnType<typeof evaluate>;
export type Trip = Plan['routes'][number];

// Time is a coordinate in a deterministic replay, not the W coordinate.
// Every return journey retraces its own shortest route. The timeline,
// overhead map and both orbit cameras sample the same state.
export function sample(trip: Trip, time: number) {
  const { a, path } = trip;
  const length = path ? path.length - 1 : 0;
  const f = Math.max(0, (time - a.delay) * a.speed);
  const back = !a.hunter && f >= length;
  const distance = Math.min(length, Math.max(0, back ? 2 * length - f : f));
  const j = Math.min(length - 1, Math.max(0, back ? Math.ceil(distance) - 1 : Math.floor(distance)));
  const left = path?.[j] ?? a.start,
    right = path?.[j + 1] ?? a.start;
  const pos = left.map((x, i) => x + (right[i]! - x) * (distance - j)) as P;
  const direction = right.map((x, i) => (back ? -1 : 1) * (x - left[i]!)) as P;
  const phase = !path
    ? 'blocked'
    : time < a.delay
      ? 'waiting'
      : time >= trip.arrival
        ? a.hunter
          ? 'breach'
          : 'home'
        : back
          ? 'return'
          : 'out';
  return { pos, direction, phase };
}

export function changes(reef: Uint8Array, base: Uint8Array) {
  let n = 0;
  for (let i = 0; i < cells; i++) if (reef[i] !== base[i]) n++;
  return n;
}
export function stamp(reef: Uint8Array, b: Bay, p: P, solid: boolean, column = false) {
  if (!editable(p)) return null;
  const next = reef.slice();
  if (column) {
    for (let y = -2; y <= 2; y++) for (let w = -3; w <= 3; w++) next[id([p[0], y, p[2], w])] = Number(solid);
  } else next[id(p)] = Number(solid);
  if (changes(next, b.reef) > b.budget) return null;
  return next;
}
