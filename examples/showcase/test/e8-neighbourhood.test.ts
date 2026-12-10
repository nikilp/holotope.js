import { e8IntegerRoots, icosianE8Data } from '@holotope/core';
import { describe, expect, it } from 'vitest';
import { e8SquaredDistance, indexE8Neighbourhood, projectedNearMiss } from '../src/e8-neighbourhood.js';

describe('exact E8 contact inspector', () => {
  const data = indexE8Neighbourhood(icosianE8Data());

  it('uses exact coordinate keys and admits precisely the norm-2 shell contacts', () => {
    expect(data.rows.size).toBe(240);
    const canonicalKeys = new Set(e8IntegerRoots().map((root) => root.join(',')));
    expect(new Set(data.keys)).toEqual(canonicalKeys);
    for (const [row, root] of data.coordinates.entries()) {
      const contacts = data.neighbours[row]!;
      expect(contacts.size).toBe(56);
      expect(data.rows.get(root.join(','))).toBe(row);
      const oracle = data.coordinates.flatMap((other, index) => {
        const d = root.reduce((sum, x, axis) => sum + (x - other[axis]!) ** 2n, 0n);
        return d === 8n ? [index] : [];
      });
      expect([...contacts].sort((a, b) => a - b)).toEqual(oracle);
    }
  });

  it('can find a false visual neighbour while leaving the exact contact set intact', () => {
    const row = 0, contacts = data.neighbours[row]!;
    const unrelated = data.coordinates.findIndex((_, i) => i !== row && !contacts.has(i));
    const display = Float32Array.from({ length: 3 * data.keys.length }, (_, i) => i);
    display.set([0, 1, 2], 3 * unrelated);
    const miss = projectedNearMiss(row, display, contacts);
    expect(miss).toBe(unrelated);
    expect(e8SquaredDistance(data.coordinates[row]!, data.coordinates[miss!]!)).toBeGreaterThan(2n);
  });
});
