import { create120CellCompiled, phiRing, type PoincareCrossing } from '@holotope/core';
import { cover } from './model.js';

export type Point = readonly [number, number];
const dot = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0);
const sub = (a: number[], b: number[], k = 1) => a.map((x, i) => x - k * b[i]!);
const normal = (v: number[]) => v.map((x) => x / Math.sqrt(dot(v, v)));
const centres = cover.centres.map((q) => q.map((x) => phiRing.toNumber(x) / 2));

// The four roots have adjacent Coxeter orders 5,3,3. Filter the two
// invariant planes of their reflection product via C+C^-1: keep the
// 12-degree rotation, annihilate the 132-degree rotation. Display only.
function coxeterPlane() {
  const mirrors = [0, 27, 68, 7].map((i) => centres[i]!);
  const reflect = (v: number[], n: number[]) => sub(v, n, 2 * dot(v, n));
  const e = centres[0]!;
  const sum = sub(mirrors.reduce(reflect, e), mirrors.reduceRight(reflect, e), -1);
  const x = normal(sub(sum, e, 2 * Math.cos((11 * Math.PI) / 15)));
  const y = normal(sub(mirrors.reduce(reflect, x), x, Math.cos(Math.PI / 15)));
  return centres.map((v): Point => [dot(v, x), dot(v, y)]);
}
export const projected = coxeterPlane();

// The home dodecahedron has constant real coordinate. Dropping it
// gives a flat chart with straight pentagons, not a spherical metric.
const positions = create120CellCompiled().complex.positions;
const xyz = (v: number) => Array.from(positions.subarray(4 * v + 1, 4 * v + 4));
const cross = (u: number[], v: number[]) =>
  [0, 1, 2].map((i) => u[(i + 1) % 3]! * v[(i + 2) % 3]! - u[(i + 2) % 3]! * v[(i + 1) % 3]!);
const local = Array.from({ length: 12 }, (_, f) => cover.cross(0, f));

/** Look down the outward normal of one face. Nearest six faces are clickable. */
export function chart(front: number) {
  const axis = normal(centres[local[front]!.to]!.slice(1));
  const corner = xyz(local[front]!.vertices[0]!);
  const up = normal(sub(corner, axis, dot(axis, corner)));
  const right = cross(up, axis);
  return local.flatMap((step, i) => {
    if (dot(centres[step.to]!.slice(1), axis) < 0) return [];
    const polygon = step.vertices.map((v): Point => [dot(right, xyz(v)), -dot(up, xyz(v))]);
    return [{ face: i, polygon, centre: [0, 1].map((d) => polygon.reduce((s, p) => s + p[d]!, 0) / 5) }];
  });
}

// Both pentagons viewed from the exit side in the same transverse basis.
// Corresponding slot numbers are fixed by the actual gluing permutation.
export function seamDiagram(step: PoincareCrossing) {
  const s = local[step.exit]!;
  const n = normal(centres[s.to]!.slice(1));
  const v = xyz(s.vertices[0]!);
  const up = normal(sub(v, n, dot(n, v)));
  const right = cross(up, n);
  const project = (v: number): Point => {
    const p = xyz(v),
      r = normal(sub(p, n, dot(p, n)));
    return [dot(r, right), -dot(r, up)];
  };
  return {
    before: s.vertices.map(project),
    after: step.permutation.map((j) => project(local[step.entry]!.vertices[j]!))
  };
}
