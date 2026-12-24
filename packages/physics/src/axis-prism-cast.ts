/** One translation against a prism unbounded outside the two named coordinates. */
export interface AxisPrismMotionN {
  /** Coordinate along which the simplices move. */
  readonly axis: number;
  /** Other bounded coordinate, held fixed during this translation. */
  readonly transverseAxis: number;
  /** Starting translation on axis, in world units. */
  readonly from: number;
  /** Requested final translation on axis, in world units. */
  readonly to: number;
  /** Translation on transverseAxis; defaults to zero. */
  readonly transverseOffset?: number;
  /** Increasing world bounds of the obstacle along axis. */
  readonly interval: readonly [number, number];
  /** Increasing world bounds of the obstacle along transverseAxis. */
  readonly transverseInterval: readonly [number, number];
  /** Absolute world-space snap band; defaults to zero. */
  readonly tolerance?: number;
}

/** A point on a source edge, before applying the returned translation. */
export interface AxisPrismWitnessN {
  /** Zero-based source simplex number. */
  readonly simplex: number;
  /** Source vertex indices; a repeated index denotes a vertex. */
  readonly vertices: readonly [number, number];
  /** Linear interpolation parameter from the first vertex to the second. */
  readonly parameter: number;
}

/**
 * First blocking contact, unobstructed travel, or an inadmissible start.
 * Fraction is normalized to the request; offset is in world units.
 * An overlapping start has no safe travel or invented first-touch witness.
 */
export type AxisPrismResultN =
  | { readonly status: 'clear'; readonly offset: number; readonly fraction: 1 }
  | {
      readonly status: 'initial-overlap';
      readonly offset: number;
      readonly fraction: 0;
      readonly simplex: number;
    }
  | {
      readonly status: 'impact';
      readonly offset: number;
      readonly fraction: number;
      readonly witness: AxisPrismWitnessN;
    };

function checkCoordinate(x: number): void {
  // Keep differences and sums of positions, offsets and bounds finite.
  if (!Number.isFinite(x) || Math.abs(x) > Number.MAX_VALUE / 16)
    throw new RangeError('Expected a finite prism coordinate within arithmetic range');
}

/**
 * Continuous, single-axis translation of a union of indexed simplices against
 * the product of two intervals and unrestricted remaining axes. No convexity
 * assumption across cells. The input positions and topology are copied once.
 *
 * Touching the transverse boundary alone permits sliding. Arrival exactly at
 * the leading face is an impact at fraction 1. Moving away is clear. The
 * optional tolerance treats shallow initial penetration as touching and
 * ignores transverse overlap no deeper than the band. This Float64 query
 * does not certify rounded predicates or resolve initial penetration.
 *
 * @example
 * ```ts
 * const cast = new AxisPrismCastN(4, new Float64Array([0, 0, 0, 0]), new Uint32Array([0]), 1);
 * const hit = cast.cast({
 *   axis: 2, transverseAxis: 3, from: -2, to: 2,
 *   interval: [-0.5, 0.5], transverseInterval: [-1, 1]
 * });
 * // hit.offset === -0.5; hit.fraction === 0.375
 * ```
 */
export class AxisPrismCastN {
  private readonly positions: Float64Array;
  private readonly indices: Uint32Array;

