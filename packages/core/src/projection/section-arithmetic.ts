// The geometric tolerance is a modelling choice. Rounding error determines
// when to evaluate the comparison more carefully; it never widens the band.
// For n products and n additions/subtractions the forward error is bounded
// by gamma_(n+1) times the sum of absolute terms, plus underflow. Use a
// generous envelope for the rounded magnitude and both threshold operations.
// JS typed-array dimensions give (n+2)*EPSILON << 1.
function errorBudget(magnitude: number, dim: number): number {
  return 4 * (dim + 2) * (Number.EPSILON * magnitude + Number.MIN_VALUE);
}

export function planeValue4(
  n: Float64Array, offset: number, x: number, y: number, z: number, w: number, band?: number
): number {
  const a = n[0]! * x, b = n[1]! * y, c = n[2]! * z, d = n[3]! * w;
  const value = a + b + c + d - offset;
  const size = Math.abs(a) + Math.abs(b) + Math.abs(c) + Math.abs(d) + Math.abs(offset);
  const error = errorBudget(size, 4);
  const eps = band ?? 0;
  if (Math.abs(value) > eps + error) return value;
  if (Math.abs(value) < eps - error) return 0;
  return resolve(n, offset, [x, y, z, w], value, band);
}

export function planeValueN(
  n: Float64Array, offset: number, point: ArrayLike<number>, band?: number
): number {
  let value = 0, size = Math.abs(offset);
  for (let i = 0; i < n.length; i++) {
    const term = n[i]! * point[i]!;
    value += term;
    size += Math.abs(term);
  }
  value -= offset;
  const error = errorBudget(size, n.length);
  const eps = band ?? 0;
  if (Math.abs(value) > eps + error) return value;
  if (Math.abs(value) < eps - error) return 0;
  return resolve(n, offset, point, value, band);
}

// A finite binary64 is an integer multiple of 2^-1074. Only ambiguous
// comparisons take this branch. Products use the 2^-2148 grid.
const view = new DataView(new ArrayBuffer(8));
function units(x: number): bigint {
  if (x === 0) return 0n;
  view.setFloat64(0, x);
  const bits = view.getBigUint64(0);
  const exp = (bits >> 52n) & 2047n;
  const fraction = bits & ((1n << 52n) - 1n);
  const raw = exp === 0n ? fraction : ((1n << 52n) | fraction) << (exp - 1n);
  return x < 0 ? -raw : raw;
}

function residualUnits(n: Float64Array, offset: number, p: ArrayLike<number>, base: number) {
  if (!Number.isFinite(offset)) return undefined;
  let sum = -(units(offset) << 1074n);
  for (let i = 0; i < n.length; i++) {
    const a = n[i]!, b = p[base + i]!;
    if (!Number.isFinite(a) || !Number.isFinite(b)) return undefined;
    if (a !== 0 && b !== 0) sum += units(a) * units(b);
  }
  return sum;
}

function resolve(n: Float64Array, offset: number, p: ArrayLike<number>, value: number, band?: number) {
  const eps = band ?? 0;
  if (!Number.isFinite(offset) || !Number.isFinite(eps) || eps < 0)
    return Math.abs(value) <= eps ? 0 : value;
  const sum = residualUnits(n, offset, p, 0);
  if (sum === undefined) return value;
  const abs = sum < 0n ? -sum : sum;
  if (abs <= (units(eps) << 1074n)) return 0;
  // Round once to nearest/even, respecting the subnormal spacing. The
  // marcher still needs the side when a nonzero distance rounds to zero.
  const shift = BigInt(Math.max(1074, abs.toString(2).length - 53));
  let high = abs >> shift;
  const low = abs - (high << shift), half = 1n << (shift - 1n);
  if (low > half || (low === half && (high & 1n) !== 0n)) high++;
  const rounded = Number(high) * 2 ** (Number(shift) - 2148);
  const distance = band !== undefined && rounded === 0 ? Number.MIN_VALUE : rounded;
  return sum < 0n ? -distance : distance;
}

