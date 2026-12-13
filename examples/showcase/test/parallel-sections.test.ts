import { describe, expect, it } from 'vitest';
import { CellComplex, HyperplaneSlice4, sliceTetrahedraAmbient } from '@holotope/core';
import {
  buffers,
  incidence,
  offsets,
  ParallelSections,
  pose,
  solid
} from '../src/parallel-sections/model.js';
import { guide, project } from '../src/parallel-sections/view.js';

function equalBytes(a: Float64Array | Uint32Array, b: Float64Array | Uint32Array, n: number) {
  const bytes = (x: typeof a) => Buffer.from(x.buffer, x.byteOffset, x.BYTES_PER_ELEMENT * n);
  expect(bytes(a).equals(bytes(b))).toBe(true);
}

function compare(source: CellComplex, angles: number[]) {
  const model = new ParallelSections(source);
  const reference = buffers(model.size);
  const world = new Float64Array(source.positions.length);
  for (const angle of angles) {
    pose(angle).applyToPositions(source.positions, world, source.vertexCount);
    const w = world[3]!;
    for (const levels of [offsets(8, 0, 0.225), [w, w - 1e-9, w + 1e-9, 1.1], [0], [0, 0, 0.1, -0.75]]) {
      const cuts = model.update(angle, levels);
      expect(cuts).toHaveLength(levels.length);
      for (const [i, cut] of cuts.entries()) {
        const plane = HyperplaneSlice4.axisAligned(3, levels[i]!);
        const n = sliceTetrahedraAmbient(
          world,
          model.tets,
          plane,
          reference.points,
          1e-9,
          reference.owners,
          reference
        );
        expect(cut.triangles).toBe(n / 3);
        equalBytes(cut.points, reference.points, n * 4);
        equalBytes(cut.owners, reference.owners, n / 3);
        equalBytes(cut.edgeVertices, reference.edgeVertices, n * 2);
        equalBytes(cut.edgeParameters, reference.edgeParameters, n);
      }
    }
  }
}

describe('parallel sections', () => {
  for (const body of ['16', '120', '600'] as const) {
    it('retains source order, coordinates and edge witnesses for the ' + body + '-cell', () => {
      compare(solid(body), [0, 0.73, -1.12, Math.PI]);
    });
  }

  it('matches the full marcher for a dense range and near the snap threshold', () => {
    const p = new Float64Array([
      0, 0, -1, -1, 0, 0, -1, 1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, -1e-9, 0, 0, 0, 1e-9, 0, 0, 0,
      -1.0000000000000003e-9, 0, 0, 0, 0
    ]);
    compare(
      new CellComplex(4, p, [
        { dim: 3, kind: 'simplex', verticesPerCell: 4, indices: Uint32Array.of(0, 1, 2, 3, 4, 5, 6, 7) }
      ]),
      [0, 0.82]
    );
  });

  it('prepares once per pose, keeps view buffers separate and refreshes restored views', () => {
    const m = new ParallelSections(solid('600')),
      levels = offsets(8, 0, 0.225);
    const cuts = m.update(0, levels);
    expect(m.generation).toBe(1);
    expect(m.marches).toBe(8);
    expect(new Set(cuts.map((c) => c.points)).size).toBe(8);
    expect(cuts.some((c) => c.marched < m.size && c.triangles > 0)).toBe(true);
    m.update(0, levels);
    expect(m.marches).toBe(8);
    m.update(0, [1.2]);
    expect(m.marches).toBe(9);
    expect(m.generation).toBe(1);
    m.update(0.1, [1.2]);
    expect(m.update(0.1, levels).every((c) => c.generation === 2)).toBe(true);
    expect(m.marches).toBe(18);
  });

  it('tracks the pinned source across multiple cuts, a miss and a return', () => {
    const m = new ParallelSections(solid('600'));
    const levels = offsets(8, 0, 0.225);
    const cuts = m.update(0.38, levels);
    const id = guide(cuts.map((c) => project(c, -0.38, 0.32)));
    const hits = cuts.map((c) => incidence(c, id));
    expect(hits.filter((x) => x > 0).length).toBeGreaterThan(1);
    expect(incidence(m.update(0.38, [1.1])[0]!, id)).toBe(0);
    expect(m.update(0.38, levels).map((c) => incidence(c, id))).toEqual(hits);
  });
});
