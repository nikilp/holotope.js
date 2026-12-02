import { describe, expect, it } from 'vitest';
import { hopfBasePoint } from '@holotope/core';
import { describeReciprocal, linkForReciprocal, readReciprocalLink } from '../src/complex-hopf-link.js';
import { reciprocalProjective } from '../src/complex-maps/model.js';

describe('the selected reciprocal output', () => {
  it('round-trips both charts and the exact infinity sentinel', () => {
    for (const source of [[0, 0], [1e-6, 0], [-1e-6, 0], [1e-300, 0], [-1e-300, 0], [1, 1.25]] as const) {
      const toHopf = linkForReciprocal('hopf', source);
      const selection = readReciprocalLink(toHopf.split('?')[1]!);
      expect(selection?.source).toEqual(source);
      expect(selection?.output).toEqual([1, 0, ...source]);
      const returnUrl = linkForReciprocal('complex-maps', selection!.source);
      expect(readReciprocalLink(returnUrl.split('?')[1]!)).toEqual(selection);
      expect(describeReciprocal(source).includes('exact infinity')).toBe(source[0] === 0 && source[1] === 0);
      const input = [source[0], source[1], 1, 0] as const;
      expect(reciprocalProjective(reciprocalProjective(input))).toEqual(input);
      const [x, y, z] = hopfBasePoint(input);
      const output = hopfBasePoint(selection!.output);
      expect(Math.hypot(output[0] - x, output[1] + y, output[2] + z)).toBeLessThan(1e-15);
    }
  });

  it('rejects mismatched, nonfinite, ambiguous and underflowed handoffs', () => {
    for (const query of [
      'sre=1e-999&sim=0&chart=infinity', 'sre=1e-300&sim=0&chart=infinity',
      'sre=0&sim=0&chart=reverse&re=0&im=0', 'sre=0&sim=0&sre=1&chart=infinity',
      'sre=Infinity&sim=0&chart=infinity', 'sre=2&sim=0&chart=finite&re=0.5&im=0'
    ]) {
      expect(readReciprocalLink(query)).toBeNull();
    }
    expect(readReciprocalLink('')).toBeUndefined();
  });
});
