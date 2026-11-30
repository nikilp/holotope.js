import { phiRing, type ExactValue } from '../coxeter/exact.js';
import { createAKNModelSet, type AKNCoefficients, type AKNPhasonOffset } from './akn.js';
import type { ModelSetPatch } from './model-set.js';

/** One projected three-face of the six-dimensional cubic grid. */
export interface AKNTile {
  /** Stable key for this generator, base address and axis triple across cuts. */
  readonly key: string;
  /** Six integer coordinates of the corner before adding positive unit steps. */
  readonly base: AKNCoefficients;
  /** The three zero-based lattice axes, in ascending order. */
  readonly axes: readonly [number, number, number];
  /** Rhombohedron shape in the unnormalized AKN physical frame. */
  readonly kind: 'prolate' | 'oblate';
  /** Rows in this patch's point array, in binary axis-bit order. */
  readonly vertexRows: readonly number[];
}

/** Exact cut and domain for a bounded AKN tile query. */
export interface AKNTilePatchOptions {
  /** Inclusive coefficient radius, from 1 to 3. Defaults to 2 (5^6 candidates). */
  readonly coefficientRadius?: number;
  /** Exact internal translation in seventh-coordinate units. Defaults to the centered cut. */
  readonly phasonOffsetSevenths?: AKNPhasonOffset;
}

/** Exact results on a finite coefficient box. A boundary hit leaves the solid tiling unspecified. */
export type AKNTilePatch = ModelSetPatch & { readonly coefficientRadius: number } & (
    | { readonly status: 'regular-in-box'; readonly tiles: readonly AKNTile[] }
    | { readonly status: 'boundary-hit' }
  );

const AXES = [0, 1, 2, 3, 4, 5] as const;
const frame = createAKNModelSet().flat;
const physicalGenerators = AXES.map((axis) => frame.parallelProjection.map((row) => row[axis]!));

function dot(left: readonly ExactValue[], right: readonly ExactValue[]): ExactValue {
  return left.reduce((sum, value, i) => phiRing.add(sum, phiRing.mul(value, right[i]!)), phiRing.zero);
}

const orientations = AXES.flatMap((i) =>
  AXES.filter((j) => j > i).flatMap((j) =>
    AXES.filter((k) => k > j).map((k) => {
      const u = physicalGenerators[i]!,
        v = physicalGenerators[j]!,
        w = physicalGenerators[k]!;
      const sign = phiRing.sign(phiRing.mul(dot(u, v), phiRing.mul(dot(v, w), dot(w, u))));
      return { axes: [i, j, k] as const, kind: sign > 0 ? ('prolate' as const) : ('oblate' as const) };
    })
  )
);

/**
 * Builds solid AKN tiles whose eight source corners all lie in the requested finite
 * coefficient box and pass the exact window predicate. A regular result certifies
 * this box. A cut touching the window returns the point evidence and no tiles.
 * An exposed face in this patch can be a consequence of truncating the box.
 *
 * @param options - Bounded coefficient radius and exact internal translation.
 * @returns Source points with exact coordinates, domain counts and, on a regular cut, solid tiles.
 * @example
 * ```ts
 * const patch = aknTilePatch({
 *   coefficientRadius: 1,
 *   phasonOffsetSevenths: [{ a: 1n, b: 0n }, { a: 1n, b: 0n }, { a: 2n, b: 0n }]
 * });
 * const first = patch.status === 'regular-in-box' ? patch.tiles[0] : undefined;
 * const sourceAddresses = first?.vertexRows.map(row => patch.points[row]?.coefficients);
 * void sourceAddresses;
 * ```
 */
export function aknTilePatch(options: AKNTilePatchOptions = {}): AKNTilePatch {
  const { coefficientRadius = 2, phasonOffsetSevenths } = options;
  if (!Number.isInteger(coefficientRadius) || coefficientRadius < 1 || coefficientRadius > 3) {
    throw new RangeError('aknTilePatch: coefficientRadius must be an integer from 1 to 3');
  }
  const sample = createAKNModelSet({
    boundaryPolicy: 'include',
    ...(phasonOffsetSevenths === undefined ? {} : { phasonOffsetSevenths })
  }).sample({
    coefficientRanges: AXES.map(() => ({ min: -coefficientRadius, max: coefficientRadius })),
    strategy: 'window-pruned'
  });
  if (sample.boundaryCount) return { ...sample, coefficientRadius, status: 'boundary-hit' };

  const pointsByKey = new Map(sample.points.map((point, i) => [point.coefficients.join(','), i]));
  const tiles: AKNTile[] = [];
  for (const point of sample.points) {
    const base = point.coefficients as AKNCoefficients;
    const address = base.join(',');
    for (const { axes, kind } of orientations) {
      const vertexRows: number[] = [];
      for (let mask = 0; mask < 8; mask++) {
        const corner = [...base];
        for (const [bit, axis] of axes.entries()) {
          if (mask & (1 << bit)) corner[axis]! += 1n;
        }
        const row = pointsByKey.get(corner.join(','));
        if (row === undefined) break;
        vertexRows.push(row);
      }
      if (vertexRows.length === 8) {
        tiles.push({
          key: 'akn:rhombohedron:v1:' + address + '|' + axes.join(','),
          base,
          axes,
          kind,
          vertexRows
        });
      }
    }
  }
  return { ...sample, coefficientRadius, status: 'regular-in-box', tiles };
}
