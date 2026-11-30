import { describe, expect, it } from 'vitest';
import { phiRing } from '@holotope/core';
import { createTileScene, sourceWeights, tileSection } from '../src/akn/tile-scene.js';
import { namedFlipFraction } from '../src/akn/flip-witness.js';

const before = createTileScene('before', false);
const after = createTileScene('after', false);
if (before.status !== 'regular-in-box' || after.status !== 'regular-in-box')
  throw Error('Expected reference solids');

describe('AKN inspector', () => {
  it('finds distinct fillings with the same shell by source address', () => {
    const outer = (scene: typeof before) =>
      scene.incidence.facets
        .filter((facet) => facet.owners.length === 1)
        .map((facet) =>
          facet.vertices
            .map((row) => scene.points[row]!.coefficients.join(','))
            .sort()
            .join(';')
        )
        .sort();
    expect(before.tiles).toHaveLength(4);
    expect(after.tiles).toHaveLength(4);
    expect(new Set([...before.tiles, ...after.tiles].map((tile) => tile.key)).size).toBe(8);
    expect(outer(before)).toHaveLength(12);
    expect(outer(after)).toEqual(outer(before));
    expect(createTileScene('singular', false)).toMatchObject({
      status: 'boundary-hit',
      boundaryCount: 240
    });
    const whole = createTileScene('after', true);
    expect(whole.status).toBe('regular-in-box');
    if (whole.status !== 'regular-in-box') throw Error('Expected finite tiles');
    expect(whole.tiles).toHaveLength(755);
  });

  it('certifies the named crossing inside its complementary dual face', () => {
    const { numerator, denominator, fraction } = namedFlipFraction();
    const expectedNumerator = { a: -90n, b: 56n },
      expectedDenominator = { a: 4n, b: -2n };
    expect(
      phiRing.compare(
        phiRing.mul(numerator, expectedDenominator),
        phiRing.mul(expectedNumerator, denominator)
      )
    ).toBe(0);
    expect(fraction).toBeCloseTo(0.7983738762488475, 13);
  });

  it.each([
    [0, 0, 1],
    [0.45, 0.2, 0.87]
  ])('reconstructs filled section picks for normal %j', (...normal) => {
    // Center the section through one tile so each normal cuts real geometry.
    const center = Array.from({ length: 3 }, (_, i) =>
      before.tiles[0]!.vertexRows.reduce((sum, row) => sum + before.points[row]!.parallel[i]! / 8, 0)
    );
    const offset = normal.reduce(
      (sum, value, i) => sum + (center[i]! * value) / Math.hypot(...normal),
      0
    );
    const { section, tileRows } = tileSection(before, normal, offset);
    expect(section.cellCount).toBeGreaterThan(0);
    for (const [triangle, tile] of tileRows.entries()) {
      const inside = [0.2, 0.3, 0.5];
      const weights = sourceWeights(section, triangle, inside);
      expect(weights.reduce((sum, [, weight]) => sum + weight, 0)).toBeCloseTo(1, 11);
      expect(weights.every(([id]) => before.tiles[tile]!.vertexRows.includes(id))).toBe(true);
      for (let axis = 0; axis < 3; axis++) {
        const expected = inside.reduce(
          (sum, weight, vertex) =>
            sum + weight * section.ambientPositions[3 * section.cells[3 * triangle + vertex]! + axis]!,
          0
        );
        const reconstructed = weights.reduce(
          (sum, [id, weight]) => sum + weight * before.points[id]!.parallel[axis]!,
          0
        );
        expect(reconstructed).toBeCloseTo(expected, 10);
      }
    }
    expect(tileSection(before, normal, 99).section.cellCount).toBe(0);
  });
});
