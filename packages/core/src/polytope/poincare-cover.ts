import { phiRing as R, type ExactValue } from '../coxeter/exact.js';
import { raggedItem } from '../geometry/face-lattice.js';
import { createFacetIncidenceN } from '../geometry/facet-incidence.js';
import { create120CellCompiled } from './cell120.js';
import { cell600Data, cell600Orbit } from './cell600.js';

/** One oriented seam in the lifted dodecahedral tessellation of S³. */
export interface PoincareCrossing {
  /** Source 120-cell dodecahedron before the step. */
  readonly from: number;
  /** Source 120-cell dodecahedron after the step. */
  readonly to: number;
  /** Local face in the exit chart (0–11). */
  readonly exit: number;
  /** Opposite local face in the arrival chart; crossing it undoes this step. */
  readonly entry: number;
  /** Shared global pentagon ID in the face lattice of create120CellCompiled(). */
  readonly pentagon: number;
  /** Five global 120-cell vertex IDs in transported exit-chart order. */
  readonly vertices: readonly number[];
  /** Exit slot i becomes slot permutation[i] on the entry face. */
  readonly permutation: readonly number[];
}

/** The 120-sheet universal cover of the Poincaré homology 3-sphere, up to orientation. */
export interface PoincareCover {
  /** Twice the unit quaternions (real first) in 600-cell vertex order.
   * Index 0 is the identity. Each index also identifies a dual 120-cell dodecahedron. */
  readonly centres: readonly (readonly ExactValue[])[];
  /** Cross a local face, retaining its global geometric provenance.
   * @param cell - A source cell ID, 0–119.
   * @param face - A local face ID, 0–11; i and i+6 are opposite for i < 6.
   */
  cross(cell: number, face: number): PoincareCrossing;
  /** Lift a word of centre-to-face-to-centre loops. Returns cell IDs including the start.
   * A lift closing at its initial centre is equivalent to a contractible loop here.
   * @param faces - Local face IDs in traversal order.
   * @param startCell - Initial lift of the basepoint; defaults to 0.
   */
  lift(faces: readonly number[], startCell?: number): readonly number[];
  /** Find a shortest crossing word from the identity. Ties use ascending face IDs.
   * This minimises seam crossings, not spherical length.
   * @param cell - Target 120-cell dodecahedron.
   */
  shortestWord(cell: number): readonly number[];
}

// The doubled Hamilton product needs exactly one division by two in Z[φ].
function product(p: readonly ExactValue[], q: readonly ExactValue[]): ExactValue[] {
  const term = (i: number, j: number) => R.mul(p[i]!, q[j]!);
  function half(x: ExactValue) {
    if (x.a % 2n || x.b % 2n) throw Error('Non-integral doubled quaternion');
    return { a: x.a / 2n, b: x.b / 2n };
  }
  const real = R.sub(R.sub(term(0, 0), term(1, 1)), R.add(term(2, 2), term(3, 3)));
  const imag = (i: number, j: number, k: number) =>
    half(R.add(R.add(term(0, i), term(i, 0)), R.sub(term(j, k), term(k, j))));
  return [half(real), imag(1, 2, 3), imag(2, 3, 1), imag(3, 1, 2)];
}

function checked(i: number, n: number, name: string) {
  if (!Number.isInteger(i) || i < 0 || i >= n) throw new RangeError('Invalid Poincaré ' + name);
  return i;
}

let cached: PoincareCover | undefined;

/**
 * Build the spherical dodecahedral quotient of S³ by the binary icosahedral
 * group. Deck maps multiply on the left, so the chart at q crosses face g
 * to qg on the right. Opposite faces glue with a 36° twist. Exact products
 * determine cell identity; the regular 120-cell lattice supplies face IDs
 * and cyclic vertex order. The immutable result is shared between calls.
 *
 * @example
 * A step and its inverse bring the lift back to the first cell.
 * ```ts
 * const cover = createPoincareCover();
 * const step = cover.cross(0, 0);
 * cover.lift([0, step.entry]); // [0, step.to, 0]
 * ```
 */
