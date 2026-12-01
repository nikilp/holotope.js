import type { AKNPhasonOffset } from './akn.js';
import { aknTilePatch } from './akn-tiles.js';

/** Two exact offsets evaluated over the same bounded coefficient box. */
export interface AKNTileComparisonOptions {
  /** Inclusive radius from 1 to 3. Defaults to 2 for both cuts. */
  readonly coefficientRadius?: number;
  /** Start offset in seventh-coordinate units. Omit for the centered cut. */
  readonly before?: AKNPhasonOffset;
  /** End offset in seventh-coordinate units. Omit for the centered cut. */
  readonly after?: AKNPhasonOffset;
}

/** Lexicographically ordered keys in the two endpoint sets. */
export interface AKNKeyDifference {
  /** Keys present at both endpoints. */
  readonly retained: readonly string[];
  /** Keys present only at the start. */
  readonly removed: readonly string[];
  /** Keys present only at the end. */
  readonly added: readonly string[];
}

/** A solid endpoint comparison, or the boundary evidence that made it indeterminate. */
export type AKNTileComparison =
  | {
      readonly status: 'compared';
      readonly tiles: AKNKeyDifference;
      readonly sites: AKNKeyDifference;
    }
  | {
      readonly status: 'boundary-hit';
      readonly beforeBoundarySites: number;
      readonly afterBoundarySites: number;
    };

function difference(before: readonly string[], after: readonly string[]): AKNKeyDifference {
  const a = new Set(before), b = new Set(after);
  return {
    retained: before.filter(key => b.has(key)).sort(),
    removed: before.filter(key => !b.has(key)).sort(),
    added: after.filter(key => !a.has(key)).sort()
  };
}

/**
 * Compare two regular AKN cuts in a common finite coefficient box by stable
 * tile keys and six-integer site addresses. The result describes the two
 * endpoints. It gives neither the number nor the order of intermediate events.
 *
 * @param options - One coefficient domain and two exact offsets.
 * @returns Endpoint key sets or the boundary counts at both cuts.
 * @example
 * ```ts
 * const report = compareAKNTileCuts({
 *   coefficientRadius: 1,
 *   before: [{ a: 1n, b: 0n }, { a: 1n, b: 0n }, { a: 2n, b: 0n }],
 *   after: [{ a: 2n, b: 0n }, { a: 1n, b: 0n }, { a: 2n, b: 0n }]
 * });
 * const retained = report.status === 'compared' ? report.tiles.retained.length : undefined;
 * void retained;
 * ```
 */
export function compareAKNTileCuts(options: AKNTileComparisonOptions): AKNTileComparison {
  const { coefficientRadius = 2, before: beforeOffset, after: afterOffset } = options;
  const before = aknTilePatch({ coefficientRadius,
    ...(beforeOffset === undefined ? {} : { phasonOffsetSevenths: beforeOffset }) });
  const after = aknTilePatch({ coefficientRadius,
    ...(afterOffset === undefined ? {} : { phasonOffsetSevenths: afterOffset }) });
  if (before.status === 'boundary-hit' || after.status === 'boundary-hit') {
    return { status: 'boundary-hit', beforeBoundarySites: before.boundaryCount, afterBoundarySites: after.boundaryCount };
  }
  return {
    status: 'compared',
    tiles: difference(before.tiles.map(tile => tile.key), after.tiles.map(tile => tile.key)),
    sites: difference(before.points.map(point => point.coefficients.join(',')), after.points.map(point => point.coefficients.join(',')))
  };
}
