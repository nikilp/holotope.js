import { ParallelSectionPlan4 } from '../projection/parallel-sections.js';
import { convexSectionVolume3 } from './section-volume.js';

// Four-point Gauss–Legendre rule on [-1,1]. Interior samples also
// determine the entire cubic slice profile within each open interval.
const a = Math.sqrt((3 + 2 * Math.sqrt(6 / 5)) / 7);
const b = Math.sqrt((3 - 2 * Math.sqrt(6 / 5)) / 7);
const nodes = [-a, -b, b, a];
const w = (18 - Math.sqrt(30)) / 36;
const weights = [w, 1 - w, 1 - w, w];

/**
 * Recover parallel section volumes and the first two raw height moments of
 * a full-dimensional convex 4-polytope. Between vertex heights cut vertices
 * move affinely, so section volume is at most cubic. The quadrature integrates
 * height squared times that cubic exactly in real arithmetic. Uses Float64;
 * near-coincident levels within 64 epsilons of the coordinate scale are merged.
 * Requires a closed, nonoverlapping boundary triangulation (not verified).
 *
 * @param indices - Packed groups of four vertex indices for the boundary.
 * @param positions - Packed x,y,z,w positions.
 * @param axis - Height coordinate (0 to 3); rotate into the desired frame first.
 * @returns Break heights, integrated volume, raw moments and a volume evaluator.
 * At a supporting plane the evaluator takes the interior limit; outside it returns zero.
 */
export function convexSectionProfile4(indices: Uint32Array, positions: Float64Array, axis = 3) {
  if (!Number.isInteger(axis) || axis < 0 || axis > 3 || !indices.length)
    throw new RangeError('Invalid section axis or empty boundary');
  const world = positions.slice();
  if (axis !== 3)
    for (let i = 0; i < world.length; i += 4) {
      const z = world[i + axis]!;
      world[i + axis] = world[i + 3]!;
      world[i + 3] = z;
    }
  const plan = new ParallelSectionPlan4(indices, 0).prepare(world);
  const heights = Array.from(new Set(Array.from(indices, (i) => world[4 * i + 3]!))).sort(
    (x, y) => x - y
  );
  const minimum = heights[0]!,
    maximum = heights.at(-1)!;
  const tol = 64 * Number.EPSILON * Math.max(Math.abs(minimum), Math.abs(maximum));
  if (!Number.isFinite(maximum - minimum) || maximum - minimum <= tol)
    throw Error('Unresolved height range');
  const breaks = [minimum];
  for (const h of heights) if (h - breaks.at(-1)! > tol && maximum - h > tol) breaks.push(h);
  breaks.push(maximum);
  let integral = 0,
    firstMoment = 0,
    secondMoment = 0;
  const samples: number[][] = [];
  for (let i = 1; i < breaks.length; i++) {
    const low = breaks[i - 1]!,
      high = breaks[i]!,
      half = (high - low) / 2;
    const offsets = nodes.map((t) => low + half * (1 + t));
    const values = plan.slice(offsets).map((cut) => convexSectionVolume3(cut));
    samples.push(values);
    for (let j = 0; j < 4; j++) {
      const dv = half * weights[j]! * values[j]!,
        h = offsets[j]!;
      integral += dv;
      firstMoment += dv * h;
      secondMoment += dv * h * h;
    }
  }
  if (!(integral > 0) || ![integral, firstMoment, secondMoment].every(Number.isFinite))
    throw Error('Unresolved section integral');
  function volumeAt(height: number) {
    if (!Number.isFinite(height)) throw new RangeError('Invalid height');
    if (height < minimum || height > maximum) return 0;
    let i = 0,
      hi = breaks.length - 1;
    while (hi - i > 1) {
      const k = Math.floor((i + hi) / 2);
      if (height < breaks[k]!) hi = k;
      else i = k;
    }
    const t = 2 * ((height - breaks[i]!) / (breaks[hi]! - breaks[i]!)) - 1;
    let volume = 0;
    for (let j = 0; j < 4; j++) {
      let v = samples[i]![j]!;
      for (let k = 0; k < 4; k++) if (k !== j) v *= (t - nodes[k]!) / (nodes[j]! - nodes[k]!);
      volume += v;
    }
    return Math.max(0, volume);
  }
  return {
    minimum,
    maximum,
    breaks: breaks.slice(),
    integral,
    firstMoment,
    secondMoment,
    volumeAt
  };
}
