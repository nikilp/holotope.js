import { e8IntegerRoots, icosianE8Data, icosianToE8Integer } from '@holotope/core';
import { expect, it } from 'vitest';
import { clasps, determinant, diagramBonds, gram, intersection, roots } from '../src/e8-plumbing/model.js';

it('identifies the simple roots of the lexicographic chamber by exact source key', () => {
  const positive = e8IntegerRoots().filter(v => v.find(x => x !== 0n)! > 0n);
  const decomposable = new Set(positive.flatMap(a => positive.map(b => a.map((x,i) => x + b[i]!).join(','))));
  const simple = positive.map(v => v.join(',')).filter(key => !decomposable.has(key));
  expect(roots.map(v => v.join(',')).sort()).toEqual(simple.sort());
  const shell = new Set(icosianE8Data().roots.map(v => icosianToE8Integer(v).join(',')));
  expect(roots.every(v => shell.has(v.join(',')))).toBe(true);
});

it('compares each framed-link entry with its independent lattice pairing', () => {
  expect(clasps).toHaveLength(7);
  expect(diagramBonds).toHaveLength(7);
  expect(intersection).toEqual(gram.map(row => row.map(value => -value)));
  expect(intersection.map((row,i) => row[i])).toEqual(Array(8).fill(-2n));
  expect(intersection[2]).toEqual([0n,1n,-2n,1n,0n,0n,0n,1n]);
  expect(determinant(intersection)).toBe(1n);
  expect(determinant(gram)).toBe(1n);
});
