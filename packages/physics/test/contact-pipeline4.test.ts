import {
  BivectorN,
  MatN,
  Rotor4,
  TransformN,
  VecN,
  create24Cell,
  createHypercube,
  wedgeVectors
} from '@holotope/core';
import { describe, expect, it } from 'vitest';
import {
  AllPairsCandidateProviderN,
  ContactPipeline4,
  ContactSolver4,
  ConvexHullSupportShapeN,
  GlomeCollider4,
  GlomeSupportShapeN,
  HyperboxCollider4,
  HyperplaneColliderN,
  HyperplaneContactCollider4,
  PhysicsWorld4,
  PolytopeCollider4,
  RigidBody4,
  contactConstraintFromSmoothPointPatch4,
  contactPairId4,
  glomeHyperplaneContactN,
  planRigidBodyPose4,
  type CompactContactCollider4
} from '../src/index.js';

function body(
  position: ArrayLike<number>,
  velocity: ArrayLike<number> = [0, 0, 0, 0]
): RigidBody4 {
  return new RigidBody4({
    mass: 1,
    inertiaDiagonal: new Float64Array(6).fill(1),
    position,
    linearVelocity: velocity
  });
}

function dynamicGlome(
  id: string,
  value: RigidBody4,
  options: { radius?: number; friction?: number; restitution?: number } = {}
): GlomeCollider4 {
  return new GlomeCollider4({
    id,
    radius: options.radius ?? 1,
    participant: value,
    material: {
      friction: options.friction ?? 0,
      restitution: options.restitution ?? 0
    }
  });
}

function expectArrayClose(
  actual: ArrayLike<number>,
  expected: ArrayLike<number>,
  digits = 12
): void {
  expect(actual.length).toBe(expected.length);
  for (let index = 0; index < actual.length; index++) {
    expect(actual[index]!).toBeCloseTo(expected[index]!, digits);
  }
}

function expectRotationClose(
  actual: Rotor4,
  expected: Rotor4,
  digits = 13
): void {
  expectArrayClose(actual.toMatrix().data, expected.toMatrix().data, digits);
}

describe('smooth point contact response adapter', () => {
  it('retains actual ordered anchors and feeds normal plus tangent response', () => {
    const value = body([0, 0.75, 0, 0], [2, -3, 4, 1]);
    const glome = new GlomeCollider4({ id: 'glome', radius: 1, participant: value });
    const floor = new HyperplaneContactCollider4({
      id: 'floor',
      normal: [0, 1, 0, 0],
      material: { friction: 0.8 }
    });
    const query = glomeHyperplaneContactN(glome.shape, floor.shape);
    const constraint = contactConstraintFromSmoothPointPatch4(
      query.patch!,
      value,
      null,
      { pairId: 'glome/floor', friction: 0.8 }
    );

    expect(constraint.id).toBe('glome/floor|smooth-point');
    expectArrayClose(constraint.anchorA.data, query.pointA.data);
    expectArrayClose(constraint.anchorB.data, query.pointB.data);
    const solved = new ContactSolver4({ iterations: 12, baumgarte: 0 })
      .solve([constraint], 1 / 60);
    expect(solved.points[0]!.finalNormalSpeed).toBeGreaterThanOrEqual(-1e-12);
    expect(solved.points[0]!.tangentImpulseWorld.length()).toBeGreaterThan(0);

    expect(() => contactConstraintFromSmoothPointPatch4(
      glomeHyperplaneContactN(
        // Deliberately construct a valid R3 patch at the public adapter boundary.
        new GlomeSupportShapeN([0, 0, 0], 1),
        new HyperplaneColliderN([0, 1, 0], 0)
      ).patch!,
      value,
      null,
      { pairId: 'wrong-dimension' }
    )).toThrow(/finite R4 vector/);
  });
});

