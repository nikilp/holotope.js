// r is position along a line. w is a periodic internal coordinate, in cycles.
export const approximants = [
  [1, 1],
  [3, 2],
  [7, 5],
  [17, 12],
  [41, 29]
] as const;
export const sourceSlope = Math.SQRT2;
export const startingPhase = 0.17;

export function potential(r: number, w: number): number {
  const turn = 2 * Math.PI;
  return Math.cos(turn * r) + 0.65 * Math.cos(turn * w) + 0.25 * Math.cos(turn * (r - w) + 0.3);
}

export function correctedPotential(r: number, slope: number, phase: number, grade: number): number {
  const shift = phase + grade * r;
  return potential(r, slope * r + shift);
}

export function sampleProfile(order: number, span: number, count = 512) {
  const fraction = approximants[order];
  if (
    !fraction ||
    !Number.isInteger(order) ||
    !Number.isFinite(span) ||
    span <= 0 ||
    span > 32 ||
    !Number.isInteger(count) ||
    count < 32 ||
    count > 4096
  )
    throw new RangeError('Invalid sampling window');
  const slope = fraction[0] / fraction[1];
  const direct = new Float64Array(count);
  const fixed = new Float64Array(count);
  const graded = new Float64Array(count);
  let fixedError = 0;
  let gradedError = 0;
  for (let i = 0; i < count; i++) {
    const r = -span / 2 + (i * span) / count;
    direct[i] = potential(r, startingPhase + sourceSlope * r);
    fixed[i] = correctedPotential(r, slope, startingPhase, 0);
    graded[i] = correctedPotential(r, slope, startingPhase, sourceSlope - slope);
    fixedError = Math.max(fixedError, Math.abs(fixed[i]! - direct[i]!));
    gradedError = Math.max(gradedError, Math.abs(graded[i]! - direct[i]!));
  }
  return { direct, fixed, graded, fixedError, gradedError };
}

// One-sided magnitudes, normalized by the Hann window sum. Bin k is k/span cycles per unit.
export function fourierMagnitude(samples: Float64Array, bins: number): Float64Array {
  const n = samples.length;
  if (!Number.isInteger(bins) || n < 3 || bins < 1 || bins > Math.min(128, 1 + Math.floor(n / 2)))
    throw new RangeError('Invalid frequency range');
  const window = Float64Array.from(samples, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
  const sum = window.reduce((a, b) => a + b, 0);
  return Float64Array.from({ length: bins }, (_, k) => {
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const angle = (2 * Math.PI * k * i) / n;
      const value = window[i]! * samples[i]!;
      re += value * Math.cos(angle);
      im -= value * Math.sin(angle);
    }
    return Math.hypot(re, im) / sum;
  });
}
