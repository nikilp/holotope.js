import {
  linkRoundSphereN,
  type RoundSphereN,
  type RoundSphereLinkN,
  type RoundSphereCrossingN,
} from '@holotope/core';

export type Point = [number, number, number, number];
export type Bell = RoundSphereN & { center: Point; normal: Point; goal: number };
export function weave(path: Point[], bells: Bell[]) {
  // The dashed closing chord is just as physical as any committed edge.
  const vertices = path.length < 3 ? [...path, path[0]!, path[0]!] : path;
  return bells.map((bell) => {
    const result: RoundSphereLinkN = linkRoundSphereN(vertices, bell);
    if (result.status === 'contact') return { count: null, contact: result.edge, hits: [] };
    const hits = result.crossings.map(({ edge, sign, t }: RoundSphereCrossingN) => {
      const a = vertices[edge]!,
        b = vertices[(edge + 1) % vertices.length]!;
      return { edge, t, sign, point: a.map((x, i) => x + (b[i]! - x) * t) };
    });
    return { count: result.linkingNumber, contact: null, hits };
  });
}

// At a fixed pair of coordinates, the inside of the spanning 3-ball
// usually cuts the movable 2-plane in an open chord. This approximate
// HUD overlay is never consulted by the exact scoring code above.
export function aperture(b: Bell, point: Point, pair: 0 | 2) {
  const k = 2 - pair,
    c = b.center,
    n = b.normal;
  const dx = point[k]! - c[k]!,
    dy = point[k + 1]! - c[k + 1]!;
  const rr = b.radius ** 2 - dx ** 2 - dy ** 2;
  if (rr <= 0) return null;
  const d = -dx * n[k]! - dy * n[k + 1]!;
  const l = Math.hypot(n[pair], n[pair + 1]!);
  if (l === 0)
    return Math.abs(d) > 1e-12 ? null : { kind: 'disk', x: c[pair], y: c[pair + 1]!, r: Math.sqrt(rr) };
  const u = n[pair] / l,
    v = n[pair + 1]! / l,
    h = d / l;
  if (h * h >= rr) return null;
  return { kind: 'chord', x: c[pair] + h * u, y: c[pair + 1]! + h * v, r: Math.sqrt(rr - h * h), u, v };
}
