// Squaring a finite coordinate need not fit in binary64, even if the norm
// itself does. Keep the common path unchanged and scale only at the extremes.
const MIN_NORMAL = 2 ** -1022;

function scaledNorm(a: Float64Array, b?: Float64Array): number {
  let scale = 0;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const x = Math.abs(b ? a[i]! - b[i]! : a[i]!);
    if (!Number.isFinite(x)) return x;
    if (x > scale) {
      const r = scale / x;
      sum = 1 + sum * r * r;
      scale = x;
    } else if (x > 0) {
      const r = x / scale;
      sum += r * r;
    }
  }
  return scale * Math.sqrt(sum);
}

/**
 * A dense N-dimensional vector backed by a Float64Array.
 *
 * CPU-side math in Holotope uses Float64 as the source of truth; conversion
 * to Float32 happens only at the rendering boundary (see the projection
 * module and renderer adapters).
 *
 * Mutating methods operate in place and return `this`, mirroring three.js
 * ergonomics. Use `clone()` when a copy is needed.
 */
export class VecN {
  readonly data: Float64Array;

  constructor(dim: number);
  constructor(values: ArrayLike<number>);
  constructor(arg: number | ArrayLike<number>) {
    if (arguments.length !== 1) {
      throw new Error(
        'VecN: expected exactly one argument — pass either a dimension or an array of values'
      );
    }
    if (typeof arg === 'number') {
      if (!Number.isSafeInteger(arg) || arg < 0) {
        throw new Error('VecN: dimension must be a non-negative safe integer');
      }
      this.data = new Float64Array(arg);
    } else {
      this.data = Float64Array.from(arg);
    }
  }

  get dim(): number {
    return this.data.length;
  }

  static zero(dim: number): VecN {
    return new VecN(dim);
  }

  /** The i-th standard basis vector of R^dim. */
  static basis(dim: number, i: number): VecN {
    const v = new VecN(dim);
    v.data[i] = 1;
    return v;
  }

  clone(): VecN {
    return new VecN(this.data);
  }

  copy(v: VecN): this {
    assertSameDim(this.dim, v.dim);
    this.data.set(v.data);
    return this;
  }

  add(v: VecN): this {
    assertSameDim(this.dim, v.dim);
    for (let i = 0; i < this.data.length; i++) this.data[i]! += v.data[i]!;
    return this;
  }

  sub(v: VecN): this {
    assertSameDim(this.dim, v.dim);
    for (let i = 0; i < this.data.length; i++) this.data[i]! -= v.data[i]!;
    return this;
  }

  multiplyScalar(s: number): this {
    for (let i = 0; i < this.data.length; i++) this.data[i]! *= s;
    return this;
  }

  dot(v: VecN): number {
    assertSameDim(this.dim, v.dim);
    let acc = 0;
    for (let i = 0; i < this.data.length; i++) acc += this.data[i]! * v.data[i]!;
    return acc;
  }

  lengthSq(): number {
    return this.dot(this);
  }

  length(): number {
    const sq = this.lengthSq();
    return sq < MIN_NORMAL || sq === Infinity ? scaledNorm(this.data) : Math.sqrt(sq);
  }

  distanceTo(v: VecN): number {
    assertSameDim(this.dim, v.dim);
    let acc = 0;
    for (let i = 0; i < this.data.length; i++) {
      const d = this.data[i]! - v.data[i]!;
      acc += d * d;
    }
    return acc < MIN_NORMAL || acc === Infinity ? scaledNorm(this.data, v.data) : Math.sqrt(acc);
  }

  normalize(): this {
    const sq = this.lengthSq();
    if (sq >= MIN_NORMAL && sq < Infinity) return this.multiplyScalar(1 / Math.sqrt(sq));
    // A usable direction can have an unrepresentable norm or reciprocal.
    // Divide by the largest component first; multiplying by its inverse
    // would overflow for subnormals.
    let scale = 0;
    for (let i = 0; i < this.dim; i++) scale = Math.max(scale, Math.abs(this.data[i]!));
    if (scale === 0) throw new Error('VecN: cannot normalize a zero vector');
    if (!Number.isFinite(scale)) return this.multiplyScalar(1 / Math.sqrt(sq));
    for (let i = 0; i < this.dim; i++) this.data[i]! /= scale;
    return this.multiplyScalar(1 / Math.sqrt(this.lengthSq()));
  }

  equalsApprox(v: VecN, epsilon = 1e-12): boolean {
    if (this.dim !== v.dim) return false;
    for (let i = 0; i < this.data.length; i++) {
      if (Math.abs(this.data[i]! - v.data[i]!) > epsilon) return false;
    }
    return true;
  }

  toArray(): number[] {
    return Array.from(this.data);
  }
}

export function assertSameDim(a: number, b: number): void {
  if (a !== b) {
    throw new Error(`Holotope: dimension mismatch (${a} vs ${b})`);
  }
}
