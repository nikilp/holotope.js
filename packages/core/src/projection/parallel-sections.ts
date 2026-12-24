import { HyperplaneSlice4, sliceTetrahedraAmbient, type HyperplaneSlice4Options } from './slice.js';
import { errorBudget } from './section-arithmetic.js';

/**
 * A borrowed cut of a prepared 4D tetrahedron group. Only the first
 * `triangles` rows of each buffer are current. Treat all fields as read-only
 * and copy active prefixes before the next call to the plan.
 */
export interface ParallelSection4 {
  /** Ambient x,y,z,w coordinates: 12 numbers per triangle. */
  readonly points: Float64Array;
  /** Original tetrahedron number for each triangle, before any compaction. */
  readonly owners: Uint32Array;
  /** Source vertex pairs: six indices per triangle. */
  readonly edgeVertices: Uint32Array;
  /** Interpolation weights: three per triangle, as in sliceTetrahedraAmbient. */
  readonly edgeParameters: Float64Array;
  /** Number of emitted triangles, including any degenerate rows at a vertex level. */
  readonly triangles: number;
  /** Signed offset along the normalized plane normal. */
  readonly offset: number;
  /** Preparation that produced this geometry. */
  readonly generation: number;
  /** Number of candidate tetrahedra passed to the Float64 slicer. */
  readonly marched: number;
}

function allocate(n: number) {
  return {
    points: new Float64Array(24 * n),
    owners: new Uint32Array(2 * n),
    edgeVertices: new Uint32Array(12 * n),
    edgeParameters: new Float64Array(6 * n),
    triangles: 0,
    offset: NaN,
    generation: -1,
    marched: 0
  };
}

/**
 * Reusable, renderer-independent parallel cuts through a tetrahedral boundary.
 * Prepare a snapshot after a pose or normal change, then vary offsets with slice().
 * The topology is copied once. The plan retains one output buffer set per slot
 * up to the largest request; stream large lists in small batches.
 * @example
 * ```ts
 * const body = create600Cell({ radius: 1 });
 * const boundary = body.cellsOfDim(3)[0];
 * if (!boundary) throw Error('Expected tetrahedra');
 * const plan = new ParallelSectionPlan4(boundary.indices);
 * plan.prepare(body.positions);
 * const cuts = plan.slice([-0.25, 0, 0.25]);
 * console.log(cuts.map(cut => cut.triangles));
 * ```
 */
export class ParallelSectionPlan4 {
  /** Number of input tetrahedra. */
  readonly size: number;
  private readonly tets: Uint32Array;
  private readonly ranges: Float64Array;
  private readonly indices: Uint32Array;
  private readonly original: Uint32Array;
  private readonly words: number;
  private readonly membership: Uint32Array;
  private world = new Float64Array(0);
  private plane = HyperplaneSlice4.axisAligned(3);
  private readonly pool: ReturnType<typeof allocate>[] = [];
  private overlapMin = 0;
  private overlapMax = 0;
  private prepared = 0;
  private sliced = 0;
  private classified = 0;

  /** Number of successful preparations; zero means no snapshot yet. */
  get generation() {
    return this.prepared;
  }
  /** Total number of cuts recomputed, excluding hits in the slot cache. */
  get marches() {
    return this.sliced;
  }
  /** Number of passes that classified candidates for multiple offsets. */
  get sharedPasses() {
    return this.classified;
  }

  /**
   * Create a reusable plan for a fixed tetrahedron group.
   * @param indices Four source vertex indices per tetrahedron, in source order.
   * @param epsilon Absolute snap distance in scene units. Defaults to zero so small cuts survive.
   */
  constructor(
    indices: Uint32Array,
    private readonly epsilon = 0
  ) {
    if (indices.length % 4 !== 0) throw Error('Expected four indices per tetrahedron');
    if (!Number.isFinite(epsilon) || epsilon < 0)
      throw Error('Expected a finite nonnegative epsilon');
    this.tets = new Uint32Array(indices);
    this.size = indices.length / 4;
    this.ranges = new Float64Array(this.size * 2);
    this.indices = new Uint32Array(indices.length);
    this.original = new Uint32Array(this.size);
    this.words = Math.ceil(this.size / 32);
    this.membership = new Uint32Array(8 * this.words);
  }

