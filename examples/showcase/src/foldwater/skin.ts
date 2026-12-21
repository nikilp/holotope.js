import { tetrahedralizeLoopSweep } from '@holotope/core';

// The animal supplies a staggered footprint. Points at either tip share one
// station; keep its collapsed triangles out of both rendering paths.
export function raySkin(grid: number[][], loops: number[][]) {
  const ns = grid.length - 1,
    nb = grid[0]!.length - 1;
  const triangles: number[] = [],
    footprint: number[][][] = [];
  function triangle(a: number, b: number, c: number) {
    if (a === b || a === c || b === c) return;
    const ids = [a, b, c].sort((u, v) => u - v);
    triangles.push(...ids);
    footprint.push(ids.map((key) => loops[key]!));
  }
  for (let i = 0; i < ns; i++)
    for (let j = 0; j < nb; j++) {
      const a = grid[i]![j]!,
        b = grid[i]![j + 1]!,
        c = grid[i + 1]![j]!,
        d = grid[i + 1]![j + 1]!;
      if ((i + j) % 2) {
        triangle(a, b, d);
        triangle(a, c, d);
      } else {
        triangle(a, b, c);
        triangle(b, d, c);
      }
    }
  const { indices: tets } = tetrahedralizeLoopSweep(triangles, loops);
  return { tets, footprint };
}
