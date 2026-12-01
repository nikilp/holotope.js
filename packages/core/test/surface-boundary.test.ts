import { describe, expect, it } from 'vitest';
import { createSurfaceBoundary } from '../src/geometry/index.js';

const canonical = (a: number, b: number) => a < b ? a + ',' + b : b + ',' + a;
const signs = (edges: readonly (readonly [number, number])[], chain: Float64Array) =>
  Object.fromEntries(edges.map(([a, b], i) => [canonical(a, b), chain[i]!]));
const dot = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  Array.from(a).reduce((sum, value, i) => sum + value * b[i]!, 0);

describe('signed polygon boundaries', () => {
  const loops = [[0, 1, 4, 3], [1, 2, 5, 4]];

  it('cancels shared edges and retains unused source vertices', () => {
    const boundary = createSurfaceBoundary(7, loops);
    expect(boundary.edges).toHaveLength(7);
    expect(signs(boundary.edges, boundary.faceToEdge([1, 1]))).toEqual({
      '0,1': 1, '1,4': 0, '3,4': -1, '0,3': -1, '1,2': 1, '2,5': 1, '4,5': -1
    });
    for (const coefficients of [[1, 0], [0, 1], [-4, 7]]) {
      expect(Array.from(boundary.edgeToVertex(boundary.faceToEdge(coefficients)))).toEqual(Array(7).fill(0));
    }
  });

  it('implements transposes and respects face orientation and vertex relabeling', () => {
    const boundary = createSurfaceBoundary(7, loops);
    const u = [3, 1, 4, 1, 5, 9, 2];
    const v = [2, -1, 6, 5, -3, 1, 4];
    const w = [3, -2];
    expect(dot(boundary.edgeToVertex(v), u)).toBe(dot(v, boundary.vertexToEdge(u)));
    expect(dot(boundary.faceToEdge(w), v)).toBe(dot(w, boundary.edgeToFace(v)));
    expect(Array.from(boundary.edgeToFace(boundary.vertexToEdge(u)))).toEqual([0, 0]);

    const original = signs(boundary.edges, boundary.faceToEdge(w));
    const reverse = createSurfaceBoundary(7, loops.map(loop => [...loop].reverse()));
    for (const [key, value] of Object.entries(signs(reverse.edges, reverse.faceToEdge(w)))) {
      expect(value).toBe(-original[key]!);
    }
    const permute = [3, 5, 0, 6, 2, 1, 4];
    const moved = createSurfaceBoundary(7, loops.map(loop => loop.map(id => permute[id]!)));
    const relabeled = signs(moved.edges, moved.faceToEdge(w));
    for (const [a, b] of boundary.edges) {
      const x = permute[a]!, y = permute[b]!;
      expect(relabeled[canonical(x, y)]).toBe((x < y ? 1 : -1) * original[canonical(a, b)]!);
    }
  });

  it('refuses malformed loops, coordinates supplied as IDs and invalid coefficients', () => {
    for (const loop of [[0, 1], [0, 1, 2, 0], [0, 1, 0, 2], [0, 1, 7], [0, 1, 2.5], Array<number>(3)])
      expect(() => createSurfaceBoundary(7, [loop])).toThrow(RangeError);
    expect(() => createSurfaceBoundary(-1, [])).toThrow(RangeError);
    const boundary = createSurfaceBoundary(3, [[0, 1, 2]]);
    expect(() => boundary.faceToEdge([Infinity])).toThrow(RangeError);
    expect(() => boundary.vertexToEdge([1, 2])).toThrow(RangeError);
    expect(() => boundary.edgeToFace(Array<number>(3))).toThrow(RangeError);
    expect(Array.from(createSurfaceBoundary(2, []).edgeToVertex([]))).toEqual([0, 0]);
  });
});
