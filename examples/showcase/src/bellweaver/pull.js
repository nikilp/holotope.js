// Kinematic test for this bounded scene, not a rope solver or a certificate.
// At remaining scale s, every vertex P is H+s(P-H). An entire edge sweeps
// the triangle H,A,B. On it s is affine (0,1,1). Intersect that triangle
// with the plane of the shell, then test that segment against the radius.
// The greatest s gives first contact, even when no frame lands on it.
const diff = (a, b) => a.map((x, i) => x - b[i]);
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
export function tug(path, bells) {
  const home = path[0];
  let first = null;
  for (const [i, b] of bells.entries()) {
    const heights = path.map((p) => dot(diff(p, b.center), b.normal));
    if (Math.abs(heights[0]) < 1e-7) throw Error('Pull anchor must lie off the plane of every bell.');
    for (let j = 0; j < path.length; j++) {
      const ids = [0, j, (j + 1) % path.length],
        ends = [];
      for (let k = 0; k < 3; k++) {
        const a = ids[k],
          d = ids[(k + 1) % 3],
          u = heights[a],
          v = heights[d];
        if (u < 0 === v < 0) continue;
        const f = u / (u - v);
        ends.push({ p: mix(path[a], path[d], f), s: (a ? 1 - f : 0) + (d ? f : 0) });
      }
      if (!ends.length) continue;
      const [A, B] = ends,
        q = diff(A.p, b.center),
        e = diff(B.p, A.p);
      const aa = dot(e, e),
        bb = dot(q, e),
        cc = dot(q, q) - b.radius * b.radius;
      if (aa < 1e-22) continue;
      const disc = bb * bb - aa * cc;
      if (disc < -1e-12 * aa) continue;
      const delta = Math.sqrt(Math.max(0, disc));
      for (const root of [(-bb - delta) / aa, (-bb + delta) / aa]) {
        if (root < -1e-9 || root > 1 + 1e-9) continue;
        const f = Math.min(1, Math.max(0, root)),
          scale = A.s + (B.s - A.s) * f;
        if (!first || scale > first.scale) first = { bell: i, point: mix(A.p, B.p, f), scale, edge: j };
      }
    }
  }
  return { first, at: (f) => path.map((p) => mix(home, p, 1 - f * (1 - (first?.scale ?? 0)))) };
}
