import { MatN } from '../math/matn.js';
import { symmetricEigenDecomposition } from '../spectral/symmetric-eigen.js';

/** Directional comparison of the two centered, unnormalized moment matrices. */
export interface PolarMomentSpectrumN {
  /** The reference constant 2^(2n+1) / (3 (n+2)!), attained by the cube. */
  readonly reference: number;
  /** Increasing eigenvalues of Lᵀ M(polar) L / reference, where LLᵀ = M(body). */
  readonly ratios: Float64Array;
  /** Columns are unit directions attaining the ratios. Ties give a space, not a unique direction. */
  readonly directions: MatN;
  /** Maximum absolute eigensolver residual in the reduced symmetric problem. */
  readonly maxResidual: number;
  /** Select an oriented witness near a previous normal, respecting tied extrema. */
  readonly alignedDirection: (end: 'min' | 'max', previous: ArrayLike<number>) => Float64Array;
  /** Evaluate the same quotient for any finite nonzero source direction. */
  readonly ratioAlong: (direction: ArrayLike<number>) => number;
}

function factor(m: MatN) {
  const n = m.n;
  let scale = 0;
  for (const x of m.data) scale = Math.max(scale, Math.abs(x));
  if (!(scale > 0 && Number.isFinite(scale))) throw Error('Expected finite positive moments');
  const l = new MatN(n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j <= i; j++) {
      if (Math.abs(m.get(i, j) - m.get(j, i)) > 1e-12 * scale)
        throw Error('Expected symmetric moment matrix');
      let v = m.get(i, j) / scale;
      for (let k = 0; k < j; k++) v -= l.get(i, k) * l.get(j, k);
      if (i === j && !(v > 1e-13)) throw Error('Moment matrix is singular or unresolved');
      l.set(i, j, i === j ? Math.sqrt(v) : v / l.get(j, j));
    }
  return { l, scale };
}

// Conservative conditioning screen for M = LLᵀ. Frobenius norms give
// κ₂(M) ≤ ‖L‖²_F ‖L⁻¹‖²_F. Solve against the coordinate axes in turn.
function conditionScreen(l: MatN) {
  let inverseSquared = 0;
  const x = new Float64Array(l.n);
  for (let j = 0; j < l.n; j++) {
    for (let i = j; i < l.n; i++) {
      let v = Number(i === j);
      for (let k = j; k < i; k++) v -= l.get(i, k) * x[k]!;
      x[i] = v / l.get(i, i);
      inverseSquared += x[i]! ** 2;
    }
  }
  return inverseSquared * l.data.reduce((sum, v) => sum + v * v, 0);
}

/**
 * Centered inertia ellipsoid E = M^(1/2) B₂. Support is the maximum dot
 * product with the supplied vector, not a radial length. The polar here is
 * the polar of E; it is generally different from the inertia ellipsoid of K°.
 *
 * @param moment - Positive definite M = ∫(x−g)(x−g)ᵀ dx, without volume normalization.
 * @returns Euclidean volume and support functions for E and its origin polar.
 */
export function inertiaEllipsoidN(moment: MatN) {
  const n = moment.n;
  if (!Number.isInteger(n) || n < 1 || n > 64) throw Error('Expected dimension from 1 to 64');
  const { l, scale } = factor(moment);
  const root = Math.sqrt(scale);
  let logVolume = n % 2 ? Math.LN2 : 0;
  for (let k = n; k >= 2; k -= 2) logVolume += Math.log((2 * Math.PI) / k);
  for (let i = 0; i < n; i++) logVolume += Math.log(l.get(i, i) * root);
  const volume = Math.exp(logVolume);
  if (!(volume > 0 && Number.isFinite(volume))) throw Error('Ellipsoid volume out of range');

  function evaluate(u: ArrayLike<number>, polar: boolean) {
    if (u.length !== n) throw Error('Direction dimension mismatch');
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      if (polar) {
        let x = u[i]!;
        for (let j = 0; j < i; j++) x -= l.get(i, j) * y[j]!;
        y[i] = x / l.get(i, i);
      } else {
        for (let j = i; j < n; j++) y[i]! += l.get(j, i) * u[j]!;
      }
    }
    const result = Math.hypot(...y) * (polar ? 1 / root : root);
    if (!Number.isFinite(result)) throw Error('Invalid or unresolved support direction');
    return result;
  }
  return {
    volume,
    support: (u: ArrayLike<number>) => evaluate(u, false),
    polarSupport: (u: ArrayLike<number>) => evaluate(u, true)
  };
}

