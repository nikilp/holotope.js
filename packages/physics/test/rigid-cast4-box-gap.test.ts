import { BivectorN, Rotor4, TransformN, VecN, wedgeVectors } from '@holotope/core';
import { describe, expect, it } from 'vitest';
import {
  ContactPipeline4, HyperboxCollider4, HyperboxSupportShape4, PhysicsWorld4, RigidBody4,
  RigidTrajectory4, applyRigidBodyPosePlan4, contactPairId4, convexRigidCast4, planRigidBodyPose4,
  supportShapeBoundingRadius4, type ConvexLinearCastOptionsN
} from '../src/index.js';

const peak = Math.atan2(0.6, 0.8);
const distanceTolerance = 4e-8;
const oblique = Rotor4.fromPlanes([{ i: 0, j: 3, angle: 0.53 }, { i: 1, j: 2, angle: -0.41 }]);

// In the unrotated frame the slab ends at x=0. The bar's furthest reach
// toward it is 4*(0.8*|cos θ| + 0.6*|sin θ|). Both bodies drift in W and
// the slab turns in ZW, leaving that face and the analytic contact time intact.
function sweep(
  offset: number, start = peak - 0.5, angle = 1, options: ConvexLinearCastOptionsN = {},
  { frame = oblique, scale = 4, shift = 0 } = {}
) {
  const rotate = (v: number[]) => frame.applyToPoint(new VecN(v));
  function box(x: number, rotation: Rotor4, extents: number[], i: number, j: number, spin: number) {
    const transform = new TransformN(4, frame.multiply(rotation), rotate([scale * x + shift, 0, 0, 0]));
    const trajectory = new RigidTrajectory4({
      start: transform,
      linearDisplacement: rotate([0, 0, 0, 0.1 * scale]),
      angularDisplacementWorld: wedgeVectors(
        frame.applyToPoint(VecN.basis(4, i)), frame.applyToPoint(VecN.basis(4, j))
      ).scale(spin)
    });
    return [new HyperboxSupportShape4(extents.map(e => scale * e), transform), { trajectory }] as const;
  }
  return convexRigidCast4(
    ...box(1 + offset, Rotor4.fromPlane(0, 1, start), [0.8, 0.6, 0.12, 0.15], 0, 1, angle),
    ...box(-1, Rotor4.identity(), [1, 4, 4, 4], 2, 3, 0.12),
    { distanceTolerance: 1e-8 * scale, maxIterations: 128, recordTrace: true, ...options }
  );
}

