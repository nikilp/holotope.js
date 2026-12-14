import { describe, expect, it } from 'vitest';
import { e8InnerProduct, icosianE8Data } from '@holotope/core';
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
