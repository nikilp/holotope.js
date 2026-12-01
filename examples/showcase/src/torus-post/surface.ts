import { createDuoprism } from '@holotope/core';
import { order, type Route } from './preset.js';

export { order, type Route } from './preset.js';
export interface Node {
  u: number;
  v: number;
  source: number;
}
export interface Surface {
  nodes: Node[];
  faces: number[][];
  start: number;
  traceRoute(route: Route): { ids: number[]; returns: boolean };
}

// Each square is an edge × edge of two polygons in R⁴. A cut duplicates
// the vertices on one bank of a seam, preserving their embedded positions.
const solid = createDuoprism({ p: order, q: order });
const squares = solid.cellsOfDim(2)[0]!;

export function makeSurface(goldOpen: boolean, blueOpen: boolean): Surface {
  const width = order + Number(goldOpen),
    height = order + Number(blueOpen);
  const nodes: Node[] = [],
    faces: number[][] = [];
  const forward = { gold: new Map<number, number>(), blue: new Map<number, number>() };
  const id = (u: number, v: number) => (v % height) * width + (u % width);
  for (let v = 0; v < height; v++) {
    for (let u = 0; u < width; u++) nodes.push({ u, v, source: (v % order) * order + (u % order) });
  }
  for (let f = 0; f < squares.indices.length; f += 4) {
    const first = squares.indices[f]!,
      u = first % order,
      v = Math.floor(first / order);
    const a = id(u, v),
      b = id(u + 1, v),
      c = id(u + 1, v + 1),
      d = id(u, v + 1);
    faces.push([a, b, c, d]);
    forward.gold.set(a, b);
    forward.gold.set(d, c);
    forward.blue.set(a, d);
    forward.blue.set(b, c);
  }
  const start = id(order / 2, order / 2);
  function traceRoute(route: Route) {
    const ids = [start];
    const visited = new Set(ids);
    let from = start;
    while (true) {
      const next = forward[route].get(from);
      if (next === undefined) return { ids, returns: false };
      ids.push(next);
      if (visited.has(next)) return { ids, returns: next === start };
      visited.add(next);
      from = next;
    }
  }
  return { nodes, faces, start, traceRoute };
}

// Both seam copies of a vertex share this display position. The chart next
// to the projection distinguishes their identities even when pixels overlap.
export function projectedVertex(node: Node, angle: number) {
  const i = 4 * node.source,
    coordinates = solid.positions;
  const denominator = Math.SQRT2 - coordinates[i + 3]!;
  const x = coordinates[i]! / denominator,
    y = coordinates[i + 1]! / denominator;
  const z = coordinates[i + 2]! / denominator;
  const azimuth = -0.72,
    a = Math.cos(azimuth) * x - Math.sin(azimuth) * y;
  const b = Math.sin(azimuth) * x + Math.cos(azimuth) * y;
  return {
    x: a,
    y: b * Math.sin(angle) - z * Math.cos(angle),
    depth: b * Math.cos(angle) + z * Math.sin(angle)
  };
}
