import { describe, expect, it } from 'vitest';
import { order, stats, summarize } from '../src/slicer-study/readiness.js';

const device = { isFallbackAdapter: false, vendor: 'apple' };
function blocks() {
  const rows = [];
  for (let i = 0; i < 6; i++)
    for (const mode of ['cpu', 'fixed'])
      rows.push({
        name: 'fixture', regime: 'dense', mode, block: i,
        offsets: Array.from({ length: 20 }, (_, j) => j),
        wall: new Array<number>(20).fill(mode === 'cpu' ? 10 : 8),
      });
  return rows;
}

describe('GPU comparison', () => {
  it('balances mode order and reverses pairs', () => {
    const modes = ['cpu', 'fixed', 'indirect'];
    const orders = Array.from({ length: 6 }, (_, i) => order(modes, i).join('/'));
    expect(new Set(orders).size).toBe(6);
    expect(order(['cpu', 'vertex'], 1)).toEqual(['vertex', 'cpu']);
  });

  it('uses nearest-rank p95 and rejects non-finite samples', () => {
    expect(stats(Array.from({ length: 20 }, (_, i) => i + 1))).toEqual({ median: 10.5, p95: 19 });
    expect(() => stats([0.5, NaN])).toThrow();
  });

  it('checks paired blocks, not just the pooled median', () => {
    const runs = blocks();
    runs[1]!.wall.fill(9);
    expect(summarize(runs, device, 8)[0]).toMatchObject({ wins: 5, misses: [] });
    runs[3]!.wall.fill(9);
    expect(summarize(runs.reverse(), device, 8)[0]).toMatchObject({ wins: 4, misses: ['median'] });
  });

  it('holds a fast path with a tail regression, short run or software renderer', () => {
    const runs = blocks();
    runs[1]!.wall.fill(11, 0, 7);
    expect(summarize(runs, device, 8)[0]!.misses).toEqual(['p95']);
    expect(summarize(blocks(), device, 0)[0]!.misses).toContain('short run');
    for (const adapter of [{}, { isFallbackAdapter: false }, { ...device, isFallbackAdapter: true },
      { ...device, architecture: 'swiftshader' }, { ...device, description: 'llvmpipe' }])
      expect(summarize(blocks(), adapter, 8)[0]!.misses).toContain('software or unknown adapter');
  });

  it('rejects differing sweeps, missing blocks and duplicate pairs', () => {
    const runs = blocks();
    expect(() => summarize(runs.slice(1), device, 8)).toThrow('Unpaired workload');
    expect(() => summarize([...runs, runs[0]!, runs[1]!], device, 8)).toThrow('Unpaired workload');
    runs[1]!.offsets.reverse();
    expect(() => summarize(runs, device, 8)).toThrow('Unpaired workload');
  });
});
