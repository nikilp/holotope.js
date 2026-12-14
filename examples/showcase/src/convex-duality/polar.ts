import {
  buildRagged,
  raggedCount,
  raggedItem,
  solveLinearCoordinateConstraintsN,
  type FaceLattice,
  type RaggedIndexBuffer
} from '@holotope/core';

// These helpers operate on the complete regular Wythoff lattices in the
// exhibit. In particular, 3-cells are maximal facets. Helper vertices and
// the many tetrahedra covering each facet play no role in polarity.
function transpose(rows: RaggedIndexBuffer, count: number) {
  const columns = Array.from({ length: count }, () => [] as number[]);
  for (let i = 0; i < raggedCount(rows); i++) {
    for (const j of raggedItem(rows, i)) {
      if (!columns[j] || columns[j]!.includes(i)) throw Error('Invalid incidence');
      columns[j]!.push(i);
    }
  }
  return columns;
}

// The incident facets at a source edge form a polygon in the polar.
// Walk its edges in order so tetrahedralizeLattice can triangulate it.
function loop(ids: number[], edges: number[][]) {
  const remaining = ids.map((i) => edges[i]!);
  if (remaining.length < 3) throw Error('Incomplete polygon');
  const cycle = remaining.shift()!.slice();
  while (remaining.length) {
    const tail = cycle[cycle.length - 1]!;
    const next = remaining.findIndex((pair) => pair.includes(tail));
    if (next < 0) throw Error('Open polygon');
    const [a, b] = remaining.splice(next, 1)[0]!;
    cycle.push((a === tail ? b : a)!);
  }
  if (cycle.pop() !== cycle[0] || new Set(cycle).size !== cycle.length) throw Error('Invalid polygon');
  return cycle;
}

export function dualLattice(source: FaceLattice): FaceLattice {
  if (source.rank !== 4) throw Error('Expected a complete 4-polytope');
  const edges = source.layers[1]!.vertices;
  const faces = source.layers[2]!.vertices;
  const cells = source.layers[3]!.vertices;
  // Rank k on one side keeps its ID at rank 3-k on the other.
  const pairs = transpose(source.boundary[3]!, raggedCount(faces));
  if (pairs.some((pair) => pair.length !== 2))
    throw Error('Each polygon needs exactly two incident facets');
  const faceEdges = transpose(source.boundary[2]!, raggedCount(edges));
  const polygons = faceEdges.map((ids) => loop(ids, pairs));
  const cellFaces = transpose(edges, source.vertexCount);
  const facets = transpose(cells, source.vertexCount);
  const layer = (items: number[][]) => ({
    vertices: buildRagged(items),
    typeId: new Uint16Array(items.length)
  });
  return {
    rank: 4,
    vertexCount: raggedCount(cells),
    layers: [undefined, layer(pairs), layer(polygons), layer(facets)],
    boundary: [undefined, undefined, buildRagged(faceEdges), buildRagged(cellFaces)]
  };
}

export function polarVertices(
  source: FaceLattice,
  positions: Float64Array,
  center = new Float64Array(4)
) {
  if (source.rank !== 4 || center.length !== 4 || positions.length !== 4 * source.vertexCount)
    throw Error('Expected exactly the source vertices and center in R4');
  const points = positions.map((x, i) => x - center[i % 4]!);
  if (!points.every(Number.isFinite)) throw Error('Non-finite centered position');
  const facets = source.layers[3]!.vertices;
  const count = raggedCount(facets);
  const result = new Float64Array(count * 4);
  const seen = new Set<string>();
  const uses = new Uint32Array(source.vertexCount);
  for (let f = 0; f < count; f++) {
    const vertices = raggedItem(facets, f);
    const key = vertices.slice().sort().join(',');
    if (seen.has(key) || new Set(vertices).size !== vertices.length)
      throw Error('Duplicate facet or vertex');
    seen.add(key);
    // Solve x · y = 1 for all facet vertices. A unique compatible solution
    // means affine rank three, with y = outward unit normal / support once
    // every remaining vertex passes the strict half-space test.
    const rows = new Float64Array(4 * vertices.length);
    vertices.forEach((v, i) => {
      if (v >= source.vertexCount) throw Error('Missing facet vertex');
      uses[v]!++;
      rows.set(points.subarray(4 * v, 4 * v + 4), 4 * i);
    });
    const fit = solveLinearCoordinateConstraintsN(
      4,
      [
        {
          coefficients: rows,
          targets: new Float64Array(vertices.length).fill(1),
          rowCount: vertices.length
        }
      ],
      { rankTolerance: 1e-7 }
    );
    if (fit.rank !== 4 || fit.maxNormalizedResidual > 1e-9 || !fit.solution.every(Number.isFinite))
      throw Error('Facet ' + (f + 1) + ' is degenerate, nonplanar or too close to the center');
    for (let i = 0; i < source.vertexCount; i++) {
      if (vertices.includes(i)) continue;
      let dot = 0;
      for (let k = 0; k < 4; k++) dot += points[i * 4 + k]! * fit.solution[k]!;
      if (!(dot < 1 - 1e-9))
        throw Error('Expected a maximal supporting facet and a strictly interior center');
    }
    result.set(fit.solution, 4 * f);
  }
  if (uses.some((n) => n < 4)) throw Error('Incomplete boundary');
  return result;
}
