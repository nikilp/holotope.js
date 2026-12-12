import { expect, it } from 'vitest';
import { aknPatch } from '@holotope/core';
import { indexAKNRadii } from '../src/akn-crop.js';

it('scrubs in either direction without losing exact addresses or changing edge numbering', () => {
  for (const opts of [{}, {phasonOffsetSevenths: [
    { a: 1n, b: 0n }, { a: -1n, b: 0n }, { a: 2n, b: 0n }
  ]}] as const) {
    const crop = indexAKNRadii(aknPatch({ ...opts, coefficientRadius: 1, physicalRadius: 11 }));
    const saved = crop(4);
    for (const radius of [5.5, 1, 11, 4]) {
      const expected = aknPatch({ ...opts, coefficientRadius: 1, physicalRadius: radius });
      expect(crop(radius)).toEqual(expected);
      if (radius === 4) expect(saved).toEqual(expected);
    }
  }
});
