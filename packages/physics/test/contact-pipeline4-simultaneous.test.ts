import { BivectorN, Rotor4, VecN, wedgeVectors } from '@holotope/core';
import { describe, expect, it } from 'vitest';
import {
  AllPairsCandidateProviderN,
  ContactPipeline4,
  GlomeCollider4,
  HyperboxCollider4,
  HyperplaneContactCollider4,
  PhysicsWorld4,
  RigidBody4,
  contactPairId4,
  type CompactContactCollider4,
  type ContactPipelineContinuousOptions4
} from '../src/index.js';

const material = { friction: 0, restitution: 0 };
const leftId = contactPairId4('hub', 'left');
const rightId = contactPairId4('hub', 'right');

function spinningArms(oblique: boolean, options: ContactPipelineContinuousOptions4 = {}, rightOffset = 0) {
  const rotation = Rotor4.fromPlanes(oblique ? [{ i: 0, j: 3, angle: 0.53 }, { i: 1, j: 2, angle: -0.41 }] : []);
  const basis = rotation.toMatrix();
  const motion = {
    rotation, inertiaDiagonal: [1, 1, 1, 1, 1, 1],
    linearVelocity: basis.applyTo(new VecN([0, 0, 0.18, -0.23]))
  };
  const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] });
  const pipeline = new ContactPipeline4({ solverOptions: { iterations: 16, baumgarte: 0 } });
  const spin = wedgeVectors(basis.applyTo(VecN.basis(4, 0)), basis.applyTo(VecN.basis(4, 1))).scale(Math.PI);
  const hub = new RigidBody4({ ...motion, mass: 2 });
  world.addBody(hub);
  pipeline.addCollider(new HyperboxCollider4({
    id: 'hub', participant: hub, halfExtents: [0.1, 0.1, 0.1, 0.1],
    collisionGroup: 2, collisionMask: 1, material
  }));
  for (const [id, x] of [['right', -1 - rightOffset], ['left', 1]] as const) {
    const arm = new RigidBody4({ ...motion, mass: 1, position: basis.applyTo(new VecN([x, 0, 0, 0])) });
    arm.setAngularVelocityWorld(spin);
    world.addBody(arm);
    pipeline.addCollider(new HyperboxCollider4({
      id, participant: arm, halfExtents: [0.2, 1.5, 0.2, 0.2],
      collisionGroup: 1, collisionMask: 2, material
    }));
  }
  return pipeline.stepWorldContinuous(world, 1, 1, {
    castOptions: { maxIterations: 96, distanceTolerance: 1e-10 },
    remainderPolicy: 'stop', remainderCheckEvaluations: 1, ...options
  }).substeps[0]!;
}

// An R4 ball reaching perpendicular X and W walls has independent normal
// impulses. The extra glome is offered by broadphase but never reaches either wall.
function corner(wLag: number) {
  const ball = new RigidBody4({
    mass: 1, inertiaDiagonal: [1, 2, 3, 4, 5, 6],
    position: [2, 0, 0, 2 + wLag], linearVelocity: [-8, 0, 0, -8]
  });
  const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(ball);
  const elastic = { friction: 0, restitution: 1 };
  const pipeline = new ContactPipeline4({ candidateProvider: new AllPairsCandidateProviderN<CompactContactCollider4>() })
    .addCollider(new GlomeCollider4({ id: 'ball', radius: 1, participant: ball, material: elastic }))
    .addCollider(new HyperplaneContactCollider4({ id: 'w', normal: [0, 0, 0, 1], material: elastic }))
    .addCollider(new HyperplaneContactCollider4({ id: 'x', normal: [1, 0, 0, 0], material: elastic }))
    .addCollider(new GlomeCollider4({ id: 'distant', center: [10,2,5,10], radius: 0.1 }));
  const step = pipeline.stepWorldContinuous(world, 0.25, 1, {
    timeTolerance: 0.001, castOptions: { distanceTolerance: 0 }
  }).substeps[0]!;
  return { ball, step };
}

