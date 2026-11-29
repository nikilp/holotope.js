import { describe, expect, it } from 'vitest';
import { createDuoprism } from '@holotope/core';
import {
  approximants,
  fourierMagnitude,
  potential,
  sampleProfile,
  startingPhase
} from '../../src/graded-phason/model.js';
import { checkSignal, lampAt, mismatch, newCrossing } from '../../src/graded-phason/crossing.js';
import { makeSurface, order, projectedVertex, traceRoute } from '../../src/torus-post/surface.js';

describe('graded phase in the notebook and the crossing', () => {
  it('restores the irrational trace and retains the fixed-slope control across orders', () => {
    for (const [i, [p, q]] of approximants.entries()) {
      for (const width of [4, 12, 32]) {
        const s = sampleProfile(i, width);
        expect(s.fixedError).toBeGreaterThan(1e-4);
        expect(s.gradedError).toBeLessThan(1e-12);
      }
      const r = 0.37;
      expect(potential(r, startingPhase + (p / q) * r)).toBeCloseTo(
        potential(r + q, startingPhase + (p / q) * (r + q)),
        12
      );
    }
    expect(sampleProfile(2, 12).fixedError).toBeCloseTo(0.4644469758872062, 12);
    expect(fourierMagnitude(new Float64Array(64).fill(1), 10)[0]).toBeCloseTo(1, 14);
    expect(() => fourierMagnitude(new Float64Array(16), 10)).toThrow();
  });
  it('requires a match first at the pier and then across the whole channel', () => {
    const initial = newCrossing();
    expect(checkSignal(initial)).toBe('pier');
    const aligned = { ...initial, offset: 6 };
    expect(checkSignal(aligned)).toBe('channel');
    const channel = { ...aligned, stage: 'channel' as const };
    expect(lampAt(channel, 0).lamp).toBe(lampAt(channel, 0).record);
    expect(mismatch(channel)).toBeGreaterThan(0.1);
    for (let rate = -4; rate <= 4; rate++)
      expect(checkSignal({ ...channel, rate })).toBe(rate === 2 ? 'arrived' : 'channel');
    expect(mismatch({ ...channel, rate: 2 })).toBeLessThan(1e-12);
    expect(newCrossing()).toEqual(initial);
  });
});

describe('the loop post', () => {
  it.each([
    [false, false],
    [true, false],
    [false, true],
    [true, true]
  ] as const)('walks actual edges when seams are %s, %s', (gold, blue) => {
    const s = makeSurface(gold, blue);
    expect(s.faces.length).toBe(order * order);
    expect(s.nodes.length).toBe((order + Number(gold)) * (order + Number(blue)));
    const sourceSquares = createDuoprism({ p: order, q: order }).cellsOfDim(2)[0]!;
    const sourceCorners = s.faces.flatMap(face => face.map(id => s.nodes[id]!.source));
    expect(sourceCorners).toEqual(Array.from(sourceSquares.indices));
    const edges = new Set<string>();
    for (const face of s.faces)
      face.forEach((v, i) => {
        const n = face[(i + 1) % face.length]!;
        edges.add(v + ',' + n);
        edges.add(n + ',' + v);
      });
    for (const route of ['gold', 'blue'] as const) {
      const t = traceRoute(s, route);
      expect(t.returns).toBe(!(route === 'gold' ? gold : blue));
      expect(t.ids.at(-1) === s.start).toBe(t.returns);
      expect(t.ids.length).toBe((t.returns ? order : order / 2) + 1);
      t.ids.slice(1).forEach((v, i) => expect(edges.has(t.ids[i] + ',' + v)).toBe(true));
    }
  });
  it('keeps coincident banks distinct in the source under camera rotation', () => {
    const s = makeSurface(true, false),
      first = s.nodes[0]!,
      last = s.nodes[order]!;
    expect(first.source).toEqual(last.source);
    expect(first.u).not.toEqual(last.u);
    const trace = traceRoute(s, 'gold');
    for (const angle of [-0.8, 0, 0.7]) {
      expect(projectedVertex(first, angle)).toEqual(projectedVertex(last, angle));
      expect(traceRoute(s, 'gold')).toEqual(trace);
    }
  });
});
