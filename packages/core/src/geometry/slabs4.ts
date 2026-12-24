import { dualFaceLattice4 } from './polarity.js';
import { buildRagged, type FaceLattice } from './face-lattice.js';

/** One origin-symmetric pair of halfspaces: |normal · x| ≤ bound. */
export interface IntegerSlab4 {
  /** Four integer coefficients, each in [-512, 512]. Not all zero. */
  readonly normal: ArrayLike<number>;
  /** Positive integer at most 512. Scale both sides to encode rational cuts. */
  readonly bound: number;
}

/** A full-dimensional polytope in R⁴. Vertex coordinates are rounded only after incidence is known. */
export interface SlabBody4 {
  /** Four consecutive coordinates per source vertex. No helper points. */
  readonly positions: Float64Array;
  /** Rank-four incidence suitable for tetrahedralizeLattice. */
  readonly lattice: FaceLattice;
}

/** A solid and its origin polar with dual face IDs at the two ends of the lattice. */
export interface SlabIntersection4 {
  /** Intersection of all supplied slabs. */
  readonly body: SlabBody4;
  /** Convex hull of the signed normals divided by their bounds. */
  readonly polar: SlabBody4;
  /** For each body facet (= polar vertex), signed one-based slab indices, including duplicates. */
  readonly facetSources: readonly (readonly number[])[];
  /** For each body vertex (= polar facet), all tight signed constraints, even tangent redundant ones. */
  readonly vertexSources: readonly (readonly number[])[];
}

function det3(a: number[], b: number[], c: number[]) {
  return (
    a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) -
    a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) +
    a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)
  );
}

type Plane = { normal: number[]; bound: number };

// Each cofactor row is a signed 4D cross product.
function cofactor(rows: readonly Plane[], i: number) {
  const sub = rows.filter((_, j) => j !== i);
  return [0, 1, 2, 3].map((k) => {
    const [a, b, c] = sub.map((s) => s.normal.filter((_, j) => j !== k));
    return ((i + k) % 2 ? -1 : 1) * det3(a!, b!, c!);
  });
}

function dot(a: readonly number[], b: readonly number[]) {
  return a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]! + a[3]! * b[3]!;
}

// Distinct facets sharing at least three extreme points meet in a polygon.
// Cutting that polygon by another facet exposes an edge or a vertex.
function lattice(count: number, cells: number[][]): FaceLattice {
  const facets = cells.map((row) => new Set(row));
  const polygons: number[][] = [],
    edges: number[][] = [],
    faceEdges: number[][] = [];
  const cellFaces = cells.map(() => [] as number[]);
  const edgeIds = new Map<string, number>();
  for (const [i, vertices] of cells.entries()) {
    for (let j = 0; j < i; j++) {
      const face = vertices.filter((v) => facets[j]!.has(v));
      if (face.length < 3) continue;
      const adjacent = new Map(face.map((v) => [v, new Map<number, number>()]));
      for (const facet of facets) {
        const pair = face.filter((v) => facet.has(v));
        if (pair.length !== 2) continue;
        const [a, b] = pair as [number, number];
        const key = pair.join(',');
        let id = edgeIds.get(key);
        if (id === undefined) {
          id = edges.length;
          edges.push(pair);
          edgeIds.set(key, id);
        }
        adjacent.get(a)!.set(b, id);
        adjacent.get(b)!.set(a, id);
      }
      const loop: number[] = [],
        ids: number[] = [];
      let v = face[0]!;
      do {
        const neighbors = adjacent.get(v)!;
        if (neighbors.size !== 2 || loop.length >= face.length) throw Error('Invalid facet cycle');
        const next = [...neighbors.keys()].find((w) => w !== loop[loop.length - 1])!;
        ids.push(neighbors.get(next)!);
        loop.push(v);
        v = next;
      } while (v !== face[0]);
      if (loop.length !== face.length) throw Error('Incomplete facet cycle');
      cellFaces[i]!.push(polygons.length);
      cellFaces[j]!.push(polygons.length);
      polygons.push(loop);
      faceEdges.push(ids);
    }
  }
  const layer = (rows: number[][]) => ({
    vertices: buildRagged(rows),
    typeId: new Uint16Array(rows.length)
  });
  return {
    rank: 4,
    vertexCount: count,
    layers: [undefined, layer(edges), layer(polygons), layer(cells)],
    boundary: [undefined, undefined, buildRagged(faceEdges), buildRagged(cellFaces)]
  };
}

