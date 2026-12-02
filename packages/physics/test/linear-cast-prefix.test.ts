import { TransformN, VecN } from '@holotope/core';
import { describe, expect, it } from 'vitest';
import { exactDyadic } from '../src/exact-dyadic.js';
import {
  GlomeSupportShapeN,
  HyperboxSupportShape4,
  convexLinearCastN,
  type SupportShapeN
} from '../src/index.js';

const still = [0, 0, 0, 0];

function uprightBody(feet: readonly number[], radius: number, height: number): SupportShapeN {
  return {
    dim: 4,
    center: new VecN([feet[0]!, height / 2, feet[2]!, feet[3]!]),
    support(direction) {
      const [x, y, z, w] = direction.data;
      const length = Math.hypot(x!, z!, w!);
      const radial = (component: number) => length === 0 ? 0 : radius * (component / length);
      return {
        point: new VecN([
          feet[0]! + radial(x!),
          y! > 0 ? height : y! < 0 ? 0 : height / 2,
          feet[2]! + radial(z!),
          feet[3]! + radial(w!)
        ]),
        featureId: y! > 0 ? 'top' : y! < 0 ? 'feet' : 'mid'
      };
    }
  };
}

// On these broad axis-aligned faces the exact gap minus the target at the
// end of the open prefix is -(coordinate + radius + time * travel + target).
function exactEndOfPrefix(coordinate: number, radius: number, time: number, travel: number, target: number) {
  const a = exactDyadic(time), b = exactDyadic(travel);
  const terms = [
    ...[coordinate, radius, target].map(exactDyadic),
    { mantissa: a.mantissa * b.mantissa, exponent: a.exponent + b.exponent }
  ].filter(term => term.mantissa !== 0n);
  const exponent = Math.min(...terms.map(term => term.exponent));
  return -terms.reduce((sum, term) =>
    sum + (term.mantissa << BigInt(term.exponent - exponent)), 0n);
}

describe('certified compact convex cast prefixes', () => {
  it.each([
    { axis: 0, feet: [-0.00252, 0, 0, 0], travel: [0.0002, 0, 0, 0], unsafeTime: 0.0500001 },
    { axis: 3, feet: [-0.002505, 0, 0, -0.0026100000000000003], travel: [0, 0, 0.002, 0.0002], unsafeTime: 0.500001 }
  ])('keeps the reported prefix out of the thin contact skin at axis $axis', ({ axis, feet, travel, unsafeTime }) => {
    const radius = 0.0025, targetDistance = 0.00001;
    const half = [0.04, 0.04, 0.04, 0.04];
    half[axis] = 0.005;
    const center = new VecN(4);
    center.data[axis] = half[axis]!;
    const wall = new HyperboxSupportShape4(half, new TransformN(4, undefined, center));
    const cast = convexLinearCastN(uprightBody(feet, radius, 0.012), travel, wall, still, { targetDistance });
    const gap = (time: number) => exactEndOfPrefix(feet[axis]!, radius, time, travel[axis]!, targetDistance);

    expect(gap(unsafeTime)).toBeLessThan(0n);
    expect(gap(cast.safeTime)).toBeGreaterThanOrEqual(0n);
    expect(cast).toMatchObject({ status: 'indeterminate', time: null, safeTime: 0 });
  });

  it('keeps the earlier proof when the cast exhausts its advancement budget', () => {
    const a = new GlomeSupportShapeN([-4, 2, 0, 0], 1);
    const b = new GlomeSupportShapeN(still, 1);
    const cast = convexLinearCastN(a, [8, 0, 0, 0], b, still, { maxIterations: 1 });

    expect(cast).toMatchObject({ status: 'indeterminate', reason: 'advancement-limit' });
    expect(cast.safeTime).toBeGreaterThan(0.3);
    expect(cast.safeTime).toBeLessThanOrEqual(0.5);
  });

  it('certifies a nonzero oblique prefix even when the speed band suggests a miss', () => {
    const a = new GlomeSupportShapeN([-1.5, -1.5, -1.5, -1.5], 0.25);
    const b = new GlomeSupportShapeN(still, 0.25);
    // Travel is along a unit diagonal. The initial gap is 2.5, the
    // requested margin is 0.5 and the total relative travel is 4.
    const cast = convexLinearCastN(a, [2, 2, 2, 2], b, still, { targetDistance: 0.5, speedTolerance: 10 });

    expect(cast.status).toBe('impact');
    expect(cast.time).toBeCloseTo(0.5, 12);
    expect(cast.safeTime).toBeGreaterThan(0.499999999999);
    expect(cast.safeTime).toBeLessThanOrEqual(0.5);
  });

  it('certifies the whole horizon when value bounds prove separation', () => {
    const a = new GlomeSupportShapeN([-1.5, -1.5, -1.5, -1.5], 0.25);
    const b = new GlomeSupportShapeN(still, 0.25);
    const cast = convexLinearCastN(a, [0.5, 0.5, 0.5, 0.5], b, still, { targetDistance: 0.5 });

    expect(cast).toMatchObject({ status: 'miss', reason: 'past-horizon', safeTime: 1 });
  });
});
