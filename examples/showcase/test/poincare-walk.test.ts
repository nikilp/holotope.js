import { expect, it } from 'vitest';
import { create600Cell, icosianE8Data, icosianToE8Integer } from '@holotope/core';
import { contract, cover, decode, encode, replay, rootKeys, study } from '../src/poincare-walk/model.js';
import { chart, projected, seamDiagram } from '../src/poincare-walk/projection.js';

it('compares equal signed face counts, with and without a closed lift', () => {
  const undo = study('ABba'),
    commutator = study('ABab');
  expect(undo.balance).toEqual(Array(6).fill(0));
  expect(commutator.balance).toEqual(undo.balance);
  expect(undo.end).toBe(0);
  expect(undo.moves.map((m) => m.kind)).toEqual(['backtrack', 'backtrack']);
  expect(commutator.end).toBe(36);
  expect(commutator.shortest).toBe('D');
  expect(commutator.moves).toHaveLength(0);
  expect(() => contract(commutator.cells)).toThrow();
  const circuit = study('A'.repeat(10));
  expect(circuit.moves.some((m) => m.kind === 'expand')).toBe(true);
  expect(replay(circuit.cells, circuit.moves, 0)).toEqual(circuit.cells);
  expect(replay(circuit.cells, circuit.moves, circuit.moves.length)).toEqual([0]);
  expect(study('').cells).toEqual([0]);
  expect(encode(decode('ABCDEFabcdef'))).toBe('ABCDEFabcdef');
  for (const bad of ['q', 'abc;', 'a b', 'a'.repeat(33)]) expect(() => study(bad)).toThrow(RangeError);
});

it('contracts the rooted cycle of every directed edge using only actual 600-cell faces and spur deletions', () => {
  // Independent of replay() and the contraction algorithm's lower-link graph.
  const indices = create600Cell().cellsOfDim(2)[0]!.indices;
  const key = (triple: number[]) => triple.sort((a, b) => a - b).join(',');
  const faces = new Set<string>();
  for (let i = 0; i < indices.length; i += 3) faces.add(key(Array.from(indices.subarray(i, i + 3))));
  expect(faces.size).toBe(1200);
  let checked = 0;
  for (let v = 0; v < 120; v++)
    for (let f = 0; f < 12; f++) {
      const to = cover.cross(v, f).to;
      const back = [...cover.shortestWord(to)].reverse().map((k) => (k + 6) % 12);
      const path = [...cover.lift([...cover.shortestWord(v), f, ...back])];
      for (const { kind, at, via } of contract(path)) {
        if (at < 1 || at >= path.length) throw Error('Invalid move index');
        if (kind !== 'expand' && path[at] !== via) throw Error('Wrong removed corner');
        const left = path[at - 1]!,
          right = path[at + (kind === 'expand' ? 0 : 1)]!;
        if (kind === 'backtrack') {
          if (left !== right) throw Error('Not an inverse pair');
          path.splice(at, 2);
        } else {
          if (!faces.has(key([left, via, right]))) throw Error('Move outside the triangulation');
          if (kind === 'expand') path.splice(at, 0, via);
          else path.splice(at, 1);
        }
      }
      expect(path).toEqual([0]);
      checked++;
    }
  expect(checked).toBe(1440);
});

it('gives every projected centre a distinct pick and an exact unit-root address', () => {
  const data = icosianE8Data();
  const roots = data.roots
    .filter((_, i) => data.shells[i] === 'unit')
    .map((q) => icosianToE8Integer(q).join(','));
  expect([...rootKeys].sort()).toEqual(roots.sort());
  expect(new Set(rootKeys).size).toBe(120);
  const radii = new Map<string, number>();
  for (const p of projected) {
    const key = Math.hypot(...p).toFixed(8);
    radii.set(key, (radii.get(key) ?? 0) + 1);
  }
  expect([...radii.values()]).toEqual([30, 30, 30, 30]);
  expect(new Set(projected.map((p) => p.map((c) => c.toFixed(5)).join(','))).size).toBe(120);
  const visible = [...chart(0), ...chart(6)];
  expect(visible.map((p) => p.face).sort((a, b) => a - b)).toEqual(
    Array.from({ length: 12 }, (_, i) => i)
  );
  expect(visible.every((f) => f.polygon.flat().every(Number.isFinite))).toBe(true);
  // SVG y points down. Every numbered corner in the exit-side diagram
  // must turn clockwise by 36°, even several crossings from the home chart.
  for (let face = 0; face < 12; face++) {
    const { before, after } = seamDiagram(cover.cross(52, face));
    for (const [i, [x, y]] of before.entries()) {
      const [u, v] = after[i]!;
      expect(Math.atan2(x * v - y * u, x * u + y * v)).toBeCloseTo(Math.PI / 5, 12);
    }
  }
});
