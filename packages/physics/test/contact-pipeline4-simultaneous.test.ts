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

function spinningArms(
  oblique: boolean | Rotor4, options: ContactPipelineContinuousOptions4 = {}, rightOffset = 0,
  { separateHubs = false, scale = 1 } = {}
) {
  const rotation = oblique instanceof Rotor4 ? oblique :
    Rotor4.fromPlanes(oblique ? [{ i: 0, j: 3, angle: 0.53 }, { i: 1, j: 2, angle: -0.41 }] : []);
  const basis = rotation.toMatrix();
  const motion = {
    rotation, inertiaDiagonal: Array(6).fill(scale ** 2),
    linearVelocity: basis.applyTo(new VecN([0, 0, 0.18 * scale, -0.23 * scale]))
  };
  const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] });
  const pipeline = new ContactPipeline4({ solverOptions: { iterations: 16, baumgarte: 0, penetrationSlop: 0.005 * scale } });
  const spin = wedgeVectors(basis.applyTo(VecN.basis(4, 0)), basis.applyTo(VecN.basis(4, 1))).scale(Math.PI);
  const hub = new RigidBody4({ ...motion, mass: 2 });
  world.addBody(hub);
  pipeline.addCollider(new HyperboxCollider4({
    id: 'hub', participant: hub, halfExtents: Array(4).fill(0.1 * scale),
    collisionGroup: 2, collisionMask: 1, material
  }));
  if (separateHubs) {
    const secondHub = new RigidBody4({ ...motion, mass: 2 });
    world.addBody(secondHub);
    pipeline.addCollider(new HyperboxCollider4({
      id: 'second-hub', participant: secondHub, halfExtents: Array(4).fill(0.1 * scale),
      collisionGroup: 8, collisionMask: 4, material
    }));
  }
  for (const [id, x] of [['right', -1 - rightOffset], ['left', 1]] as const) {
    const arm = new RigidBody4({ ...motion, mass: 1, position: basis.applyTo(new VecN([x * scale, 0, 0, 0])) });
    arm.setAngularVelocityWorld(spin);
    world.addBody(arm);
    pipeline.addCollider(new HyperboxCollider4({
      id, participant: arm, halfExtents: [0.2, 1.5, 0.2, 0.2].map(v => v * scale),
      collisionGroup: separateHubs && id === 'right' ? 4 : 1,
      collisionMask: separateHubs && id === 'right' ? 8 : 2, material
    }));
  }
  const step = pipeline.stepWorldContinuous(world, 1, 1, {
    castOptions: { maxIterations: 96, distanceTolerance: 1e-10 * scale },
    remainderPolicy: 'stop', remainderCheckEvaluations: 1, ...options
  }).substeps[0]!;
  const inverse = basis.transpose();
  return { ...step, bodies: world.bodies.map(body => ({
    position: inverse.applyTo(body.position), velocity: inverse.applyTo(body.linearVelocity)
  })) };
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


const pressFrame = Rotor4.fromPlanes([
  { i: 0, j: 2, angle: -0.62 }, { i: 1, j: 3, angle: 0.29 }, { i: 0, j: 3, angle: 0.37 }
]);

