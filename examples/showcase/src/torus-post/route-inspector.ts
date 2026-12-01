import { createSurfaceBoundary, type SurfaceBoundary, type SurfaceEdgeUse } from '@holotope/core';
import { order, type Surface } from './surface.js';

export type InspectRoute = 'square' | 'gold' | 'blue';
const edgeKey = (a: number, b: number) => Math.min(a, b) + ',' + Math.max(a, b);

export function inspectPostalSurface(surface: Surface) {
  // Leave the single-square circuit clear of the post-office marker on the map.
  const squareCoordinate = order / 2 + 2;
  const square = surface.faces[(order + 1) * squareCoordinate]!;
  const boundary: SurfaceBoundary = createSurfaceBoundary(surface.nodes.length, surface.faces);
  const edgeIds = new Map(boundary.edges.map(([a, b], i) => [edgeKey(a, b), i]));
  const owners = boundary.edges.map((): { face: number; sign: SurfaceEdgeUse['sign'] }[] => []);
  boundary.faces.forEach((uses, face) => {
    for (const { edge, sign } of uses) owners[edge]!.push({ face, sign });
  });
  const exterior = boundary.faces.length;
  const dual = Array.from({ length: exterior + 1 }, (): { face: number; edge: number; sign: number }[] => []);
  for (const [edge, uses] of owners.entries()) {
    const first = uses[0]!;
    const second = uses[1] ?? { face: exterior, sign: -first.sign };
    if (uses.length > 2 || first.sign === second.sign) {
      throw Error('The postal surface requires oppositely oriented interior faces');
    }
    dual[first.face]!.push({ face: second.face, edge, sign: -first.sign });
    dual[second.face]!.push({ face: first.face, edge, sign: first.sign });
  }

  return function inspect(route: InspectRoute) {
    const path = route === 'square' ? [...square, square[0]!] : surface.traceRoute(route).ids;
    const chain = new Float64Array(boundary.edges.length);
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!, b = path[i]!;
      const edge = edgeIds.get(edgeKey(a, b));
      if (edge === undefined) throw Error('Postal route left the source mesh');
      chain[edge]! += a < b ? 1 : -1;
    }
    if (boundary.edgeToVertex(chain).some(value => value !== 0)) return { status: 'open', path } as const;

    // On this orientable square grid the face coefficients across an edge
    // differ by its signed route coefficient. Fix the exterior to zero, then
    // propagate differences. A contradictory cycle proves no filling exists.
    const fill = new Float64Array(dual.length).fill(NaN);
    for (const root of [exterior, ...boundary.faces.keys()]) {
      if (!Number.isNaN(fill[root])) continue;
      fill[root] = 0;
      const pending = [root];
      for (let i = 0; i < pending.length; i++) {
        const from = pending[i]!;
        for (const { face, edge, sign } of dual[from]!) {
          const value = fill[from]! + sign * chain[edge]!;
          if (Number.isNaN(fill[face])) {
            fill[face] = value;
            pending.push(face);
          } else if (fill[face] !== value) return { status: 'winds', path } as const;
        }
      }
    }
    const filling = fill.subarray(0, exterior);
    if (!boundary.faceToEdge(filling).every((value, edge) => value === chain[edge])) {
      throw Error('Computed filling does not reconstruct the route');
    }
    return { status: 'bounds', path, filling } as const;
  };
}

export type RouteInspection = ReturnType<ReturnType<typeof inspectPostalSurface>>;
