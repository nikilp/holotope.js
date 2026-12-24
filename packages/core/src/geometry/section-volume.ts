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
  // Keep triple products in range even when six times the result overflows.
  // Subtract a common anchor before averaging to retain small local offsets.
  let extent = 0;
  for (let i = 0; i < count * 4; i++) {
    if (!Number.isFinite(p[i])) throw Error('Non-finite section point');
    extent = Math.max(extent, Math.abs(p[i]! - p[i % 4]!));
  }
  if (extent === 0) return 0;
  const scale = extent > 1e90 || extent < 1e-90 ? extent : 1;
  const at = (i: number) => (p[i]! - p[i % 4]!) / scale;
  let x = 0,
    y = 0,
    z = 0,
    w = 0;
  for (let i = 0; i < count * 4; i += 4) {
    x += at(i);
    y += at(i + 1);
    z += at(i + 2);
    w += at(i + 3);
  }
  x /= count;
  y /= count;
  z /= count;
  w /= count;
  let sum = 0;
  for (let i = 0; i < count * 4; i += 12) {
    const a = at(i) - x,
      b = at(i + 1) - y,
      c = at(i + 2) - z;
    const d = at(i + 4) - x,
      e = at(i + 5) - y,
      f = at(i + 6) - z;
    const g = at(i + 8) - x,
      h = at(i + 9) - y,
      k = at(i + 10) - z;
    // Norm of the exterior product, including all four 3×3 minors.
    const u = at(i + 3) - w,
      v = at(i + 7) - w,
      r = at(i + 11) - w;
    sum += Math.hypot(
      a * (e * k - f * h) - b * (d * k - f * g) + c * (d * h - e * g),
      a * (e * r - v * h) - b * (d * r - v * g) + u * (d * h - e * g),
      a * (f * r - v * k) - c * (d * r - v * g) + u * (d * k - f * g),
      b * (f * r - v * k) - c * (e * r - v * h) + u * (e * k - f * h)
    );
  }
  const volume = (sum / 6) * scale * scale * scale;
  if (!Number.isFinite(volume) || (volume === 0 && sum > 0)) throw Error('Section volume out of range');
  return volume;
}
