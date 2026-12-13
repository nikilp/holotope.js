// Per-workload timing evidence. This never selects a renderer.
export function stats(samples: number[]) {
  if (!samples.length || samples.some(x => !Number.isFinite(x) || x < 0))
    throw new Error('Invalid frame samples');
  const sorted = [...samples].sort((a, b) => a - b);
  const n = sorted.length;
  return {
    median: (sorted[Math.floor((n - 1) / 2)]! + sorted[Math.floor(n / 2)]!) / 2,
    p95: sorted[Math.ceil(0.95 * n) - 1]!,
  };
}

// Rotate through all permutations, including the reversed orders.
export function order(modes: string[], block: number) {
  if (modes.length === 2) return block % 2 ? [...modes].reverse() : [...modes];
  const start = Math.floor(block / 2) % modes.length;
  const result = [...modes.slice(start), ...modes.slice(0, start)];
  return block % 2 ? result.reverse() : result;
}

interface Run {
  name: string;
  regime: string;
  mode: string;
  block: number;
  wall: number[];
  offsets: number[];
}

interface Adapter {
  isFallbackAdapter?: boolean | null;
  vendor?: string | null;
  architecture?: string | null;
  description?: string | null;
}

export function hardwareReported(adapter: Adapter) {
  const name = [adapter.vendor, adapter.architecture, adapter.description].join(' ').trim();
  return adapter.isFallbackAdapter === false && name.length > 0 &&
    !/swiftshader|llvmpipe|software|lavapipe/i.test(name);
}

export function summarize(runs: Run[], adapter: Adapter, warm: number) {
  const groups = new Map<string, Run[]>();
  for (const r of runs) {
    const key = r.name + '/' + r.regime;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  }
  const rows = [];
  for (const group of groups.values()) {
    const { name, regime } = group[0]!;
    const modes = [...new Set(group.map(r => r.mode))];
    const byMode = (mode: string) => group.filter(r => r.mode === mode).sort((a, b) => a.block - b.block);
    const baseline = byMode('cpu');
    if (!baseline.length || modes.length < 2) throw new Error('Missing comparison');
    const cpu = stats(baseline.flatMap(r => r.wall));
    for (const mode of modes.filter(m => m !== 'cpu').sort()) {
      const blocks = byMode(mode);
      if (blocks.length !== baseline.length || blocks.some((r, i) => {
        const b = baseline[i]!;
        return b.block !== i || r.block !== i || r.wall.length !== b.wall.length ||
          r.offsets.length !== r.wall.length || b.offsets.length !== b.wall.length ||
          r.offsets.some((x, j) => x !== b.offsets[j]);
      })) throw new Error('Unpaired workload');
      const gpu = stats(blocks.flatMap(r => r.wall));
      const wins = blocks.filter((r, i) => stats(r.wall).median <= 0.85 * stats(baseline[i]!.wall).median).length;
      const misses = [];
      if (!hardwareReported(adapter)) misses.push('software or unknown adapter');
      if (blocks.length < 6 || warm < 5 || blocks.some(b => b.wall.length < 20)) misses.push('short run');
      if (cpu.median <= 0 || gpu.median <= 0) misses.push('timer resolution');
      if (wins * 6 < blocks.length * 5 || gpu.median > 0.85 * cpu.median) misses.push('median');
      if (gpu.p95 > cpu.p95 * 1.05) misses.push('p95');
      rows.push({ name, regime, mode, cpu, gpu, wins, blocks: blocks.length, misses });
    }
  }
  return rows;
}