export function createPoincareCover(): PoincareCover {
  if (cached) return cached;
  const phi = R.radical();
  const centres = Object.freeze(
    cell600Orbit(R.zero, R.fromInt(2), R.one, phi, R.sub(phi, R.one), R.neg).map((q) =>
      Object.freeze(q.map((x) => Object.freeze({ ...x })))
    )
  );
  const ids = new Map(centres.map((q, i) => [R.keyTuple(q), i]));
  const id = (q: readonly ExactValue[]) => {
    const row = ids.get(R.keyTuple(q));
    if (row === undefined) throw Error('Unknown 600-cell centre');
    return row;
  };
  // The nearest neighbours have scalar component cos(π/5) = φ/2.
  // Pick one generator from each inverse pair using the first nonzero imaginary sign.
  const positive = centres.filter(
    (q) =>
      R.compare(q[0]!, phi) === 0 &&
      q
        .slice(1)
        .map(R.sign)
        .find((s) => s !== 0) === 1
  );
  if (positive.length !== 6) throw Error('Expected six Poincaré face pairs');
  const generators = [...positive, ...positive.map((q) => [q[0]!, ...q.slice(1).map(R.neg)])];
  const destinations = centres.map((q) => generators.map((g) => id(product(q, g))));
  const local = new Map(destinations[0]!.map((cell, f) => [cell, f]));

  const { lattice } = create120CellCompiled();
  const { facets } = createFacetIncidenceN({ lattice, cellDim: 3 });
  const key = (a: number, b: number) => Math.min(a, b) * 120 + Math.max(a, b);
  const pentagons = new Map(facets.map((f) => [key(f.owners[0]!, f.owners[1]!), f.id]));
  const pentagon = (a: number, b: number) => {
    const face = pentagons.get(key(a, b));
    if (face === undefined) throw Error('Crossing outside the dual incidence graph');
    return face;
  };

  // Every 120-cell corner is dual to a tetrahedron of four 600-cell
  // centres. Transport that four-element set, never a rounded position.
  const { tets } = cell600Data();
  const tet = (v: number) => Array.from(tets.subarray(4 * v, 4 * v + 4));
  const vertexIds = new Map<string, number>();
  for (let v = 0; v < lattice.vertexCount; v++) vertexIds.set(tet(v).join(','), v);
  const origin = destinations[0]!.map((to) =>
    Array.from(raggedItem(lattice.layers[2]!.vertices, pentagon(0, to)))
  );
  const domainVertices = new Set(origin.flat());
  const corners = destinations.map((row, cell) => {
    const transport = new Map<number, number>();
    for (const v of domainVertices) {
      const moved = tet(v)
        .map((x) => (x === 0 ? cell : row[local.get(x)!]!))
        .sort((a, b) => a - b);
      const target = vertexIds.get(moved.join(','));
      if (target === undefined) throw Error('Invalid transported dual vertex');
      transport.set(v, target);
    }
    return origin.map((loop) => Object.freeze(loop.map((v) => transport.get(v)!)));
  });
  const moves = destinations.map((row, from) =>
    row.map((to, exit) => {
      const entry = (exit + 6) % 12;
      const vertices = corners[from]![exit]!;
      const back = corners[to]![entry]!;
      const permutation = Object.freeze(vertices.map((v) => back.indexOf(v)));
      if (permutation.includes(-1) || destinations[to]![entry] !== from)
        throw Error('Invalid dodecahedral face pairing');
      return Object.freeze({
        from,
        to,
        exit,
        entry,
        pentagon: pentagon(from, to),
        vertices,
        permutation
      });
    })
  );
  const cross = (cell: number, face: number) =>
    moves[checked(cell, 120, 'cell')]![checked(face, 12, 'face')]!;
  function lift(faces: readonly number[], startCell = 0) {
    const path = [checked(startCell, 120, 'cell')];
    for (const face of faces) path.push(cross(path[path.length - 1]!, face).to);
    return path;
  }
  // One breadth-first traversal supplies a canonical representative for
  // every endpoint, without reducing words by heuristic cancellations.
  const words = new Map<number, readonly number[]>([[0, Object.freeze([])]]);
  for (const [cell, word] of words) {
    for (const { to, exit } of moves[cell]!) {
      if (!words.has(to)) words.set(to, Object.freeze([...word, exit]));
    }
  }
  if (words.size !== centres.length) throw Error('Disconnected Poincaré cover');
  const shortestWord = (cell: number) => words.get(checked(cell, 120, 'cell'))!;
  cached = Object.freeze({ centres, cross, lift, shortestWord });
  return cached;
}
