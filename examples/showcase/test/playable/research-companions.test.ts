import { describe, expect, it } from 'vitest';
import { createDuoprism, createSurfaceBoundary } from '@holotope/core';
import {
  approximants,
  fourierMagnitude,
  potential,
  sampleProfile,
  startingPhase
} from '../../src/graded-phason/model.js';
import { checkSignal, lampAt, mismatch, newCrossing, replayProfile } from '../../src/graded-phason/crossing.js';
import { inspectPostalSurface } from '../../src/torus-post/route-inspector.js';
import { makeSurface, order, projectedVertex } from '../../src/torus-post/surface.js';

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

  it('replays both inclusive endpoints and the winning trace against the same-rate-zero baseline', () => {
    const state = { stage: 'arrived', offset: 6, rate: 2 } as const;
    const profile = replayProfile(state);
    expect(profile.direct).toHaveLength(512);
    for (let i = 0; i < 512; i++) {
      const r = i * 12 / 511;
      expect(profile.direct[i]).toBe(lampAt(state, r).record);
      expect(profile.graded[i]).toBe(lampAt(state, r).lamp);
      expect(profile.fixed[i]).toBe(lampAt({ ...state, rate: 0 }, r).lamp);
    }
    expect(profile.period).toBe(512 * 12 / 511);
    expect(profile.fixedError).toBe(mismatch({ ...state, rate: 0 }));
    expect(profile.gradedError).toBe(mismatch(state));
    const shifted = { ...state, offset: 5, rate: 1 };
    expect(replayProfile(shifted).fixed[511]).toBe(lampAt({ ...shifted, rate: 0 }, 12).lamp);
    expect(replayProfile(shifted).graded[511]).not.toBe(profile.graded[511]);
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
      const t = s.traceRoute(route);
      expect(t.returns).toBe(!(route === 'gold' ? gold : blue));
      expect(t.ids.at(-1) === s.start).toBe(t.returns);
      expect(t.ids.length).toBe((t.returns ? order : order / 2) + 1);
      t.ids.slice(1).forEach((v, i) => expect(edges.has(t.ids[i] + ',' + v)).toBe(true));
    }
    const inspect = inspectPostalSurface(s);
    const boundary = createSurfaceBoundary(s.nodes.length, s.faces);
    const square = inspect('square');
    if (square.status !== 'bounds') throw Error('The reference square must have a filling');
    expect(square.filling.filter(value => value !== 0)).toEqual(Float64Array.of(1));
    const edgeChain = Float64Array.from(boundary.edges, ([tail, head]) => {
      const path = square.path.slice(1).map((next, i) => [square.path[i], next]);
      return Number(path.some(([a, b]) => a === tail && b === head))
        - Number(path.some(([a, b]) => a === head && b === tail));
    });
    expect(boundary.faceToEdge(square.filling)).toEqual(edgeChain);
    expect(inspect('gold').status).toBe(gold ? 'open' : 'winds');
    expect(inspect('blue').status).toBe(blue ? 'open' : 'winds');

    // This connected orientable grid has a one-dimensional 2-cycle space
    // only with both seams joined (all face coefficients equal).
    const rank1 = s.nodes.length - 1;
    const rank2 = s.faces.length - Number(!gold && !blue);
    expect(boundary.edges.length - rank1 - rank2).toBe(2 - Number(gold) - Number(blue));
    const welded = createSurfaceBoundary(order * order, s.faces.map(face => face.map(id => s.nodes[id]!.source)));
    expect(welded.edges).toHaveLength(512);
    expect(welded.edgeToVertex(welded.faceToEdge(new Float64Array(s.faces.length).fill(1))).every(x => x === 0)).toBe(true);
    const countBoundaryEdges = (chain: Float64Array) => chain.filter(value => value !== 0).length;
    expect(countBoundaryEdges(welded.faceToEdge(new Float64Array(s.faces.length).fill(1)))).toBe(0);
    expect(countBoundaryEdges(boundary.faceToEdge(new Float64Array(s.faces.length).fill(1))))
      .toBe(2 * order * (Number(gold) + Number(blue)));
  });
  it('keeps coincident banks distinct in the source under camera rotation', () => {
    const s = makeSurface(true, false),
      first = s.nodes[0]!,
      last = s.nodes[order]!;
    expect(first.source).toEqual(last.source);
    expect(first.u).not.toEqual(last.u);
    const trace = s.traceRoute('gold');
    for (const angle of [-0.8, 0, 0.7]) {
      expect(projectedVertex(first, angle)).toEqual(projectedVertex(last, angle));
      expect(s.traceRoute('gold')).toEqual(trace);
    }
  });
});