describe('separating intervals for rotating hyperbox casts', () => {
  it('preserves custom box supports and their inferred pivot radius far from the origin', () => {
    function run(x: number) {
      const pose = (at: number) => new TransformN(4, Rotor4.identity(), new VecN([at, 0, 0, 0]));
      const makeBox = (at: number, halfWidth: number) =>
        new HyperboxSupportShape4([halfWidth, 0.5, 0.5, 0.5], pose(at));
      const actual = makeBox(x, 2);
      const a = makeBox(x, 0.25);
      a.support = actual.support.bind(actual);
      a.resolveFeature = actual.resolveFeature.bind(actual);
      a.enumerateVertices = actual.enumerateVertices.bind(actual);
      const b = makeBox(x + 1.5, 0.25);
      const motion = (box: HyperboxSupportShape4, spin: number) => ({
        trajectory: new RigidTrajectory4({ start: box.transform, linearDisplacement: [0, 0, 0, 0],
          angularDisplacementWorld: [0, 0, 0, 0, 0, spin] })
      });
      return { radius: supportShapeBoundingRadius4(a),
        status: convexRigidCast4(a, motion(a, 0.1), b, motion(b, 0)).status };
    }
    const near = run(0);
    expect(near.status).toBe('initial-overlap');
    expect(near.radius).toBeCloseTo(Math.sqrt(4.75), 14);
    expect(run(1e6)).toEqual(near);
  });

  it('keeps the safe prefix before a tiny box crossing, in either operand order', () => {
    const half = 1e-8;
    const box = (x: number, y: number, dx: number, spin: number) => {
      const start = new TransformN(4, Rotor4.identity(), new VecN([x, y, 0, 0]));
      return [new HyperboxSupportShape4(Array(4).fill(half), start), { trajectory: new RigidTrajectory4({
        start, linearDisplacement: [dx, 0, 0, 0], angularDisplacementWorld: [0, 0, 0, 0, 0, spin]
      }) }] as const;
    };
    const a = box(0, 0, 3 * half, 0.01), b = box(3 * half, 0, 0, 0);
    const options = { distanceTolerance: 1e-12, maxIterations: 96 };
    // ZW rotation leaves both X slabs unchanged. Their centres close by 3h
    // over the sweep and the original gap is h, so first touch is at 1/3.
    for (const [left, right] of [[a, b], [b, a]] as const) {
      const hit = convexRigidCast4(...left, ...right, options);
      expect(hit.status).toBe('impact');
      expect(hit.time!).toBeGreaterThanOrEqual((half - options.distanceTolerance) / (3 * half));
      expect(hit.time!).toBeLessThanOrEqual(1 / 3);
      expect(hit.safeTime).toBeLessThanOrEqual(1 / 3);
      const limited = convexRigidCast4(...left, ...right, { ...options, maxIterations: 1 });
      expect(limited.safeTime).toBeLessThanOrEqual(1 / 3);
      const standoff = convexRigidCast4(...left, ...right, { ...options, targetDistance: half / 2 });
      expect(standoff.status).toBe('impact');
      expect(standoff.time!).toBeLessThanOrEqual(1 / 6);
    }
    expect(convexRigidCast4(...a, ...box(3 * half, 4 * half, 0, 0), options).status).toBe('miss');
  });

  it('recognizes a hub corner already inside the distance band of a tilted arm', () => {
    const rotation = Rotor4.fromPlanes([{ i: 0, j: 1, angle: 0.3 }, { i: 0, j: 2, angle: 1e-8 }]);
    const normal = rotation.applyToPoint(VecN.basis(4, 0));
    const hub = new HyperboxSupportShape4([0.1, 0.1, 0.1, 0.1]);
    const hubExtent = hub.support(normal).point.dot(normal);
    const arm = new HyperboxSupportShape4([0.2, 1.5, 0.2, 0.2],
      new TransformN(4, rotation, normal.clone().multiplyScalar(hubExtent + 0.2 + 3e-11)));
    const hubMotion = { trajectory: new RigidTrajectory4({ start: hub.transform,
      linearDisplacement: [0, 0, 0, 0], angularDisplacementWorld: [0, 0, 0, 0, 0, 0.001] }) };
    for (const [speed, spin] of [[-0.01, 0], [0.01, 0], [-1e-5, 0.001], [0, 0.001], [1e-5, 0.001]] as const) {
      const armMotion = { trajectory: new RigidTrajectory4({ start: arm.transform,
        linearDisplacement: normal.clone().multiplyScalar(speed), angularDisplacementWorld: [0, 0, 0, 0, 0, spin] }) };
      const hit = convexRigidCast4(hub, hubMotion, arm, armMotion, { distanceTolerance: 1e-10 });
      expect(hit.status).toBe('impact');
      expect(hit.time).toBe(0);
      expect(hit.safeTime).toBe(0);
      expect(hit.finalQuery.distance).toBeGreaterThan(1e-10);
      expect(hit.pointA.distanceTo(hit.pointB)).toBeCloseTo(3e-11, 14);
      expect(hit.distance).toBe(hit.pointA.distanceTo(hit.pointB));
    }
  });

  it.each([1, 4])('distinguishes opening and returning faces at scale %s', scale => {
    const x = 2 + 2e-9, y = 0.01, tolerance = 1e-10;
    const phase = Math.atan2(y, x), radius = Math.hypot(x, y);
    for (const frame of [Rotor4.identity(), oblique]) {
      const rotate = (coordinates: number[]) => frame.applyToPoint(new VecN(coordinates));
      const plane = wedgeVectors(rotate([1, 0, 0, 0]), rotate([0, 1, 0, 0]));
      for (const angle of [0.003, 0.02]) {
        const box = (cx: number, cy: number) => {
          const start = new TransformN(4, frame, rotate([cx * scale, cy * scale, 0, 0]));
          return [new HyperboxSupportShape4([scale, scale, 0.25 * scale, 0.25 * scale], start), {
            trajectory: new RigidTrajectory4({ start, angularDisplacementWorld: plane.clone().scale(angle),
              linearDisplacement: rotate([0, 0, 0.1 * scale, 0.2 * scale]) })
          }] as const;
        };
        const a = box(0, 0), b = box(x, y);
        // In the common material frame, the X gap is x cos(θ) + y sin(θ) − 2.
        // All other slabs overlap. Its maximum occurs at θ = phase.
        for (const [left, right] of [[a, b], [b, a]] as const) {
          const hit = convexRigidCast4(...left, ...right, { distanceTolerance: tolerance * scale, maxIterations: 96 });
          if (angle < phase) {
            expect(hit.status).toBe('miss');
            expect(hit.safeTime).toBe(1);
          } else {
            const firstInBand = (phase + Math.acos((2 + tolerance) / radius)) / angle;
            const firstTouch = (phase + Math.acos(2 / radius)) / angle;
            expect(hit.status).toBe('impact');
            expect(hit.time!).toBeGreaterThanOrEqual(firstInBand - 1e-9);
            expect(hit.time!).toBeLessThanOrEqual(firstTouch);
            expect(hit.safeTime).toBeLessThanOrEqual(firstTouch);
            const theta = angle * hit.time!;
            const actualGap = scale * (x * Math.cos(theta) + y * Math.sin(theta) - 2);
            expect(hit.pointA.distanceTo(hit.pointB)).toBeGreaterThanOrEqual(actualGap - 1e-13 * scale);
            expect(hit.distance).toBeLessThanOrEqual(tolerance * scale);
          }
        }
      }
    }
  });

  it.each([-1e6, 1e6])('distinguishes a short crossing from a miss at offset %s', shift => {
    const result = sweep(-0.015, undefined, undefined, {}, { shift });
    expect(result.status).toBe('impact');
    const firstTouch = 0.5 - Math.acos(0.985);
    expect(result.time!).toBeGreaterThan(0.5 - Math.acos(0.985 - 1e-8) - 1e-9);
    expect(result.time!).toBeLessThanOrEqual(firstTouch + 1e-9);
    const miss = sweep(0.015, undefined, undefined, {}, { shift });
    expect(miss.status).toBe('miss');
    expect(miss.safeTime).toBe(1);
  });

  it('keeps world witnesses, local distances and feature IDs for distant, off-centre pivots', () => {
    const translation = new VecN([2 ** 52, -(2 ** 52), 0, 0]);
    function setup(origin: VecN) {
      const makePose = (x: number) => new TransformN(4, oblique, origin.clone().add(new VecN([x, 0, 0, 0])));
      const moving = new HyperboxSupportShape4([0.3, 0.2, 0.1, 0.15], makePose(1));
      const target = new HyperboxSupportShape4([0.4, 0.3, 0.2, 0.1], makePose(4));
      const motion = (x: number, spin: number) => ({ trajectory: new RigidTrajectory4({
        start: makePose(x), angularDisplacementWorld: [spin, 0, 0, 0, 0, 0],
        linearDisplacement: [0, 0, 0, 0]
      }) });
      return { moving, target, a: motion(0, 0.2), b: motion(4, 0) };
    }
    const cast = ({ moving, target, a, b }: ReturnType<typeof setup>) =>
      convexRigidCast4(moving, a, target, b, { recordTrace: true });
    const near = cast(setup(VecN.zero(4)));
    const farSetup = setup(translation);
    const far = cast(farSetup);
    expect(far.status).toBe('miss');
    expect(far.trace).toEqual(near.trace);
    expect(far.distance).toBe(near.distance);
    expect(far.normal).toEqual(near.normal);
    expect(far.boundingRadiusA).toBe(supportShapeBoundingRadius4(farSetup.moving, farSetup.a.trajectory.start.position));
    expect(far.boundingRadiusA).toBe(near.boundingRadiusA);
    expect(() => convexRigidCast4(farSetup.moving, { ...farSetup.a, boundingRadius: 1 },
      farSetup.target, farSetup.b)).toThrow(/smaller than inferred/);
    expect(farSetup.a.trajectory.start.position).toEqual(translation);
    expect(farSetup.moving.center).toEqual(translation.clone().add(VecN.basis(4, 0)));
    const world = (p: VecN) => p.clone().add(translation);
    expect(far.pointA).toEqual(world(near.pointA));
    expect(far.pointB).toEqual(world(near.pointB));
    expect(far.finalQuery.closestPointA).toEqual(far.pointA);
    expect(far.finalQuery.closestPointB).toEqual(far.pointB);
    expect(far.finalQuery.simplex).toEqual(near.finalQuery.simplex.map(v => ({
      ...v, pointA: world(v.pointA), pointB: world(v.pointB)
    })));
    // Rounding the two absolute world points can lose a sub-unit separation.
    expect(far.pointA.distanceTo(far.pointB)).not.toBeCloseTo(far.distance, 2);
  });

  it.each([0, 0.00001, -0.00001])('decides a shallow unit-scale graze at offset %s', offset => {
    const result = sweep(offset, peak - 0.5, 1, { maxIterations: 32 }, { frame: Rotor4.identity(), scale: 1 });
    const intervals = result.trace!.filter(e => e.intervalSeparationLowerBound !== undefined);
    expect(intervals.some(e => e.separationLowerBound === undefined)).toBe(true);
    for (const e of intervals) {
      // Reach peaks at t=1/2. This gives the true minimum gap even for a
      // certified interval whose two endpoints are both farther apart.
      const closestTime = Math.max(e.time, Math.min(0.5, e.time + e.advance!));
      const minimumGap = 1 + offset - Math.cos(closestTime - 0.5);
      expect(e.intervalSeparationLowerBound!).toBeGreaterThan(1e-8);
      expect(e.intervalSeparationLowerBound!).toBeLessThanOrEqual(minimumGap + 1e-14);
    }
    if (offset > 0) {
      expect(result.status).toBe('miss');
      expect(result.safeTime).toBe(1);
    } else {
      expect(result.status).toBe('impact');
      expect(result.time!).toBeGreaterThanOrEqual(0.5 - Math.acos(1 + offset - 1e-8) - 1e-9);
      expect(result.time!).toBeLessThanOrEqual(0.5 - Math.acos(1 + offset) + 1e-10);
    }
  });

  it('recovers the fourfold-scale arm sweep at its analytic first touch', () => {
    const rotation = Rotor4.fromPlanes([{ i: 0, j: 3, angle: 0.53 }, { i: 1, j: 2, angle: -0.41 }]);
    const basis = rotation.toMatrix();
    const options = {
      rotation, inertiaDiagonal: Array(6).fill(16),
      linearVelocity: basis.applyTo(new VecN([0, 0, 0.72, -0.92]))
    };
    const hub = new RigidBody4({ ...options, mass: 2 });
    const arm = new RigidBody4({ ...options, mass: 1, position: basis.applyTo(new VecN([4, 0, 0, 0])) });
    arm.setAngularVelocityWorld(wedgeVectors(
      basis.applyTo(VecN.basis(4, 0)), basis.applyTo(VecN.basis(4, 1))
    ).scale(Math.PI));
    const a = new HyperboxCollider4({ id: 'hub', participant: hub, halfExtents: [0.4, 0.4, 0.4, 0.4] });
    const b = new HyperboxCollider4({ id: 'arm', participant: arm, halfExtents: [0.8, 6, 0.8, 0.8] });
    const dt = 1 / 128;
    for (let i = 0; i < 50; i++) {
      for (const body of [hub, arm]) applyRigidBodyPosePlan4(planRigidBodyPose4(body, dt), 1);
    }
    a.sync();
    b.sync();
    const cast = (h: number) => convexRigidCast4(
      a.shape, planRigidBodyPose4(hub, h), b.shape, planRigidBodyPose4(arm, h),
      { recordTrace: true, distanceTolerance: 4e-10, maxIterations: 96 }
    );
    // The arm's short face first reaches a hub corner at
    // 0.9 cos(θ) - 0.1 sin(θ) = 0.2 in the unrotated unit-scale frame.
    const time = (Math.acos(0.2 / Math.hypot(0.9, 0.1)) - Math.atan2(0.1, 0.9)) / Math.PI;
    const hit = cast(dt);
    expect(hit.status).toBe('impact');
    expect(hit.time!).toBeCloseTo(time / dt - 50, 6);
    expect(hit.trace!.some(e => (e.separationLowerBound ?? 0) > 4e-10)).toBe(true);
    expect(cast(dt / 4).status).toBe('miss');
  });

  it('proves a near miss across the angle of maximum reach', () => {
    const result = sweep(0.00001);
    expect(result.status).toBe('miss');
    expect(result.safeTime).toBe(1);
    expect(result.trace!.some(e => (e.intervalSeparationLowerBound ?? 0) > distanceTolerance)).toBe(true);
  });

  it.each([0, -0.00001, -0.015])('retains first contact between separated endpoints at offset %s', offset => {
    const result = sweep(offset);
    expect(result.status).toBe('impact');
    const firstTouch = 0.5 - Math.acos(1 + offset);
    const firstInBand = 0.5 - Math.acos(1 + offset - distanceTolerance / 4);
    expect(result.time!).toBeGreaterThanOrEqual(firstInBand - 1e-9);
    expect(result.time!).toBeLessThanOrEqual(firstTouch + 1e-10);
    expect(result.finalQuery.status).not.toBe('iteration-limit');
    expect(result.trace!.some(e => (e.separationLowerBound ?? 0) > distanceTolerance)).toBe(true);
  });

  it('finds the next contact lobe after the two boxes separate', () => {
    const start = 1;
    const angle = 2;
    const offset = -0.015;
    const firstExit = peak + Math.acos(1 + offset);
    const nextPeak = Math.PI - peak;
    expect(start).toBeGreaterThan(firstExit);
    const result = sweep(offset, start, angle);
    expect(result.status).toBe('impact');
    expect(result.time!).toBeCloseTo((nextPeak - Math.acos(1 + offset) - start) / angle, 6);
  });

  it('preserves deep initial overlap, standoff policy and explicit iteration limits', () => {
    expect(sweep(-0.5, peak).status).toBe('initial-overlap');
    for (const options of [{ targetDistance: 1e-4 }, { gjkOptions: { maxIterations: 1 } }]) {
      const refused = sweep(-0.015, undefined, undefined, options);
      expect(refused.status).toBe('indeterminate');
      expect(refused.trace!.every(e => e.separationLowerBound === undefined)).toBe(true);
    }
    const limited = sweep(-0.015, undefined, undefined, { maxIterations: 1 });
    expect(limited.reason).toBe('advancement-limit');
    expect(limited.safeTime).toBeLessThan(0.5 - Math.acos(0.985));
  });

  it('replans two W rebounds and hits the original wall a second time', () => {
    const material = { friction: 0, restitution: 1 };
    const body = new RigidBody4({
      mass: 1, inertiaDiagonal: Array(6).fill(1e10), linearVelocity: [0, 0, 0, 4]
    });
    body.setAngularVelocityWorld(new BivectorN(4, [0.3, 0, 0, 0, 0, 0]));
    const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(body);
    const pipeline = new ContactPipeline4({
      solverOptions: { iterations: 32, baumgarte: 0, penetrationSlop: 0.0005, restitutionThreshold: 0 }
    });
    pipeline.addCollider(new HyperboxCollider4({ id: 'body', participant: body, halfExtents: [0.3, 0.2, 0.2, 0.1], material }));
    for (const w of [-1.1, 1.1]) {
      pipeline.addCollider(new HyperboxCollider4({
        id: w > 0 ? 'right' : 'left', halfExtents: [3, 3, 3, 0.1], material,
        transform: new TransformN(4, Rotor4.identity(), new VecN([0, 0, 0, w]))
      }));
    }
    const step = pipeline.stepWorldContinuous(world, 1.2, 1, {
      poseIntervalsPerSubstep: 64, remainderPolicy: 'stop', remainderCheckEvaluations: 128,
      maxEventsPerSubstep: 8, contactBridgeGap: 1e-7, castOptions: { distanceTolerance: 1e-9, maxIterations: 128 }
    }).substeps[0]!;
    expect(step.status).toBe('complete');
    expect(step.events.map(e => e.pairId)).toEqual(['right', 'left', 'right'].map(id => contactPairId4('body', id)));
    for (const [i, event] of step.events.entries()) {
      expect(event.time).toBeCloseTo(0.225 + i * 0.45, 8);
      expect(event.solve.pairs.filter(p => p.responded).map(p => p.id)).toEqual([event.pairId]);
      expect(event.solve.response.totalNormalImpulse).toBeCloseTo(8, 6);
    }
    expect(body.position.data[3]).toBeCloseTo(0.6, 7);
    expect(body.linearVelocity.data[3]).toBeCloseTo(-4, 7);
  });
});
