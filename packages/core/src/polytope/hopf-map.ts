/** Homogeneous complex coordinates [u:v], packed as real and imaginary pairs. */
export type HopfProjectivePoint = readonly [number, number, number, number];

/**
 * Map a finite nonzero homogeneous pair to the unit Hopf base sphere.
 * The chart u/v sends zero north, infinity south, and +i toward +y.
 * The sphere position is a Float64 display coordinate. Keep the original
 * homogeneous pair to distinguish finite values that round to a pole.
 */
export function hopfBasePoint(point: HopfProjectivePoint): [number, number, number] {
  const [a, b, c, d] = point;
  const scale = Math.max(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(d));
  if (!Number.isFinite(scale) || scale === 0) {
    throw new RangeError('hopfBasePoint: the homogeneous pair must be finite and nonzero');
  }
  const x = a / scale;
  const y = b / scale;
  const s = c / scale;
  const t = d / scale;
  const u2 = x * x + y * y;
  const v2 = s * s + t * t;
  const sum = u2 + v2;
  return [2 * (x * s + y * t) / sum, 2 * (y * s - x * t) / sum, (v2 - u2) / sum];
}