function addPress(world: PhysicsWorld4, pipeline: ContactPipeline4, rotation: Rotor4,
  { prefix = '', rate = 1, w = 0, group = 1 } = {}) {
  const axis = (i: number) => rotation.applyToPoint(VecN.basis(4, i));
  const origin = new VecN([0, 0, 0, w]);
  const motion = { rotation, inertiaDiagonal: Array(6).fill(1),
    linearVelocity: rotation.applyToPoint(new VecN([0, 0, 0.18 * rate, -0.23 * rate])) };
  const hub = new RigidBody4({ ...motion, mass: 2, position: origin.clone() });
  world.addBody(hub);
  pipeline.addCollider(new HyperboxCollider4({ id: prefix + 'hub', participant: hub,
    halfExtents: Array(4).fill(0.1), collisionGroup: 2 * group, collisionMask: group, material }));
  const bodies = [hub];
  for (const [id, i, offset] of [['x+', 0, 1], ['x-', 0, -1], ['z+', 2, 1], ['z-', 2, -1.000001]] as const) {
    const arm = new RigidBody4({ ...motion, mass: 1, position: axis(i).multiplyScalar(offset).add(origin) });
    arm.setAngularVelocityWorld(wedgeVectors(axis(i), axis(i + 1)).scale(Math.PI * rate));
    world.addBody(arm);
    const extents = Array(4).fill(0.2);
    extents[i + 1] = 1.5;
    pipeline.addCollider(new HyperboxCollider4({ id: prefix + id, participant: arm, halfExtents: extents,
      collisionGroup: group, collisionMask: 2 * group, material }));
    bodies.push(arm);
  }
  return bodies;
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

  it.each([128, 256])('responds to a returning arm at %i pose intervals', intervals => {
    const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] });
    const pipeline = new ContactPipeline4({ solverOptions: { iterations: 32, baumgarte: 0, penetrationSlop: 0.005 } });
    addPress(world, pipeline, pressFrame);
    const step = pipeline.stepWorldContinuous(world, 1, 1, {
      poseIntervalsPerSubstep: intervals, remainderPolicy: 'stop', remainderCheckEvaluations: 128,
      maxEventsPerSubstep: 8, contactBridgeGap: 1e-8, castOptions: { maxIterations: 96, distanceTolerance: 1e-10 }
    }).substeps[0]!;
    expect(step.events.map(e => e.pairId)).toEqual(
      ['x+', 'x-', 'z+', 'z-', 'x-'].map(id => contactPairId4('hub', id)));
    const [first, opposite, third, late, returning] = step.events;
    expect(opposite!.solve).toBe(first!.solve);
    expect(third!.solve).toBe(first!.solve);
    expect(late!.time).toBeGreaterThan(first!.time);
    expect(returning!.time).toBeGreaterThan(late!.time);
    expect(step.events.every(e => e.solve.pairs.some(p => p.id === e.pairId && p.responded))).toBe(true);
    expect(step.indeterminatePairIds).toEqual([]);
    expect(step.unconsumedEventPairIds).toEqual([]);
    if (intervals === 256) {
      expect(step.status).toBe('complete');
      expect(step.remainingDt).toBe(0);
      expect(step.uncertifiedRemainderPairIds).toEqual([]);
    } else {
      expect(step.status).toBe('partial');
      expect(step.remainingDt).toBeGreaterThan(0);
      expect(step.uncertifiedRemainderPairIds).toEqual([contactPairId4('hub', 'z+')]);
    }
  });

  it.each([false, true])('preserves a translated contact cluster and its return (oblique = %s)', oblique => {
    const rotation = oblique ? pressFrame : Rotor4.identity();
    const run = (w: number, paired: boolean) => {
      const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] });
      const pipeline = new ContactPipeline4({ solverOptions: { iterations: 32, baumgarte: 0, penetrationSlop: 0.005 } });
      if (paired) addPress(world, pipeline, rotation, { prefix: 'A/' });
      const bodies = addPress(world, pipeline, rotation, { prefix: 'B/', group: 4, rate: 0.5, w });
      const step = pipeline.stepWorldContinuous(world, 1, 1, { poseIntervalsPerSubstep: 256,
        remainderPolicy: 'stop', remainderCheckEvaluations: 128, maxEventsPerSubstep: 16,
        contactBridgeGap: 1e-8, castOptions: { maxIterations: 96, distanceTolerance: 1e-10 } }).substeps[0]!;
      expect(step.status).toBe('complete');
      expect(step.advancedDt).toBe(1);
      expect(step.events).toHaveLength(paired ? 10 : 5);
      const ids = ['x+', 'x-', 'z+', 'z-', 'x-'].map(id => contactPairId4('B/hub', 'B/' + id));
      const hits = step.events.filter(e => ids.includes(e.pairId));
      expect(hits.map(e => e.pairId)).toEqual(ids);
      expect(hits[0]!.solve).toBe(hits[1]!.solve);
      expect(hits[0]!.solve).toBe(hits[2]!.solve);
      expect(hits[3]!.time).toBeGreaterThan(hits[2]!.time);
      expect(hits[4]!.time).toBeGreaterThan(hits[3]!.time);
      for (const e of step.events) {
        const pair = e.solve.pairs.find(p => p.id === e.pairId)!;
        expect(e.solve.response.points.some(p => pair.constraintIds.includes(p.id) && p.accumulatedImpulse > 0)).toBe(true);
      }
      return { bodies, hits };
    };
    const reference = run(0, false);
    for (const paired of [false, true]) {
      const shifted = run(8, paired);
      // The final arm returns slowly: the distance band allows a wider time
      // spread there. Still require the same pair, order and positive impulse.
      for (const [i, e] of shifted.hits.entries()) {
        expect(Math.abs(e.time - reference.hits[i]!.time)).toBeLessThan(i === 4 ? 1e-7 : 1e-9);
      }
      for (const [i, body] of shifted.bodies.entries()) {
        const relative = body.position.clone().sub(new VecN([0, 0, 0, 8]));
        expect(relative.distanceTo(reference.bodies[i]!.position)).toBeLessThan(1e-7);
        expect(body.linearVelocity.distanceTo(reference.bodies[i]!.linearVelocity)).toBeLessThan(1e-7);
      }
    }
  }, 30_000);

  it.each([false, true])('carries both pressing arms through a full second (oblique = %s)', oblique => {
    const step = spinningArms(oblique, { poseIntervalsPerSubstep: 128, remainderCheckEvaluations: 128 });
    expect(step.status).toBe('complete');
    expect(step.advancedDt).toBe(1);
    expect(step.remainingDt).toBe(0);
    const [left, right] = step.events;
    expect(left!.solve).toBe(right!.solve);
    expect(left!.time).toBe(right!.time);
    expect(left!.remainingFraction).toBe(Math.min(left!.cast.time!, right!.cast.time!));
    expect(right!.remainingFraction).toBe(left!.remainingFraction);
    if (oblique) expect(left!.cast.time).not.toBe(right!.cast.time);
    for (const id of [leftId, rightId]) {
      const hit = step.events.find(event => event.pairId === id)!;
      expect(hit.time).toBeCloseTo(0.39388932781, 8);
      const pair = hit.solve.pairs.find(pair => pair.id === id)!;
      const impulse = hit.solve.response.points.filter(point => pair.constraintIds.includes(point.id))
        .reduce((sum, point) => sum + point.accumulatedImpulse, 0);
      expect(impulse).toBeGreaterThan(1);
    }
  });

  it('charges both rounded arm contacts before solving and preserves a staggered crossing', () => {
    const options = { poseIntervalsPerSubstep: 128, remainderCheckEvaluations: 128 };
    const limited = spinningArms(true, { ...options, maxEventsPerSubstep: 1 });
    expect(limited.status).toBe('event-limit');
    expect(limited.events).toHaveLength(0);
    expect(limited.advancedDt).toBe(50 / 128);
    const stops: string[][] = [];
    const resumed = spinningArms(true, { ...options, maxEventsPerSubstep: 1, onBudgetStop(stop) {
      if (stop.reason === 'event-limit') { stops.push([...stop.pairIds]); return 2; }
    } });
    expect(stops).toEqual([[leftId, rightId]]);
    expect(resumed.status).toBe('complete');
    expect(resumed.events[0]!.solve).toBe(resumed.events[1]!.solve);
    const staggered = spinningArms(true, options, 1e-6);
    expect(staggered.events[0]!.time).toBeLessThan(staggered.events[1]!.time);
    expect(staggered.events[0]!.solve).not.toBe(staggered.events[1]!.solve);
  });

  it('advances to the earliest cast even when the other pair sorts first', () => {
    const frame = Rotor4.fromPlanes([
      { i: 0, j: 3, angle: 0.17249908857047558 }, { i: 0, j: 2, angle: -0.48246128344908357 },
      { i: 1, j: 3, angle: -0.395697140134871 }, { i: 1, j: 2, angle: 0.6899529495276511 }
    ]);
    const options = { poseIntervalsPerSubstep: 128, remainderCheckEvaluations: 128 };
    const reference = spinningArms(false, options);
    const rotated = spinningArms(frame, options);
    const [left, right] = rotated.events;
    expect(rotated.status).toBe('complete');
    expect(rotated.events.map(e => e.pairId)).toEqual([leftId, rightId]);
    expect(left!.cast.time!).toBeGreaterThan(right!.cast.time!);
    expect(left!.remainingFraction).toBe(right!.cast.time);
    expect(left!.solve).toBe(right!.solve);
    for (const [i, body] of rotated.bodies.entries()) {
      expect(body.position.distanceTo(reference.bodies[i]!.position)).toBeLessThan(1e-11);
      expect(body.velocity.distanceTo(reference.bodies[i]!.velocity)).toBeLessThan(1e-11);
    }
  });

  it('checks physical crossings when nearly symmetric arms enter the contact band at different times', () => {
    const frame = Rotor4.fromPlanes([
      { i: 0, j: 2, angle: -0.62 }, { i: 1, j: 3, angle: 0.29 }, { i: 0, j: 3, angle: 0.37 }
    ]);
    const options = { poseIntervalsPerSubstep: 128, remainderCheckEvaluations: 128 };
    const scaled = { scale: 4 };
    const reference = spinningArms(false, options, 0, scaled);
    // Give the two casts a measured timing difference independent of the
    // floating-point drift of the preceding free-flight intervals.
    const hit = spinningArms(frame, options, 128 * Number.EPSILON, scaled);
    expect(hit.status).toBe('complete');
    expect(hit.events).toHaveLength(2);
    const [a, b] = hit.events;
    expect(Math.abs(a!.cast.time! - b!.cast.time!) / 128).toBeGreaterThan(8 * Number.EPSILON);
    expect(a!.solve).toBe(b!.solve);
    for (const event of hit.events) {
      expect(event.solve.pairs.find(pair => pair.id === event.pairId)?.responded).toBe(true);
    }
    // The response still uses the earliest band entry. Allow one nanometre
    // of accumulated position error and one nanometre per second in velocity.
    for (const [i, body] of hit.bodies.entries()) {
      expect(body.position.distanceTo(reference.bodies[i]!.position)).toBeLessThan(1e-9);
      expect(body.velocity.distanceTo(reference.bodies[i]!.velocity)).toBeLessThan(1e-9);
    }
    // Both arrivals fit the same broad distance band. Moving the right pivot
    // by four picometres makes its geometric crossing measurably later.
    const delayed = spinningArms(frame, options, 1e-12, scaled);
    // At 128 pose intervals the later sustained contact reaches the depth
    // limit. Preserve the stop, and check the full second at finer cadence.
    expect(delayed.status).toBe('partial');
    expect(delayed.uncertifiedRemainderPairIds).toHaveLength(1);
    expect(delayed.unconsumedEventPairIds).toEqual([]);
    expect(delayed.remainingDt).toBeGreaterThan(0);
    const finer = spinningArms(frame, { ...options, poseIntervalsPerSubstep: 256 }, 1e-12, scaled);
    expect(finer.status).toBe('complete');
    expect(finer.advancedDt).toBe(1);
    expect(finer.events[0]!.solve).not.toBe(finer.events[1]!.solve);
    // At this scale either pair can report entry into the tolerance band
    // first. Each physical crossing must still get its own response.
    expect(delayed.events.slice(0, 2).map(e => e.pairId).sort()).toEqual([leftId, rightId]);
    expect(delayed.events[0]!.time).toBeLessThan(delayed.events[1]!.time);
    expect(delayed.events[0]!.solve).not.toBe(delayed.events[1]!.solve);
  });

  it('keeps distinct cast times for independent hubs, disabled bridging and positive standoff', () => {
    const options = { poseIntervalsPerSubstep: 128, remainderCheckEvaluations: 128, maxEventsPerSubstep: 1 };
    for (const step of [
      spinningArms(true, options, 0, { separateHubs: true }),
      spinningArms(true, { ...options, contactBridgeGap: 0 }),
      spinningArms(true, { ...options, castOptions: {
        maxIterations: 96, distanceTolerance: 1e-10, targetDistance: 1e-6
      } })
    ]) {
      expect(step.events).toHaveLength(1);
      expect(step.events[0]!.remainingFraction).toBe(step.events[0]!.cast.time);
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
