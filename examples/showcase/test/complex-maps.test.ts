import { OrthographicProjection, Rotor4, TransformN } from '@holotope/core';
import { ProjectedSurface3D } from '@holotope/three';
import { describe, expect, it } from 'vitest';
import { evaluateMap, maps, measureLoop, sampleGraph } from '../src/complex-maps/model.js';

describe('complex-map showcase', () => {
  it('distinguishes a double zero, a pole, a nearby zeta zero and an empty loop', () => {
    expect(measureLoop('square', [0, 0])).toBe(2);
    expect(measureLoop('square', [0.7, 0.6])).toBe(0);
    expect(measureLoop('reciprocal', [0, 0])).toBe(-1);
    expect(measureLoop('reciprocal', [0.47, 0])).toBeUndefined();
    expect(measureLoop('square', [0.47, 0])).toBeUndefined();
    expect(measureLoop('zeta', maps.zeta.center)).toBe(1);
    expect(Math.hypot(...evaluateMap('zeta', maps.zeta.center)!)).toBeLessThan(1e-12);
  });

  it('matches independent zeta values around the sample window', () => {
    // Reference values from the Euler-transformed alternating eta series,
    // divided by 1 - 2^(1-s). Its converged 96/192-term values agree to 5e-15.
    for (const [x, y, re, im] of [
      [0.64, 14.134725141734694, 0.10385021097037372, 0.015346549838896648],
      [0.20, 13.81, -0.15880403192415207, -0.34963964973117345],
      [0.82, 14.46, 0.22676871348100072, 0.23325443124440595]
    ] as const) {
      const value = evaluateMap('zeta', [x, y])!;
      expect(Math.hypot(value[0] - re, value[1] - im)).toBeLessThan(1e-12);
    }
  });

  it('stores both output coordinates and lifts a pick after an output-plane turn', () => {
    const source = sampleGraph('square', 6);
    const surface = new ProjectedSurface3D(source, new OrthographicProjection({ fromDim: 4 }));
    try {
      surface.update(new TransformN(4, Rotor4.fromPlane(2, 3, -Math.PI / 2)));
      const vertex = surface.faceVertices(0)[0];
      const offset = 4 * vertex;
      const x = source.positions[offset]!;
      const y = source.positions[offset + 1]!;
      const re = source.positions[offset + 2]!;
      const im = source.positions[offset + 3]!;
      expect([re, im]).toEqual([x * x - y * y, 2 * x * y]);
      const display = surface.geometry.getAttribute('position');
      expect(display.getZ(0)).toBeCloseTo(im, 6);
      const lift = surface.liftTrianglePoint(0, [display.getX(0), display.getY(0), display.getZ(0)]);
      expect(lift.kind).toBe('exact');
      if (lift.kind !== 'exact') return;
      expect(lift.point.data[0]).toBeCloseTo(x, 6);
      expect(lift.point.data[1]).toBeCloseTo(y, 6);
      expect(lift.point.data[2]).toBeCloseTo(im, 6);
      expect(lift.point.data[3]).toBeCloseTo(-re, 6);
    } finally {
      surface.dispose();
    }
  });

  it('keeps the reciprocal pole outside every rendered triangle', () => {
    const graph = sampleGraph('reciprocal');
    expect(evaluateMap('reciprocal', [0, 0])).toBeUndefined();
    const triangles = graph.groups[0]!.indices;
    expect(triangles.length).toBeGreaterThan(4000);
    for (let i = 0; i < triangles.length; i += 3) {
      const [a, b, c] = [triangles[i]! * 4, triangles[i + 1]! * 4, triangles[i + 2]! * 4];
      const x = graph.positions[a]!;
      const y = graph.positions[a + 1]!;
      const distance = (index: number) => Math.hypot(graph.positions[index]! - x, graph.positions[index + 1]! - y);
      const radius = Math.hypot(x, y);
      const reach = Math.max(distance(b), distance(c));
      if (radius - reach <= maps.reciprocal.poleMask) throw new Error('A triangle can reach the pole mask');
    }
  });
});
