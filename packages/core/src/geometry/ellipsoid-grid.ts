/** A shortest path on the unit grid. Each step changes one coordinate by one. */
export interface GridPassageN {
  /** Ordered cell centres, including the two endpoints. */
  readonly points: number[][];
  /** Number of unit translations, zero when the endpoints coincide. */
  readonly steps: number;
}

// Only needed when rounding can change the comparison with one. Repeat
// the separable minimum on demand for those cells, with a common integer
// denominator. For r > 1/2, r * 2^53 is an integer and the squared cost of
// j steps is ((2j-1) * 2^52)^2 / (r * 2^53)^2. Other axes cannot contribute.
function exactClearance(
  shape: readonly number[],
  strides: number[],
  radii: readonly number[],
  solid: Uint8Array
) {
  const axes = Array.from(radii, (r, i) => ({ r, i })).filter(({ r }) => r > 0.5);
  const squares = axes.map(({ r }) => BigInt(r * 2 ** 53) ** 2n);
  const one = squares.reduce((x, y) => x * y, 1n);
  const passes = axes.map(({ r, i }, k) => ({
    stride: strides[i]!,
    n: shape[i]!,
    reach: Math.ceil(r - 0.5),
    weight: (one / squares[k]!) << 104n,
    memo: new Map<number, bigint>()
  }));
  function minimum(p: number, k: number): bigint {
    if (solid[p]) return 0n;
    if (k < 0) return one;
    const { stride, n, reach, weight, memo } = passes[k]!;
    const saved = memo.get(p);
    if (saved !== undefined) return saved;
    const x = Math.floor(p / stride) % n;
    let best = minimum(p, k - 1);
    for (let j = 1; j <= reach; j++) {
      const step = weight * BigInt(2 * j - 1) ** 2n;
      if (step >= best) break;
      if (x >= j) {
        const cost = step + minimum(p - j * stride, k - 1);
        if (cost < best) best = cost;
      }
      if (x + j < n) {
        const cost = step + minimum(p + j * stride, k - 1);
        if (cost < best) best = cost;
      }
    }
    memo.set(p, best);
    return best;
  }
  return (p: number) => minimum(p, passes.length - 1) === one;
}

/**
 * Configuration space for a translating, axis-aligned solid ellipsoid in a
 * finite cubical lattice. Each nonzero mask element fills the closed unit
 * cell about its integer centre. The exterior of the box is solid. Tangency
 * is permitted. Near tangency the comparison uses the exact supplied
 * binary64 radii, without a modelling tolerance.
 *
 * Paths are complete for face steps between lattice centres, not arbitrary
 * continuous curves. A legal edge has a legal continuous sweep: in the one
 * moving coordinate, distance to any fixed unit interval centred on an
 * integer attains its minimum at an endpoint of a unit lattice step.
 */
export class EllipsoidGridN {
  private readonly shape: number[];
  private readonly strides: number[] = [];
  private readonly free: Uint8Array;

  /**
   * Build an immutable snapshot. Axis zero is fastest in the packed mask.
   * @param shape Positive cell count along each axis.
   * @param solid One byte per cell, nonzero for an obstacle.
   * @param radii Positive ellipsoid semiaxes in cell units, in axis order.
   */
  constructor(shape: readonly number[], solid: Uint8Array, radii: readonly number[]) {
    if (shape.length === 0 || shape.length !== radii.length) throw new RangeError('Invalid dimension');
    this.shape = Array.from(shape);
    let size = 1;
    for (let i = 0; i < shape.length; i++) {
      const n = shape[i]!,
        r = radii[i]!;
      if (!Number.isSafeInteger(n) || n < 1 || !Number.isFinite(r) || r <= 0)
        throw new RangeError('Invalid grid size or ellipsoid radius');
      this.strides.push(size);
      size *= n;
    }
    if (size !== solid.length || size > 0x7fffffff) throw new RangeError('Invalid mask size');

    this.free = new Uint8Array(size);
    if (shape.some((n, i) => radii[i]! > n / 2)) return;
    // Min-plus convolution of the occupancy field with squared distance
    // to a unit cube in the ellipsoid's metric. It separates by axis.
    // Costs above 1 can never block a centre, so truncate the kernel there.
    // Keep the sentinel away from the tangency threshold.
    let cost = Float64Array.from(solid, (v) => (v ? 0 : 2)),
      next = new Float64Array(size);
    for (let i = 0; i < shape.length; i++) {
      const n = shape[i]!,
        stride = this.strides[i]!,
        radius = radii[i]!;
      if (radius <= 0.5) continue;
      const reach = Math.ceil(radius - 0.5);
      const kernel = Float64Array.from({ length: reach + 1 }, (_, j) => ((j - 0.5) / radius) ** 2);
      for (let p = 0; p < size; p++) {
        const x = Math.floor(p / stride) % n;
        let best = cost[p]!;
        for (let j = 1; j <= reach && best !== 0; j++) {
          if (x >= j) best = Math.min(best, cost[p - j * stride]! + kernel[j]!);
          if (x + j < n) best = Math.min(best, cost[p + j * stride]! + kernel[j]!);
        }
        next[p] = best;
      }
      [cost, next] = [next, cost];
    }
    // Positive sums, one division, square and addition per active axis.
    const uncertainty = (shape.length + 3) * 4 * Number.EPSILON;
    let exact: ReturnType<typeof exactClearance> | undefined;
    for (let p = 0; p < size; p++) {
      if (cost[p]! < 1 - uncertainty) continue;
      if (cost[p]! <= 1 + uncertainty) {
        exact ??= exactClearance(shape, this.strides, radii, solid);
        if (!exact(p)) continue;
      }
      this.free[p] = this.shape.every((n, i) => {
        const x = Math.floor(p / this.strides[i]!) % n;
        return Math.min(x, n - 1 - x) + 0.5 >= radii[i]!;
      })
        ? 1
        : 0;
    }
  }

