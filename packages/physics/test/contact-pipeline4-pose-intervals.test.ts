import { BivectorN } from '@holotope/core';
import { describe, expect, it, vi } from 'vitest';
import {
  ContactPipeline4, GlomeCollider4, HyperboxCollider4, HyperplaneContactCollider4,
  NarrowphaseDispatcherN, PhysicsWorld4, RigidBody4, contactPairId4,
  type ConvexLinearCastOptionsN, type NarrowphaseDispatchRequestN
} from '../src/index.js';

const zero = [0, 0, 0, 0];
const inertia = [1, 1, 1, 1, 1, 1];
const elastic = { friction: 0, restitution: 1 };

function hitSpinningBox(offset: number) {
  const hub = new RigidBody4({ mass: 2, inertiaDiagonal: inertia });
  hub.setAngularVelocityWorld(new BivectorN(4, [0.6, 0, 0, 0, 0, 0]));
  const ball = new RigidBody4({ mass: 1, inertiaDiagonal: inertia,
    position: [offset, 0, 0, -2.4], linearVelocity: [0, 0, 0, 80] });
  const world = new PhysicsWorld4({ gravity: zero }).addBody(hub).addBody(ball);
  const pipe = new ContactPipeline4().addCollider(new HyperboxCollider4({
    id: 'hub', participant: hub, halfExtents: [0.1, 0.1, 0.1, 0.1], material: elastic
  })).addCollider(new HyperplaneContactCollider4({
    id: 'wall', normal: [0, 0, 1, 0], offset: -0.1, material: elastic
  })).addCollider(new GlomeCollider4({ id: 'ball', participant: ball, radius: 0.02, material: elastic }));
  const step = pipe.stepWorldContinuous(world, 0.08, 1, { poseIntervalsPerSubstep: 4, remainderPolicy: 'stop',
    castOptions: { maxIterations: 96, distanceTolerance: 1e-10 } }).substeps[0]!;
  return { step, ball, hub };
}

// Rotation in XY leaves the W face fixed in the body frame. A 6e-11 gap
// closing at unit speed therefore has a known, positive physical hit time.
function castFromBoxGap(speed: number, castOptions: ConvexLinearCastOptionsN = {}, evaluations = 128) {
  const body = new RigidBody4({ mass: 1, inertiaDiagonal: inertia,
    position: [0, 0, 0, 0.2 + 6e-11], linearVelocity: [0, 0, 0, speed] });
  body.setAngularVelocityWorld(new BivectorN(4, [0.3, 0, 0, 0, 0, 0]));
  const world = new PhysicsWorld4({ gravity: zero }).addBody(body);
  const box = { halfExtents: [0.1, 0.1, 0.1, 0.1], material: { friction: 0 } };
  const pipeline = new ContactPipeline4({ solverOptions: { baumgarte: 0, iterations: 16 } })
    .addCollider(new HyperboxCollider4({ ...box, id: 'body', participant: body }))
    .addCollider(new HyperboxCollider4({ ...box, id: 'block' }));
  return pipeline.stepWorldContinuous(world, 0.02, 1, {
    castOptions: { maxIterations: 96, distanceTolerance: 1e-10, ...castOptions },
    remainderCheckEvaluations: evaluations, remainderPolicy: 'stop'
  }).substeps[0]!;
}

