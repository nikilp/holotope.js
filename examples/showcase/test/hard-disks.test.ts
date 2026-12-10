import { expect, it } from 'vitest';
import { advanceFrame, frameDt, initialDisks, observe, radius, totals, type Disk } from '../src/hard-disks/model.js';

const disk = (id: number, x: number, y: number, vx: number, vy = 0): Disk => ({ id, x, y, vx, vy });
it('resolves two simultaneous seam collisions and uses the remaining flight', () => {
  const d = [disk(1, .034, .2, -.3), disk(2, .962, .2, .3),
    disk(3, .034, .8, -.3), disk(4, .962, .8, .3)];
  expect(advanceFrame(d)).toBe(2);
  expect(d.map(p => p.vx)).toEqual([.3,-.3,.3,-.3]);
  expect(d[0]!.x).toBeCloseTo(.034 + .3 * frameDt - (.072 - 2 * radius), 13);
});

it('exchanges only normal velocity in an oblique collision partway through a frame', () => {
  const t = frameDt / 2;
  const a = disk(1, .4 - .5*t, .4, .5);
  const b = disk(2, .4 + .6*2*radius, .4 + .8*2*radius - .1*t, 0, .1);
  // Unit normal (.6,.8) gives relative normal velocity .3 - .08 = .22.
  expect(advanceFrame([a,b])).toBe(1);
  expect(a.vx).toBeCloseTo(.5 - .22*.6, 13);
  expect(a.vy).toBeCloseTo(-.22*.8, 13);
  expect(b.vx).toBeCloseTo(.22*.6, 13);
  expect(b.vy).toBeCloseTo(.1 + .22*.8, 13);
  expect(a.x).toBeCloseTo(.4 + t*a.vx, 13);
});

it('keeps bin borders, overflow and empty cells consistent with source IDs', () => {
  const d = [disk(21,0,0,-.41), disk(4,.5,.5,0), disk(8,.99,.95,.4)];
  const { cells, velocity, cellArea } = observe(d, 2);
  expect(cells.map(b => b.ids)).toEqual([[21],[],[],[4,8]]);
  expect(cells[1]).toEqual({ ids: [], px: 0, py: 0 });
  expect(cells[3]!.ids.length / cellArea).toBe(8);
  expect([velocity[0]!.ids, velocity[5]!.ids, velocity[9]!.ids]).toEqual([[21],[4],[8]]);
});

it('conserves momentum and kinetic energy across a repeatable periodic replay', () => {
  const d = initialDisks(), repeat = initialDisks(), start = totals(d);
  let collisions = 0;
  for (let frame = 0; frame < 1200; frame++) {
    collisions += advanceFrame(d);
    advanceFrame(repeat);
    if (frame % 30) continue;
    const current = totals(d);
    for (const k of ['px','py','energy'] as const) expect(current[k]).toBeCloseTo(start[k], 12);
    for (const {x,y} of d) expect(x >= 0 && x < 1 && y >= 0 && y < 1).toBe(true);
    for (const [i,a] of d.entries()) for (const b of d.slice(i+1)) {
      const dx = a.x - b.x, dy = a.y - b.y;
      expect(Math.hypot(dx - Math.round(dx), dy - Math.round(dy))).toBeGreaterThan(2 * radius - 1e-12);
    }
    for (const n of [3,4,6]) {
      const {cells, velocity} = observe(d,n);
      for (const bins of [cells,velocity]) {
        expect(bins.flatMap(b => b.ids).sort((a,b) => a-b)).toEqual(d.map(d => d.id));
        expect(bins.reduce((s,b) => s+b.px,0)).toBeCloseTo(current.px,13);
        expect(bins.reduce((s,b) => s+b.py,0)).toBeCloseTo(current.py,13);
      }
    }
  }
  expect(collisions).toBeGreaterThan(100);
  expect(d).toEqual(repeat);
});