  /**
   * Replace the snapshot and invalidate all cached sections, even if a caller
   * reused the same array. The default normal cuts at constant w.
   * @param positions Packed, finite x,y,z,w world positions.
   * @param normal Nonzero direction, normalized like HyperplaneSlice4.
   */
  prepare(positions: Float64Array, normal: HyperplaneSlice4Options['normal'] = [0, 0, 0, 1]): this {
    if (positions.length % 4 || !positions.every(Number.isFinite))
      throw Error('Expected finite packed 4D positions');
    const plane = new HyperplaneSlice4({ normal });
    const n = plane.normal.data;
    if (!n.every(Number.isFinite)) throw Error('Expected a finite normal');
    const count = positions.length / 4;
    for (const id of this.tets) if (id >= count) throw Error('Tetrahedron vertex out of range');
    if (this.world.length !== positions.length) this.world = new Float64Array(positions.length);
    this.world.set(positions);
    this.plane = plane;
    const axisW = n[3] === 1 && n[0] === 0 && n[1] === 0 && n[2] === 0;
    let low = -Infinity,
      high = Infinity;
    for (let i = 0; i < this.size; i++) {
      let min = Infinity,
        max = -Infinity;
      for (let j = 4 * i; j < 4 * i + 4; j++) {
        const k = 4 * this.tets[j]!;
        let h = positions[k + 3]!,
          pad = 0;
        if (!axisW) {
          const a = n[0]! * positions[k]!,
            b = n[1]! * positions[k + 1]!;
          const c = n[2]! * positions[k + 2]!,
            d = n[3]! * h;
          h = a + b + c + d;
          // A rounded oblique dot can lose the crossing under cancellation.
          // Widen the candidate interval only; the final predicate is unchanged.
          pad = errorBudget(Math.abs(a) + Math.abs(b) + Math.abs(c) + Math.abs(d), 4);
          if (!Number.isFinite(pad)) {
            min = -Infinity;
            max = Infinity;
            break;
          }
        }
        min = Math.min(min, h - pad);
        max = Math.max(max, h + pad);
      }
      this.ranges[2 * i] = min;
      this.ranges[2 * i + 1] = max;
      low = Math.max(low, min);
      high = Math.min(high, max);
    }
    this.overlapMin = low;
    this.overlapMax = high;
    this.prepared++;
    return this;
  }

  /** Conservative height interval of one original tetrahedron, before snap tolerance. */
  rangeOf(id: number): readonly [number, number] {
    if (!this.prepared) throw Error('Call prepare before rangeOf');
    if (!Number.isInteger(id) || id < 0 || id >= this.size) throw Error('Invalid tetrahedron');
    return [this.ranges[2 * id]!, this.ranges[2 * id + 1]!];
  }

  private classify(levels: readonly number[]) {
    this.classified++;
    this.membership.fill(0, 0, this.words * levels.length);
    for (let i = 0; i < this.size; i++) {
      const min = this.ranges[2 * i]!,
        max = this.ranges[2 * i + 1]!;
      // Intersecting cuts are contiguous. Subtract the level before
      // comparing to match the marcher's rounding at both snap boundaries.
      let j = 0;
      while (j < levels.length && min - levels[j]! > this.epsilon) j++;
      for (; j < levels.length && max - levels[j]! >= -this.epsilon; j++) {
        this.membership[j * this.words + (i >>> 5)]! |= 1 << (31 - (i & 31));
      }
    }
  }

  private gather(i: number, kept: number) {
    this.original[kept] = i;
    for (let k = 0; k < 4; k++) this.indices[kept * 4 + k] = this.tets[4 * i + k]!;
  }

  private candidates(offset: number, column: number) {
    let kept = 0;
    if (column >= 0) {
      for (let w = 0; w < this.words; w++) {
        let bits = this.membership[column * this.words + w]!;
        while (bits) {
          const index = Math.clz32(bits);
          this.gather(32 * w + index, kept++);
          bits ^= 1 << (31 - index);
        }
      }
      return this.indices.subarray(0, 4 * kept);
    }
    for (let i = 0; i < this.size; i++) {
      // No dot product approximation here. Preserve the entire snap band,
      // including exact endpoints, for the built-in Float64 predicate.
      if (
        this.ranges[2 * i]! - offset > this.epsilon ||
        this.ranges[2 * i + 1]! - offset < -this.epsilon
      )
        continue;
      this.gather(i, kept++);
    }
    return this.indices.subarray(0, 4 * kept);
  }

  /**
   * Slice at finite signed offsets in caller order. Two to eight changed,
   * ordered selective cuts share one classification pass. Other inputs use
   * per-cut selection. Output slots are reused; copy data you need to retain.
   */
  slice(levels: readonly number[]): ParallelSection4[] {
    if (!this.prepared) throw Error('Call prepare before slice');
    for (const level of levels) if (!Number.isFinite(level)) throw Error('Invalid slice offset');
    // Only compact cuts that need fresh geometry and can reject cells.
    const selective: number[] = [];
    const cuts = Array.from(levels, (level, i) => {
      const cut = (this.pool[i] ??= allocate(this.size));
      if (
        (cut.generation !== this.generation || cut.offset !== level) &&
        (level < this.overlapMin || level > this.overlapMax)
      )
        selective.push(level);
      return cut;
    });
    const shared =
      selective.length >= 2 &&
      selective.length <= 8 &&
      selective.every((v, i) => i === 0 || v >= selective[i - 1]!);
    if (shared) this.classify(selective);
    let column = 0;
    for (let i = 0; i < cuts.length; i++) {
      const out = cuts[i]!;
      const level = levels[i]!;
      if (out.generation === this.generation && out.offset === level) continue;
      const cells =
        level >= this.overlapMin && level <= this.overlapMax
          ? this.tets
          : this.candidates(level, shared ? column++ : -1);
      this.plane.offset = level;
      const written = sliceTetrahedraAmbient(
        this.world,
        cells,
        this.plane,
        out.points,
        this.epsilon,
        out.owners,
        out
      );
      out.triangles = written / 3;
      if (cells !== this.tets) {
        for (let k = 0; k < out.triangles; k++) out.owners[k] = this.original[out.owners[k]!]!;
      }
      out.offset = level;
      out.marched = cells.length / 4;
      out.generation = this.generation;
      this.sliced++;
    }
    return cuts;
  }
}
