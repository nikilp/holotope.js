import { MatN, TransformN, VecN } from '@holotope/core';
import { describe, expect, it } from 'vitest';
import {
  ContactPipeline4, GlomeCollider4, GlomeSupportShapeN, HyperboxCollider4,
  HyperboxSupportShape4, PhysicsWorld4, RigidBody4, convexLinearCastN
} from '../src/index.js';
import { exactDyadic } from '../src/exact-dyadic.js';

const still = [0, 0, 0, 0];
const center = [-18.98208778640338, 0, -0.3425, 4.1937500000000005];
const boxCenter = new VecN([0, 0, 0, 4.2]);
const half = [22, 0.34, 0.16, 0.25];
const radius = 0.18;

describe('translation against an interior hyperbox face', () => {
  it('certifies the rack crossing and preserves both shapes in the final query', () => {
    const box = new HyperboxSupportShape4(half, new TransformN(4, undefined, boxCenter));
    const glome = new GlomeSupportShapeN(center, radius);
    for (const side of [-1, 1]) {
      glome.center.data[2] = side * Math.abs(center[2]!);
      for (const targetDistance of [0, 0.001]) {
        const travel = [0, 0, -side * 2.23 / 60, -0.025 / 60];
        const common = [0.125, -0.25, side / 128, 0.0625];
        const dg = travel.map((x, i) => x + common[i]!);
        const speed = -side * (dg[2]! - common[2]!);
        const analytic = (Math.abs(center[2]!) - half[2]! - radius - targetDistance) / speed;
        for (const swapped of [false, true]) {
          const result = swapped
            ? convexLinearCastN(box, common, glome, dg, { targetDistance })
            : convexLinearCastN(glome, dg, box, common, { targetDistance });
          expect(result).toMatchObject({ status: 'impact', reason: 'contact-band', hit: true });
          expect(result.time).toBeCloseTo(analytic, 13);
          expect(result.safeTime).toBeGreaterThan(analytic - 1e-11);
          expect(result.safeTime).toBeLessThanOrEqual(result.time!);

          // Exact binary sign of the face clearance minus the target at the
          // prefix endpoint, retaining each body's original displacement.
          const time = exactDyadic(result.safeTime);
          const terms = [Math.abs(center[2]!), -half[2]!, -radius, -targetDistance].map(exactDyadic);
          for (const delta of [side * dg[2]!, -side * common[2]!]) {
            const v = exactDyadic(delta);
            terms.push({ mantissa: time.mantissa * v.mantissa, exponent: time.exponent + v.exponent });
          }
          const exponent = Math.min(...terms.map(v => v.exponent));
          expect(terms.reduce((sum, v) => sum + (v.mantissa << BigInt(v.exponent - exponent)), 0n))
            .toBeGreaterThanOrEqual(0n);

          const t = result.time!;
          const pole = Array.from(glome.center.data, (x, i) => x + t * dg[i]! - (i === 2 ? side * radius : 0));
          const foot = [...pole];
          foot[2] = side * half[2]! + t * common[2]!;
          const normal = new VecN([0, 0, side * (swapped ? -1 : 1), 0]);
          expect(result.normal!.distanceTo(normal)).toBeLessThan(1e-14);
          expect(result.pointA.distanceTo(new VecN(swapped ? foot : pole))).toBeLessThan(1e-12);
          expect(result.pointB.distanceTo(new VecN(swapped ? pole : foot))).toBeLessThan(1e-12);
          expect(result.distance).toBeCloseTo(targetDistance, 12);
          expect(result.finalQuery.closestPointA).toEqual(result.pointA);
          expect(result.finalQuery.closestPointB).toEqual(result.pointB);
          for (const v of result.finalQuery.simplex) {
            const feature = swapped ? v.featureA : v.featureB;
            const vertex = box.resolveFeature(feature)!.point.add(new VecN(common).multiplyScalar(t));
            expect(vertex.distanceTo(swapped ? v.pointA : v.pointB)).toBeLessThan(1e-12);
            expect(swapped ? v.featureB : v.featureA).toBe('smooth');
          }
        }
      }
    }
  });

  it('certifies both step 19 rack contacts at the endpoint in either argument order', () => {
    const z = -0.37350000000000044;
    const dz = 0.033499999999999995;
    const travel = [0, 0, dz, -0.025 / 60];
    // Exact represented end clearance is 65 * 2^-57 on the negative Z face.
    const gap = [-z, -dz, -half[2]!, -radius].map(exactDyadic);
    expect(gap.reduce((sum, v) => sum + (v.mantissa << BigInt(v.exponent + 57)), 0n)).toBe(65n);
    const world = new PhysicsWorld4({ gravity: still });
    const pipeline = new ContactPipeline4();
    for (const [x, w, wallW] of [
      [18.999634388340827, 0.5920833333333341, 0.6],
      [18.69334804928254, 17.392083333333336, 17.4]
    ] as const) {
      const position = [x, 0, z, w];
      const transform = new TransformN(4, undefined, new VecN([0, 0, 0, wallW]));
      const glome = new GlomeSupportShapeN(position, radius);
      const box = new HyperboxSupportShape4(half, transform);
      const body = new RigidBody4({ mass: 1, inertiaDiagonal: [1, 1, 1, 1, 1, 1], position,
        linearVelocity: [0, 0, 1.9 + 0.11, -0.025] });
      world.addBody(body);
      pipeline.addCollider(new GlomeCollider4({ id: `ball-${wallW}`, participant: body, radius }))
        .addCollider(new HyperboxCollider4({ id: `wall-${wallW}`, halfExtents: half, transform }));
      for (const swapped of [false, true]) {
        const hit = swapped ? convexLinearCastN(box, still, glome, travel)
          : convexLinearCastN(glome, travel, box, still);
        expect(hit).toMatchObject({ status: 'impact', reason: 'contact-band', time: 1, safeTime: 1 });
        const pole = new VecN([x, 0, z + dz + radius, w + travel[3]!]);
        const foot = new VecN([x, 0, -half[2]!, w + travel[3]!]);
        expect(hit.pointA.distanceTo(swapped ? foot : pole)).toBeLessThan(1e-12);
        expect(hit.pointB.distanceTo(swapped ? pole : foot)).toBeLessThan(1e-12);
      }
    }
    const sub = pipeline.stepWorldContinuous(world, 1 / 60).substeps[0]!;
    expect(sub).toMatchObject({ status: 'complete', indeterminatePairIds: [], unconsumedEventPairIds: [] });
    expect(sub.events.map(e => [e.time, e.solve.pairs.some(p => p.id === e.pairId && p.responded)]))
      .toEqual([[1 / 60, true], [1 / 60, true]]);
  });

  it('keeps the prefix below one for a crossing hidden by rounded relative motion', () => {
    const targetDistance = 0.125;
    const glome = new GlomeSupportShapeN([1.625, 0, 0, 0], 0.25);
    const box = new HyperboxSupportShape4([1, 1, 1, 1]);
    // The initial gap exceeds the target by 1/4. Subtracting the two
    // displacements rounds to -1/4 although the box travels toward the ball.
    const tiny = 2 ** -57;
    for (const shift of [-tiny, 0, tiny]) {
      const hit = convexLinearCastN(glome, [-0.25, 0, 0, 0], box, [shift, 0, 0, 0], { targetDistance });
      expect(hit).toMatchObject({ status: 'impact', time: 1 });
      expect(hit.safeTime).toBeGreaterThan(0.999999999999);
      if (shift > 0) expect(hit.safeTime).toBeLessThan(1);
    }
  });

  it('requires both the endpoint distance band and the normalized time window', () => {
    const box = new HyperboxSupportShape4([1, 1, 1, 1]);
    const travel = [-0.25, 0, 0, 0];
    for (const [endGap, timeTolerance, boxStep] of [
      [2 ** -41, 1e-12, 0], [2 ** -33, 1e-6, 0],
      // The rounded crossing lands on the time cutoff. The original box
      // displacement puts the true crossing just beyond it.
      [2 ** -44, 2 ** -42, -(2 ** -57)]
    ] as const) {
      const glome = new GlomeSupportShapeN([1.5 + endGap, 0, 0, 0], 0.25);
      const db = [boxStep, 0, 0, 0];
      const options = { timeTolerance, distanceTolerance: 1e-12, recordTrace: true };
      expect(convexLinearCastN(glome, travel, box, db, options)).toEqual(
        convexLinearCastN(glome, travel, box, db, { ...options, gjkOptions: { maxIterations: 32 } }));
    }
  });

  it('delivers the rack impact and response through stepWorldContinuous', () => {
    const material = { restitution: 0.45, friction: 0 };
    const body = new RigidBody4({
      mass: 1, inertiaDiagonal: [1, 1, 1, 1, 1, 1], position: center,
      linearVelocity: [0, 0, 2.23, -0.025]
    });
    const world = new PhysicsWorld4({ gravity: still }).addBody(body);
    const pipe = new ContactPipeline4()
      .addCollider(new GlomeCollider4({ id: 'ball', radius, participant: body, material }))
      .addCollider(new HyperboxCollider4({ id: 'rack', halfExtents: half, material,
        transform: new TransformN(4, undefined, boxCenter) }));
    const sub = pipe.stepWorldContinuous(world, 1 / 60).substeps[0]!;
    expect(sub.status).toBe('complete');
    expect(sub.indeterminatePairIds).toEqual([]);
    expect(sub.events).toHaveLength(1);
    const hit = sub.events[0]!;
    expect(hit.time).toBeCloseTo((Math.abs(center[2]!) - half[2]! - radius) / 2.23, 13);
    expect(hit.solve.pairs.some(p => p.id === hit.pairId && p.responded)).toBe(true);
    expect(sub.unconsumedEventPairIds).toEqual([]);
    expect(body.linearVelocity.data[2]).toBeLessThan(0);
  });

  it('retains generic decisions for overlap, standoff, edges, grazes, scale and explicit GJK policy', () => {
    const box = new HyperboxSupportShape4([1, 1, 1, 1]);
    const skew = MatN.identity(4);
    skew.data[5] = 1 + 2e-11;
    const wide = new HyperboxSupportShape4([1, 1e8, 1, 1], new TransformN(4, skew));
    const large = new HyperboxSupportShape4([1, 1, 1, 1],
      new TransformN(4, undefined, new VecN([2 ** 40, 0, 0, 0])));
    for (const [block, c, d] of [
      [box, [1.125, 0, 0, 0], still], [box, [0, 0, 0, 0], still],
      [box, [1.3125, 0, 0, 0], [-1, 0, 0, 0]],
      [box, [2, 1.2, 0, 0], [-1, 0, 0, 0]], [box, [2, 1.2, 1.2, 0], [-1, 0, 0, 0]],
      [box, [2, 1.375, 0, 0], [-2, 0, 0, 0]], [box, [2, 0, 0, 0], [-1, 2, 0, 0]],
      [large, [2 ** 40 + 2, 0, 0, 0], [-1, 0, 0, 0]], [wide, [2, 5e7, 0, 0], [-1, 0, 0, 0]]
    ] as const) {
      const glome = new GlomeSupportShapeN(c, 0.25);
      const options = { targetDistance: 0.125, recordTrace: true };
      const cast = convexLinearCastN(glome, d, block, still, options);
      // An explicit GJK iteration budget exercises the general route.
      expect(cast).toEqual(convexLinearCastN(glome, d, block, still, {
        ...options, gjkOptions: { maxIterations: 32 }
      }));
    }
    const rack = new HyperboxSupportShape4(half, new TransformN(4, undefined, boxCenter));
    const glome = new GlomeSupportShapeN(center, radius);
    expect(convexLinearCastN(glome, [0, 0, 2.23/60, -0.025/60], rack, still, {
      gjkOptions: { maxIterations: 1 }
    })).toMatchObject({ status: 'indeterminate', safeTime: 0 });
  });
});
