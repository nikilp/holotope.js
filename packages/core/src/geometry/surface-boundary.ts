/** One directed edge in a signed face boundary. */
export interface SurfaceEdgeUse {
  /** Index into the boundary operator's edge list. */
  readonly edge: number;
  /** +1 when the face follows the canonical edge, −1 when it reverses it. */
  readonly sign: 1 | -1;
}

/** Sparse signed incidence of an ordered polygon mesh. */
export interface SurfaceBoundary {
  /** Ordered pairs [tail, head], with the smaller vertex ID first. */
  readonly edges: readonly (readonly [number, number])[];
  /** Signed edge uses per face, in supplied loop order. */
  readonly faces: readonly (readonly SurfaceEdgeUse[])[];
  /** B₁: take the boundary of edge coefficients at source vertices. */
  edgeToVertex(coefficients: ArrayLike<number>): Float64Array;
  /** B₁ᵀ: take the difference between head and tail values. */
  vertexToEdge(coefficients: ArrayLike<number>): Float64Array;
  /** B₂: add signed face coefficients on shared edges. */
  faceToEdge(coefficients: ArrayLike<number>): Float64Array;
  /** B₂ᵀ: sum signed edge values around each face. */
  edgeToFace(coefficients: ArrayLike<number>): Float64Array;
}

function checkCoefficients(coefficients: ArrayLike<number>, size: number): void {
  if (coefficients.length !== size) throw new RangeError('Chain coefficient length does not match');
  for (let i = 0; i < size; i++) {
    if (!Number.isFinite(coefficients[i])) throw new RangeError('Chain coefficients must be finite');
  }
}

/**
 * Construct signed boundary maps for vertex-indexed polygon loops. Supply each
 * face in traversal order with its closing vertex implicit. Distinct edges
 * must have different unordered endpoint pairs. Mesh vertex IDs define
 * connectivity, including at visually coincident seams. Detached arrays retain
 * unused vertices; coordinates, geometric orientation, and manifold tests are
 * outside this combinatorial representation. Products use Float64.
 *
 * @param vertexCount - Number of mesh vertices, counting unused IDs.
 * @param loops - Ordered face loops with at least three distinct vertex IDs.
 * @returns Edge and face incidence and sparse products with B₁, B₂ and their transposes.
 * @example
 * ```ts
 * const boundary = createSurfaceBoundary(4, [[0, 1, 2, 3]]);
 * const perimeter = boundary.faceToEdge([1]);
 * const endpoints = boundary.edgeToVertex(perimeter); // [0, 0, 0, 0]
 * void endpoints;
 * ```
 */
export function createSurfaceBoundary(vertexCount: number, loops: readonly (readonly number[])[]): SurfaceBoundary {
  if (!Number.isInteger(vertexCount) || vertexCount < 0 || vertexCount > 0xffffffff) {
    throw new RangeError('Invalid mesh vertex count');
  }
  const edges: (readonly [number, number])[] = [];
  const ids = new Map<string, number>();
  const faces = Array.from(loops, loop => {
    if (!Array.isArray(loop)) throw new RangeError('Expected an ordered loop of distinct mesh vertex IDs');
    const vertices = Array.from(loop);
    if (vertices.length < 3 || new Set(vertices).size !== vertices.length ||
      vertices.some(id => !Number.isInteger(id) || id < 0 || id >= vertexCount)) {
      throw new RangeError('Expected an ordered loop of distinct mesh vertex IDs');
    }
    return Object.freeze(vertices.map((a, i): SurfaceEdgeUse => {
      const b = vertices[(i + 1) % vertices.length]!;
      const [tail, head] = a < b ? [a, b] : [b, a];
      const key = tail + ',' + head;
      let edge = ids.get(key);
      if (edge === undefined) {
        edge = edges.length;
        ids.set(key, edge);
        edges.push(Object.freeze([tail, head]));
      }
      return Object.freeze({ edge, sign: a < b ? 1 : -1 });
    }));
  });

  return Object.freeze({
    edges: Object.freeze(edges),
    faces: Object.freeze(faces),
    edgeToVertex(coefficients: ArrayLike<number>) {
      checkCoefficients(coefficients, edges.length);
      const result = new Float64Array(vertexCount);
      edges.forEach(([tail, head], i) => {
        result[tail]! -= coefficients[i]!;
        result[head]! += coefficients[i]!;
      });
      return result;
    },
    vertexToEdge(coefficients: ArrayLike<number>) {
      checkCoefficients(coefficients, vertexCount);
      return Float64Array.from(edges, ([tail, head]) => coefficients[head]! - coefficients[tail]!);
    },
    faceToEdge(coefficients: ArrayLike<number>) {
      checkCoefficients(coefficients, faces.length);
      const result = new Float64Array(edges.length);
      faces.forEach((face, row) => {
        for (const { edge, sign } of face) result[edge]! += sign * coefficients[row]!;
      });
      return result;
    },
    edgeToFace(coefficients: ArrayLike<number>) {
      checkCoefficients(coefficients, edges.length);
      return Float64Array.from(faces, face =>
        face.reduce((sum, { edge, sign }) => sum + sign * coefficients[edge]!, 0));
    }
  });
}
