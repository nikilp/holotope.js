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

// Round the positive ratio once, keeping 53 significant bits down to the
// subnormal limit. The common 2^-2148 scale cancels before any conversion.
function unitFraction(numerator: bigint, denominator: bigint): number {
  let shift = BigInt(denominator.toString(2).length - numerator.toString(2).length);
  if ((numerator << shift) < denominator) shift++;
  const places = shift > 1022n ? 1074n : shift + 52n;
  const scaled = numerator << places;
  let q = scaled / denominator;
  const twiceRemainder = 2n * (scaled % denominator);
  if (twiceRemainder > denominator || (twiceRemainder === denominator && (q & 1n))) q++;
  return Number(q) * 2 ** -Number(places);
}

export function crossingFraction(
  a: number, b: number, plane: { normal: { data: Float64Array }; offset: number } | undefined,
  positions: Float64Array, from: number, to: number
): number {
  // A snapped vertex is the endpoint even if the opposite distance overflowed.
  if (b === 0) return 1;
  // A finite point can have an infinite residual or a residual smaller than
  // one subnormal. In either case its rounded distance loses the edge ratio.
  if (plane && (!Number.isFinite(a) || !Number.isFinite(b) || -a < 2 ** -1022 || b < 2 ** -1022)) {
    const n = plane.normal.data;
    const lo = residualUnits(n, plane.offset, positions, from * n.length);
    const hi = residualUnits(n, plane.offset, positions, to * n.length);
    if (lo !== undefined && hi !== undefined && lo < 0n && hi > 0n)
      return unitFraction(-lo, hi - lo);
  }
  const delta = a - b;
  // Opposite finite distances can overflow their difference.
  return Number.isFinite(delta) ? a / delta : (a * 0.5) / (a * 0.5 - b * 0.5);
}

export function crossingCoordinate(a: number, b: number, t: number): number {
  // A welded endpoint must be copied, even if a + (b - a) loses b.
  if (t === 1) return b;
  if (t === 0) return a;
  const delta = b - a;
  return Number.isFinite(delta) ? a + t * delta : (1 - t) * a + t * b;
}
