import { describe, expect, it } from 'vitest';
import { linkRoundSphereN } from '../src/geometry/index.js';

const shell = { center: [0, 0, 0, 0], normal: [0, 0, 0, 1], radius: 1 };
const rect = (x: number) => [
  [2, 0, 0, -1],
  [x, 0, 0, -1],
  [x, 0, 0, 1],
  [2, 0, 0, 1],
];
const number = (path: number[][], s = shell) => {
  const result = linkRoundSphereN(path, s);
  return result.status === 'disjoint' ? result.linkingNumber : 'contact';
};

describe('linkRoundSphereN', () => {
  it('uses the same query for threading a hoop in 3D and a sphere in 4D', () => {
    const hoop = { center: [0, 0, 0], normal: [0, 0, 1], radius: 1 };
    expect(
      number(
        rect(0).map(([x, y, , w]) => [x!, y!, w!]),
        hoop,
      ),
    ).toBe(1);
    expect(linkRoundSphereN(rect(0), shell)).toEqual({
      status: 'disjoint',
      linkingNumber: 1,
      crossings: [{ edge: 1, t: 0.5, sign: 1 }],
    });
    expect(number(rect(0).map((p) => [...p.slice(0, 3), -1]))).toBe(0);
  });
  it('counts the closing edge and respects reversal and concatenation', () => {
    const path = rect(0);
    const reverse = [...path].reverse();
    expect(number([...path.slice(2), ...path.slice(0, 2)])).toBe(1);
    expect(number(reverse)).toBe(-1);
    expect(number(path, { ...shell, normal: [0, 0, 0, -3] })).toBe(-1);
    expect(number([...path, ...path])).toBe(2);
    expect(number([...path, path[0]!, ...reverse, reverse[0]!])).toBe(0);
  });
  it('is invariant under a simultaneous change of frame mixing all axes', () => {
    const basis = [
      [1, 1, 1, 1],
      [1, -1, 1, -1],
      [1, 1, -1, -1],
      [1, -1, -1, 1],
    ];
    const rotated = (p: number[]) => basis.map((row) => row.reduce((s, x, i) => s + (x * p[i]!) / 2, 0));
    const center = [-3, 7, 2, -8];
    for (const x of [0, 1, 1.125]) {
      const moved = rect(x).map((p) => rotated(p).map((x, i) => x + center[i]!));
      expect(number(moved, { center, normal: rotated(shell.normal), radius: 1 })).toBe(number(rect(x)));
    }
  });
  it('handles plane vertices, repeated points, and both directions of a touch', () => {
    const path = rect(0);
    path.splice(2, 0, [0.1, 0, 0, 0], [0.1, 0, 0, 0], [0.2, 0, 0, 0]);
    expect(number(path)).toBe(1);
    path.splice(4, 1, [0, 0, 0, -1]);
    expect(number(path)).toBe(1);
    expect(
      number([
        [0, 0, 0, -1],
        [0, 0, 0, 0],
        [0.2, 0, 0, -1],
      ]),
    ).toBe(0);
  });
  it('distinguishes coplanar cuts, tangencies and exterior segments', () => {
    const at = (y: number) => [
      [-2, y, 0, 0],
      [2, y, 0, 0],
      [2, y, 0, 1],
    ];
    expect(number(at(0))).toBe('contact');
    expect(number(at(1))).toBe('contact');
    expect(number(at(1 + Number.EPSILON))).toBe(0);
    expect(
      number([
        [1, 0, 0, 0],
        [2, 0, 0, 1],
        [3, 0, 0, 1],
      ]),
    ).toBe('contact');
  });
  it('keeps one-ulp distinctions even when squared radii underflow or overflow', () => {
    for (const k of [2 ** -900, 1, 2 ** 900]) {
      for (const x of [1 - Number.EPSILON, 1, 1 + Number.EPSILON]) {
        expect(
          number(
            rect(x).map((p) => p.map((v) => v * k)),
            { ...shell, radius: k },
          ),
        ).toBe(x < 1 ? 1 : x === 1 ? 'contact' : 0);
      }
    }
  });
  it('rejects malformed spheres and coordinates', () => {
    expect(() => number(rect(0), { ...shell, normal: [0, 0, 0, 0] })).toThrow();
    expect(() => number(rect(0), { ...shell, radius: 0 })).toThrow();
    expect(() => number(rect(NaN))).toThrow();
    expect(() => number(rect(0).slice(0, 2))).toThrow();
    expect(() => number(rect(0), { ...shell, center: [1, 2, 3] })).toThrow();
  });
});

it('reports the actual source edge and parameter of an asymmetric crossing', () => {
  const path = rect(0);
  path[2]![3] = 3;
  expect(linkRoundSphereN(path, shell)).toEqual({
    status: 'disjoint',
    linkingNumber: 1,
    crossings: [{ edge: 1, t: 0.25, sign: 1 }],
  });
  expect(linkRoundSphereN(rect(1), shell)).toEqual({ status: 'contact', edge: 1 });
});