/**
 * Compare two positive definite moment matrices by the generalized Rayleigh
 * quotient uᵀ B u / (c_n uᵀ A⁻¹ u). Uses Cholesky factors; no explicit inverse.
 * For the inertia Mahler experiment supply a centrally symmetric solid and its
 * origin polar, both at unit density. This routine does not establish polarity,
 * symmetry of the bodies, or a conjecture. See https://arxiv.org/abs/2612.28784.
 *
 * Rejects a pair when machine epsilon times the Frobenius condition
 * screen for either factorization exceeds 1e-8. This heuristic guards
 * against lost input precision even when the reduced residual is tiny.
 *
 * @param body - A, integral of centered outer products over the body, not divided by volume.
 * @param polar - B, the corresponding integral over its polar.
 * @returns Extremal ratios, witnesses and a probe for other directions.
 */
export function polarMomentSpectrumN(body: MatN, polar: MatN): PolarMomentSpectrumN {
  const n = body.n;
  if (polar.n !== n || !Number.isInteger(n) || n < 1 || n > 64)
    throw Error('Expected matching dimensions from 1 to 64');
  let reference = 1 / 3;
  for (let j = 1; j <= n; j++) reference *= 4 / (j + 2);
  const a = factor(body),
    b = factor(polar);
  if (Math.max(conditionScreen(a.l), conditionScreen(b.l)) * Number.EPSILON > 1e-8)
    throw Error('Ill-conditioned moment pair, change coordinates before integration');
  const scale = (a.scale * b.scale) / reference;
  if (!(scale > 0 && Number.isFinite(scale))) throw Error('Moment scale out of range');
  const product = b.l.transpose().multiply(a.l);
  const normalized = product.transpose().multiply(product);
  for (let i = 0; i < normalized.data.length; i++) normalized.data[i]! *= scale;
  const eig = symmetricEigenDecomposition(normalized, { tolerance: 1e-14 });
  if (!(eig.values[0]! > Math.max(10 * eig.maxResidual, 1e-13 * eig.values[n - 1]!)))
    throw Error('Unresolved polar spectrum');
  const directions = a.l.multiply(eig.vectors);
  for (let j = 0; j < n; j++) {
    let length = 0;
    for (let i = 0; i < n; i++) length = Math.hypot(length, directions.get(i, j));
    for (let i = 0; i < n; i++) directions.set(i, j, directions.get(i, j) / length);
  }
  return {
    reference,
    ratios: eig.values,
    directions,
    maxResidual: eig.maxResidual,
    alignedDirection(end, previous) {
      if (end !== 'min' && end !== 'max') throw Error('Expected min or max');
      if (previous.length !== n || !Array.from(previous).every(Number.isFinite))
        throw Error('Expected finite direction of matching dimension');
      const size = Math.hypot(...Array.from(previous));
      if (!(size > 0 && Number.isFinite(size))) throw Error('Expected nonzero direction');
      const ref = Float64Array.from(previous, (x) => x / size);
      const index = end === 'min' ? 0 : n - 1;
      const value = eig.values[index]!;
      const tol = Math.max(4 * eig.maxResidual, 64 * Number.EPSILON * eig.values[n - 1]!);
      // Map the whole tied subspace back to source coordinates before
      // projecting the previous normal. Its columns need not be orthogonal.
      const basis: Float64Array[] = [];
      const result = new Float64Array(n);
      const dot = (a: Float64Array, b: Float64Array) => a.reduce((s, x, i) => s + x * b[i]!, 0);
      for (let k = 0; k < n; k++) {
        if (Math.abs(eig.values[k]! - value) > tol) continue;
        const q = Float64Array.from({ length: n }, (_, i) => directions.get(i, k));
        for (const b of basis) {
          const t = dot(q, b);
          for (let i = 0; i < n; i++) q[i]! -= t * b[i]!;
        }
        const len = Math.hypot(...q);
        if (len <= 1e-13) continue;
        for (let i = 0; i < n; i++) q[i]! /= len;
        basis.push(q);
        const t = dot(q, ref);
        for (let i = 0; i < n; i++) result[i]! += t * q[i]!;
      }
      const len = Math.hypot(...result);
      if (len <= 1e-12) return Float64Array.from({ length: n }, (_, i) => directions.get(i, index));
      return result.map((x) => x / len);
    },
    ratioAlong(direction) {
      if (direction.length !== n) throw Error('Direction dimension mismatch');
      const u = Float64Array.from(direction);
      const size = Math.max(...u.map(Math.abs));
      if (!(size > 0 && Number.isFinite(size))) throw Error('Expected finite nonzero direction');
      for (let i = 0; i < n; i++) u[i]! /= size;
      const y = new Float64Array(n);
      let numerator = 0,
        denominator = 0;
      for (let i = 0; i < n; i++) {
        let v = u[i]!,
          w = 0;
        for (let j = 0; j < i; j++) v -= a.l.get(i, j) * y[j]!;
        for (let j = i; j < n; j++) w += b.l.get(j, i) * u[j]!;
        y[i] = v / a.l.get(i, i);
        denominator += y[i]! ** 2;
        numerator += w * w;
      }
      return scale * (numerator / denominator);
    }
  };
}
