import { describe, expect, it } from 'vitest';
import {
  aknTilePatch,
  createAKNModelSet,
  phiRing,
  type AKNPhasonOffset,
  type ExactValue
} from '@holotope/core';

const axes = [0, 1, 2, 3, 4, 5];
const ring = phiRing;
const generators = axes.map((axis) =>
  createAKNModelSet().flat.perpendicularProjection.map((row) => row[axis]!)
);
const scale = (value: ExactValue, factor: bigint): ExactValue => ({
  a: value.a * factor,
  b: value.b * factor
});
const abs = (value: ExactValue) => (ring.sign(value) < 0 ? ring.neg(value) : value);
function determinant(u: readonly ExactValue[], v: readonly ExactValue[], w: readonly ExactValue[]) {
  return axes.slice(0, 3).reduce((sum, i) => {
    const j = (i + 1) % 3,
      k = (i + 2) % 3;
    return ring.add(sum, ring.mul(u[i]!, ring.sub(ring.mul(v[j]!, w[k]!), ring.mul(v[k]!, w[j]!))));
  }, ring.zero);
}

function dualKeys(shift: AKNPhasonOffset, radius: number): Set<string> {
  // Intersect the complementary dual face by Cramer's rule. This includes
  // rejected anchors and never looks up corners in the sampled vertex set.
  const tables = [];
  for (let a = 0; a < 4; a++)
    for (let b = a + 1; b < 5; b++)
      for (let c = b + 1; c < 6; c++) {
        const selected = [a, b, c];
        const [u, v, w] = axes.filter((i) => !selected.includes(i)).map((i) => generators[i]!);
        const limit = scale(abs(determinant(u!, v!, w!)), 7n);
        const step = shift.map((value, k) =>
          selected.reduce((sum, i) => ring.add(sum, scale(generators[i]![k]!, 7n)), scale(value, 2n))
        );
        tables.push({ selected, u: u!, v: v!, w: w!, limit, step });
      }
  const keys = new Set<string>();
  const anchor = new Array<number>(6).fill(0);
  function enumerate(axis: number) {
    if (axis < anchor.length) {
      for (let value = -radius; value <= radius; value++) {
        anchor[axis] = value;
        enumerate(axis + 1);
      }
      return;
    }
    const g = [0, 1, 2].map((k) =>
      anchor.reduce(
        (sum, coefficient, i) => ring.add(sum, scale(generators[i]![k]!, 14n * BigInt(coefficient))),
        ring.zero
      )
    );
    for (const { selected, u, v, w, limit, step } of tables) {
      if (selected.some((i) => anchor[i] === radius)) continue;
      const r = g.map((value, i) => ring.add(value, step[i]!));
      if (
        [determinant(r, v, w), determinant(u, r, w), determinant(u, v, r)].every(
          (value) => ring.compare(abs(value), limit) < 0
        )
      ) {
        keys.add('akn:rhombohedron:v1:' + anchor.join(',') + '|' + selected.join(','));
      }
    }
  }
  enumerate(0);
  return keys;
}

const offset = (x: number, y: number, z: number): AKNPhasonOffset => [
  ring.fromInt(x),
  ring.fromInt(y),
  ring.fromInt(z)
];

describe('AKN solid tile patch', () => {
  it.each([
    [1, 1001, 748],
    [2, 1008, 755]
  ])('matches exact dual-face ownership at shift %i', (x, sites, tiles) => {
    const shift = offset(x, 1, 2);
    for (const coefficientRadius of [1, 2]) {
      const patch = aknTilePatch({ coefficientRadius, phasonOffsetSevenths: shift });
      expect(patch.status).toBe('regular-in-box');
      if (patch.status !== 'regular-in-box') throw Error('Expected regular cut');
      expect(new Set(patch.tiles.map((tile) => tile.key))).toEqual(dualKeys(shift, coefficientRadius));
      expect(new Set(patch.tiles.map((tile) => tile.key)).size).toBe(patch.tiles.length);
      if (coefficientRadius === 2) {
        expect(patch.points).toHaveLength(sites);
        expect(patch.tiles).toHaveLength(tiles);
        expect(patch.tiles.filter((tile) => tile.kind === 'prolate')).toHaveLength(466);
      }
      for (const tile of patch.tiles)
        for (const [mask, row] of tile.vertexRows.entries()) {
          const corner = [...tile.base];
          tile.axes.forEach((axis, bit) => {
            if (mask & (1 << bit)) corner[axis]! += 1n;
          });
          expect(patch.points[row]!.coefficients).toEqual(corner);
        }
    }
  });

  it('retains singular point evidence without claiming a solid tiling', () => {
    const centered = aknTilePatch();
    const shifted = aknTilePatch({ phasonOffsetSevenths: offset(2, 2, 2) });
    expect(centered).toMatchObject({
      status: 'boundary-hit',
      boundaryCount: 240,
      candidateCount: 15625
    });
    expect(shifted).toMatchObject({ status: 'boundary-hit', boundaryCount: 60 });
    expect(centered).not.toHaveProperty('tiles');
    expect(shifted).not.toHaveProperty('tiles');
    expect(() => aknTilePatch({ coefficientRadius: 4 })).toThrow(RangeError);
    const remoteCut = aknTilePatch({ coefficientRadius: 1, phasonOffsetSevenths: offset(10_000, 0, 0) });
    expect(remoteCut).toMatchObject({ status: 'regular-in-box', tiles: [], points: [] });
  });
});
