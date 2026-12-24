import { describe, it, expect } from 'vitest';
import {
  create600Cell,
  convexSectionVolume3,
  intersectSlabs4,
  tetrahedralizeLattice,
  HyperplaneSlice4,
  ParallelSectionPlan4,
  sliceTetrahedraAmbient
} from '@holotope/core';

function compare(world: Float64Array, tets: Uint32Array, normal: number[], offsets: number[]) {
  const plan = new ParallelSectionPlan4(tets, 1e-9).prepare(world, normal);
  const points = new Float64Array(tets.length * 6);
  const owners = new Uint32Array(tets.length / 2);
  const edgeVertices = new Uint32Array(tets.length * 3);
  const edgeParameters = new Float64Array(owners.length * 3);
  const cuts = plan.slice(offsets);
  expect(cuts.length).toBe(offsets.length);
  for (const [i, cut] of cuts.entries()) {
    const plane = new HyperplaneSlice4({ normal, offset: offsets[i]! });
    const n = sliceTetrahedraAmbient(world, tets, plane, points, 1e-9, owners, {
      edgeVertices,
      edgeParameters
    });
    expect(cut.triangles).toBe(n / 3);
    for (const [a, b, length] of [
      [cut.points, points, 4 * n],
      [cut.owners, owners, n / 3],
      [cut.edgeVertices, edgeVertices, 2 * n],
      [cut.edgeParameters, edgeParameters, n]
    ] as const) {
      const active = (x: typeof a) => Buffer.from(x.buffer, x.byteOffset, x.BYTES_PER_ELEMENT * length);
      expect(active(a).equals(active(b))).toBe(true);
    }
  }
}

describe('parallel section plan', () => {
  it('matches unfiltered marching including oblique snaps, duplicates and cancellation', () => {
    const source = create600Cell({ radius: 1 });
    const tets = source.cellsOfDim(3)[0]!.indices;
    const normal = [1, 0.3, -2, 4];
    const p = source.positions;
    const h = new HyperplaneSlice4({ normal }).signedDistance(p[0]!, p[1]!, p[2]!, p[3]!);
    compare(p, tets, normal, [-2, h - 1e-9, h, h, h + 1e-9, 2]);
    compare(p, tets, normal, [h, 3, -0.7, 0, -2]);
    const q = new Float64Array([1e16, 1, -1e16, 0, 0, 0, 0, 0, 0, 1, 0, -1, 1, 0, -1, 0]);
    compare(q, Uint32Array.of(0, 1, 2, 3), [1, 1, 1, 1], [0.1, 0.2, 0.3]);
  });
  it('snapshots inputs, refreshes on prepare, and reuses only matching slots', () => {
    const indices = Uint32Array.of(0, 1, 2, 3);
    const p = Float64Array.of(0, 0, 0, -1, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1);
    const plan = new ParallelSectionPlan4(indices).prepare(p);
    indices.fill(0);
    for (let i = 3; i < p.length; i += 4) p[i] = 2;
    const cuts = plan.slice([0, 0.4]);
    expect(cuts[0]!.triangles).toBe(1);
    expect(cuts[0]!.points).not.toBe(cuts[1]!.points);
    expect(plan.slice([0, 3])[1]!.triangles).toBe(0);
    expect(plan.marches).toBe(3);
    expect(plan.prepare(p).slice([0])[0]!.triangles).toBe(0);
    expect(plan.rangeOf(0)).toEqual([2, 2]);
    expect(plan.prepare(p, [1, 0, 0, 0]).slice([0.2])[0]!.triangles).toBe(1);
    expect(plan.generation).toBe(3);
  });
  it('rejects malformed requests before replacing a good snapshot', () => {
    expect(() => new ParallelSectionPlan4(Uint32Array.of(4))).toThrow();
    const plan = new ParallelSectionPlan4(Uint32Array.of(0, 1, 2, 3));
    expect(() => plan.slice([0])).toThrow();
    const p = new Float64Array(16);
    plan.prepare(p);
    expect(() => plan.prepare(p, [0, 0, 0, 0])).toThrow();
    expect(() => plan.prepare(p.subarray(4))).toThrow();
    expect(() => plan.slice([1, NaN])).toThrow();
    expect(plan.generation).toBe(1);
    expect(plan.marches).toBe(0);
    expect(plan.slice([1])[0]!.triangles).toBe(0);
  });
});

it('does not snap a small body or a near-facet cut by default', () => {
  const { body, polar } = intersectSlabs4(
    [0, 1, 2, 3].map((i) => ({ normal: [0, 1, 2, 3].map((j) => +(i === j)), bound: 1 }))
  );
  const box = tetrahedralizeLattice(body.lattice, body.positions);
  const plan = new ParallelSectionPlan4(box.indices).prepare(box.positions);
  const cuts = plan.slice([-1 + 5e-10, 1 + 5e-10]);
  expect(convexSectionVolume3(cuts[0]!)).toBeCloseTo(8, 10);
  expect(cuts[1]!.triangles).toBe(0);
  const small = tetrahedralizeLattice(polar.lattice, polar.positions);
  const tiny = new ParallelSectionPlan4(small.indices).prepare(small.positions.map((x) => 1e-8 * x));
  expect(convexSectionVolume3(tiny.slice([5e-10])[0]!) / 1e-24).toBeCloseTo((4 / 3) * 0.95 ** 3, 11);
});