/**
 * Intersect 4–20 integer slabs in R⁴, retaining the original planes through polarity.
 * Rejects a rank-deficient (unbounded) system. The positive bounds give a strict
 * interior point at zero. Intended for small interactive studies, not large hulls.
 * Cramer's numerators and denominator are bounded by 24·512⁴, and each dot
 * product by 96·512⁵, all safe integers. No tolerance or float-coordinate
 * welding determines topology. Downstream rendering and integration use Float64.
 *
 * @param slabs - Pairs of parallel cuts in source coordinates.
 * @returns Two face lattices, coordinates and signed incidence witnesses.
 */
export function intersectSlabs4(slabs: readonly IntegerSlab4[]): SlabIntersection4 {
  const n = slabs.length;
  if (n < 4 || n > 20) throw Error('intersectSlabs4: expected 4 to 20 slabs');
  // Snapshot before computing cofactors. Typed integer arrays would
  // truncate the fractional normal / bound when mapping polar vertices.
  const planes = slabs.map(({ normal: input, bound }) => {
    if (input.length !== 4) throw Error('intersectSlabs4: expected four normal coefficients');
    const normal = [input[0]!, input[1]!, input[2]!, input[3]!];
    if (
      !normal.some((x) => x !== 0) ||
      !normal.every((x) => Number.isInteger(x) && Math.abs(x) <= 512) ||
      !Number.isInteger(bound) ||
      bound < 1 ||
      bound > 512
    )
      throw Error('intersectSlabs4: invalid integer normal or bound');
    return { normal, bound };
  });
  const points: number[] = [],
    vertexSources: number[][] = [];
  const seen = new Set<string>();
  function visit(rows: Plane[]) {
    const first = cofactor(rows, 0);
    const d = dot(first, rows[0]!.normal);
    if (d === 0) return;
    const weights = [first, cofactor(rows, 1), cofactor(rows, 2), cofactor(rows, 3)];
    for (let mask = 0; mask < 16; mask++) {
      const p = [0, 0, 0, 0];
      for (let i = 0; i < 4; i++) {
        const b = rows[i]!.bound * ((mask >> i) & 1 ? 1 : -1) * Math.sign(d);
        for (let j = 0; j < 4; j++) p[j]! += weights[i]![j]! * b;
      }
      const active: number[] = [];
      let feasible = true;
      for (let i = 0; i < n; i++) {
        const s = planes[i]!;
        const a = dot(p, s.normal),
          b = s.bound * Math.abs(d);
        if (Math.abs(a) > b) {
          feasible = false;
          break;
        }
        if (Math.abs(a) === b) active.push(Math.sign(a) * (i + 1));
      }
      if (!feasible) continue;
      // Each active set contains four independent planes, hence fixes one point.
      const key = active.join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      points.push(...p.map((x) => x / Math.abs(d)));
      vertexSources.push(active);
    }
  }
  for (let a = 0; a < n - 3; a++)
    for (let b = a + 1; b < n - 2; b++)
      for (let c = b + 1; c < n - 1; c++)
        for (let d = c + 1; d < n; d++) visit([planes[a]!, planes[b]!, planes[c]!, planes[d]!]);
  if (!points.length) throw Error('intersectSlabs4: unbounded intersection');

  // Maximal nonempty exposed faces are precisely the facets. A redundant
  // plane can still touch an entire polygon; testing vertex count alone fails.
  const groups = new Map<string, { ids: number[]; sources: number[] }>();
  for (let i = 1; i <= n; i++)
    for (const id of [i, -i]) {
      const ids = vertexSources.flatMap((s, v) => (s.includes(id) ? [v] : []));
      if (ids.length < 4) continue;
      const key = ids.join(',');
      if (!groups.has(key)) groups.set(key, { ids, sources: [] });
      groups.get(key)!.sources.push(id);
    }
  const all = [...groups.values()];
  const facets = all.filter(
    (f) => !all.some((g) => g.ids.length > f.ids.length && f.ids.every((v) => g.ids.includes(v)))
  );
  const dualPoints: number[] = [];
  facets.forEach(({ sources }) => {
    const id = sources[0]!;
    const s = planes[Math.abs(id) - 1]!;
    dualPoints.push(...s.normal.map((x) => (Math.sign(id) * x) / s.bound));
  });
  const primal = lattice(
    vertexSources.length,
    facets.map((f) => f.ids)
  );
  return {
    body: { positions: Float64Array.from(points), lattice: primal },
    polar: { positions: Float64Array.from(dualPoints), lattice: dualFaceLattice4(primal) },
    facetSources: facets.map((f) => f.sources),
    vertexSources
  };
}