describe('mixed ContactPipeline4', () => {
  it('stops a fast glome at an infinite floor through opt-in linear CCD', () => {
    const value = body([0, 5, 0, 0], [0, -100, 0, 0]);
    const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(value);
    const pipeline = new ContactPipeline4({
      solverOptions: { iterations: 12, baumgarte: 0 }
    })
      .addCollider(dynamicGlome('body', value))
      .addCollider(new HyperplaneContactCollider4({
        id: 'floor',
        normal: [0, 1, 0, 0]
      }));

    const result = pipeline.stepWorldContinuous(world, 0.1);
    expect(result.status).toBe('complete');
    expect(result.substeps[0]!.events).toHaveLength(1);
    expect(result.substeps[0]!.events[0]!.pairId).toBe(
      contactPairId4('body', 'floor')
    );
    expect(result.substeps[0]!.events[0]!.time).toBeCloseTo(0.04, 12);
    expect(result.substeps[0]!.events[0]!.cast.kind).toBe('hyperplane');
    expect(value.position.data[1]).toBeCloseTo(1, 10);
    expect(value.linearVelocity.data[1]).toBeCloseTo(0, 10);
    expect(result.final.contactPairs).toBe(1);
    expect(result.substeps[0]!.unconsumedEventPairIds).toEqual([]);
    expect(result.substeps[0]!.uncertifiedRemainderPairIds).toEqual([]);
  });

  it('resolves a fast compact/compact impact before either discrete endpoint', () => {
    const value = body([-5, 0, 0, 0], [100, 0, 0, 0]);
    const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(value);
    const pipeline = new ContactPipeline4({
      solverOptions: { iterations: 12, baumgarte: 0 }
    })
      .addCollider(dynamicGlome('moving', value))
      .addCollider(new GlomeCollider4({
        id: 'fixed',
        center: [0, 0, 0, 0],
        radius: 1,
        material: { friction: 0 }
      }));

    const result = pipeline.stepWorldContinuous(world, 0.1);
    expect(result.status).toBe('complete');
    expect(result.substeps[0]!.events).toHaveLength(1);
    expect(result.substeps[0]!.events[0]!.time).toBeCloseTo(0.03, 10);
    expect(result.substeps[0]!.events[0]!.cast.kind).toBe('convex');
    expect(value.position.data[0]).toBeCloseTo(-2, 9);
    expect(value.linearVelocity.data[0]).toBeCloseTo(0, 9);
    expect(result.substeps[0]!.unconsumedEventPairIds).toEqual([]);
    expect(result.substeps[0]!.uncertifiedRemainderPairIds).toEqual([]);
  });

  it.each([
    ['impact before the event tolerance', 0.1, 0.04],
    ['whole substep inside the tolerance', 0.1, 0.1],
    ['whole substep below the default tolerance', 5e-13, undefined]
  ] as const)('resolves a separated compact pair with %s', (_, dt, timeTolerance) => {
    const value = body([-5, 0, 0, 0], [10 / dt, 0, 0, 0]);
    const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(value);
    const pipeline = new ContactPipeline4({ solverOptions: { baumgarte: 0 } })
      .addCollider(dynamicGlome('ball', value))
      .addCollider(new GlomeCollider4({ id: 'target', radius: 1 }));
    const options = timeTolerance === undefined ? {} : { timeTolerance };
    const result = pipeline.stepWorldContinuous(world, dt, 1, options);
    const step = result.substeps[0]!;
    expect(step.events).toHaveLength(1);
    expect(step.events[0]!.time / dt).toBeCloseTo(0.3, 11);
    expect(step.events[0]!.solve.respondingPairs).toBe(1);
    expect(step.status).toBe('complete');
    expect(value.position.data[0]).toBeCloseTo(-2, 9);
    expect(step.advancedDt / dt).toBeCloseTo(1, 13);
  });

  it('takes the nearer of two walls even when their impact times differ by less than the tolerance', () => {
    const ball = body([0, 0, 0, 0], [100, 0, 0, 0]);
    const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(ball);
    const pipeline = new ContactPipeline4({ solverOptions: { baumgarte: 0 } })
      .addCollider(dynamicGlome('ball', ball))
      .addCollider(new HyperplaneContactCollider4({ id: 'wall-a', normal: [-1, 0, 0, 0], offset: -3.4 }))
      .addCollider(new HyperplaneContactCollider4({ id: 'wall-z', normal: [-1, 0, 0, 0], offset: -3 }));
    const step = pipeline.stepWorldContinuous(world, 0.1, 1, { timeTolerance: 0.006 }).substeps[0]!;
    expect(step.events.map(({ pairId }) => pairId)).toEqual([contactPairId4('ball', 'wall-z')]);
    expect(step.events[0]!.time).toBeCloseTo(0.02, 12);
    expect(ball.position.data[0]).toBeCloseTo(2, 12);
  });

  it('checks a short remaining interval after a different pair has already responded', () => {
    const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] });
    const pipeline = new ContactPipeline4({ solverOptions: { baumgarte: 0 } });
    for (const [index, distance] of [9.5, 11].entries()) {
      const lane = 10 * index;
      const ball = body([0, lane, 0, 0], [100, 0, 0, 0]);
      world.addBody(ball);
      pipeline.addCollider(dynamicGlome('ball-' + index, ball))
        .addCollider(new GlomeCollider4({ id: 'fixed-' + index, center: [distance, lane, 0, 0], radius: 1 }));
    }
    const step = pipeline.stepWorldContinuous(world, 0.1, 1, { timeTolerance: 0.03 }).substeps[0]!;
    expect(step.events.map(({ pairId }) => pairId)).toEqual([
      contactPairId4('ball-0', 'fixed-0'), contactPairId4('ball-1', 'fixed-1')
    ]);
    expect(step.events[0]!.time).toBeCloseTo(0.075, 12);
    expect(step.events[1]!.time).toBeCloseTo(0.09, 12);
    expect(step.events.every(event => event.solve.pairs.some(pair => pair.id === event.pairId && pair.responded))).toBe(true);
    expect(step.status).toBe('complete');
  });


  it('continues searching other pairs after an early event has no contact response', () => {
    const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] });
    const pipeline = new ContactPipeline4({ solverOptions: { baumgarte: 0 } });
    // Both casts stop at a standoff. The first event lies inside the pipeline
    // time tolerance, while the second occurs on a separate, later flight.
    for (const [i, center] of [2.3, 7.2].entries()) {
      const ball = body([0, 10 * i, 0, 0], [100, 0, 0, 0]);
      world.addBody(ball);
      pipeline.addCollider(dynamicGlome('ball-' + i, ball))
        .addCollider(new GlomeCollider4({ id: 'fixed-' + i, radius: 1, center: [center, 10 * i, 0, 0] }));
    }
    const step = pipeline.stepWorldContinuous(world, 0.1, 1, {
      timeTolerance: 0.002, castOptions: { targetDistance: 0.2 }
    }).substeps[0]!;
    const early = contactPairId4('ball-0', 'fixed-0');
    const late = contactPairId4('ball-1', 'fixed-1');
    expect(step.events.map(({ pairId }) => pairId)).toEqual([early, late]);
    expect(step.unconsumedEventPairIds).toEqual([early, late]);
    expect(step.indeterminatePairIds).toContain(early);
    expect(step.status).toBe('partial');
  });


  it.each(['compact', 'plane'] as const)('resolves physical contact from inside a loose %s cast band', (kind) => {
    const run = (speed: number, targetDistance: number, obstacleId: string, gap = 0.005) => {
      const ball = body([-2 - gap, 0, 0, 0], [speed, 0, 0, 0]);
      const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(ball);
      const obstacle = kind === 'plane'
        ? new HyperplaneContactCollider4({ id: obstacleId, normal: [-1, 0, 0, 0], offset: 1 })
        : new GlomeCollider4({ id: obstacleId, radius: 1 });
      const pipeline = new ContactPipeline4({ solverOptions: { baumgarte: 0 } })
        .addCollider(dynamicGlome('ball', ball)).addCollider(obstacle);
      const step = pipeline.stepWorldContinuous(world, 0.1, 1, {
        castOptions: { distanceTolerance: 0.01, targetDistance }
      }).substeps[0]!;
      return { step, ball };
    };
    for (const id of ['a', 'z']) {
      const impact = run(100, 0, id);
      expect(impact.step.initial.respondingPairs).toBe(0);
      expect(impact.step.events).toHaveLength(1);
      expect(impact.step.events[0]!.time).toBeCloseTo(0.00005, 12);
      expect(impact.step.events[0]!.solve.respondingPairs).toBe(1);
      expect(impact.step.status).toBe('complete');
      expect(impact.ball.position.data[0]).toBeCloseTo(-2, 12);
      expect(impact.ball.linearVelocity.data[0]).toBeCloseTo(0, 12);

      const standoff = run(100, 0.02, id);
      expect(standoff.step.events).toHaveLength(0);
      expect(standoff.step.indeterminatePairIds).toEqual([contactPairId4('ball', id)]);
      expect(standoff.step.status).toBe('partial');

      // A 0.025 gap is already within the caller's 0.02 ± 0.01 standoff band.
      const insideStandoffBand = run(100, 0.02, id, 0.025);
      expect(insideStandoffBand.step.events).toHaveLength(0);
      expect(insideStandoffBand.step.indeterminatePairIds).toEqual([contactPairId4('ball', id)]);

      for (const target of [0, 0.02]) {
        const receding = run(-100, target, id);
        expect(receding.step.events).toHaveLength(0);
        expect(receding.step.status).toBe('complete');
        expect(receding.ball.position.data[0]).toBeCloseTo(-12.005, 12);
      }
    }
  });

  it('matches the exhaustive CCD lane while rejecting distant swept pairs', () => {
    const run = (exhaustive: boolean) => {
      const value = body([-5, 0, 0, 0], [100, 0, 0, 0]);
      const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(value);
      const pipeline = new ContactPipeline4({
        solverOptions: { iterations: 12, baumgarte: 0 },
        ...(exhaustive
          ? {
              candidateProvider:
                new AllPairsCandidateProviderN<CompactContactCollider4>()
            }
          : {})
      })
        .addCollider(dynamicGlome('moving', value))
        .addCollider(new GlomeCollider4({
          id: 'target',
          center: [0, 0, 0, 0],
          radius: 1,
          material: { friction: 0 }
        }));
      for (let index = 0; index < 10; index++) {
        pipeline.addCollider(new GlomeCollider4({
          id: `distant-${index.toString().padStart(2, '0')}`,
          center: [0, 20 + index * 4, 0, 0],
          radius: 1,
          material: { friction: 0 }
        }));
      }
      return {
        value,
        result: pipeline.stepWorldContinuous(world, 0.1)
      };
    };

    const swept = run(false);
    const exhaustive = run(true);
    expect(swept.result.status).toBe('complete');
    expect(exhaustive.result.status).toBe('complete');
    expect(swept.result.substeps[0]!.events.map(({ pairId }) => pairId))
      .toEqual(exhaustive.result.substeps[0]!.events.map(({ pairId }) => pairId));
    expect(swept.result.substeps[0]!.events[0]!.time)
      .toBeCloseTo(exhaustive.result.substeps[0]!.events[0]!.time, 12);
    expectArrayClose(swept.value.position.data, exhaustive.value.position.data, 10);
    expectArrayClose(
      swept.value.linearVelocity.data,
      exhaustive.value.linearVelocity.data,
      10
    );
    const sweptSubstep = swept.result.substeps[0]!;
    const exhaustiveSubstep = exhaustive.result.substeps[0]!;
    expect(sweptSubstep.sweptBroadphase[0]!.providerId).toBe('sweep-and-prune');
    expect(sweptSubstep.sweptBroadphase[0]!.rejectedPairs).toBeGreaterThan(0);
    expect(exhaustiveSubstep.sweptBroadphase[0]!.providerId).toBe('all-pairs');
    expect(sweptSubstep.castPairs).toBeLessThan(exhaustiveSubstep.castPairs);
  });

  it('uses general polytope/plane response for a fast non-spinning tesseract', () => {
    const source = ConvexHullSupportShapeN.fromCellComplex(
      createHypercube({ dim: 4, size: 2 })
    );
    const value = body([0, 5, 0, 0], [0, -100, 0, 0]);
    const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(value);
    const pipeline = new ContactPipeline4({
      solverOptions: { iterations: 12, baumgarte: 0 }
    })
      .addCollider(new PolytopeCollider4({
        id: 'body',
        source,
        participant: value,
        material: { friction: 0 }
      }))
      .addCollider(new HyperplaneContactCollider4({
        id: 'floor',
        normal: [0, 1, 0, 0],
        material: { friction: 0 }
      }));

    const result = pipeline.stepWorldContinuous(world, 0.1);
    // Sequential manifold response leaves a tiny spin; the remainder is now
    // replanned and cast along the same midpoint trajectory rather than
    // falling back to a discrete angular step.
    expect(result.status).toBe('complete');
    expect(result.substeps[0]!.events).toHaveLength(1);
    expect(result.substeps[0]!.events[0]!.solve.constraintCount).toBe(8);
    expect(result.substeps[0]!.angularFallbackPairIds).toEqual([]);
    expect(result.substeps[0]!.unconsumedEventPairIds).toEqual([]);
    expect(result.substeps[0]!.uncertifiedRemainderPairIds).toEqual([]);
    expect(value.position.data[1]).toBeCloseTo(1, 6);
    expect(Math.abs(value.linearVelocity.data[1]!)).toBeLessThan(1e-5);
    expect(result.final.pairs[0]!.narrowphase.kind).toBe('deep-manifold');
  });

  it('consumes a rotational floor impact within the contact bridge, certifies the remainder and retains a bounded impact-event limit', () => {
    const spinning = body([0, 0, 0, 1]);
    spinning.setAngularVelocityWorld(
      new BivectorN(4, [0, 0, Math.PI, 0, 0, 0])
    );
    const spinningWorld = new PhysicsWorld4({ gravity: [0, 0, 0, 0] })
      .addBody(spinning);
    const spinningCollider = new HyperboxCollider4({
      id: 'body',
      halfExtents: [1.5, 0.2, 0.2, 0.2],
      participant: spinning,
      material: { friction: 0 }
    });
    const spinningFloor = new HyperplaneContactCollider4({
      id: 'floor',
      normal: [0, 0, 0, 1],
      material: { friction: 0 }
    });
    const spinningPipeline = new ContactPipeline4({
      solverOptions: { iterations: 16, baumgarte: 0 }
    })
      .addCollider(spinningCollider)
      .addCollider(spinningFloor);
    const rotational = spinningPipeline.stepWorldContinuous(
      spinningWorld,
      1,
      1,
      { castOptions: { maxIterations: 96, distanceTolerance: 1e-10 } }
    );
    expect(rotational.substeps[0]!.events.length).toBeGreaterThan(0);
    expect(rotational.substeps[0]!.events[0]!.cast.kind).toBe('rigid-hyperplane');
    expect(rotational.substeps[0]!.events[0]!.time).toBeGreaterThan(0);
    expect(rotational.substeps[0]!.events[0]!.time).toBeLessThan(0.5);
    expect(rotational.substeps[0]!.angularFallbackPairIds).toEqual([]);
    // The rigid cast stops 3.5e-11 above the floor, inside its 1e-10 band but
    // outside the box/plane route's 1e-12 tolerance. The measured gap is within
    // the bridge cap min(1e-10, 1e-8), so the event solve treats the corner as
    // touching and it responds. The zero-time follow-up is skipped, and the
    // certified remainder check shows the receding box never sinks into the
    // floor, so the substep is complete. Without the bridge (see the
    // `contactBridgeGap: 0` controls) the box swept 0.51 m through the floor.
    const floorPair = contactPairId4('body', 'floor');
    expect(
      rotational.substeps[0]!.events[0]!.solve.pairs.find(({ id }) => id === floorPair)
        ?.responded
    ).toBe(true);
    expect(rotational.substeps[0]!.unconsumedEventPairIds).toEqual([]);
    expect(rotational.substeps[0]!.uncertifiedRemainderPairIds).toEqual([]);
    expect(rotational.substeps[0]!.indeterminatePairIds).toEqual([]);
    expect(rotational.status).toBe('complete');
    expect(spinning.linearVelocity.data[3]).toBeGreaterThan(1);
    expect(spinning.position.data[3]).toBeGreaterThan(2);

    const projectile = body([0, 0, 0, 0], [100, 0, 0, 0]);
    const corridorWorld = new PhysicsWorld4({ gravity: [0, 0, 0, 0] })
      .addBody(projectile);
    const corridor = new ContactPipeline4({
      solverOptions: { iterations: 12, baumgarte: 0 }
    })
      .addCollider(dynamicGlome('ball', projectile, { radius: 0.5, restitution: 1 }))
      .addCollider(new HyperplaneContactCollider4({
        id: 'left',
        normal: [1, 0, 0, 0],
        offset: -2,
        material: { restitution: 1 }
      }))
      .addCollider(new HyperplaneContactCollider4({
        id: 'right',
        normal: [-1, 0, 0, 0],
        offset: -2,
        material: { restitution: 1 }
      }));
    const limited = corridor.stepWorldContinuous(corridorWorld, 0.1, 1, {
      maxEventsPerSubstep: 1
    });
    expect(limited.status).toBe('event-limit');
    expect(limited.substeps[0]!.status).toBe('event-limit');
    expect(limited.substeps[0]!.unconsumedEventPairIds).toEqual([]);
    expect(limited.substeps[0]!.uncertifiedRemainderPairIds).toEqual([]);
    expect(limited.substeps[0]!.events).toHaveLength(1);
    expect(limited.substeps[0]!.remainingDt).toBeGreaterThan(0);
    expect(limited.substeps[0]!.advancedDt).toBeCloseTo(0.015, 10);
  });

  it('consumes a pure-spin compact impact and reports the deepening remainder as uncertified', () => {
    const spinning = body([1, 0, 0, 0]);
    spinning.setAngularVelocityWorld(
      new BivectorN(4, [Math.PI, 0, 0, 0, 0, 0])
    );
    const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] })
      .addBody(spinning);
    const moving = new HyperboxCollider4({
      id: 'moving',
      halfExtents: [0.2, 1.5, 0.2, 0.2],
      participant: spinning,
      material: { friction: 0 }
    });
    const obstacle = new HyperboxCollider4({
      id: 'obstacle',
      halfExtents: [0.1, 0.1, 0.1, 0.1],
      material: { friction: 0 }
    });
    const pipeline = new ContactPipeline4({
      solverOptions: { iterations: 16, baumgarte: 0 }
    }).addCollider(moving).addCollider(obstacle);

    const result = pipeline.stepWorldContinuous(world, 1, 1, {
      castOptions: { maxIterations: 96, distanceTolerance: 1e-10 }
    });
    expect(result.substeps[0]!.events.length).toBeGreaterThan(0);
    expect(result.substeps[0]!.events[0]!.cast.kind).toBe('rigid-convex');
    expect(result.substeps[0]!.events[0]!.time).toBeGreaterThan(0);
    expect(result.substeps[0]!.events[0]!.time).toBeLessThan(0.5);
    expect(result.substeps[0]!.angularFallbackPairIds).toEqual([]);
    // The event pose is 4.3e-11 apart, within the bridge cap, so the event
    // responds. The arm keeps turning, the follow-up cast starts inside its
    // band (initial overlap) and is skipped, and the arm then sweeps about
    // 0.26 m into the obstacle within the same substep. The certified
    // remainder check proves that depth, so the pair is listed and the step is
    // partial. The motion is not stopped or rewound.
    const obstaclePair = contactPairId4('moving', 'obstacle');
    expect(
      result.substeps[0]!.events[0]!.solve.pairs.find(({ id }) => id === obstaclePair)?.responded
    ).toBe(true);
    expect(result.substeps[0]!.unconsumedEventPairIds).toEqual([]);
    expect(result.substeps[0]!.uncertifiedRemainderPairIds).toEqual([obstaclePair]);
    expect(result.substeps[0]!.indeterminatePairIds).toEqual([]);
    expect(result.substeps[0]!.advancedDt).toBe(1);
    expect(result.status).toBe('partial');
    expect(spinning.linearVelocity.data[0]).toBeGreaterThan(0);
  });

  describe('continuous event consumption is judged per pair', () => {
    const planeInertia = (half: readonly number[], mass: number): number[] =>
      [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3], [2, 3]].map(
        ([i, j]) => (mass * (half[i!]! ** 2 + half[j!]! ** 2)) / 3
      );
    const projectileHalf = [0.3, 0.15, 0.15, 0.15];
    const targetHalf = [0.05, 0.5, 0.5, 0.5];
    const material = { friction: 0.3, restitution: 0.3 };
    const tuned = { castOptions: { maxIterations: 96, distanceTolerance: 1e-10 } };
    // Bridge off: the original unconsumed rotational events, kept as controls.
    const unbridged = { ...tuned, contactBridgeGap: 0 };
    const projectileTarget = contactPairId4('p', 't');

    /**
     * A 0.6 m hyperbox thrown at 40 m/s along w with an off-centre impulse
     * (about 267 rad/s in the yw plane) at a 0.1 m-thick dynamic slab at w = 3.
     */
    function spinningThrow(extra?: (world: PhysicsWorld4, pipeline: ContactPipeline4) => void) {
      const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] });
      const projectile = new RigidBody4({ mass: 1, inertiaDiagonal: planeInertia(projectileHalf, 1) });
      const target = new RigidBody4({
        mass: 3,
        inertiaDiagonal: planeInertia(targetHalf, 3),
        position: [0, 0, 0, 3],
        // Body x (the thin axis) along world w.
        rotation: Rotor4.fromMatrix(
          new MatN(4, [0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 1, 0, 0, 0]),
          1e-9
        )
      });
      world.addBody(projectile).addBody(target);
      const pipeline = new ContactPipeline4()
        .addCollider(new HyperboxCollider4({ id: 'p', halfExtents: projectileHalf, participant: projectile, material }))
        .addCollider(new HyperboxCollider4({ id: 't', halfExtents: targetHalf, participant: target, material }));
      extra?.(world, pipeline);
      projectile.applyImpulseAtWorldPoint([0, 0, 0, 40], [0, 0.1, 0, 0]);
      return { world, pipeline, projectile, target };
    }

    const ownPairResponded = (
      event: { readonly pairId: string; readonly solve: { readonly pairs: readonly { readonly id: string; readonly responded: boolean }[] } }
    ) => event.solve.pairs.find(({ id }) => id === event.pairId)?.responded;

    it('consumes the spinning throw at its 9.5e-11 gap and reports the remainder it cannot certify', () => {
      const { world, pipeline, projectile, target } = spinningThrow();
      const steps = Array.from({ length: 8 }, () =>
        pipeline.stepWorldContinuous(world, 1 / 60, 1, tuned)
      );
      for (const step of steps.slice(0, 4)) {
        expect(step.status).toBe('complete');
        expect(step.substeps[0]!.events).toEqual([]);
      }
      const substep = steps[4]!.substeps[0]!;
      expect(substep.events.map(({ pairId }) => pairId)).toEqual([projectileTarget]);
      expect(ownPairResponded(substep.events[0]!)).toBe(true);
      expect(substep.unconsumedEventPairIds).toEqual([]);
      // About 4 rad of spin per step outruns the single event solve: the
      // projectile grinds 0.06, 0.18 and 0.24 m into the slab in steps 4-6.
      for (const index of [4, 5, 6]) {
        expect(steps[index]!.substeps[0]!.uncertifiedRemainderPairIds).toEqual([projectileTarget]);
        expect(steps[index]!.status).toBe('partial');
      }
      // Step 7 starts 0.13 m deep but never gets deeper: the certificate bounds
      // growth during unprotected motion, not depth already present.
      expect(steps[7]!.status).toBe('complete');
      expect(target.linearVelocity.data[3]).toBeGreaterThan(0);
      expect(projectile.linearVelocity.data[3]).toBeLessThan(40);
    });

    it('reports a positive-time event whose own pair gets no patch when the bridge is off, including the initial-overlap follow-up', () => {
      const { world, pipeline, projectile, target } = spinningThrow();
      const steps = Array.from({ length: 6 }, () =>
        pipeline.stepWorldContinuous(world, 1 / 60, 1, unbridged)
      );
      for (const step of steps.slice(0, 4)) {
        expect(step.status).toBe('complete');
        expect(step.substeps[0]!.events).toEqual([]);
      }
      const substep = steps[4]!.substeps[0]!;
      expect(substep.events).toHaveLength(1);
      expect(substep.events[0]!.pairId).toBe(projectileTarget);
      expect(substep.events[0]!.cast.status).toBe('impact');
      expect(substep.events[0]!.time).toBeGreaterThan(0);
      expect(ownPairResponded(substep.events[0]!)).toBe(false);
      expect(substep.indeterminatePairIds).toEqual([]);
      expect(substep.unconsumedEventPairIds).toEqual([projectileTarget]);
      // The skipped follow-up is then proven to pass 0.25 m through the slab.
      expect(substep.uncertifiedRemainderPairIds).toEqual([projectileTarget]);
      expect(substep.status).toBe('partial');
      expect(steps[4]!.status).toBe('partial');
      expect(steps[5]!.status).toBe('complete');
      // Unchanged physical outcome: no impulse, the slab never moves, and the
      // projectile ends beyond it.
      expect(Array.from(target.linearVelocity.data)).toEqual([0, 0, 0, 0]);
      expect(target.position.data[3]).toBe(3);
      expect(Array.from(projectile.linearVelocity.data)).toEqual([0, 0, 0, 40]);
      expect(projectile.position.data[3]).toBeGreaterThan(3.4);
    });

    it('keeps the default-option indeterminate fallback partial with no unconsumed event', () => {
      const { world, pipeline } = spinningThrow();
      const steps = Array.from({ length: 6 }, () => pipeline.stepWorldContinuous(world, 1 / 60));
      const substep = steps[4]!.substeps[0]!;
      expect(substep.events).toEqual([]);
      expect(substep.indeterminatePairIds).toEqual([projectileTarget]);
      expect(substep.unconsumedEventPairIds).toEqual([]);
      expect(substep.uncertifiedRemainderPairIds).toEqual([]);
      expect(steps[4]!.status).toBe('partial');
    });

    it('does not let an unrelated responding pair satisfy the event pair', () => {
      let pressed!: RigidBody4;
      const { world, pipeline } = spinningThrow((w, p) => {
        pressed = new RigidBody4({ mass: 1, inertiaDiagonal: new Array(6).fill(0.1), position: [19.7, 0, 0, 0] });
        w.addBody(pressed);
        p.addCollider(new GlomeCollider4({ id: 'u', radius: 0.5, participant: pressed, material: { friction: 0, restitution: 0 } }))
          .addCollider(new HyperplaneContactCollider4({ id: 'wall', normal: [-1, 0, 0, 0], offset: -20, material: { friction: 0, restitution: 0 } }));
      });
      const steps = Array.from({ length: 5 }, () => {
        pressed.applyForce([60, 0, 0, 0]);
        return pipeline.stepWorldContinuous(world, 1 / 60, 1, unbridged);
      });
      const substep = steps[4]!.substeps[0]!;
      const event = substep.events[0]!;
      expect(event.pairId).toBe(projectileTarget);
      // Global counts see the pressed glome's response; the event pair has none.
      expect(event.solve.contactPairs).toBeGreaterThan(0);
      expect(event.solve.respondingPairs).toBeGreaterThan(0);
      expect(ownPairResponded(event)).toBe(false);
      expect(substep.unconsumedEventPairIds).toEqual([projectileTarget]);
      expect(substep.status).toBe('partial');
    });

    it('keeps an earlier unconsumed event listed after a later event responds', () => {
      const { world, pipeline } = spinningThrow((w, p) => {
        const falling = new RigidBody4({
          mass: 1,
          inertiaDiagonal: new Array(6).fill(0.1),
          position: [30, -100 + 0.5 + 0.45, 0, 0],
          linearVelocity: [0, -6, 0, 0]
        });
        w.addBody(falling);
        p.addCollider(new GlomeCollider4({ id: 'g', radius: 0.5, participant: falling, material: { friction: 0, restitution: 0 } }))
          .addCollider(new HyperplaneContactCollider4({ id: 'floor', normal: [0, 1, 0, 0], offset: -100, material: { friction: 0, restitution: 0 } }));
      });
      const steps = Array.from({ length: 5 }, () => pipeline.stepWorldContinuous(world, 1 / 60, 1, unbridged));
      const substep = steps[4]!.substeps[0]!;
      const floorPair = contactPairId4('g', 'floor');
      expect(substep.events.map(({ pairId }) => pairId)).toEqual([projectileTarget, floorPair]);
      expect(ownPairResponded(substep.events[0]!)).toBe(false);
      expect(ownPairResponded(substep.events[1]!)).toBe(true);
      expect(substep.unconsumedEventPairIds).toEqual([projectileTarget]);
      expect(substep.status).toBe('partial');
    });

    it('lists an event pair that is absent from its own event solve', () => {
      // A cast band (1e-6) wider than the solve's broadphase padding (1e-9 by
      // default) stops the cast where the solve's AABBs no longer overlap, so
      // the event solve never dispatches the pair at all.
      const { world, pipeline, target } = spinningThrow();
      const wideBand = { castOptions: { maxIterations: 96, distanceTolerance: 1e-6 } };
      const steps = Array.from({ length: 6 }, () => pipeline.stepWorldContinuous(world, 1 / 60, 1, wideBand));
      const withEvents = steps.flatMap((step, index) => (step.substeps[0]!.events.length > 0 ? [index] : []));
      expect(withEvents).toEqual([4]);
      const substep = steps[4]!.substeps[0]!;
      expect(substep.events.map(({ pairId }) => pairId)).toEqual([projectileTarget]);
      expect(substep.events[0]!.solve.pairs.find(({ id }) => id === projectileTarget)).toBeUndefined();
      expect(substep.unconsumedEventPairIds).toEqual([projectileTarget]);
      expect(substep.uncertifiedRemainderPairIds).toEqual([projectileTarget]);
      expect(substep.indeterminatePairIds).toEqual([]);
      expect(substep.status).toBe('partial');
      expect(Array.from(target.linearVelocity.data)).toEqual([0, 0, 0, 0]);
    });

    it('bridges the 9.2e-7 gap only when contactBridgeGap admits it', () => {
      const wideBand = (contactBridgeGap: number) => ({
        castOptions: { maxIterations: 96, distanceTolerance: 1e-6 },
        contactBridgeGap
      });
      const run = (cap: number) => {
        const { world, pipeline, target } = spinningThrow();
        const steps = Array.from({ length: 5 }, () => pipeline.stepWorldContinuous(world, 1 / 60, 1, wideBand(cap)));
        return { substep: steps[4]!.substeps[0]!, target };
      };
      const admitted = run(1e-6);
      expect(admitted.substep.events[0]!.solve.pairs.find(({ id }) => id === projectileTarget)?.responded).toBe(true);
      expect(admitted.substep.unconsumedEventPairIds).toEqual([]);
      expect(admitted.substep.uncertifiedRemainderPairIds).toEqual([projectileTarget]);
      expect(admitted.target.linearVelocity.data[3]).toBeGreaterThan(0);
      const refused = run(9e-7);
      expect(refused.substep.events[0]!.solve.pairs.find(({ id }) => id === projectileTarget)).toBeUndefined();
      expect(refused.substep.unconsumedEventPairIds).toEqual([projectileTarget]);
      expect(Array.from(refused.target.linearVelocity.data)).toEqual([0, 0, 0, 0]);
    });

    it('applies no impulse at a centimetre gap from a loose cast tolerance or a target distance', () => {
      // Rotating conservative advancement stops anywhere in a 5 cm band. The
      // measured gaps (about 3.5 cm box/box, 1.9 cm box/plane, 5 cm standoff)
      // exceed the 1e-8 cap, so nothing is bridged and nothing responds.
      const loose = { castOptions: { maxIterations: 96, distanceTolerance: 0.05 } };
      const box = spinningThrow();
      const boxSteps = Array.from({ length: 5 }, () => box.pipeline.stepWorldContinuous(box.world, 1 / 60, 1, loose));
      const boxSub = boxSteps[4]!.substeps[0]!;
      expect(boxSub.events.map(({ pairId }) => pairId)).toEqual([projectileTarget]);
      expect(boxSub.unconsumedEventPairIds).toEqual([projectileTarget]);
      expect(boxSub.status).toBe('partial');
      expect(Array.from(box.target.linearVelocity.data)).toEqual([0, 0, 0, 0]);
      expect(Array.from(box.projectile.linearVelocity.data)).toEqual([0, 0, 0, 40]);
      for (const options of [loose, { castOptions: { ...tuned.castOptions, targetDistance: 0.05 } }]) {
        const arm = body([0, 0, 0, 1]);
        arm.setAngularVelocityWorld(new BivectorN(4, [0, 0, Math.PI, 0, 0, 0]));
        const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(arm);
        const pipeline = new ContactPipeline4({ solverOptions: { iterations: 16, baumgarte: 0 } })
          .addCollider(new HyperboxCollider4({ id: 'body', halfExtents: [1.5, 0.2, 0.2, 0.2], participant: arm, material: { friction: 0 } }))
          .addCollider(new HyperplaneContactCollider4({ id: 'floor', normal: [0, 0, 0, 1], material: { friction: 0 } }));
        const substep = pipeline.stepWorldContinuous(world, 1, 1, options).substeps[0]!;
        const floorPair = contactPairId4('body', 'floor');
        expect(substep.events.map(ownPairResponded)).toEqual([false]);
        expect(substep.unconsumedEventPairIds).toEqual([floorPair]);
        expect(substep.uncertifiedRemainderPairIds).toEqual([floorPair]);
        expect(Array.from(arm.linearVelocity.data)).toEqual([0, 0, 0, 0]);
      }
    });

    /** The :252 box at twice the spin dips into its floor twice in one substep. */
    function doubleDip(maxEventsPerSubstep?: number) {
      const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] });
      const pipeline = new ContactPipeline4({ solverOptions: { iterations: 16, baumgarte: 0 } });
      const box = body([0, 0, 0, 1]);
      box.setAngularVelocityWorld(new BivectorN(4, [0, 0, 2 * Math.PI, 0, 0, 0]));
      // An unrelated glome meets a fixed glome at t = 0.5, between the dips.
      const glome = body([24, 0, 0, 5], [10, 0, 0, 0]);
      world.addBody(box).addBody(glome);
      pipeline
        .addCollider(new HyperboxCollider4({ id: 'body', halfExtents: [1.5, 0.2, 0.2, 0.2], participant: box, material: { friction: 0 } }))
        .addCollider(new HyperplaneContactCollider4({ id: 'floor', normal: [0, 0, 0, 1], material: { friction: 0 } }))
        .addCollider(dynamicGlome('g', glome, { radius: 0.5 }))
        .addCollider(new GlomeCollider4({ id: 'h', center: [30, 0, 0, 5], radius: 0.5, material: { friction: 0 } }));
      return pipeline.stepWorldContinuous(world, 1, 1, {
        ...unbridged,
        ...(maxEventsPerSubstep === undefined ? {} : { maxEventsPerSubstep })
      });
    }

    it('lists a pair once when several of its events go unconsumed around a responding event', () => {
      const floorPair = contactPairId4('body', 'floor');
      const glomePair = contactPairId4('g', 'h');
      const substep = doubleDip().substeps[0]!;
      expect(substep.events.map(({ pairId }) => pairId)).toEqual([floorPair, glomePair, floorPair]);
      expect(substep.events.map(ownPairResponded)).toEqual([false, true, false]);
      expect(substep.unconsumedEventPairIds).toEqual([floorPair]);
      expect(substep.status).toBe('partial');
    });

    it('keeps event-limit precedence while reporting the unconsumed pair', () => {
      const floorPair = contactPairId4('body', 'floor');
      const result = doubleDip(1);
      const substep = result.substeps[0]!;
      expect(substep.events.map(({ pairId }) => pairId)).toEqual([floorPair]);
      expect(substep.unconsumedEventPairIds).toEqual([floorPair]);
      expect(substep.status).toBe('event-limit');
      expect(result.status).toBe('event-limit');
      expect(substep.remainingDt).toBeGreaterThan(0);
    });

    it('sorts unconsumed pairs by id rather than by event order', () => {
      const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] });
      const pipeline = new ContactPipeline4({ solverOptions: { iterations: 16, baumgarte: 0 } });
      const fast = body([0, -10, 0, 1]);
      fast.setAngularVelocityWorld(new BivectorN(4, [0, 0, Math.PI, 0, 0, 0]));
      const slow = body([0, 10, 0, 1]);
      slow.setAngularVelocityWorld(new BivectorN(4, [0, 0, Math.PI / 2, 0, 0, 0]));
      world.addBody(fast).addBody(slow);
      pipeline
        .addCollider(new HyperboxCollider4({ id: 'zz', halfExtents: [1.5, 0.2, 0.2, 0.2], participant: fast, material: { friction: 0 } }))
        .addCollider(new HyperboxCollider4({ id: 'aa', halfExtents: [1.5, 0.2, 0.2, 0.2], participant: slow, material: { friction: 0 } }))
        .addCollider(new HyperplaneContactCollider4({ id: 'floor', normal: [0, 0, 0, 1], material: { friction: 0 } }));
      const substep = pipeline.stepWorldContinuous(world, 1, 1, unbridged).substeps[0]!;
      const zzFloor = contactPairId4('zz', 'floor');
      const aaFloor = contactPairId4('aa', 'floor');
      // The faster box's event comes first, but its pair id sorts last.
      expect(substep.events.map(({ pairId }) => pairId)).toEqual([zzFloor, aaFloor]);
      expect(substep.events.map(ownPairResponded)).toEqual([false, false]);
      expect([zzFloor, aaFloor].sort()).toEqual([aaFloor, zzFloor]);
      expect(substep.unconsumedEventPairIds).toEqual([aaFloor, zzFloor]);
      expect(substep.status).toBe('partial');
    });

    it('reports the glome/general-polytope event that has no response route', () => {
      const glome = new RigidBody4({
        mass: 1,
        inertiaDiagonal: new Array(6).fill(0.05),
        position: [-1.5, 0, 0, 0.05],
        linearVelocity: [2, 0, 0, 0]
      });
      const hull = new RigidBody4({ mass: 1, inertiaDiagonal: new Array(6).fill(0.05) });
      const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(glome).addBody(hull);
      const pipeline = new ContactPipeline4()
        .addCollider(new GlomeCollider4({ id: 'a', radius: 0.4, participant: glome, material }))
        .addCollider(new PolytopeCollider4({
          id: 'b',
          source: ConvexHullSupportShapeN.fromCellComplex(create24Cell({ radius: 0.4 })),
          participant: hull,
          material
        }));
      const steps = Array.from({ length: 26 }, () => pipeline.stepWorldContinuous(world, 1 / 60));
      const pair = contactPairId4('a', 'b');
      for (const step of steps.slice(0, 24)) expect(step.status).toBe('complete');
      const substep = steps[24]!.substeps[0]!;
      expect(substep.events.map(({ pairId }) => pairId)).toEqual([pair]);
      expect(substep.events[0]!.solve.pairs[0]!.narrowphase.kind).toBe('penetration');
      expect(substep.unconsumedEventPairIds).toEqual([pair]);
      // Glome pairs are outside the remainder check.
      expect(steps.every((step) => step.substeps[0]!.uncertifiedRemainderPairIds.length === 0)).toBe(true);
      expect(substep.status).toBe('partial');
      // No route, no impulse: the glome keeps its velocity into the hull.
      expect(Array.from(glome.linearVelocity.data)).toEqual([2, 0, 0, 0]);
      expect(Array.from(hull.linearVelocity.data)).toEqual([0, 0, 0, 0]);
    });

    /** The rotational floor box, optionally scaled and with the floor along x. */
    function floorArm(o: { scale?: number; xFloor?: boolean; evaluations?: number } = {}) {
      const scale = o.scale ?? 1;
      const half = o.xFloor ? [0.2, 0.2, 0.2, 1.5] : [1.5 * scale, 0.2 * scale, 0.2 * scale, 0.2 * scale];
      const arm = new RigidBody4({
        mass: 1,
        inertiaDiagonal: new Float64Array(6).fill(scale * scale),
        position: o.xFloor ? [1, 0, 0, 0] : [0, 0, 0, scale]
      });
      arm.setAngularVelocityWorld(new BivectorN(4, [0, 0, Math.PI, 0, 0, 0]));
      const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(arm);
      const pipeline = new ContactPipeline4({ solverOptions: { iterations: 16, baumgarte: 0 } })
        .addCollider(new HyperboxCollider4({ id: 'body', halfExtents: half, participant: arm, material: { friction: 0 } }))
        .addCollider(new HyperplaneContactCollider4({ id: 'floor', normal: o.xFloor ? [1, 0, 0, 0] : [0, 0, 0, 1], material: { friction: 0 } }));
      const result = pipeline.stepWorldContinuous(world, 1, 1, {
        ...tuned,
        ...(o.evaluations === undefined ? {} : { remainderCheckEvaluations: o.evaluations })
      });
      return { arm, result };
    }

    it('certifies the bridged floor rebound at ten times the scale and with the floor along x', () => {
      for (const { scale, xFloor, axis } of [{ scale: 10, xFloor: false, axis: 3 }, { scale: 1, xFloor: true, axis: 0 }]) {
        const { arm, result } = floorArm({ scale, xFloor });
        const substep = result.substeps[0]!;
        expect(substep.events.map(ownPairResponded)).toEqual([true]);
        expect(substep.unconsumedEventPairIds).toEqual([]);
        expect(substep.uncertifiedRemainderPairIds).toEqual([]);
        expect(result.status).toBe('complete');
        expect(arm.linearVelocity.data[axis]).toBeGreaterThan(0);
      }
    });

    it('reports an exhausted remainder budget without changing the motion', () => {
      const floorPair = contactPairId4('body', 'floor');
      const generous = floorArm();
      const starved = floorArm({ evaluations: 2 });
      expect(generous.result.status).toBe('complete');
      expect(starved.result.substeps[0]!.uncertifiedRemainderPairIds).toEqual([floorPair]);
      expect(starved.result.status).toBe('partial');
      // The check is read-only: identical poses and velocities either way.
      expect(Array.from(starved.arm.position.data)).toEqual(Array.from(generous.arm.position.data));
      expect(Array.from(starved.arm.linearVelocity.data)).toEqual(Array.from(generous.arm.linearVelocity.data));
      expect(Array.from(starved.arm.angularMomentumWorld.coeffs)).toEqual(Array.from(generous.arm.angularMomentumWorld.coeffs));
      expect(Array.from(starved.arm.rotation.left)).toEqual(Array.from(generous.arm.rotation.left));
      expect(Array.from(starved.arm.rotation.right)).toEqual(Array.from(generous.arm.rotation.right));
    });

    it('certifies the remainder with strict geometry whatever the route contact tolerance', () => {
      // A route contactTolerance of 0.3 reports any depth up to 0.3 m as
      // "touching" at distance 0. The certificate must not inherit that: the
      // arm still sweeps about 0.26 m into the obstacle after its event.
      const obstaclePair = contactPairId4('moving', 'obstacle');
      for (const hyperboxContactOptions of [{}, { contactTolerance: 0.3 }]) {
        const spinning = body([1, 0, 0, 0]);
        spinning.setAngularVelocityWorld(new BivectorN(4, [Math.PI, 0, 0, 0, 0, 0]));
        const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(spinning);
        const pipeline = new ContactPipeline4({ solverOptions: { iterations: 16, baumgarte: 0 }, hyperboxContactOptions })
          .addCollider(new HyperboxCollider4({ id: 'moving', halfExtents: [0.2, 1.5, 0.2, 0.2], participant: spinning, material: { friction: 0 } }))
          .addCollider(new HyperboxCollider4({ id: 'obstacle', halfExtents: [0.1, 0.1, 0.1, 0.1], material: { friction: 0 } }));
        const substep = pipeline.stepWorldContinuous(world, 1, 1, tuned).substeps[0]!;
        // The configured route still decides the event's contact.
        expect(substep.events.map(ownPairResponded)).toEqual([true]);
        expect(substep.uncertifiedRemainderPairIds).toEqual([obstaclePair]);
        expect(substep.status).toBe('partial');
      }
    });

    it('never bridges a positive targetDistance, however small', () => {
      const floorPair = contactPairId4('body', 'floor');
      const run = (targetDistance: number) => {
        const arm = body([0, 0, 0, 1]);
        arm.setAngularVelocityWorld(new BivectorN(4, [0, 0, Math.PI, 0, 0, 0]));
        const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(arm);
        const pipeline = new ContactPipeline4({ solverOptions: { iterations: 16, baumgarte: 0 } })
          .addCollider(new HyperboxCollider4({ id: 'body', halfExtents: [1.5, 0.2, 0.2, 0.2], participant: arm, material: { friction: 0 } }))
          .addCollider(new HyperplaneContactCollider4({ id: 'floor', normal: [0, 0, 0, 1], material: { friction: 0 } }));
        const substep = pipeline.stepWorldContinuous(world, 1, 1, {
          castOptions: { ...tuned.castOptions, targetDistance }
        }).substeps[0]!;
        return { substep, arm };
      };
      // 1e-11 is below the default bridge cap, but a standoff is still a gap.
      const standoff = run(1e-11);
      expect(standoff.substep.events.map(ownPairResponded)).toEqual([false]);
      expect(standoff.substep.unconsumedEventPairIds).toEqual([floorPair]);
      expect(standoff.substep.status).toBe('partial');
      expect(Array.from(standoff.arm.linearVelocity.data)).toEqual([0, 0, 0, 0]);
      // Control: an explicit zero targetDistance bridges as the default does.
      const zero = run(0);
      expect(zero.substep.events.map(ownPairResponded)).toEqual([true]);
      expect(zero.substep.status).toBe('complete');
    });

    it('counts every remainder evaluation, endpoints included, against the budget', () => {
      // A box resting on the floor and turning slowly stays inside its contact
      // band, so CCD skips it; its two endpoint distances alone certify it.
      const floorPair = contactPairId4('body', 'floor');
      const run = (remainderCheckEvaluations: number) => {
        const resting = body([0, 0, 0, 0.2]);
        resting.setAngularVelocityWorld(new BivectorN(4, [0, 0, 1e-3, 0, 0, 0]));
        const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(resting);
        const pipeline = new ContactPipeline4({ solverOptions: { iterations: 16, baumgarte: 0 } })
          .addCollider(new HyperboxCollider4({ id: 'body', halfExtents: [0.2, 0.2, 0.2, 0.2], participant: resting, material: { friction: 0 } }))
          .addCollider(new HyperplaneContactCollider4({ id: 'floor', normal: [0, 0, 0, 1], material: { friction: 0 } }));
        const result = pipeline.stepWorldContinuous(world, 1 / 60, 1, { ...tuned, remainderCheckEvaluations });
        return { result, resting };
      };
      const one = run(1);
      const two = run(2);
      expect(one.result.substeps[0]!.uncertifiedRemainderPairIds).toEqual([floorPair]);
      expect(one.result.status).toBe('partial');
      expect(two.result.substeps[0]!.uncertifiedRemainderPairIds).toEqual([]);
      expect(two.result.status).toBe('complete');
      expect(Array.from(one.resting.position.data)).toEqual(Array.from(two.resting.position.data));
      expect(Array.from(one.resting.rotation.left)).toEqual(Array.from(two.resting.rotation.left));
    });

    it('resolves the same near-touching rotating boxes in an aligned and an oblique frame', () => {
      for (const planes of [[], [{ i: 0, j: 3, angle: 0.53 }, { i: 1, j: 2, angle: -0.41 }]]) {
        const rotation = Rotor4.fromPlanes(planes);
        const basis = rotation.toMatrix();
        const linearVelocity = basis.applyTo(new VecN([0, 0, 0.18, -0.23]));
        const motion = { inertiaDiagonal: [1, 1, 1, 1, 1, 1], rotation, linearVelocity };
        const arm = new RigidBody4({
          ...motion, mass: 1, position: basis.applyTo(VecN.basis(4, 0))
        });
        const hub = new RigidBody4({ ...motion, mass: 2 });
        arm.setAngularVelocityWorld(wedgeVectors(
          basis.applyTo(VecN.basis(4, 0)), basis.applyTo(VecN.basis(4, 1))
        ).scale(Math.PI));
        const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(arm).addBody(hub);
        const pipeline = new ContactPipeline4({ solverOptions: { iterations: 16, baumgarte: 0 } })
          .addCollider(new HyperboxCollider4({
            id: 'left', participant: arm,
            halfExtents: [0.2, 1.5, 0.2, 0.2], material: { friction: 0 }
          }))
          .addCollider(new HyperboxCollider4({
            id: 'hub', participant: hub,
            halfExtents: [0.1, 0.1, 0.1, 0.1], material: { friction: 0 }
          }));
        const step = pipeline.stepWorldContinuous(world, 1, 1, {
          ...tuned, remainderPolicy: 'stop', remainderCheckEvaluations: 1
        }).substeps[0]!;
        const event = step.events[0]!;
        expect(event.time).toBeCloseTo(0.39388932781, 9);
        expect(step.unconsumedEventPairIds).toEqual([]);
        expect(event.solve.response.totalNormalImpulse).toBeCloseTo(1.22462615, 6);
      }
    });

    it('bridges a diagonal corner gap only when a witnessed upper bound fits the cap', () => {
      // White-box: the event-pose decision for two corner-to-corner boxes whose
      // true gap is 2 * delta. SAT reports only delta, and GJK's default
      // tolerance reports zero at the smallest gap; neither may decide.
      type Bridge = (
        impact: { pairId: string; colliderA: HyperboxCollider4; colliderB: HyperboxCollider4; cast: { status: string; reason: string } },
        options: { castOptions: { distanceTolerance: number }; contactBridgeGap: number }
      ) => unknown;
      const decide = (delta: number, cap: number, w = 0): boolean => {
        const a = new HyperboxCollider4({ id: 'a', halfExtents: [1, 1, 1, 1],
          transform: new TransformN(4, Rotor4.identity(), new VecN([0, 0, 0, w])) });
        const b = new HyperboxCollider4({
          id: 'b',
          halfExtents: [1, 1, 1, 1],
          transform: new TransformN(4, Rotor4.identity(), new VecN([2 + delta, 2 + delta, 2 + delta, w + 2 + delta]))
        });
        const pipeline = new ContactPipeline4({ hyperboxContactOptions: { contactTolerance: 0 } });
        const bridge = (pipeline as unknown as { bridgeEvent: Bridge }).bridgeEvent(
          { pairId: 'a|b', colliderA: a, colliderB: b, cast: { status: 'impact', reason: 'contact-band' } },
          { castOptions: { distanceTolerance: 1e-6 }, contactBridgeGap: cap }
        );
        return bridge !== null;
      };
      expect(decide(4e-13, 6e-13)).toBe(false); // true gap 8.0e-13 > cap
      // 8.0e-13 fits 8.5e-13, but not once the declared rounding envelope
      // (64 epsilon times the 12-unit coordinate magnitude, about 1.7e-13) is
      // added: a cap the bound cannot resolve is refused, never guessed.
      expect(decide(4e-13, 8.5e-13)).toBe(false);
      expect(decide(4e-13, 1e-12)).toBe(true);
      expect(decide(4e-9, 1e-8)).toBe(true); // true gap 8e-9
      expect(decide(6e-9, 1e-8)).toBe(false); // true gap 1.2e-8
      expect(decide(6e-9, 1e-8, 8)).toBe(false);
      expect(decide(4e-9, 1e-8, 1e6)).toBe(false); // World-coordinate allowance alone exceeds the cap.
    });

    it('uses both endpoint poses to certify tangential translation and spin on a fixed normal', () => {
      for (const floor of [false, true]) {
        for (const reverse of [false, true]) {
          const run = (evaluations: number) => {
            const slider = body([0, 0, 0, floor ? 0.2 : 0.4], [2.5, 0, 0, 0]);
            slider.setAngularVelocityWorld(new BivectorN(4, [0.94, 0, 0, 0, 0, 0]));
            const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(slider);
            const pipeline = new ContactPipeline4({ solverOptions: { baumgarte: 0 } })
              .addCollider(new HyperboxCollider4({
                id: reverse ? 'z' : 'a', participant: slider, halfExtents: [0.4, 0.3, 0.25, 0.2],
                localTransform: new TransformN(4, Rotor4.identity(), new VecN([2, 0, 0, 0])),
                material: { friction: 0 }
              }));
            const id = reverse ? 'a' : 'z';
            pipeline.addCollider(floor
              ? new HyperplaneContactCollider4({ id, normal: [0, 0, 0, 1], material: { friction: 0 } })
              : new HyperboxCollider4({ id, halfExtents: [12, 12, 12, 0.2], material: { friction: 0 } }));
            return pipeline.stepWorldContinuous(world, 1, 1, { ...tuned, remainderCheckEvaluations: evaluations });
          };
          const one = run(1);
          const two = run(2);
          expect(one.substeps[0]!.uncertifiedRemainderPairIds).toEqual([contactPairId4('a', 'z')]);
          expect(two.status).toBe('complete');
          expect(two.substeps[0]!.uncertifiedRemainderPairIds).toEqual([]);
        }
      }
    });

    it('rejects an offset orbit whose endpoints fit the slop but whose midpoint crosses a surface', () => {
      const radius = 10;
      const angle = 0.09;
      const extent = 0.01;
      const slop = 0.005;
      const height = radius * Math.cos(angle) + extent;
      const rotor = body([0, 0, 0, height]);
      rotor.setAngularVelocityWorld(new BivectorN(4, [0, 0, 0, 0, 0, 2 * angle]));
      const offset = new VecN([0, 0, -radius * Math.sin(angle), -radius * Math.cos(angle)]);
      const box = new HyperboxCollider4({
        id: 'tip', participant: rotor, halfExtents: [extent, extent, extent, extent],
        localTransform: new TransformN(4, Rotor4.identity(), offset)
      });
      // The centre follows an arc in ZW. The half-width in W is the sum
      // of the magnitudes of the two rotated edge projections.
      const clearance = (t: number) => height - radius * Math.cos((2 * t - 1) * angle)
        - extent * (Math.abs(Math.cos(2 * t * angle)) + Math.abs(Math.sin(2 * t * angle)));
      expect(clearance(0)).toBeCloseTo(0, 12);
      expect(clearance(1)).toBeGreaterThan(-slop);
      expect(clearance(0.5)).toBeLessThan(-0.04);
      const plans = new Map([[rotor, planRigidBodyPose4(rotor, 1)]]);
      const pipeline = new ContactPipeline4({ solverOptions: { penetrationSlop: slop } });
      for (const surface of [
        new HyperplaneContactCollider4({ id: 'surface', normal: [0, 0, 0, 1] }),
        new HyperboxCollider4({ id: 'surface', halfExtents: [2, 2, 2, 2],
          transform: new TransformN(4, Rotor4.identity(), new VecN([0, 0, 0, -2])) })
      ]) {
        const pair = { pairId: contactPairId4(box.id, surface.id), colliderA: box, colliderB: surface };
        for (const budget of [2, 96]) {
          expect(pipeline['remainderPrefixes'](pair, plans, 1, budget, 'report').next().value).toBeLessThan(1);
        }
        const prefix = pipeline['remainderPrefixes'](pair, plans, 1, 256, 'stop').next().value;
        expect(prefix).toBeGreaterThan(0);
        expect(prefix).toBeLessThan(0.5);
        expect(clearance(prefix)).toBeGreaterThanOrEqual(-slop);
        expect(clearance(prefix + 1e-7)).toBeLessThan(-slop);
      }
    });

    it('validates the bridge cap and remainder budget', () => {
      const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] });
      const pipeline = new ContactPipeline4();
      for (const contactBridgeGap of [-1e-9, Number.NaN, Number.POSITIVE_INFINITY]) {
        expect(() => pipeline.stepWorldContinuous(world, 0.1, 1, { contactBridgeGap })).toThrow(/contactBridgeGap/);
      }
      for (const remainderCheckEvaluations of [0, 1.5, -3, Number.NaN]) {
        expect(() => pipeline.stepWorldContinuous(world, 0.1, 1, { remainderCheckEvaluations })).toThrow(/remainderCheckEvaluations/);
      }
      expect(pipeline.stepWorldContinuous(world, 0.1, 1, { contactBridgeGap: 0, remainderCheckEvaluations: 1 }).status).toBe('complete');
    });
  });

  it('keeps no-impact rotational advancement identical to the ordinary midpoint step', () => {
    const makeBody = () => {
      const value = new RigidBody4({
        mass: 1.7,
        inertiaDiagonal: [0.8, 1.2, 1.9, 2.4, 3.3, 4.5],
        position: [0.4, 2.7, -0.5, 0.9],
        rotation: Rotor4.fromBivector(
          new BivectorN(4, [0.2, -0.3, 0.1, 0.4, -0.15, 0.25])
        ),
        linearVelocity: [1.1, -0.7, 0.3, 0.5],
        angularMomentumWorld: [0.8, -0.2, 0.6, -0.4, 0.9, 0.3]
      });
      value.applyForce([0.3, -0.2, 0.5, -0.1]);
      value.applyTorque([0.2, 0.1, -0.3, 0.4, -0.2, 0.15]);
      return value;
    };
    const ordinary = makeBody();
    const continuous = makeBody();
    const gravity = [0, -9.81, 0, 0];
    new PhysicsWorld4({ gravity }).addBody(ordinary).step(0.07);
    const continuousWorld = new PhysicsWorld4({ gravity }).addBody(continuous);
    const result = new ContactPipeline4()
      .addCollider(new HyperboxCollider4({
        id: 'only-body',
        halfExtents: [0.3, 0.5, 0.7, 0.9],
        participant: continuous
      }))
      .stepWorldContinuous(continuousWorld, 0.07);

    expect(result.status).toBe('complete');
    expect(result.substeps[0]!.events).toEqual([]);
    expect(result.substeps[0]!.unconsumedEventPairIds).toEqual([]);
    expect(result.substeps[0]!.uncertifiedRemainderPairIds).toEqual([]);
    expectArrayClose(continuous.position.data, ordinary.position.data, 14);
    expectArrayClose(
      continuous.linearVelocity.data,
      ordinary.linearVelocity.data,
      14
    );
    expectArrayClose(
      continuous.angularMomentumWorld.coeffs,
      ordinary.angularMomentumWorld.coeffs,
      14
    );
    expectRotationClose(continuous.rotation, ordinary.rotation, 14);
  });

  it('dispatches stable general-polytope manifolds into shared response', () => {
    const source = ConvexHullSupportShapeN.fromCellComplex(
      createHypercube({ dim: 4, size: 2 })
    );
    const value = body([0, 0, 0, 0], [2, 0, 0, 0]);
    const moving = new PolytopeCollider4({
      id: 'body',
      source,
      participant: value,
      material: { friction: 0 }
    });
    const fixed = new PolytopeCollider4({
      id: 'wall',
      source,
      transform: new TransformN(4, undefined, new VecN([1.5, 0, 0, 0])),
      material: { friction: 0 }
    });
    const pipeline = new ContactPipeline4({
      solverOptions: { iterations: 12, baumgarte: 0 }
    }).addCollider(moving).addCollider(fixed);
    expect(moving.topology).toBe(fixed.topology);

    const first = pipeline.solve(1 / 60);
    expect(first).toMatchObject({
      compactColliderCount: 2,
      contactPairs: 1,
      respondingPairs: 1,
      constraintCount: 8
    });
    expect(first.pairs[0]!.narrowphase.kind).toBe('deep-manifold');
    const firstNarrowphase = first.pairs[0]!.narrowphase;
    if (firstNarrowphase.kind !== 'deep-manifold') {
      throw new Error('expected deep manifold');
    }
    expect(firstNarrowphase.algorithm).toBe('polytope4');
    if (firstNarrowphase.algorithm !== 'polytope4') {
      throw new Error('expected generic polytope algorithm');
    }
    expect(firstNarrowphase.query.patch?.diagnostics.hullA).toMatchObject({
      topologySource: 'compiled',
      facetCandidates: 1820,
      queryFacetCandidates: 0
    });
    expect(first.pairs[0]!.constraintIds).toHaveLength(8);
    expect(first.response.totalNormalImpulse).toBeGreaterThan(0);
    const ids = first.pairs[0]!.constraintIds;

    fixed.setTransform(
      new TransformN(4, undefined, new VecN([1.4, 0, 0, 0]))
    );
    const second = pipeline.solve(1 / 60);
    expect(second.pairs[0]!.constraintIds).toEqual(ids);
    expect(second.pairs[0]!.narrowphase.cacheStatus).toBe('hit');
    expect(second.response.points.some(({ warmStartedImpulse }) =>
      warmStartedImpulse > 0
    )).toBe(true);

    expect(() => new PolytopeCollider4({
      id: 'smooth',
      source: new GlomeSupportShapeN([0, 0, 0, 0], 1)
    })).toThrow(/vertex-enumerable/);
    expect(() => new PolytopeCollider4({
      id: 'owned-pose',
      source,
      participant: value,
      transform: TransformN.identity(4)
    })).toThrow(/owns its world transform/);
  });

  it('solves a complete general-polytope support face against an infinite plane', () => {
    const source = ConvexHullSupportShapeN.fromCellComplex(
      createHypercube({ dim: 4, size: 2 })
    );
    const value = body([0, 0.75, 0, 0], [0, -2, 0, 0]);
    const polytope = new PolytopeCollider4({
      id: 'body',
      source,
      participant: value,
      material: { friction: 0 }
    });
    const floor = new HyperplaneContactCollider4({
      id: 'floor',
      normal: [0, 1, 0, 0],
      material: { friction: 0 }
    });
    const pipeline = new ContactPipeline4({
      solverOptions: { iterations: 12, baumgarte: 0 }
    }).addCollider(polytope).addCollider(floor);

    const first = pipeline.solve(1 / 60);
    expect(first).toMatchObject({
      compactColliderCount: 1,
      hyperplaneColliderCount: 1,
      contactPairs: 1,
      respondingPairs: 1,
      constraintCount: 8
    });
    const narrowphase = first.pairs[0]!.narrowphase;
    expect(narrowphase.kind).toBe('deep-manifold');
    if (
      narrowphase.kind !== 'deep-manifold' ||
      narrowphase.algorithm !== 'polytope-hyperplane4'
    ) throw new Error('expected polytope-hyperplane4');
    expect(narrowphase.query.patch?.diagnostics).toMatchObject({
      topologySource: 'compiled',
      queryFacetCandidates: 0,
      supportVertices: 8,
      solverPoints: 8
    });
    expect(Math.abs(value.linearVelocity.data[1]!)).toBeLessThan(1e-7);
    const ids = first.pairs[0]!.constraintIds;

    value.linearVelocity.data[1] = -1;
    floor.setPlane([0, 1, 0, 0], 0.05);
    const second = pipeline.solve(1 / 60);
    expect(second.pairs[0]!.constraintIds).toEqual(ids);
    expect(second.response.points.some(({ warmStartedImpulse }) =>
      warmStartedImpulse > 0
    )).toBe(true);
  });

  it('synchronizes a body-local glome center', () => {
    const value = body([1, 2, 3, 4]);
    value.rotation = Rotor4.fromPlane(0, 1, Math.PI / 2);
    const collider = new GlomeCollider4({
      id: 'offset',
      radius: 0.5,
      participant: value,
      localCenter: [2, 0, 0, 0]
    });
    const expected = value.rotation.applyToPoint(new VecN([2, 0, 0, 0]))
      .add(value.position);
    expectArrayClose(collider.shape.center.data, expected.data);
    expect(() => collider.setCenter([0, 0, 0, 0])).toThrow(/authoritative/);

    collider.setParticipant(null);
    expectArrayClose(collider.shape.center.data, expected.data);
    collider.setCenter([-1, -2, -3, -4]);
    expectArrayClose(collider.shape.center.data, [-1, -2, -3, -4]);
    expect(() => new GlomeCollider4({
      id: 'invalid-local',
      radius: 1,
      localCenter: [1, 0, 0, 0]
    })).toThrow(/requires a dynamic body/);
    expect(() => new HyperplaneContactCollider4({
      id: 'dynamic-plane',
      normal: [0, 1, 0, 0],
      participant: value as never
    })).toThrow(/infinite plane/);
  });

  it('dispatches and solves an exact glome/hyperplane point contact', () => {
    const value = body([0, 0.75, 0, 0], [3, -2, 4, 1]);
    const glome = dynamicGlome('body', value, { friction: 0.5 });
    const floor = new HyperplaneContactCollider4({
      id: 'floor',
      normal: [0, 1, 0, 0],
      material: { friction: 0.5 }
    });
    const result = new ContactPipeline4({
      solverOptions: { iterations: 12, baumgarte: 0 }
    }).addCollider(floor).addCollider(glome).solve(1 / 60);

    expect(result).toMatchObject({
      colliderCount: 2,
      compactColliderCount: 1,
      hyperplaneColliderCount: 1,
      possiblePairs: 1,
      candidatePairs: 1,
      compactCandidatePairs: 0,
      hyperplaneCandidatePairs: 1,
      broadphaseRejectedPairs: 0,
      filteredPairs: 0,
      narrowphasePairs: 1,
      distancePairs: 0,
      unsupportedPairs: 0,
      contactPairs: 1,
      respondingPairs: 1,
      constraintCount: 1
    });
    expect(result.pairs[0]!.id).toBe(contactPairId4('body', 'floor'));
    expect(result.pairs[0]!.narrowphase.kind).toBe('deep-manifold');
    if (result.pairs[0]!.narrowphase.kind !== 'deep-manifold') {
      throw new Error('expected deep manifold');
    }
    expect(result.pairs[0]!.narrowphase.algorithm).toBe('glome-hyperplane');
    expect(result.response.points[0]!.finalNormalSpeed).toBeGreaterThanOrEqual(-1e-12);
    expect(result.response.points[0]!.frictionState).toBe('sliding');
  });

  it('preserves response direction when the hyperplane is ordered as shape A', () => {
    const value = body([0, 0.75, 0, 0], [0, -2, 0, 0]);
    const result = new ContactPipeline4({
      solverOptions: { iterations: 8, baumgarte: 0 }
    })
      .addCollider(dynamicGlome('z-body', value))
      .addCollider(new HyperplaneContactCollider4({
        id: 'a-floor',
        normal: [0, 1, 0, 0]
      }))
      .solve(1 / 60);

    expect(result.pairs[0]!.colliderA.id).toBe('a-floor');
    expect(result.pairs[0]!.patch?.normal.data[1]).toBeCloseTo(-1, 14);
    expect(value.linearVelocity.data[1]).toBeCloseTo(0, 12);
    expect(result.response.points[0]!.finalNormalSpeed).toBeGreaterThanOrEqual(-1e-12);
  });

  it('holds a glome at rest on an infinite floor through the world seam', () => {
    const value = body([0, 1, 0, 0]);
    const world = new PhysicsWorld4().addBody(value);
    const pipeline = new ContactPipeline4({
      solverOptions: { iterations: 8, baumgarte: 0.2 }
    })
      .addCollider(dynamicGlome('body', value))
      .addCollider(new HyperplaneContactCollider4({
        id: 'floor',
        normal: [0, 1, 0, 0]
      }));

    let final = pipeline.stepWorld(world, 1 / 120).final;
    for (let step = 1; step < 600; step++) {
      final = pipeline.stepWorld(world, 1 / 120).final;
    }
    expect(value.position.data[1]).toBeCloseTo(1, 11);
    expect(value.linearVelocity.data[1]).toBeCloseTo(0, 11);
    expect(final.contactPairs).toBe(1);
    expect(final.constraintCount).toBe(1);
    expect(final.response.points[0]!.warmStartedImpulse).toBeGreaterThan(0);
  });

  it('damps three rolling modes without touching the three hidden spin modes', () => {
    const value = body([0, 1, 0, 0], [2, -4, 3, 5]);
    value.setAngularVelocityWorld(new BivectorN(4, [1, 2, 3, 4, 5, 6]));
    const before = value.angularMomentumWorld.coeffs.slice();
    const result = new ContactPipeline4({
      solverOptions: { iterations: 12, baumgarte: 0 }
    })
      .addCollider(dynamicGlome('body', value, { friction: 10 }))
      .addCollider(new HyperplaneContactCollider4({
        id: 'floor',
        normal: [0, 1, 0, 0],
        material: { friction: 10 }
      }))
      .solve(1 / 60);

    const after = value.angularMomentumWorld.coeffs;
    // xz, xw, and zw lie wholly in the floor tangent 3-flat.
    for (const component of [1, 2, 5]) {
      expect(after[component]).toBeCloseTo(before[component]!, 13);
    }
    expect([0, 3, 4].some((component) =>
      Math.abs(after[component]! - before[component]!) > 1e-6
    )).toBe(true);
    expect(result.response.maxTangentialSpeed).toBeLessThan(1e-10);
  });

  it('resolves a central elastic glome pair independently of insertion order', () => {
    const run = (reverse: boolean) => {
      const leftBody = body([-0.9, 0, 0, 0], [1, 0, 0, 0]);
      const rightBody = body([0.9, 0, 0, 0], [-1, 0, 0, 0]);
      const left = dynamicGlome('left', leftBody, { restitution: 1 });
      const right = dynamicGlome('right', rightBody, { restitution: 1 });
      const pipeline = new ContactPipeline4({
        solverOptions: {
          iterations: 12,
          restitutionThreshold: 0,
          baumgarte: 0
        }
      });
      for (const collider of reverse ? [right, left] : [left, right]) {
        pipeline.addCollider(collider);
      }
      const result = pipeline.solve(1 / 60);
      return {
        ids: result.pairs.map(({ id }) => id),
        algorithms: result.pairs.map(({ narrowphase }) =>
          narrowphase.kind === 'deep-manifold' ? narrowphase.algorithm : narrowphase.kind
        ),
        leftVelocity: Array.from(leftBody.linearVelocity.data),
        rightVelocity: Array.from(rightBody.linearVelocity.data),
        constraints: result.constraintCount
      };
    };

    const result = run(false);
    expect(result).toEqual(run(true));
    expect(result.algorithms).toEqual(['glome-glome']);
    expect(result.leftVelocity[0]).toBeCloseTo(-1, 12);
    expect(result.rightVelocity[0]).toBeCloseTo(1, 12);
    expect(result.constraints).toBe(1);
  });

  it('retains the existing exact hyperbox algorithm inside mixed orchestration', () => {
    const leftBody = body([-0.75, 0, 0, 0], [1, 0, 0, 0]);
    const rightBody = body([0.75, 0, 0, 0], [-1, 0, 0, 0]);
    const result = new ContactPipeline4({
      solverOptions: { iterations: 12, baumgarte: 0 }
    })
      .addCollider(new HyperboxCollider4({
        id: 'left-box',
        halfExtents: [1, 1, 1, 1],
        participant: leftBody
      }))
      .addCollider(new HyperboxCollider4({
        id: 'right-box',
        halfExtents: [1, 1, 1, 1],
        participant: rightBody
      }))
      .solve(1 / 60);

    expect(result.pairs[0]!.narrowphase.kind).toBe('deep-manifold');
    if (result.pairs[0]!.narrowphase.kind !== 'deep-manifold') {
      throw new Error('expected deep manifold');
    }
    expect(result.pairs[0]!.narrowphase.algorithm).toBe('hyperbox4');
    expect(result.contactPairs).toBe(1);
    expect(result.constraintCount).toBe(8);
  });

  it('resolves a dynamic glome against a fixed hyperbox through exact mixed contact', () => {
    const value = body([1.5, 0, 0, 0], [-2, 0, 0, 0]);
    const result = new ContactPipeline4({
      solverOptions: { iterations: 12, baumgarte: 0 }
    })
      .addCollider(dynamicGlome('body-glome', value))
      .addCollider(new HyperboxCollider4({
        id: 'fixed-box',
        halfExtents: [1, 1, 1, 1]
      }))
      .solve(1 / 60);

    expect(result.pairs[0]!.narrowphase.kind).toBe('deep-manifold');
    if (result.pairs[0]!.narrowphase.kind !== 'deep-manifold') {
      throw new Error('expected deep manifold');
    }
    expect(result.pairs[0]!.narrowphase.algorithm).toBe('glome-hyperbox4');
    expect(result.constraintCount).toBe(1);
    expect(result.unsupportedPairs).toBe(0);
    expect(value.linearVelocity.data[0]).toBeCloseTo(0, 12);
    expect(result.response.points[0]!.finalNormalSpeed).toBeGreaterThanOrEqual(-1e-12);
  });

  it('holds a hyperbox on a plane with its complete 3D support feature', () => {
    const value = body([0, 1, 0, 0]);
    const world = new PhysicsWorld4().addBody(value);
    const pipeline = new ContactPipeline4({
      solverOptions: { iterations: 12, baumgarte: 0.2 }
    })
      .addCollider(new HyperboxCollider4({
        id: 'body-box',
        halfExtents: [1, 1, 1, 1],
        participant: value
      }))
      .addCollider(new HyperplaneContactCollider4({
        id: 'floor',
        normal: [0, 1, 0, 0]
      }));

    let final = pipeline.stepWorld(world, 1 / 120).final;
    for (let step = 1; step < 360; step++) {
      final = pipeline.stepWorld(world, 1 / 120).final;
    }
    expect(value.position.data[1]).toBeCloseTo(1, 10);
    expect(value.linearVelocity.data[1]).toBeCloseTo(0, 10);
    expect(final.pairs[0]!.narrowphase.kind).toBe('deep-manifold');
    if (final.pairs[0]!.narrowphase.kind !== 'deep-manifold') {
      throw new Error('expected deep manifold');
    }
    expect(final.pairs[0]!.narrowphase.algorithm).toBe('hyperbox-hyperplane4');
    expect(final.constraintCount).toBe(8);
    expect(final.response.points.every(({ warmStartedImpulse }) =>
      warmStartedImpulse > 0
    )).toBe(true);
  });

  it('preserves box-plane response when the plane is ordered as shape A', () => {
    const value = body([0, 0.75, 0, 0], [0, -2, 0, 0]);
    const result = new ContactPipeline4({
      solverOptions: { iterations: 32, baumgarte: 0 }
    })
      .addCollider(new HyperboxCollider4({
        id: 'z-box',
        halfExtents: [1, 1, 1, 1],
        participant: value
      }))
      .addCollider(new HyperplaneContactCollider4({
        id: 'a-floor',
        normal: [0, 1, 0, 0]
      }))
      .solve(1 / 60);

    expect(result.pairs[0]!.colliderA.id).toBe('a-floor');
    expect(result.pairs[0]!.patch?.normal.data[1]).toBeCloseTo(-1, 14);
    expect(value.linearVelocity.data[1]).toBeCloseTo(0, 12);
    expect(result.constraintCount).toBe(8);
  });

  it('keeps coincident glome centers observable without inventing response', () => {
    const result = new ContactPipeline4()
      .addCollider(new GlomeCollider4({
        id: 'first',
        radius: 1,
        center: [0, 0, 0, 0]
      }))
      .addCollider(new GlomeCollider4({
        id: 'second',
        radius: 2,
        center: [0, 0, 0, 0]
      }))
      .solve(1 / 60);

    const narrowphase = result.pairs[0]!.narrowphase;
    expect(narrowphase.kind).toBe('deep-manifold');
    if (
      narrowphase.kind !== 'deep-manifold' ||
      narrowphase.algorithm !== 'glome-glome'
    ) throw new Error('expected glome pair');
    expect(narrowphase.query.status).toBe('coincident-centers');
    expect(narrowphase.query.patch).toBeNull();
    expect(result.contactPairs).toBe(0);
    expect(result.constraintCount).toBe(0);
  });

  it('keeps finite broadphase and infinite-plane candidacy explicit', () => {
    const box = new HyperboxCollider4({
      id: 'box',
      halfExtents: [1, 1, 1, 1]
    });
    const glome = new GlomeCollider4({
      id: 'glome',
      radius: 0.75,
      center: [1.5, 4, 0, 0]
    });
    const plane = new HyperplaneContactCollider4({
      id: 'plane',
      normal: [0, 1, 0, 0],
      offset: -10
    });
    const pipeline = new ContactPipeline4()
      .addCollider(plane)
      .addCollider(glome)
      .addCollider(box);
    const first = pipeline.solve(1 / 60);

    expect(first.possiblePairs).toBe(3);
    expect(first.compactCandidatePairs).toBe(0);
    expect(first.hyperplaneCandidatePairs).toBe(2);
    expect(first.candidatePairs).toBe(2);
    expect(first.distancePairs).toBe(0);
    expect(first.unsupportedPairs).toBe(0);
    expect(first.pairs.map(({ narrowphase }) =>
      narrowphase.kind === 'deep-manifold' ? narrowphase.algorithm : narrowphase.kind
    )).toEqual(['hyperbox-hyperplane4', 'glome-hyperplane']);

    glome.setCenter([1.5, 0, 0, 0]);
    const overlapping = pipeline.solve(1 / 60);
    expect(overlapping.compactCandidatePairs).toBe(1);
    expect(overlapping.distancePairs).toBe(0);
    expect(overlapping.unsupportedPairs).toBe(0);
    expect(overlapping.pairs.map(({ narrowphase }) =>
      narrowphase.kind === 'deep-manifold' ? narrowphase.algorithm : narrowphase.kind
    )).toEqual([
      'glome-hyperbox4',
      'hyperbox-hyperplane4',
      'glome-hyperplane'
    ]);
    expect(overlapping.pairs.every(({ narrowphase }) =>
      narrowphase.cacheStatus === 'unused'
    )).toBe(true);

    glome.enabled = false;
    const retired = pipeline.solve(1 / 60);
    expect(retired.retiredNarrowphasePairIds).toEqual([]);
  });

  it('filters mixed pairs before dispatch and validates policy', () => {
    const glome = new GlomeCollider4({ id: 'glome', radius: 1 });
    const plane = new HyperplaneContactCollider4({
      id: 'plane',
      normal: [0, 1, 0, 0]
    });
    glome.collisionGroup = 1;
    glome.collisionMask = 1;
    plane.collisionGroup = 2;
    plane.collisionMask = 2;
    const pipeline = new ContactPipeline4().addCollider(glome).addCollider(plane);
    expect(pipeline.solve(1 / 60)).toMatchObject({
      candidatePairs: 1,
      filteredPairs: 1,
      narrowphasePairs: 0
    });
    glome.collisionMask = 2;
    plane.collisionMask = 1;
    glome.friction = Number.NaN;
    expect(() => pipeline.solve(1 / 60)).toThrow(/friction/);
  });
});
