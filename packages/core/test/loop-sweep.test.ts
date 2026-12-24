import { expect, it } from 'vitest';
import { tetrahedralizeLoopSweep } from '@holotope/core';

it('makes a closed skin with a collapsed rim and a cyclic seam, retaining the original owner', () => {
  // Four outer stations, two non-collapsed inner loops. Shared edges appear
  // in both orders. The only rim edges have collapsed endpoints.
  const input = [0, 1, 4, 4, 1, 5, 1, 2, 5, 5, 2, 3, 3, 4, 5, 3, 0, 4];
  const skin = tetrahedralizeLoopSweep(input, [
    [0, 0, 0],
    [1, 1, 1],
    [2, 2, 2],
    [3, 3, 3],
    [4, 5, 6],
    [7, 8, 9]
  ]);
  const stations = [0, 1, 2, 3, 4, 4, 4, 5, 5, 5];
  const faces = new Map<string, number>();
  expect(skin.indices.length).toBe(24 * 4);
  for (let i = 0; i < skin.indices.length; i += 4) {
    const tet = Array.from(skin.indices.slice(i, i + 4));
    expect(new Set(tet).size).toBe(4);
    const j = 3 * skin.tetToTriangle[i / 4]!;
    expect(new Set(tet.map((v) => stations[v]))).toEqual(new Set(input.slice(j, j + 3)));
    for (const v of tet) {
      const key = tet
        .filter((x) => x !== v)
        .sort()
        .join(',');
      faces.set(key, 1 + (faces.get(key) ?? 0));
    }
  }
  expect(faces.size).toBe(48);
  expect(new Set(faces.values())).toEqual(new Set([2]));
});
it('rejects inconsistent loop and station identities', () => {
  const loops = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8]
  ];
  for (const invalid of [
    [0, 1, 3],
    [0, 1, 1],
    [1, 2]
  ])
    expect(() => tetrahedralizeLoopSweep(invalid, loops)).toThrow();
  for (const invalid of [
    [8, 9, 10],
    [9, 9, 10],
    [9, 10],
    [9, 10, -1]
  ])
    expect(() => tetrahedralizeLoopSweep([0, 1, 3], [...loops, invalid])).toThrow();
});

it('triangulates every prism of three open stations consistently across opposite triangle orders', () => {
  const loops = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8]
  ];
  const skin = tetrahedralizeLoopSweep([2, 0, 1], loops);
  expect(skin.indices.length).toBe(3 * 3 * 4);
  expect(skin.indices).toEqual(tetrahedralizeLoopSweep([1, 0, 2], loops).indices);
  expect(Array.from(skin.indices.slice(0, 12))).toEqual([0, 3, 6, 7, 0, 3, 4, 7, 0, 1, 4, 7]);
});
