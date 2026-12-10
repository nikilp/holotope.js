import { describe, expect, it } from 'vitest';
import { inspectSections, measure } from '../src/topology-sections/model.js';
describe('source topology through a section', () => {
  it('recovers the three closed convex boundaries, then opens the source', () => {
    const m = inspectSections();
    expect(m.stats.map((s) => s.betti)).toEqual([
      [1, 0, 0, 0, 1],
      [1, 0, 0, 1],
      [1, 0, 1]
    ]);
    expect(m.stats.map((s) => s.boundary.length)).toEqual([0, 0, 0]);
    for (let missing = 0; missing < 6; missing++) {
      const h = inspectSections(missing);
      expect(h.stats[0]!.betti).toEqual([1, 0, 0, 0, 0]);
      expect(h.stats[0]!.boundary.length).toBe(5);
      for (let i = 0; i < h.b.cellCount; i++) {
        const t = h.trace(i);
        expect(t.parent).not.toBe(missing);
        const facet = h.source.indices.slice(h.ids.indexOf(t.parent) * 5, h.ids.indexOf(t.parent) * 5 + 5);
        for (const w of t.weights) {
          expect(w.reduce((s, p) => s + p.weight, 0)).toBeCloseTo(1, 12);
          expect(w.every((p) => facet.includes(p.id))).toBe(true);
        }
      }
    }
  });
  it('counts the closure of cells, including disconnected input and empty sections', () => {
    const f = measure({
      dim: 2,
      kind: 'simplex',
      verticesPerCell: 3,
      indices: Uint32Array.of(8, 2, 3, 4, 5, 9)
    });
    expect(f.betti).toEqual([2, 0, 0]);
    expect(f.boundary).toHaveLength(6);
    const m = inspectSections(-1, 2);
    expect(m.b.cellCount).toBe(0);
    expect(m.stats[2]!.f).toEqual([0, 0, 0]);
    expect(() => m.trace(0)).toThrow();
  });

  it('keeps fixture facet F2 through a change in triangle order and distinguishes missing and removed', () => {
    const original = inspectSections(-1, 0.031);
    const next = inspectSections(-1, 0.080);
    expect(original.trace(7).parent).toBe(2);
    expect(next.trace(7).parent).toBe(1);
    const pin = next.pinnedFacet(2);
    expect(pin.kind).toBe('present');
    expect(pin.triangles).toHaveLength(3);
    expect(pin.triangles.every((i) => next.trace(i).parent === 2)).toBe(true);
    expect(inspectSections(-1, 0.65).pinnedFacet(2)).toEqual({ kind: 'missed', triangles: [] });
    expect(inspectSections(2, 0.080).pinnedFacet(2)).toEqual({ kind: 'removed', triangles: [] });
  });
});
