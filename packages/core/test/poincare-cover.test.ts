import { expect, it } from 'vitest';
import {
  create120CellCompiled,
  create600Cell,
  createFacetIncidenceN,
  createPoincareCover,
  phiRing,
  raggedItem
} from '../src/index.js';

const cover = createPoincareCover();
const { lattice, complex } = create120CellCompiled();
const incidence = createFacetIncidenceN({ lattice, cellDim: 3 });
const xyz = (v: number) => Array.from(complex.positions.subarray(4 * v + 1, 4 * v + 4));
const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0);

it('retains every source seam, its two owners and all five transported corner identities', () => {
  const seen = new Map<number, number>();
  const dual = create600Cell();
  const coordinates = cover.centres.flatMap((q) => q.map((x) => phiRing.toNumber(x) / 2));
  expect(coordinates).toHaveLength(480);
  coordinates.forEach((x, i) => expect(x).toBeCloseTo(dual.positions[i]!, 14));
  for (let c = 0; c < 120; c++) {
    const reached = new Set<number>();
    for (let f = 0; f < 12; f++) {
      const step = cover.cross(c, f);
      const back = cover.cross(step.to, step.entry);
      seen.set(step.pentagon, (seen.get(step.pentagon) ?? 0) + 1);
      reached.add(step.to);
      const facet = incidence.facets[step.pentagon]!;
      expect(facet.owners).toEqual([c, step.to].sort((a, b) => a - b));
      expect([...step.vertices].sort((a, b) => a - b)).toEqual(facet.vertices);
      expect(back.to).toBe(c);
      expect(back.pentagon).toBe(step.pentagon);
      expect(step.permutation).toEqual(cover.cross(0, f).permutation);
      expect(step.permutation.map((i) => back.vertices[i])).toEqual(step.vertices);
      expect(step.permutation.map((i) => back.permutation[i])).toEqual([0, 1, 2, 3, 4]);
      const cyclic = raggedItem(lattice.layers[2]!.vertices, step.pentagon);
      const order = step.vertices.map((v) => cyclic.indexOf(v));
      const deltas = order.map((slot, i) => (slot - order[(i + 4) % 5]! + 5) % 5);
      expect(deltas.every((x) => x === 1) || deltas.every((x) => x === 4)).toBe(true);
    }
    expect(reached.size).toBe(12);
  }
  expect(seen.size).toBe(720);
  expect([...seen.values()].every((n) => n === 2)).toBe(true);
});

it('pairs opposite faces by the same signed 36 degree twist, not an arbitrary inverse bijection', () => {
  for (let f = 0; f < 12; f++) {
    const step = cover.cross(0, f);
    const entry = cover.cross(0, step.entry);
    const n = cover.centres[step.to]!.slice(1).map(
      (v) => phiRing.toNumber(v) / 2 / Math.sin(Math.PI / 5)
    );
    const tangent = (v: number[]) => v.map((x, i) => x - n[i]! * dot(n, v));
    for (const [i, v] of step.vertices.entries()) {
      const a = xyz(v),
        b = xyz(entry.vertices[step.permutation[i]!]!);
      expect(dot(a, n)).toBeCloseTo(-dot(b, n), 13);
      const u = tangent(a),
        w = tangent(b);
      const cross = [0, 1, 2].map(
        (j) => u[(j + 1) % 3]! * w[(j + 2) % 3]! - u[(j + 2) % 3]! * w[(j + 1) % 3]!
      );
      expect(Math.atan2(dot(n, cross), dot(u, w))).toBeCloseTo(-Math.PI / 5, 13);
    }
  }
});

it('distinguishes balanced crossing orders and reaches every sheet by a minimal word', () => {
  expect(cover.lift([0, 1, 7, 6])).toEqual([0, 24, 52, 24, 0]);
  expect(cover.lift([0, 1, 6, 7])).toEqual([0, 24, 52, 42, 36]);
  expect(cover.shortestWord(36)).toEqual([3]);
  const counts = Array(6).fill(0);
  for (let c = 0; c < 120; c++) {
    const word = cover.shortestWord(c);
    counts[word.length]++;
    expect(cover.lift(word).at(-1)).toBe(c);
    expect(cover.lift([0, 1, 6, 7], c).at(-1)).not.toBe(c);
    for (const other of incidence.neighboursOf(c)) {
      expect(Math.abs(word.length - cover.shortestWord(other).length)).toBeLessThanOrEqual(1);
    }
    for (let face = 0; face < 12; face++) {
      const orbit = cover.lift(Array(10).fill(face), c);
      expect(orbit[10]).toBe(c);
      expect(new Set(orbit).size).toBe(10);
    }
  }
  expect(counts).toEqual([1, 12, 32, 42, 32, 1]);
});

it('rejects invalid ordinals even on an empty path and protects cached seam data', () => {
  expect(cover.lift([], 42)).toEqual([42]);
  for (const i of [-1, 0.1, NaN, Infinity, 120]) {
    expect(() => cover.lift([], i)).toThrow(RangeError);
    expect(() => cover.shortestWord(i)).toThrow(RangeError);
    expect(() => cover.cross(0, i)).toThrow(RangeError);
  }
  expect(() => cover.lift([2, 12])).toThrow(RangeError);
  expect(() => {
    (cover.cross(0, 0).vertices as number[])[0] = 4;
  }).toThrow();
  expect(() => {
    (cover.shortestWord(1) as number[]).pop();
  }).toThrow();
});