  private index(point: readonly number[]): number {
    if (point.length !== this.shape.length) throw new RangeError('Wrong point dimension');
    let id = 0;
    for (let i = 0; i < point.length; i++) {
      const x = point[i]!;
      if (!Number.isInteger(x) || x < 0 || x >= this.shape[i]!)
        throw new RangeError('Invalid cell coordinate');
      id += this.strides[i]! * x;
    }
    return id;
  }

  /**
   * Test if the body fits at a lattice point.
   * @param point Integer centre in zero-based grid coordinates.
   * @returns True when no interior overlaps a solid or the exterior.
   */
  fits(point: readonly number[]): boolean {
    return this.free[this.index(point)] === 1;
  }

  /**
   * Find a shortest legal path with optional axis locks. Locking an axis
   * restricts motion but does not remove body extent along that axis.
   * @param start Initial lattice centre.
   * @param goal Destination lattice centre.
   * @param lockedAxes Zero-based indices of coordinates that may not change.
   * @returns Unit steps or null if no legal path exists, including blocked endpoints.
   */
  route(
    start: readonly number[],
    goal: readonly number[],
    lockedAxes: readonly number[] = []
  ): GridPassageN | null {
    const a = this.index(start),
      b = this.index(goal);
    const parent = this.search([a], lockedAxes, b);
    if (parent[b] === -1) return null;
    const points: number[][] = [];
    for (let p = b; ; p = parent[p]!) {
      points.push(this.strides.map((d, i) => Math.floor(p / d) % this.shape[i]!));
      if (p === a) break;
    }
    return { points: points.reverse(), steps: points.length - 1 };
  }

  /**
   * Minimum travel distance from any legal source to every lattice centre.
   * Because edges are reversible, a descent by one gives a shortest next
   * move toward a nearest source. Useful for many agents sharing a goal.
   * @param sources Zero-based lattice centres. Blocked sources contribute nothing.
   * @param lockedAxes Coordinate indices along which steps are forbidden.
   * @returns Newly allocated mask-order step counts. Sources have distance
   * zero; obstacles and unreachable centres have value -1.
   */
  distances(sources: readonly (readonly number[])[], lockedAxes: readonly number[] = []): Int32Array {
    return this.search(
      sources.map((point) => this.index(point)),
      lockedAxes
    );
  }

  // Single-target search records parents to reconstruct the path. A full
  // flood records distances instead, using the same -1 unvisited sentinel.
  private search(starts: readonly number[], lockedAxes: readonly number[], stop = -1) {
    const locked = new Set(lockedAxes);
    for (const i of locked) {
      if (!Number.isInteger(i) || i < 0 || i >= this.shape.length) throw new RangeError('Invalid axis');
    }
    const stride = this.strides;
    const axes = stride.map((_, i) => i).filter((i) => !locked.has(i));
    const labels = new Int32Array(this.free.length).fill(-1);
    if (stop >= 0 && !this.free[stop]) return labels;
    const queue = new Int32Array(this.free.length);
    let tail = 0;
    for (const a of starts) {
      if (!this.free[a] || labels[a] === 0) continue;
      labels[a] = stop < 0 ? 0 : a;
      if (a === stop) return labels;
      queue[tail++] = a;
    }
    for (let head = 0; head < tail; head++) {
      const p = queue[head]!;
      for (const i of axes) {
        const d = stride[i]!,
          n = this.shape[i]!,
          x = Math.floor(p / d) % n;
        for (let sign = -1; sign <= 1; sign += 2) {
          if (x + sign < 0 || x + sign >= n) continue;
          const q = p + sign * d;
          if (!this.free[q] || labels[q] !== -1) continue;
          labels[q] = stop < 0 ? labels[p]! + 1 : p;
          if (q === stop) return labels;
          queue[tail++] = q;
        }
      }
    }
    return labels;
  }
}