// Round a signed ratio once, including coordinates larger than one.
// The denominator is positive. Scale the divisor for large results.
function roundedRatio(numerator: bigint, denominator: bigint): number {
  if (numerator === 0n) return 0;
  const abs = numerator < 0n ? -numerator : numerator;
  let exponent = BigInt(abs.toString(2).length - denominator.toString(2).length);
  if (exponent >= 0n ? abs < (denominator << exponent) : (abs << -exponent) < denominator)
    exponent--;
  const power = exponent < -1022n ? -1074n : exponent - 52n;
  const scaled = power < 0n ? abs << -power : abs;
  const divisor = power > 0n ? denominator << power : denominator;
  let q = scaled / divisor;
  const twiceRemainder = 2n * (scaled % divisor);
  if (twiceRemainder > divisor || (twiceRemainder === divisor && (q & 1n))) q++;
  return Number(numerator < 0n ? -q : q) * 2 ** Number(power);
}

// Ordinary edges need just t. On an extreme edge t can round to an endpoint
// while the much smaller weight still contributes a whole unit of position.
export type CrossingBlend = number | { fromWeight: number; t: number } | {
  left: bigint; right: bigint; total: bigint; fromWeight: number; t: number;
};

// Below sqrt(machine epsilon), subtracting a near-unit parameter from
// one can lose over half the significand. Interpolating a very long edge
// with that parameter can also lose whole coordinate units. Switch both
// orientations to independent weights. This is not a geometric band.
const smallWeight = 2 ** -26;

export function crossingBlend(
  a: number, b: number, plane: { normal: { data: Float64Array }; offset: number } | undefined,
  positions: Float64Array, from: number, to: number
): CrossingBlend {
  // A snapped vertex is the endpoint even if the opposite distance overflowed.
  if (b === 0) return 1;
  const delta = a - b;
  const t = Number.isFinite(delta) ? a / delta : (a * 0.5) / (a * 0.5 - b * 0.5);
  if (t > Number.EPSILON && t < 1 - Number.EPSILON && -a >= 2 ** -1022 && b >= 2 ** -1022) {
    if (t > smallWeight && t < 1 - smallWeight) return t;
    // The small weight still fits comfortably in Float64. Divide the two
    // magnitudes separately, without a near-unit subtraction or a BigInt
    // conversion per coordinate on every near-tangent face.
    const fromWeight = Number.isFinite(delta) ? -b / delta : (-b * 0.5) / (a * 0.5 - b * 0.5);
    return { fromWeight, t };
  }
  // Use both residuals even when reversing the normal. For custom distance
  // functions use only the caller's returned values.
  let lo: bigint | undefined, hi: bigint | undefined;
  if (plane) {
    const n = plane.normal.data;
    lo = residualUnits(n, plane.offset, positions, from * n.length);
    hi = residualUnits(n, plane.offset, positions, to * n.length);
  } else if (Number.isFinite(a) && Number.isFinite(b)) {
    lo = units(a);
    hi = units(b);
  }
  if (lo === undefined || hi === undefined || lo >= 0n || hi <= 0n) return t;
  const total = hi - lo;
  return { left: hi, right: -lo, total, fromWeight: roundedRatio(hi, total), t: roundedRatio(-lo, total) };
}

export function crossingCoordinate(a: number, b: number, blend: CrossingBlend): number {
  if (typeof blend !== 'number' && !('total' in blend)) {
    const { fromWeight, t } = blend;
    // Across zero the two products cannot overflow on addition. For
    // same-sign coordinates use the nearer end (finite difference, exact
    // preservation of constant rows even near Number.MAX_VALUE).
    if ((a < 0) !== (b < 0)) return a * fromWeight + b * t;
    return t < 0.5 ? a + t * (b - a) : b + fromWeight * (a - b);
  }
  if (typeof blend !== 'number' && Number.isFinite(a) && Number.isFinite(b)) {
    return roundedRatio(units(a) * blend.left + units(b) * blend.right, blend.total << 1074n);
  }
  const t = typeof blend === 'number' ? blend : blend.t;
  // A welded endpoint must be copied, even if a + (b - a) loses b.
  if (t === 1) return b;
  if (t === 0) return a;
  const delta = b - a;
  return Number.isFinite(delta) ? a + t * delta : (1 - t) * a + t * b;
}
