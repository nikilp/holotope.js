import { icosianToE8Integer, type DoubledE8Vector, type IcosianE8Data } from '@holotope/core';

export function indexE8Neighbourhood(data: IcosianE8Data) {
  const coordinates = data.roots.map(icosianToE8Integer);
  const keys = coordinates.map((root) => root.join(','));
  const rows = new Map(keys.map((key, row) => [key, row]));
  const neighbours = keys.map(() => new Set<number>());
  for (let i = 0; i < data.edges.length; i += 2) {
    const a = data.edges[i]!;
    const b = data.edges[i + 1]!;
    neighbours[a]!.add(b);
    neighbours[b]!.add(a);
  }
  return { coordinates, keys, rows, neighbours };
}

export function e8SquaredDistance(a: DoubledE8Vector, b: DoubledE8Vector): bigint {
  return a.reduce((sum, coordinate, i) => {
    const difference = coordinate - b[i]!;
    return sum + difference * difference;
  }, 0n) / 4n;
}

/** Select a nearby noncontact in the 3D display chart at the time of pinning. */
export function projectedNearMiss(
  row: number, positions: ArrayLike<number>, neighbours: ReadonlySet<number>
): number | null {
  const origin = row * 3;
  let closest: number | null = null;
  let best = Infinity;
  for (let i = 0; i < positions.length / 3; i++) {
    if (i === row || neighbours.has(i)) continue;
    const j = i * 3;
    const d = (positions[j]! - positions[origin]!) ** 2 +
      (positions[j + 1]! - positions[origin + 1]!) ** 2 +
      (positions[j + 2]! - positions[origin + 2]!) ** 2;
    if (d < best) {
      closest = i;
      best = d;
    }
  }
  return closest;
}
