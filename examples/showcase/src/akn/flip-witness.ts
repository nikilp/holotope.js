import { createAKNModelSet, phiRing, type ExactValue } from '@holotope/core';

export const FLIP_BASE = [0n, -1n, 0n, 0n, 0n, 0n] as const;
export const FLIP_AXES = [1, 3, 4, 5] as const;
const components = [0, 1, 2];
const matrix = createAKNModelSet().flat.perpendicularProjection;
const generator = (axis: number) => matrix.map((row) => row[axis]!);
const scale = ({ a, b }: ExactValue, factor: bigint) => ({ a: a * factor, b: b * factor });
const dot = (u: readonly ExactValue[], v: readonly ExactValue[]) =>
  u.reduce((sum, value, i) => phiRing.add(sum, phiRing.mul(value, v[i]!)), phiRing.zero);
const cross = (u: readonly ExactValue[], v: readonly ExactValue[]) =>
  components.map((i) =>
    phiRing.sub(
      phiRing.mul(u[(i + 1) % 3]!, v[(i + 2) % 3]!),
      phiRing.mul(u[(i + 2) % 3]!, v[(i + 1) % 3]!)
    )
  );
const absolute = (value: ExactValue) => (phiRing.sign(value) < 0 ? phiRing.neg(value) : value);

// Intersect the straight shift path with the plane of the complementary dual
// square to the four-cell witness. All comparisons are ring-exact.
export function namedFlipFraction() {
  const u = generator(0),
    v = generator(2),
    normal = cross(u, v);
  const from = [1, 1, 2].map(phiRing.fromInt);
  const q = matrix.map((row, i) =>
    FLIP_AXES.reduce(
      (sum, axis) => phiRing.add(sum, scale(row[axis]!, 7n)),
      phiRing.add(
        scale(
          dot(
            row,
            FLIP_BASE.map((a) => ({ a, b: 0n }))
          ),
          14n
        ),
        scale(from[i]!, 2n)
      )
    )
  );
  const delta = [2, 0, 0].map(phiRing.fromInt);
  let denominator = dot(normal, delta);
  let numerator = phiRing.neg(dot(normal, q));
  if (phiRing.sign(denominator) < 0) {
    numerator = phiRing.neg(numerator);
    denominator = phiRing.neg(denominator);
  }
  if (phiRing.sign(numerator) <= 0 || phiRing.compare(numerator, denominator) >= 0) {
    throw Error('Reference crossing is outside the shift path');
  }
  const point = q.map((x, i) =>
    phiRing.add(phiRing.mul(x, denominator), phiRing.mul(delta[i]!, numerator))
  );
  const limit = phiRing.mul(scale(denominator, 7n), absolute(dot(normal, normal)));
  if (
    [cross(point, v), cross(u, point)].some((n) => phiRing.compare(absolute(dot(n, normal)), limit) >= 0)
  ) {
    throw Error('Reference crossing is outside the dual square');
  }
  return {
    numerator,
    denominator,
    fraction: phiRing.toNumber(numerator) / phiRing.toNumber(denominator)
  };
}