describe('swept pose intervals within a continuous force substep', () => {
  it('recovers a closing box flight inside the cast band and leaves an opening pair alone', () => {
    const closing = castFromBoxGap(-1);
    expect(closing.status).toBe('complete');
    expect(closing.events).toHaveLength(1);
    const hit = closing.events[0]!;
    expect(hit.time).toBeGreaterThan(5.9e-11);
    expect(hit.time).toBeLessThanOrEqual(6.01e-11);
    expect(hit.solve.response.totalNormalImpulse).toBeGreaterThan(0.9);
    const opening = castFromBoxGap(1);
    expect(opening.events).toHaveLength(0);
    expect(opening.status).toBe('complete');
  });

  it('retains the original depth guard for standoff, inconclusive casts and limited checks', () => {
    const standoff = castFromBoxGap(-1, { targetDistance: 1e-6 });
    const inconclusive = castFromBoxGap(-1, { maxIterations: 1 });
    const unchecked = castFromBoxGap(-1, {}, 1);
    for (const step of [standoff, inconclusive, unchecked]) {
      expect(step.status).toBe('partial');
      expect(step.events).toHaveLength(0);
      expect(step.uncertifiedRemainderPairIds).toEqual([contactPairId4('block', 'body')]);
    }
    for (const step of [standoff, inconclusive]) expect(step.advancedDt).toBeCloseTo(0.005 + 6e-11, 10);
    expect(unchecked.advancedDt).toBe(0);
  });

  it('catches an incoming ball between two empty endpoints and replans the rebound', () => {
    const { step, ball, hub } = hitSpinningBox(0);
    const id = contactPairId4('ball', 'hub');
    expect(step.initial.pairs.find(p => p.id === contactPairId4('hub', 'wall'))?.responded).toBe(true);
    expect(step.events.map(e => e.pairId)).toEqual([id]);
    const event = step.events[0]!;
    // X/Y spin leaves the box's W face at -0.1. This flight enters at W = -0.12.
    expect(event.time).toBeCloseTo((2.4 - 0.12) / 80, 8);
    expect(event.remainingFraction).toBeCloseTo((event.time - 0.02) / 0.02, 8);
    expect(event.solve.pairs.find(p => p.id === id)?.responded).toBe(true);
    expect(step.sweptBroadphase).toHaveLength(5);
    expect(ball.linearVelocity.data[3]).toBeCloseTo(-80 / 3, 5);
    expect(hub.linearVelocity.data[3]).toBeCloseTo(160 / 3, 5);
    expect(ball.position.data[3]).toBeCloseTo(-0.12 - (0.08 - event.time) * 80 / 3, 6);
    expect(step.remainingDt).toBe(0);
    const miss = hitSpinningBox(0.4);
    expect(miss.step.events).toEqual([]);
    expect(miss.step.sweptBroadphase).toHaveLength(4);
    expect(miss.ball.linearVelocity.data[3]).toBe(80);
    expect(miss.hub.linearVelocity.data[3]).toBe(0);
  });

  it('integrates forces once per force substep, including under fractional frame durations', () => {
    const body = new RigidBody4({ mass: 2, inertiaDiagonal: inertia });
    const world = new PhysicsWorld4({ gravity: [0, 2, 0, 0] }).addBody(body);
    body.applyForce([4, 0, 0, 0]);
    const kicks = vi.spyOn(world, 'integrateVelocities');
    const clear = vi.spyOn(world, 'clearAccumulators');
    const r = new ContactPipeline4().stepWorldContinuous(world, 0.3, 3, { poseIntervalsPerSubstep: 7 });
    expect(kicks).toHaveBeenCalledTimes(3);
    expect(clear).toHaveBeenCalledTimes(1);
    expect(r.remainingPoseDt).toBe(0);
    expect(r.substeps.every(s => s.advancedDt === s.requestedDt && s.sweptBroadphase.length === 7)).toBe(true);
    for (const axis of [0, 1]) {
      expect(body.linearVelocity.data[axis]).toBeCloseTo(0.6, 14);
      expect(body.position.data[axis]).toBeCloseTo(0.12, 14);
    }
  });

  it('preserves constant drift over many pose intervals at translated coordinates', () => {
    const body = new RigidBody4({ mass: 1, inertiaDiagonal: inertia,
      position: [8, -8, 0, 2], linearVelocity: [0.09, -0.115, 0, 0] });
    const world = new PhysicsWorld4({ gravity: zero }).addBody(body);
    const result = new ContactPipeline4().stepWorldContinuous(world, 1, 1, { poseIntervalsPerSubstep: 256 });
    expect(result.status).toBe('complete');
    expect(Array.from(body.position.data)).toEqual([8 + 0.09, -8 - 0.115, 0, 2]);
  });

  it.each([false, true])('keeps one event budget across intervals, extend = %s', extend => {
    const world = new PhysicsWorld4({ gravity: zero });
    const pipe = new ContactPipeline4().addCollider(new HyperplaneContactCollider4({
      id: 'floor', normal: [0, 0, 0, 1], material: elastic
    }));
    for (const [id, x, w] of [['early', 0, 0.25], ['later', 2, 0.75]] as const) {
      const body = new RigidBody4({ mass: 1, inertiaDiagonal: inertia, position: [x, 0, 0, w], linearVelocity: [0, 0, 0, -1] });
      world.addBody(body);
      pipe.addCollider(new GlomeCollider4({ id, participant: body, radius: 0.125, material: elastic }));
    }
    const remaining: number[] = [];
    const frame = pipe.stepWorldContinuous(world, 2, 2, { poseIntervalsPerSubstep: 4,
      maxEventsPerSubstep: 1, remainderPolicy: 'stop', onBudgetStop(stop) {
        expect(stop.pairIds).toEqual([contactPairId4('floor', 'later')]);
        remaining.push(stop.remainingPoseDt);
        return extend ? 2 : undefined;
      } });
    expect(remaining).toEqual([1.5]);
    expect(frame.remainingPoseDt).toBe(extend ? 0 : 1.5);
    expect(frame.substeps[0]!.events.map(e => e.time)).toEqual(extend ? [0.125, 0.625] : [0.125]);
    expect(frame.status).toBe(extend ? 'complete' : 'event-limit');
  });

  it('retains the original 5 mm depth allowance as a rotating pair crosses interval boundaries', () => {
    // Disable response so inward drift has an analytic depth against the X face.
    class DistanceOnly extends NarrowphaseDispatcherN {
      override dispatch(request: NarrowphaseDispatchRequestN) {
        return super.dispatch({ ...request, mode: 'distance' });
      }
    }
    const body = new RigidBody4({ mass: 1, inertiaDiagonal: inertia, position: [0.2, 0, 0, 0], linearVelocity: [-0.012, 0, 0, 0] });
    body.setAngularVelocityWorld(new BivectorN(4, [0, 0, 0, 0.3, 0, 0]));
    const world = new PhysicsWorld4({ gravity: zero }).addBody(body);
    const pipe = new ContactPipeline4({ narrowphaseDispatcher: new DistanceOnly() })
      .addCollider(new HyperboxCollider4({ id: 'rotor', participant: body, halfExtents: [0.1, 0.1, 0.1, 0.1] }))
      .addCollider(new HyperboxCollider4({ id: 'block', halfExtents: [0.1, 0.1, 0.1, 0.1] }));
    const r = pipe.stepWorldContinuous(world, 1, 1, { poseIntervalsPerSubstep: 4, remainderPolicy: 'stop' });
    expect(r.status).toBe('partial');
    expect(r.substeps[0]!.uncertifiedRemainderPairIds).toEqual([contactPairId4('block', 'rotor')]);
    expect(r.substeps[0]!.advancedDt).toBeCloseTo(0.005 / 0.012, 9);
    expect(body.position.data[0]).toBeCloseTo(0.195, 11);
    expect(r.remainingPoseDt).toBeCloseTo(1 - 0.005 / 0.012, 9);
  });

  it('rejects invalid subdivisions before integrating any force', () => {
    const world = new PhysicsWorld4();
    const kicks = vi.spyOn(world, 'integrateVelocities');
    for (const value of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => new ContactPipeline4().stepWorldContinuous(world, 1, 1, { poseIntervalsPerSubstep: value })).toThrow(/poseIntervalsPerSubstep/);
    }
    expect(() => new ContactPipeline4().stepWorldContinuous(world, Number.MIN_VALUE, 1, { poseIntervalsPerSubstep: 2 })).toThrow(/resolution/);
    expect(kicks).not.toHaveBeenCalled();
  });
});
