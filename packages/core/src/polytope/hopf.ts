import { CellComplex } from '../geometry/cell-complex.js';

export interface HopfFiberOptions {
  /** A finite nonzero base point on S² (normalized internally). */
  base: [number, number, number];
  /** Finite positive radius of the 3-sphere carrying the fiber. Default 1. */
  radius?: number;
  /** Integer polyline segment count of at least three. Default 96. */
  segments?: number;
}

/**
 * One fiber of the Hopf fibration S³ → S²: the great circle of the
 * 3-sphere sitting over a base point.
 *
 * With the Hopf map written as
 *
 *   h(x₀,x₁,x₂,x₃) = (2(x₀x₂ + x₁x₃), 2(x₁x₂ − x₀x₃), x₂²+x₃² − x₀²−x₁²),
 *
 * each output component is invariant under the simultaneous equal-angle
 * rotation of the (x₀,x₁) and (x₂,x₃) planes — so that isoclinic flow
 * *is* the fiber direction, and every fiber is a Clifford circle. A
 * nonpolar preimage starts with x₁ = 0 and x₀ ≥ 0. Computing from the
 * larger complex coordinate avoids cancellation near either pole.
 * The north pole's fiber is the (x₂,x₃)-plane circle.
 *
 * Returns a closed polyline CellComplex (1-cells), renderable by
 * ProjectedEdges3D. Projecting with PerspectiveProjection at
 * viewDistance = radius is exactly stereographic projection from the
 * pole, under which every fiber maps to a perfect circle (or a line
 * through the pole) and any two fibers are linked once.
 */
export function createHopfFiber(options: HopfFiberOptions): CellComplex {
  const radius = options.radius ?? 1;
  const segments = options.segments ?? 96;
  if (!Number.isSafeInteger(segments) || segments < 3 || segments > 2 ** 32) {
    throw new Error(`createHopfFiber: segments must be an integer in [3, 2^32], got ${segments}`);
  }
  if (!Number.isFinite(radius) || radius <= 0) throw new Error('createHopfFiber: radius must be finite and positive');
  const [bx, by, bz] = options.base;
  const scale = Math.max(Math.abs(bx), Math.abs(by), Math.abs(bz));
  if (!Number.isFinite(scale) || scale === 0) throw new Error('createHopfFiber: base point must be finite and nonzero');
  const x = bx / scale;
  const y = by / scale;
  const z = bz / scale;
  const norm = Math.hypot(x, y, z);
  const c = z / norm;

  // A point on the fiber over (a, b, c).
  let p0: [number, number, number, number];
  if (c <= 0) {
    const x0 = Math.sqrt((1 - c) / 2);
    p0 = [x0, 0, (x / norm) / (2 * x0), -(y / norm) / (2 * x0)];
  } else if (bx === 0 && by === 0) {
    p0 = [0, 0, 1, 0];
  } else {
    const v = Math.sqrt((1 + c) / 2);
    // Normalize the transverse direction separately. Dividing by the
    // transverse norm after scaling the entire base loses subnormal angles.
    const transverseScale = Math.max(Math.abs(bx), Math.abs(by));
    const tx = bx / transverseScale;
    const ty = by / transverseScale;
    const transverseNorm = Math.hypot(tx, ty);
    const u = (transverseScale / scale) * (transverseNorm / (norm * 2 * v));
    p0 = [u, 0, v * tx / transverseNorm, -v * ty / transverseNorm];
  }

  // Sweep the fiber with the equal-angle double rotation.
  // Each unit coordinate lies in [-1, 1]. Clamp roundoff before multiplying
  // by a radius near the largest representable finite value.
  const scaled = (value: number) => radius * Math.max(-1, Math.min(1, value));
  const positions = new Float64Array(segments * 4);
  for (let s = 0; s < segments; s++) {
    const t = (s / segments) * 2 * Math.PI;
    const cos = Math.cos(t);
    const sin = Math.sin(t);
    positions[s * 4] = scaled(p0[0] * cos - p0[1] * sin);
    positions[s * 4 + 1] = scaled(p0[0] * sin + p0[1] * cos);
    positions[s * 4 + 2] = scaled(p0[2] * cos - p0[3] * sin);
    positions[s * 4 + 3] = scaled(p0[2] * sin + p0[3] * cos);
  }

  const edges = new Uint32Array(segments * 2);
  for (let s = 0; s < segments; s++) {
    edges[s * 2] = s;
    edges[s * 2 + 1] = (s + 1) % segments;
  }
  return new CellComplex(4, positions, [
    { dim: 1, verticesPerCell: 2, kind: 'simplex', indices: edges }
  ]);
}
