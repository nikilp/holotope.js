import { CellComplex, type HopfProjectivePoint } from '@holotope/core';

export type Complex = readonly [number, number];

/** Swap the homogeneous coordinates. [s:1] becomes [1:s], including s=0. */
export function reciprocalProjective([uRe, uIm, vRe, vIm]: HopfProjectivePoint): HopfProjectivePoint {
  return [vRe, vIm, uRe, uIm];
}
export type MapId = 'square' | 'reciprocal' | 'zeta';

interface MapSpec {
  center: Complex;
  halfWidth: number;
  loopRadius: number;
  poleMask: number;
  initialProbe: Complex;
  note: string;
  evaluate: (s: Complex) => Complex;
}

function multiply([a, b]: Complex, [c, d]: Complex): Complex {
  return [a * c - b * d, a * d + b * c];
}

const limit = 64;
const logarithms = Array.from({ length: limit + 1 }, (_, n) => Math.log(n));
const coefficients = [1 / 12, -1 / 720, 1 / 30240, -1 / 1209600, 1 / 47900160, -691 / 1307674368000];
const firstZeroHeight = 14.134725141734694;

// Euler–Maclaurin continuation truncated after six correction terms.
// DLMF §25.2.9 gives the expansion and its remainder integral.
function zetaNearFirstZero([x, y]: Complex): Complex {
  let re = 0;
  let im = 0;
  for (let n = 1; n < limit; n++) {
    const log = logarithms[n]!;
    const magnitude = Math.exp(-x * log);
    re += magnitude * Math.cos(y * log);
    im -= magnitude * Math.sin(y * log);
  }
  const log = logarithms[limit]!;
  const base: Complex = [Math.exp(-x * log) * Math.cos(y * log), -Math.exp(-x * log) * Math.sin(y * log)];
  const divisor = (x - 1) ** 2 + y ** 2;
  const leading = multiply(base, [limit * (x - 1) / divisor + 0.5, -limit * y / divisor]);
  re += leading[0];
  im += leading[1];
  let rising: Complex = [x, y];
  let scale = 1 / limit;
  for (let k = 0; k < coefficients.length; k++) {
    const correction = multiply(base, rising);
    re += correction[0] * coefficients[k]! * scale;
    im += correction[1] * coefficients[k]! * scale;
    rising = multiply(multiply(rising, [x + 2 * k + 1, y]), [x + 2 * k + 2, y]);
    scale /= limit ** 2;
  }
  return [re, im];
}

export const maps: Readonly<Record<MapId, MapSpec>> = {
  square: {
    center: [0, 0], halfWidth: 1.25, loopRadius: 0.47, poleMask: 0,
    initialProbe: [0.40, 0.28],
    note: 'The origin is a double zero. Try tracing the loop here, then move it away from the origin.',
    evaluate: ([x, y]) => [x * x - y * y, 2 * x * y]
  },
  reciprocal: {
    center: [0, 0], halfWidth: 1.25, loopRadius: 0.47, poleMask: 0.27,
    initialProbe: [0.40, 0.28],
    note: 'The origin is a pole. The phase map and finite graph omit a disk around it.',
    evaluate: ([x, y]) => [x / (x * x + y * y), -y / (x * x + y * y)]
  },
  zeta: {
    center: [0.5, firstZeroHeight], halfWidth: 0.34, loopRadius: 0.14, poleMask: 0,
    initialProbe: [0.59, firstZeroHeight + 0.08],
    note: 'A numerical window centred near the first nontrivial zero. The winding readout describes the sampled loop in this window.',
    evaluate: zetaNearFirstZero
  }
};

export function evaluateMap(id: MapId, point: Complex): Complex | undefined {
  const map = maps[id];
  if (map.poleMask && Math.hypot(...point) <= map.poleMask) return undefined;
  return map.evaluate(point);
}

export function pointOnLoop(center: Complex, radius: number, fraction: number): Complex {
  const angle = fraction * 2 * Math.PI;
  return [center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)];
}

export function measureLoop(id: MapId, center: Complex): number | undefined {
  const { loopRadius } = maps[id];
  // The closest point on a circle to the origin need not be a sampled point.
  // Check the entire input loop before interpreting a wrapped output phase.
  const distance = Math.hypot(...center);
  const closest = Math.abs(distance - loopRadius);
  const guard = 64 * Number.EPSILON * Math.max(1, distance, loopRadius);
  const analytic = id === 'square' || id === 'reciprocal';
  if (analytic && closest <= maps[id].poleMask + guard) return undefined;
  const steps = 256;
  let total = 0;
  let previous = 0;
  for (let i = 0; i <= steps; i++) {
    const result = evaluateMap(id, pointOnLoop(center, loopRadius, i / steps));
    if (!result || Math.hypot(...result) < 1e-9) return undefined;
    const phase = Math.atan2(result[1], result[0]);
    if (i > 0) {
      const delta = phase - previous;
      const angularStep = Math.atan2(Math.sin(delta), Math.cos(delta));
      // A large change between samples makes this sampled readout ambiguous.
      if (Math.abs(angularStep) > Math.PI / 3) return undefined;
      total += angularStep;
    }
    previous = phase;
  }
  const turns = Math.round(total / (2 * Math.PI)) || 0;
  if (analytic) {
    const expected = distance < loopRadius ? (id === 'square' ? 2 : -1) : 0;
    if (turns !== expected) return undefined;
  }
  return turns;
}

export function sampleGraph(id: MapId, steps = 48): CellComplex {
  const { center, halfWidth, poleMask } = maps[id];
  const stride = steps + 1;
  const spacing = 2 * halfWidth / steps;
  const positions: number[] = [];
  const vertices = new Int32Array(stride ** 2).fill(-1);
  for (let j = 0; j <= steps; j++) {
    for (let i = 0; i <= steps; i++) {
      const x = center[0] - halfWidth + i * spacing;
      const y = center[1] - halfWidth + j * spacing;
      // A retained triangle is no wider than a grid-cell diagonal. This
      // extra margin keeps every point of it outside the pole mask.
      if (poleMask && Math.hypot(x, y) <= poleMask + Math.SQRT2 * spacing) continue;
      vertices[j * stride + i] = positions.length / 4;
      positions.push(x, y, ...maps[id].evaluate([x, y]));
    }
  }
  const triangles: number[] = [];
  for (let j = 0; j < steps; j++) {
    for (let i = 0; i < steps; i++) {
      const index = j * stride + i;
      const a = vertices[index]!;
      const b = vertices[index + 1]!;
      const c = vertices[index + stride]!;
      const d = vertices[index + stride + 1]!;
      if (a >= 0 && b >= 0 && d >= 0) triangles.push(a, b, d);
      if (a >= 0 && d >= 0 && c >= 0) triangles.push(a, d, c);
    }
  }
  return new CellComplex(4, Float64Array.from(positions), [
    { dim: 2, kind: 'simplex', verticesPerCell: 3, indices: Uint32Array.from(triangles) }
  ]);
}
