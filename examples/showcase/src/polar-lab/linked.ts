import { liftCoordinateBlockN, polarChart3, rotationFromPlanes, MatN } from '@holotope/core';
import type { Study } from './model.js';

export function blockPair(sample: Study, coordinate: number) {
  if (sample.family === 'oblique' || sample.shear !== 0)
    throw Error('Use an unsheared, unconditional example');
  return {
    body: liftCoordinateBlockN(sample.left.positions, 4, coordinate, 3, 'infinity'),
    polar: liftCoordinateBlockN(sample.right.positions, 4, coordinate, 3, 'one')
  };
}
export type Pair = ReturnType<typeof blockPair>;
export function charts(pair: Pair, polar: boolean, angles: number[]) {
  const frame = rotationFromPlanes(
    6,
    angles.map((a, i) => ({ i, j: 3 + i, angle: (-a * Math.PI) / 180 }))
  );
  const reverse = new MatN(6);
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 6; j++) reverse.set(i, j, frame.get((i + 3) % 6, j));
  const shape = polar ? pair.polar : pair.body,
    dual = polar ? pair.body : pair.polar;
  const left = polarChart3(shape, dual, frame),
    right = polarChart3(shape, dual, reverse);
  // A fixed scale across both charts and all rotations of this body.
  let radius = 0;
  for (let i = 0; i < shape.length; i += 6)
    radius = Math.max(radius, Math.hypot(...shape.subarray(i, i + 6)));
  return { frame, shape, dual, left, right, radius };
}
export type Charts = ReturnType<typeof charts>;

export function linkedSections(c: Charts, point: Float64Array) {
  const q = c.left.coordinates(point),
    a = q.slice(0, 3),
    b = q.slice(3);
  let gauge = 0;
  for (let i = 0; i < c.dual.length; i += 6) {
    let h = 0;
    for (let j = 0; j < 6; j++) h += point[j]! * c.dual[i + j]!;
    gauge = Math.max(gauge, h);
  }
  const left = c.left.section(b),
    right = c.right.section(a);
  return { a, b, left, right, gauge };
}
