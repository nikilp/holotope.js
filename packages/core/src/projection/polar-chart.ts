import { MatN } from '../math/matn.js';

type Point = [number, number, number];
/** A bounded convex region in local 3D coordinates. */
export interface ConvexRegion3 {
  /** -1 for empty, 0 for a point, 1 for a segment, 2 for a polygon or 3 for a solid. */
  readonly rank: -1 | 0 | 1 | 2 | 3;
  /** Local vertex coordinates. */
  readonly points: readonly [number, number, number][];
  /** Cyclic vertex indices per polygon, oriented outward for a solid. */
  readonly faces: readonly number[][];
  /** Unsigned 3-volume, zero for lower-dimensional intersections. */
  readonly volume: number;
}
type Plane = { n: Point; b: number };
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];
const scale = (a: Point, t: number): Point => [a[0] * t, a[1] * t, a[2] * t];
const norm = (a: Point) => Math.hypot(...a);
const unit = (a: Point) => scale(a, 1 / norm(a));
const empty = (): ConvexRegion3 => ({ rank: -1, points: [], faces: [], volume: 0 });

// A planar monotone chain in a positively oriented chart. Removes repeated
// cap intersections as well as interior, collinear points.
function cap(points: Point[], normal: Point, eps: number) {
  if (points.length < 2) return points;
  const x = unit(cross(normal, Math.abs(normal[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]));
  const y = cross(normal, x);
  const sorted = points
    .map((p) => ({ p, x: dot(x, p), y: dot(y, p) }))
    .sort((a, b) => a.x - b.x || a.y - b.y);
  function half(list: typeof sorted) {
    const result: typeof sorted = [];
    for (const p of list) {
      while (result.length >= 2) {
        const a = result.at(-2)!,
          b = result.at(-1)!;
        const turn = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
        if (turn > eps * Math.hypot(p.x - a.x, p.y - a.y)) break;
        result.pop();
      }
      result.push(p);
    }
    result.pop();
    return result;
  }
  return half(sorted)
    .concat(half(sorted.reverse()))
    .map((q) => q.p);
}
function seed(r: number): Point[][] {
  const p = Array.from({ length: 8 }, (_, i): Point => [
    i & 1 ? r : -r,
    i & 2 ? r : -r,
    i & 4 ? r : -r
  ]);
  return [
    [0, 4, 6, 2],
    [1, 3, 7, 5],
    [0, 1, 5, 4],
    [2, 6, 7, 3],
    [0, 2, 3, 1],
    [4, 5, 7, 6]
  ].map((f) => f.map((i) => p[i]!));
}

function clip(planes: Plane[], bound: number): ConvexRegion3 {
  const eps = 1e-10 * bound;
  let faces = seed(2 * bound);
  for (const { n, b } of planes) {
    const length = norm(n);
    const tol = length * eps + 1e-13;
    const ring: Point[] = [];
    const out: Point[][] = [];
    let removed = false;
    const height = (p: Point) => {
      const h = dot(n, p) - b;
      return Math.abs(h) <= tol ? 0 : h;
    };
    for (const face of faces) {
      const polygon: Point[] = [];
      let a = face.at(-1)!,
        da = height(a);
      for (const p of face) {
        const dp = height(p);
        if (dp * da < 0) {
          const t = da / (da - dp);
          const v: Point = [
            a[0] + t * (p[0] - a[0]),
            a[1] + t * (p[1] - a[1]),
            a[2] + t * (p[2] - a[2])
          ];
          polygon.push(v);
          ring.push(v);
        }
        if (dp <= 0) polygon.push(p);
        else removed = true;
        if (dp === 0) ring.push(p);
        a = p;
        da = dp;
      }
      if (polygon.length) out.push(polygon);
    }
    if (!removed) continue;
    if (!out.length) return empty();
    const unique: Point[] = [];
    for (const p of ring) if (!unique.some((q) => norm(sub(q, p)) <= eps)) unique.push(p);
    if (unique.length >= 3) out.push(cap(unique, unit(n), eps));
    faces = out;
  }
  return collect(faces, eps);
}

// Recover the true dimension before computing volume. In particular a
// supporting plane can leave a full polygon but no interior.
function collect(polygons: Point[][], eps: number): ConvexRegion3 {
  const points: Point[] = [];
  const index = (p: Point) => {
    const i = points.findIndex((q) => norm(sub(q, p)) <= eps);
    return i < 0 ? points.push(p) - 1 : i;
  };
  const faces = polygons
    .map((loop) => Array.from(new Set(loop.map(index))))
    .filter((f) => f.length >= 3);
  const a = points[0]!;
  if (points.length === 1) return { rank: 0, points, faces: [], volume: 0 };
  const farthest = (distance: (q: Point) => number) =>
    points.reduce((best, q) => (distance(q) > distance(best) ? q : best));
  const line = unit(
    sub(
      farthest((q) => norm(sub(q, a))),
      a
    )
  );
  const perpendicular = cross(
    line,
    sub(
      farthest((q) => norm(cross(line, sub(q, a)))),
      a
    )
  );
  if (norm(perpendicular) <= eps) {
    return {
      rank: 1,
      points: [farthest((p) => dot(line, p)), farthest((p) => -dot(line, p))],
      faces: [],
      volume: 0
    };
  }
  const n = unit(perpendicular);
  if (points.every((p) => Math.abs(dot(sub(p, a), n)) <= eps)) {
    const loop = cap(points, n, eps);
    return { rank: 2, points: loop, faces: [loop.map((_, i) => i)], volume: 0 };
  }
  let volume = 0;
  for (const ids of faces) {
    const p = sub(points[ids[0]!]!, a);
    for (let j = 2; j < ids.length; j++) {
      const q = sub(points[ids[j - 1]!]!, a),
        r = sub(points[ids[j]!]!, a);
      volume += Math.abs(dot(p, cross(q, r))) / 6;
    }
  }
  if (!Number.isFinite(volume) || volume <= 0) throw Error('Unresolved volume');
  return { rank: 3, points, faces, volume };
}

function rotate(p: Float64Array, chart: MatN) {
  if (!p.length || p.length % chart.n || !p.every(Number.isFinite))
    throw Error('Expected finite packed points');
  const q = new Float64Array(p.length);
  chart.applyToPositions(p, q, p.length / chart.n);
  return q;
}

function planes(points: Float64Array, n: number, h: ArrayLike<number>) {
  const list: Plane[] = [];
  for (let i = 0; i < points.length; i += n) {
    let b = 1;
    for (let j = 3; j < n; j++) b -= points[i + j]! * h[j - 3]!;
    list.push({ n: [points[i]!, points[i + 1]!, points[i + 2]!], b });
  }
  return list;
}
function radius(vertices: Float64Array) {
  let bound = 0;
  for (const x of vertices) bound = Math.max(bound, Math.abs(x));
  if (!Number.isFinite(bound) || bound <= 0) throw Error('Invalid vertex scale');
  return bound;
}

/**
 * A 3D observer for a bounded full-dimensional convex polytope and its
 * origin polar. The first three frame rows define the visible coordinates;
 * the remaining rows measure the coordinates held fixed in a section.
 * The shadow is the polar in R³ of the central section of the polar.
 * In particular it is NOT generally the central section of the body.
 *
 * Supply mutually polar generator sets with 0 strictly in the interior
 * (caller precondition, not certified). For well-scaled data; floating
 * clipping merges points within 1e-10 of the largest coordinate scale and
 * snaps plane residuals within that spatial tolerance plus 1e-13.
 *
 * `gaugeAt(point)` evaluates membership in source coordinates. The maximum
 * dot product with a polar generator is below one inside, one on the
 * boundary and above one outside. `polarIndex` is the zero-based index of
 * the first maximizing generator in the supplied polar array. This Float64
 * comparison uses no display tolerance and is independent of the observer.
 *
 * @param vertices - Packed generating points of the polytope, by row.
 * @param polar - Packed generators for the polar, in the same coordinates.
 * @param frame - Orthonormal world-to-observer matrix in dimension ≥ 3.
 * @returns A snapshot with a 3D shadow, parallel cuts, and point conversions.
 */
export function polarChart3(vertices: Float64Array, polar: Float64Array, frame: MatN) {
  const n = frame.n;
  if (n < 3 || !Number.isInteger(n)) throw Error('Expected at least three dimensions');
  const chart = frame.clone(),
    back = chart.transpose(),
    gram = chart.multiply(back);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      if (!(Math.abs(gram.get(i, j) - Number(i === j)) < 1e-10))
        throw Error('Expected orthonormal frame');
    }
  // Keep a source-space snapshot. Rotating both operands would introduce
  // frame-dependent rounding, potentially changing the witness at a tie.
  const sourcePolar = new Float64Array(polar);
  const body = rotate(vertices, chart),
    dual = rotate(sourcePolar, chart);
  const bound = radius(body);
  const zero = new Float64Array(n - 3);
  const centralPolar = clip(planes(body, n, zero), radius(dual));
  if (centralPolar.rank !== 3) throw Error('Unresolved dual section');
  const shadow = clip(
    centralPolar.points.map((p) => ({ n: p, b: 1 })),
    bound
  );
  if (shadow.rank !== 3) throw Error('Unresolved shadow');
  function section(hidden: ArrayLike<number>) {
    if (hidden.length !== n - 3 || !Array.from(hidden).every(Number.isFinite))
      throw Error('Invalid fixed coordinates');
    return clip(planes(dual, n, hidden), bound);
  }
  function gaugeAt(point: ArrayLike<number>) {
    if (point.length !== n) throw Error('Point dimension mismatch');
    let value = -Infinity,
      polarIndex = 0;
    for (let i = 0; i < sourcePolar.length; i += n) {
      let dot = 0;
      for (let j = 0; j < n; j++) dot += sourcePolar[i + j]! * point[j]!;
      if (!Number.isFinite(dot)) throw Error('Non-finite point or unresolved gauge');
      if (dot > value) {
        value = dot;
        polarIndex = i / n;
      }
    }
    return { value, polarIndex };
  }
  function convert(point: ArrayLike<number>, m: MatN) {
    if (point.length !== n) throw Error('Point dimension mismatch');
    return rotate(Float64Array.from(point), m);
  }
  return {
    shadow,
    section,
    gaugeAt,
    coordinates: (point: ArrayLike<number>) => convert(point, chart),
    source: (point: ArrayLike<number>) => convert(point, back)
  };
}