  /**
   * Snapshot a simplex mesh for repeated casts. Rebuild the snapshot if
   * either coordinate used by a future cast changes in local space.
   *
   * @param dimension Ambient dimension, at least two.
   * @param positions Packed source coordinates in vertex order.
   * @param indices Concatenated simplex vertex indices.
   * @param simplexSize Number of vertices per simplex, e.g. four for tetrahedra.
   */
  constructor(
    readonly dimension: number,
    positions: Float64Array,
    indices: Uint32Array,
    readonly simplexSize: number
  ) {
    if (!Number.isSafeInteger(dimension) || dimension < 2 || positions.length % dimension)
      throw new RangeError('Invalid ambient dimension or position stride');
    if (
      !Number.isSafeInteger(simplexSize) ||
      simplexSize < 1 ||
      simplexSize > dimension + 1 ||
      indices.length % simplexSize
    )
      throw new RangeError('Invalid simplex size or index stride');
    for (const x of positions) checkCoordinate(x);
    for (const i of indices)
      if (i >= positions.length / dimension) throw new RangeError('Invalid simplex vertex index');
    this.positions = positions.slice();
    this.indices = indices.slice();
  }
  /** Cast against a world-space prism. Ties retain the first source simplex. */
  cast(motion: AxisPrismMotionN): AxisPrismResultN {
    const {
      axis: u,
      transverseAxis: v,
      from,
      to,
      transverseOffset = 0,
      interval: [left, right],
      transverseInterval: [bottom, top],
      tolerance = 0
    } = motion;
    for (const axis of [u, v]) {
      if (!Number.isInteger(axis) || axis < 0 || axis >= this.dimension)
        throw new RangeError('Invalid prism axis');
    }
    if (u === v) throw new RangeError('Prism axes must be distinct');
    for (const x of [from, to, transverseOffset, left, right, bottom, top, tolerance])
      checkCoordinate(x);
    if (tolerance < 0 || right - left <= 2 * tolerance || top - bottom <= 2 * tolerance)
      throw new RangeError('Expected increasing intervals wider than twice the tolerance');
    const low = bottom - transverseOffset,
      high = top - transverseOffset;
    if (!(low < high)) throw new RangeError('Transverse bounds collapsed; rescale the scene');
    if (!(left - from < right - from))
      throw new RangeError('Travel bounds collapsed; rescale the scene');
    const p = this.positions,
      ids = this.indices,
      n = this.dimension,
      size = this.simplexSize;
    const dir = to < from ? -1 : 1;
    const near = dir > 0 ? left : -right,
      far = dir > 0 ? right : -left;
    let best = dir * to,
      witness: AxisPrismWitnessN | undefined;
    // Clip one simplex to a transverse strip. The travel extrema occur at
    // original vertices or intersections of original edges with a strip face.
    function project(i: number, low: number, high: number) {
      let min = Infinity,
        max = -Infinity,
        a = 0,
        b = 0,
        t = 0;
      for (let j = i; j < i + size; j++) {
        const x = ids[j]!,
          s = p[x * n + v]!,
          start = dir * p[x * n + u]!;
        if (s >= low && s <= high) {
          min = Math.min(min, start);
          if (start > max) {
            max = start;
            a = b = x;
            t = 0;
          }
          continue;
        }
        // Every crossed boundary has exactly one exterior endpoint.
        // A spanning edge contributes once for each of its two endpoints.
        const cut = s < low ? low : high;
        for (let k = i; k < i + size; k++) {
          const y = ids[k]!,
            r = p[y * n + v]!;
          if (s < low ? r <= low : r >= high) continue;
          const q = (cut - s) / (r - s);
          // Keep the common denominator until the last step. Rounding q
          // first can move an integral contact past an endpoint or lose a tie.
          const end = dir * p[y * n + u]!;
          const magnitude = Math.max(Math.abs(start), Math.abs(end)) * Math.abs(r - s);
          const value =
            magnitude >= 2 ** -1022 && Number.isFinite(magnitude)
              ? (start * (r - cut) + end * (cut - s)) / (r - s)
              : start * (1 - q) + end * q;
          min = Math.min(min, value);
          if (value > max) {
            max = value;
            a = x;
            b = y;
            t = q;
          }
        }
      }
      return { min, max, a, b, t };
    }
    const initial = dir * from;
    for (let i = 0; i < ids.length; i += size) {
      let lo = Infinity,
        hi = -Infinity;
      for (let j = i; j < i + size; j++) {
        const y = p[ids[j]! * n + v]!;
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
      }
      if (hi <= low + tolerance || lo >= high - tolerance) continue;
      const { min, max, a, b, t } = project(i, low, high);
      const entry = near - max,
        exit = far - min;
      if (!(entry < exit)) throw new RangeError('Travel interval collapsed; rescale the scene');
      if (initial >= exit - tolerance) continue;
      if (initial > entry + tolerance) {
        // Transverse penetration at a corner can be much smaller than
        // travel penetration. Test the inset obstacle only at the start,
        // keeping the actual obstacle and its witness for arriving casts.
        const inset = tolerance === 0 ? { min, max } : project(i, low + tolerance, high - tolerance);
        if (initial >= far - inset.min - tolerance) continue;
        if (initial > near - inset.max + tolerance)
          return { status: 'initial-overlap', simplex: i / size, offset: from, fraction: 0 };
      }
      if (from === to) continue;
      const stop = Math.max(initial, entry);
      if (stop < best || (!witness && stop === best)) {
        best = stop;
        witness = { simplex: i / size, vertices: [a, b], parameter: t };
      }
    }
    if (!witness) return { status: 'clear', offset: to, fraction: 1 };
    const offset = dir * best;
    return {
      status: 'impact',
      offset,
      fraction: offset === from ? 0 : (offset - from) / (to - from),
      witness
    };
  }
}
