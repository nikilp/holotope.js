import { describe, expect, it } from 'vitest';
import { aknTilePatch, compareAKNTileCuts, type AKNPhasonOffset } from '../src/lattice/index.js';

const offset = (x: bigint): AKNPhasonOffset => [{ a: x, b: 0n }, { a: 1n, b: 0n }, { a: 2n, b: 0n }];
const before = offset(1n), after = offset(2n);

describe('AKN endpoint differences', () => {
  it.each([
    { coefficientRadius: 1, counts: [100, 30, 22] },
    { coefficientRadius: 2, counts: [542, 206, 213] }
  ])('uses stable tiles and lattice addresses at radius $coefficientRadius', ({ coefficientRadius, counts }) => {
    const forward = compareAKNTileCuts({ coefficientRadius, before, after });
    const reverse = compareAKNTileCuts({ coefficientRadius, before: after, after: before });
    const identity = compareAKNTileCuts({ coefficientRadius, before, after: before });
    expect(forward.status).toBe('compared');
    if (forward.status !== 'compared' || reverse.status !== 'compared' || identity.status !== 'compared')
      throw Error('Expected regular endpoints');
    expect([forward.tiles.retained.length, forward.tiles.removed.length, forward.tiles.added.length]).toEqual(counts);
    for (const entry of ['tiles', 'sites'] as const) {
      const { retained, added, removed } = forward[entry];
      expect(reverse[entry]).toEqual({ retained, removed: added, added: removed });
      expect(identity[entry]).toEqual({ retained: [...retained, ...removed].sort(), added: [], removed: [] });
    }
    const patch = aknTilePatch({ coefficientRadius, phasonOffsetSevenths: after });
    if (patch.status !== 'regular-in-box') throw Error('Expected regular destination');
    const actualSiteRowsReversed = patch.points.map(point => point.coefficients.join(',')).reverse();
    expect([...forward.sites.retained, ...forward.sites.added].sort()).toEqual(actualSiteRowsReversed.sort());
    expect([...forward.tiles.retained, ...forward.tiles.added].sort()).toEqual(patch.tiles.map(tile => tile.key).reverse().sort());
    if (coefficientRadius === 2) {
      expect([forward.sites.retained.length, forward.sites.removed.length, forward.sites.added.length])
        .toEqual([932, 69, 76]);
    }
  });

  it('returns positive boundary evidence even for identical singular endpoints', () => {
    expect(compareAKNTileCuts({ coefficientRadius: 1, after })).toEqual({
      status: 'boundary-hit', beforeBoundarySites: expect.any(Number), afterBoundarySites: 0
    });
    const result = compareAKNTileCuts({ coefficientRadius: 1 });
    expect(result.status).toBe('boundary-hit');
    if (result.status !== 'boundary-hit') throw Error('Expected singular endpoints');
    expect(result.beforeBoundarySites).toBeGreaterThan(0);
    expect(result.afterBoundarySites).toBe(result.beforeBoundarySites);
    expect(() => compareAKNTileCuts({ coefficientRadius: 0, before, after })).toThrow();
  });
});