describe('same-time continuous impacts', () => {
  it.each([false, true])('resolves both rotating arms together (oblique = %s)', oblique => {
    const step = spinningArms(oblique);
    expect(step.events.map(event => event.pairId)).toEqual([leftId, rightId]);
    const [left, right] = step.events;
    expect(left!.time).toBeCloseTo(0.39388932781, 9);
    expect(right!.remainingFraction).toBe(left!.remainingFraction);
    expect(right!.solve).toBe(left!.solve);
    for (const pairId of [leftId, rightId]) {
      const pair = left!.solve.pairs.find(pair => pair.id === pairId)!;
      const impulse = left!.solve.response.points.filter(point => pair.constraintIds.includes(point.id))
        .reduce((sum, point) => sum + point.accumulatedImpulse, 0);
      expect(impulse).toBeGreaterThan(1.5);
    }
    expect(step.unconsumedEventPairIds).toEqual([]);
    expect(step.status).toBe('partial'); // The remaining rotating motion still requires a certificate.
  });

  it('keeps the later arm out of the first impact and reports both misses when bridging is disabled', () => {
    const delayed = spinningArms(false, {}, 0.03);
    expect(delayed.events.map(event => event.pairId)).toEqual([leftId]);
    expect(delayed.events[0]!.solve.pairs.some(pair => pair.id === rightId && pair.responded)).toBe(false);
    const refused = spinningArms(false, { contactBridgeGap: 0 });
    expect(refused.unconsumedEventPairIds).toEqual([leftId, rightId]);
    expect(refused.events[0]!.solve.response.totalNormalImpulse).toBe(0);
  });

  it.each([false, true])('carries both pressing arms through a full second (oblique = %s)', oblique => {
    const step = spinningArms(oblique, { poseIntervalsPerSubstep: 128, remainderCheckEvaluations: 128 });
    expect(step.status).toBe('complete');
    expect(step.advancedDt).toBe(1);
    expect(step.remainingDt).toBe(0);
    for (const id of [leftId, rightId]) {
      const hit = step.events.find(event => event.pairId === id)!;
      expect(hit.time).toBeCloseTo(0.39388932781, 8);
      const pair = hit.solve.pairs.find(pair => pair.id === id)!;
      const impulse = hit.solve.response.points.filter(point => pair.constraintIds.includes(point.id))
        .reduce((sum, point) => sum + point.accumulatedImpulse, 0);
      expect(impulse).toBeGreaterThan(1);
    }
  });

  it('reserves one budget entry per pair before solving a tied set', () => {
    const stopped = spinningArms(false, { maxEventsPerSubstep: 1 });
    expect(stopped.status).toBe('event-limit');
    expect(stopped.events).toHaveLength(0);
    expect(stopped.advancedDt).toBe(0);
    const notifications: string[][] = [];
    const resumed = spinningArms(false, { maxEventsPerSubstep: 1, onBudgetStop(stop) {
      if (stop.reason !== 'event-limit') return;
      notifications.push([...stop.pairIds]);
      expect(stop.remainingPoseDt).toBe(1);
      return 2;
    } });
    expect(notifications).toEqual([[leftId, rightId]]);
    expect(resumed.events.map(event => event.pairId)).toEqual([leftId, rightId]);
    expect(resumed.events[0]!.solve.response.totalNormalImpulse)
      .toBe(spinningArms(false).events[0]!.solve.response.totalNormalImpulse);
  });

  it('distinguishes a simultaneous analytic corner rebound from closely spaced impacts', () => {
    const { step, ball } = corner(0);
    const { step: staggered, ball: secondBall } = corner(1e-5);
    const x = contactPairId4('ball','x'), w = contactPairId4('ball','w');
    expect(step.events.map(event => event.pairId)).toEqual([w, x]);
    expect(step.events[0]!.solve).toBe(step.events[1]!.solve);
    expect(step.events[0]!.time).toBe(0.125);
    expect(staggered.events.map(event => event.pairId)).toEqual([x, w]);
    expect(staggered.events[1]!.solve).not.toBe(staggered.events[0]!.solve);
    expect(staggered.events[1]!.time - staggered.events[0]!.time).toBeCloseTo(1e-5 / 8, 12);
    for (const bounced of [ball,secondBall]) {
      expect([...bounced.linearVelocity.data]).toEqual([8, 0, 0, 8]);
      expect(bounced.angularMomentumWorld.coeffs).toEqual(new BivectorN(4).coeffs);
    }
  });
});
