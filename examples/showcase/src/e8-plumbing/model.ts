import type { DoubledE8Vector } from '@holotope/core';

// Doubled coordinates in one lexicographically positive chamber. In this basis
// the long horizontal chain is 1–7, with the short arm at root 3.
export const roots: readonly DoubledE8Vector[] = [
  [1n,-1n,-1n,-1n,-1n,-1n,-1n,1n],
  [0n,0n,0n,0n,0n,0n,2n,-2n],
  [0n,0n,0n,0n,0n,2n,-2n,0n],
  [0n,0n,0n,0n,2n,-2n,0n,0n],
  [0n,0n,0n,2n,-2n,0n,0n,0n],
  [0n,0n,2n,-2n,0n,0n,0n,0n],
  [0n,2n,-2n,0n,0n,0n,0n,0n],
  [0n,0n,0n,0n,0n,0n,2n,2n]
];

// Kirby & Melvin, Fig. 0.1. Independently transcribed attaching components
// in our labelled basis. Each positive clasp is a Hopf linking of two
// oriented unknots. Index 0 in this array corresponds to handle H1.
export const framings = [-2, -2, -2, -2, -2, -2, -2, -2] as const;
export const clasps = [[1,2], [2,3], [3,4], [4,5], [5,6], [6,7], [3,8]] as const;
export const intersection: bigint[][] = framings.map((value, i) => framings.map((_, j) => BigInt(i === j ? value : 0)));
for (const [a, b] of clasps) {
  intersection[a - 1]![b - 1] = 1n;
  intersection[b - 1]![a - 1] = 1n;
}

export const gram = roots.map(a => roots.map(b => {
  const dot = a.reduce((sum, value, i) => sum + value * b[i]!, 0n);
  if (dot % 4n !== 0n) throw Error('Nonintegral simple-root pairing');
  return dot / 4n;
}));
export const diagramBonds = gram.flatMap((row, i) =>
  row.flatMap((value, j) => j > i && value === -1n ? [[i, j] as const] : []));

// Cofactor expansion is small for this sparse eight-row fixture.
export function determinant(rows: readonly (readonly bigint[])[]): bigint {
  if (rows.length === 0) return 1n;
  return rows[0]!.reduce((sum, value, j) => {
    if (value === 0n) return sum;
    const minor = rows.slice(1).map(row => row.filter((_, k) => k !== j));
    return sum + (j % 2 ? -value : value) * determinant(minor);
  }, 0n);
}
