import { convexSectionProfile4 } from '@holotope/core';
import { axes, direction, frame, type Probe, type Solid, type Study } from './model.js';

// An orthogonal projection has the original support in every direction of
// the target plane. Polarization recovers the two-dimensional shape matrix.
export function projection(
  s: Study,
  probe: Probe,
  degrees: number,
  raw: boolean,
  r = frame(direction(s, probe), 0)
) {
  const u = axes.map((i) => r.get(3, i)),
    v = axes.map((i) => r.get(0, i));
  const radians = (degrees * Math.PI) / 180;
  const dx = Math.cos(radians),
    dy = Math.sin(radians);
  function ellipse(h: (d: number[]) => number) {
    const xx = h(u) ** 2,
      yy = h(v) ** 2;
    const xy = (h(u.map((x, i) => x + v[i]!)) ** 2 - xx - yy) / 2;
    // Support contact = Qd / √(dᵀQd), generally off the normal line.
    const x = xx * dx + xy * dy,
      y = xy * dx + yy * dy;
    const support = Math.sqrt(dx * x + dy * y);
    return { xx, xy, yy, support, contact: [x / support, y / support] as const };
  }
  return {
    u,
    v,
    dx,
    dy,
    raw,
    inner: ellipse(
      raw
        ? s.left.ellipsoid.support
        : (d) => Math.sqrt(s.spectrum.reference) * s.left.ellipsoid.polarSupport(d)
    ),
    outer: ellipse(s.right.ellipsoid.support)
  };
}
export type Projection = ReturnType<typeof projection>;

function liftSide(side: Solid, axis: number, dual: boolean) {
  const { indices, positions } = side.boundary;
  const profile = convexSectionProfile4(indices, positions, axis);
  const breaks = [0, ...profile.breaks.filter((x) => x > 0)];
  // Derivative of |r B| for the unit cube or octahedron in R³.
  const factor = dual ? 4 : 24;
  const density = (r: number) => factor * r * r * profile.volumeAt(r);
  let volume = 0;
  // Three-point Gauss on each positive slab integrates r² times a cubic.
  // No entries of the moment matrix are used to obtain this volume.
  for (let i = 1; i < breaks.length; i++) {
    const a = breaks[i - 1]!,
      b = breaks[i]!;
    const mid = (a + b) / 2,
      half = (b - a) / 2,
      delta = half * Math.sqrt(3 / 5);
    volume += (half * (5 * density(mid - delta) + 8 * density(mid) + 5 * density(mid + delta))) / 9;
  }
  const moment = side.stats.covarianceAtCenter.get(axis, axis);
  const predicted = (moment * factor) / 2;
  const relativeError = Math.abs(volume / predicted - 1);
  return {
    volume,
    moment,
    predicted,
    relativeError,
    factor,
    breaks,
    maximum: profile.maximum,
    density,
    section: profile.volumeAt
  };
}
export function lift(s: Study, axis: number) {
  if (s.family === 'oblique' || s.shear !== 0)
    throw Error('Use independent sign symmetry in the chosen coordinates');
  const body = liftSide(s.left, axis, false),
    polar = liftSide(s.right, axis, true);
  return {
    body,
    polar,
    axis,
    product: body.volume * polar.volume,
    reference: 4 ** 6 / 720,
    momentProduct: body.moment * polar.moment,
    reference4: s.spectrum.reference
  };
}
export type Lift = ReturnType<typeof lift>;
