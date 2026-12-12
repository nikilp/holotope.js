import { describe, it, expect } from 'vitest';
import { SpectreTiling } from '../src/tiling/index.js';
import type { SpectreTile, SpectreBounds, SpectreKind } from '../src/tiling/index.js';
const key = (t: SpectreTile) => JSON.stringify(t.address);
describe('finite Spectre addresses', () => {
  it('every internal unit edge returns via the reported edge; all leaves have the same handedness', () => {
    const g = new SpectreTiling(2),
      tiles = g.query(g.bounds);
    expect(tiles).toHaveLength(71);
    expect(new Set(tiles.map(key)).size).toBe(71);
    let joined = 0;
    for (const t of tiles) {
      let area2 = 0;
      for (let i = 0; i < 14; i++) {
        const a = t.vertices[i]!,
          b = t.vertices[(i + 1) % 14]!;
        area2 += a[0] * b[1] - a[1] * b[0];
        expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeCloseTo(1, 10);
        const n = g.neighbour(t.address, i);
        if (!n) continue;
        joined++;
        expect(n.edge % 2).not.toBe(i % 2);
        const v = g.tile(n.address).vertices;
        expect(v[n.edge]).toEqual(b);
        expect(v[(n.edge + 1) % 14]).toEqual(a);
        expect(g.neighbour(n.address, n.edge)).toEqual({ address: t.address, edge: i });
      }
      expect(area2).toBeGreaterThan(0);
    }
    expect(joined).toBe(812);
  });
  it('pruned queries agree with a complete small patch and retain tile identity on overlaps', () => {
    const g = new SpectreTiling(3),
      full = g.query(g.bounds);
    expect(full).toHaveLength(559);
    for (const b of [
      [-9, -5, 6, 10],
      [0, -5, 7, 7],
      [0, 0, 0, 0]
    ] as SpectreBounds[]) {
      const expected = full.filter((t) => {
        const x = t.vertices.map((v) => v[0]),
          y = t.vertices.map((v) => v[1]);
        return (
          Math.min(...x) <= b[2] &&
          Math.max(...x) >= b[0] &&
          Math.min(...y) <= b[3] &&
          Math.max(...y) >= b[1]
        );
      });
      expect(g.query(b).map(key)).toEqual(expected.map(key));
    }
    const deep = new SpectreTiling(10),
      tiles = deep.query([-2, -2, 2, 2], 12);
    expect(tiles.length).toBeGreaterThan(0);
    for (const t of tiles) expect(deep.tile(JSON.parse(key(t)))).toEqual(t);
  });
  it('handles Mystic leaves, missing slots, finite boundaries and explicit budgets', () => {
    const g = new SpectreTiling(0, 'Gamma');
    const pair = g.query(g.bounds);
    expect(pair.map((t) => t.address.leaf)).toEqual([0, 1]);
    const one = new SpectreTiling(0),
      addr = one.query(one.bounds)[0]!.address;
    expect(one.neighbour(addr, 0)).toBeNull();
    expect(() => one.tile({ ...addr, leaf: 1 })).toThrow();
    expect(() =>
      new SpectreTiling(1, 'Gamma').tile({ root: 'Gamma', depth: 1, path: [2], leaf: 0 })
    ).toThrow();
    expect(() => g.tile(addr)).toThrow();
    expect(() => g.query(g.bounds, 1)).toThrow();
    expect(() => one.neighbour(addr, 14)).toThrow();
    expect(() => g.query([1, 0, 0, 1])).toThrow();
    expect(() => new SpectreTiling(11)).toThrow();
  });

  it('bounds the displayed vertices tightly across all roots and depths', () => {
    const kinds: SpectreKind[] = ['Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Phi', 'Psi'];
    for (const kind of kinds) {
      for (let depth = 0; depth <= 10; depth++) {
        const atlas = new SpectreTiling(depth, kind);
        const [left, bottom, right, top] = atlas.bounds;
        // Scan full small patches, then just the four outer strips of large
        // patches. Include vertices beyond the reported rectangle in both.
        const far = 1e6;
        const windows: SpectreBounds[] = depth <= 3 ? [[-far, -far, far, far]] : [
          [-far, -far, left + 0.01, far], [right - 0.01, -far, far, far],
          [-far, -far, far, bottom + 0.01], [-far, top - 0.01, far, far]
        ];
        const points = windows.flatMap(window => atlas.query(window).flatMap(tile => tile.vertices));
        const xs = points.map(v => v[0]), ys = points.map(v => v[1]);
        expect(atlas.bounds, kind + ' depth ' + depth).toEqual([
          Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)
        ]);
      }
    }
  });

  it('includes a touching viewport and excludes a gap inside the traversal padding', () => {
    const g = new SpectreTiling(0);
    const [tile] = g.query(g.bounds);
    const [x, y] = tile!.vertices.reduce((a, b) => a[0] >= b[0] ? a : b);
    expect(g.query([x, y, x, y])).toEqual([tile]);
    expect(g.query([x + 2e-7, y, x + 2e-7, y])).toEqual([]);
  });
});
