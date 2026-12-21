// A finite binary64 is an integer multiple of 2^-1074.
const view = new DataView(new ArrayBuffer(8));
export function units(x: number): bigint {
  if (x === 0) return 0n;
  view.setFloat64(0, x);
  const bits = view.getBigUint64(0);
  const exp = (bits >> 52n) & 2047n;
  const fraction = bits & ((1n << 52n) - 1n);
  const raw = exp === 0n ? fraction : ((1n << 52n) | fraction) << (exp - 1n);
  return x < 0 ? -raw : raw;
}

// Round a signed ratio once, including coordinates larger than one.
// The denominator is positive. Scale the divisor for large results.
export function roundedRatio(numerator: bigint, denominator: bigint): number {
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
