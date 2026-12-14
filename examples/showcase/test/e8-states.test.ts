import { inflate, steps, squaredDistance, relationGroups } from '../src/e8-states/relations.js';
import { describe, expect, it } from 'vitest';
import { e8InnerProduct, icosianE8Data, phiRing } from '@holotope/core';
import { indexE8Neighbourhood } from '../src/e8-neighbourhood.js';
import { gramTable, digit, size, stride } from '../src/e8-states/model.js';

describe('five states of E8', () => {
  it('decodes all 125 valid bytes in least-significant-first order', () => {
    for (let x = 0; x < 125; x++) {
      expect(digit(x, 0) + 5 * digit(x, 1) + 25 * digit(x, 2)).toBe(x);
    }
  });

  it('recovers the exact Gram matrix, antipodes and all 240 histograms from 19,200 bytes', () => {
    const data = icosianE8Data();
    const { get, bytes, opposite } = gramTable(indexE8Neighbourhood(data));
    expect(bytes.byteLength).toBe(19200);
    expect(bytes.every((x) => x < 125)).toBe(true);
    for (let i = 0; i < size; i++) {
      const counts = [0, 0, 0, 0, 0];
      expect(opposite[opposite[i]!]).toBe(i);
      expect(get(i, opposite[i]!)).toBe(-2);
      let packed = 0;
      for (let j = 0; j < size; j++) {
        const exact = Number(e8InnerProduct(data.roots[i]!, data.roots[j]!));
        if (get(i, j) !== exact) throw Error('Mismatch at ' + i + ', ' + j);
        counts[exact + 2]!++;
        packed += (exact + 2) * 5 ** (j % 3);
        if (j % 3 === 2) {
          if (bytes[i * stride + Math.floor(j / 3)] !== packed) throw Error('Packed order');
          packed = 0;
        }
      }
      expect(counts).toEqual([1, 56, 126, 56, 1]);
    }
  });
});

describe('nine joint E8 relations', () => {
  const data = icosianE8Data();
  const { get } = gramTable(indexE8Neighbourhood(data));
  it('gives the same nine ordered groups, covering every partner once, for every pin', () => {
    for (let row = 0; row < size; row++) {
      const groups = relationGroups(data.roots, row, get);
      expect(groups.map((g) => [g.inner, g.product, g.members.length])).toEqual([
        [2, 0n, 1],
        [1, 1n, 56],
        [0, 1n, 14],
        [0, 4n, 70],
        [0, 5n, 42],
        [-1, 5n, 12],
        [-1, 9n, 20],
        [-1, 11n, 24],
        [-2, 16n, 1]
      ]);
      expect(new Set(groups.flatMap((g) => g.members)).size).toBe(size);
    }
  });
  it('matches both R4 distances and preserves the exact product at all seven powers', () => {
    const phi = (1 + Math.sqrt(5)) / 2;
    for (let i = 0; i < size; i++)
      for (let j = 0; j < size; j++) {
        function measured(p: Float64Array) {
          let d = 0;
          for (let k = 0; k < 4; k++) d += (p[4 * i + k]! - p[4 * j + k]!) ** 2;
          return d;
        }
        const x = squaredDistance(data.roots[i]!, data.roots[j]!);
        const norm = x.a * x.a + x.a * x.b - x.b * x.b;
        const p = measured(data.parallelPositions),
          q = measured(data.perpendicularPositions);
        for (const n of steps) {
          const v = inflate(x, n);
          if (
            v.product !== norm ||
            Math.abs(phiRing.toNumber(v.parallel) - p * phi ** (2 * n)) > 1e-12 ||
            Math.abs(phiRing.toNumber(v.perpendicular) - q * phi ** (-2 * n)) > 1e-12
          )
            throw Error('Fold mismatch at ' + [i, j, n]);
        }
      }
  });
  it('distinguishes two pairs of norm one and rejects bad exponents', () => {
    const d = (j: number) => squaredDistance(data.roots[0]!, data.roots[j - 1]!);
    expect(d(9)).toEqual({ a: 1n, b: 0n });
    expect(d(59)).toEqual(inflate(d(9), 1).parallel);
    expect(get(0, 8)).toBe(1);
    expect(get(0, 58)).toBe(0);
    for (const n of [-4, 0.1, Infinity, NaN]) expect(() => inflate(d(9), n)).toThrow(/step/);
  });
});
