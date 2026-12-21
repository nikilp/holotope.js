import {
  convexSectionProfile4,
  convexSectionVolume3,
  MatN,
  ParallelSectionPlan4,
  type ParallelSection4
} from '@holotope/core';
import { deformation, preset as wythoff, study, type Family } from '../convex-duality/model.js';
export { families, type Family } from '../convex-duality/model.js';

// Wythoff's B4 coordinates point a cube corner down w. In the lab the
// zero pose is axis aligned, so its cube profile is the analytic plateau.
// The first four 16-cell vertices form an orthonormal basis. Change only
// coordinates, retaining the exact incidence, ordering and pick identities.
export function preset(family: Family) {
  const source = wythoff(family);
  if (family !== 'cube' && family !== 'cross') return source;
  const axes = family === 'cross' ? source.base : wythoff('cross').base;
  const base = source.base.map((_, i, points) => {
    let dot = 0;
    for (let j = 0; j < 4; j++) dot += axes[(i % 4) * 4 + j]! * points[4 * Math.floor(i / 4) + j]!;
    if (Math.abs(dot - Math.round(dot)) > 1e-12) throw Error('Unexpected B4 basis');
    return Math.round(dot);
  });
  return { ...source, base };
}

type Body = ReturnType<typeof study>['primal'];

function profile(indices: Uint32Array, world: Float64Array) {
  const { minimum, maximum, integral, breaks, volumeAt } = convexSectionProfile4(indices, world);
  const curve: { w: number; volume: number }[] = [];
  for (let i = 1; i < breaks.length; i++) {
    const lo = breaks[i - 1]!,
      hi = breaks[i]!;
    const steps = Math.max(4, Math.ceil((240 * (hi - lo)) / (maximum - minimum)));
    for (let j = 0; j <= steps; j++) {
      const w = j === steps ? hi : lo + ((hi - lo) * j) / steps;
      curve.push({ w, volume: volumeAt(w) });
    }
  }
  return { curve, integral, minimum, maximum, slabs: breaks.length - 1 };
}

function prepare(body: Body, rotation: MatN) {
  const { indices, positions, tetToCell } = body.boundary;
  const world = new Float64Array(positions.length);
  rotation.applyToPositions(positions, world, positions.length / 4);
  // Off-vertex quadrature needs no geometric snap band, even in a thin slab.
  const plan = new ParallelSectionPlan4(indices, 0).prepare(world);
  const measured = profile(indices, world);
  const error = Math.abs(measured.integral / body.stats.volume - 1);
  if (!Number.isFinite(error)) throw Error('Unresolved volume');
  const span = (facet: number) => {
    let low = Infinity,
      high = -Infinity;
    for (let t = 0; t < tetToCell.length; t++) {
      if (tetToCell[t] !== facet) continue;
      const range = plan.rangeOf(t);
      low = Math.min(low, range[0]);
      high = Math.max(high, range[1]);
    }
    return { low, high };
  };
  const section = (w: number) => {
    // On a supporting facet take the interior limit for display. Outside the
    // support the result must be empty; never clamp an exterior request.
    const near = Math.min((measured.maximum - measured.minimum) * 1e-10, 1e-10);
    const level = w === measured.minimum ? w + near : w === measured.maximum ? w - near : w;
    const cut = plan.slice([level])[0]!;
    return { cut, volume: convexSectionVolume3(cut), limit: level !== w };
  };
  return { ...measured, world, body, tetToCell, span, section, error };
}

export type Measured = ReturnType<typeof prepare>;
export function experiment(
  source: ReturnType<typeof preset>,
  stretch: number,
  shear: number,
  turn: number
) {
  const solid = study(source, deformation(stretch, shear), 0);
  const r = (turn * Math.PI) / 180;
  const rotation = MatN.rotationInPlane(4, 0, 3, r)
    .multiply(MatN.rotationInPlane(4, 1, 3, 0.62 * r))
    .multiply(MatN.rotationInPlane(4, 2, 3, -0.46 * r));
  const primal = prepare(solid.primal, rotation);
  const polar = prepare(solid.polar, rotation);
  return { primal, polar, product: solid.product, bySlices: primal.integral * polar.integral };
}

export type Experiment = ReturnType<typeof experiment>;
export function support(cut: ParallelSection4, row: number, vertex: number, dual: Float64Array) {
  let worst = 0;
  for (let i = row * 3; i < row * 3 + 3; i++) {
    let dot = 0;
    for (let k = 0; k < 4; k++) dot += cut.points[i * 4 + k]! * dual[vertex * 4 + k]!;
    worst = Math.max(worst, Math.abs(dot - 1));
  }
  return worst;
}
