import type { ParallelSection4 } from '../projection/parallel-sections.js';

/**
 * Measure the 3-volume inside a closed convex triangulated section in
 * an affine three-flat in R4. Cone triangles to their mean; winding is immaterial.
 * An empty section has zero volume. Assumes each boundary patch occurs once.
 *
 * @param cut - Packed R4 section. Only the active triangle prefix is consumed.
 * @returns Nonnegative 3-volume in the chart's coordinate units.
 */
export function convexSectionVolume3(cut: Pick<ParallelSection4, 'triangles' | 'points'>): number {
  const p = cut.points;
  const count = cut.triangles * 3;
  if (!Number.isSafeInteger(cut.triangles) || count < 0 || count * 4 > p.length)
    throw Error('Invalid active section prefix');
  if (!count) return 0;
  let x = 0,
    y = 0,
    z = 0,
    w = 0;
  for (let i = 0; i < count * 4; i += 4) {
    for (let j = i; j < i + 4; j++)
      if (!Number.isFinite(p[j])) throw Error('Non-finite section point');
    x += p[i]!;
    y += p[i + 1]!;
    z += p[i + 2]!;
    w += p[i + 3]!;
  }
  x /= count;
  y /= count;
  z /= count;
  w /= count;
  let sum = 0;
  for (let i = 0; i < count * 4; i += 12) {
    const a = p[i]! - x,
      b = p[i + 1]! - y,
      c = p[i + 2]! - z;
    const d = p[i + 4]! - x,
      e = p[i + 5]! - y,
      f = p[i + 6]! - z;
    const g = p[i + 8]! - x,
      h = p[i + 9]! - y,
      k = p[i + 10]! - z;
    // Norm of the exterior product, including all four 3×3 minors.
    const u = p[i + 3]! - w,
      v = p[i + 7]! - w,
      r = p[i + 11]! - w;
    sum += Math.hypot(
      a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g),
      a * (e * r - v * h) - b * (d * r - v * g) + u * (d * h - e * g),
      a * (f * r - v * k) - c * (d * r - v * g) + u * (d * k - f * g),
      b * (f * r - v * k) - c * (e * r - v * h) + u * (e * k - f * h)
    );
  }
  return sum / 6;
}
