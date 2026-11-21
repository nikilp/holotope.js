import { BivectorN, Rotor4, TransformN, VecN } from '@holotope/core';
import { describe, expect, it, vi } from 'vitest';
import {
  ContactPipeline4, GlomeCollider4, HyperboxCollider4, HyperplaneContactCollider4, KinematicBody4,
  PhysicsWorld4, RigidBody4, RigidTrajectory4, contactPairId4,
  type ContactPipelineBudgetStop4, type ContactPipelineContinuousOptions4
} from '../src/index.js';

const castOptions = { maxIterations: 96, distanceTolerance: 1e-10 };
const unitInertia = [1, 1, 1, 1, 1, 1];
const zero = [0, 0, 0, 0];

function scene() {
  const world = new PhysicsWorld4({ gravity: [0, 2, 0, 0] });
  const pipeline = new ContactPipeline4({ solverOptions: { iterations: 16, baumgarte: 0 } });
  const bystander = new RigidBody4({ mass: 2, inertiaDiagonal: [1, 2, 3, 4, 5, 6],
    position: [0, 10, 0, 0], angularMomentumWorld: [0.7, -0.3, 0.4, 0.2, 0.9, -0.8] });
  bystander.applyForce([4, 0, 0, 0]).applyTorque([0, 0.6, 0, 0, -0.3, 0.4]);
  world.addBody(bystander);
  const track = new KinematicBody4({ duration: 1, trajectory: new RigidTrajectory4({
    start: new TransformN(4, Rotor4.identity(), new VecN([0, 20, 0, 0])),
    linearDisplacement: [0, 0, 0, 3], angularDisplacementWorld: [0.4, 0.2, 0, 0, 0, 0.7]
  }) });
  pipeline.addCollider(new GlomeCollider4({ id: 'track', participant: track, radius: 0.1 }));
  return { world, pipeline, bystander, track };
}

function withTip(turns: number) {
  const s = scene();
  const tip = new RigidBody4({ mass: 1, inertiaDiagonal: unitInertia, position: [0, 0, 0, 1], gravityScale: 0 });
  tip.setAngularVelocityWorld(new BivectorN(4, [0, 0, turns * 2 * Math.PI, 0, 0, 0]));
  s.world.addBody(tip);
  // A tip that lifts away from its floor, completes each turn and fits within slop.
  s.pipeline.addCollider(new HyperboxCollider4({ id: 'tip', participant: tip, halfExtents: [0.02, 0.1, 0.1, 0.1],
    localTransform: new TransformN(4, Rotor4.identity(), new VecN([0.02, 0, 0, -0.9])), material: { friction: 0 } }))
    .addCollider(new HyperplaneContactCollider4({ id: 'floor', normal: [0, 0, 0, 1] }));
  return { ...s, tip };
}

function state(s: ReturnType<typeof scene>) {
  const { bystander: b, track } = s;
  return [...b.position.data, ...b.linearVelocity.data, ...b.angularMomentumWorld.coeffs, ...b.rotation.left,
    ...b.rotation.right, ...b.force.data, ...b.torque.coeffs, track.elapsedTime, ...track.position.data,
    ...track.rotation.left, ...track.rotation.right];
}

describe('continuing a force-integrated contact substep', () => {
  it.each([1, 7])('matches the uninterrupted frame when the first check budget is %i', budget => {
    const run = (initialBudget: number, extend: boolean) => {
      const s = withTip(4);
      const kicks = vi.spyOn(s.world, 'integrateVelocities');
      const clear = vi.spyOn(s.world, 'clearAccumulators');
      const stops: number[] = [];
      const result = s.pipeline.stepWorldContinuous(s.world, 1, 4, {
        remainderPolicy: 'stop', remainderCheckEvaluations: initialBudget,
        onBudgetStop: extend ? stop => {
          expect(stop.reason).toBe('remainder-check');
          expect(stop.budget).toBe(initialBudget);
          expect(stop.pairIds).toEqual([contactPairId4('tip', 'floor')]);
          const t = 1 - stop.remainingPoseDt;
          expect(s.track.elapsedTime).toBeCloseTo(t, 14);
          expect(s.track.position.data[3]).toBeCloseTo(3 * t, 14);
          expect(s.bystander.linearVelocity.data[1]).toBe((stop.substepIndex + 1) * 0.5);
          stops.push(t);
          return 96;
        } : undefined
      });
      expect(result.status).toBe('complete');
      expect(result.remainingPoseDt).toBe(0);
      expect(result.substeps.every(step => step.uncertifiedRemainderPairIds.length === 0)).toBe(true);
      expect(kicks.mock.calls).toEqual([[0.25], [0.25], [0.25], [0.25]]);
      expect(clear).toHaveBeenCalledTimes(1);
      expect(Array.from(s.bystander.linearVelocity.data)).toEqual([2, 2, 0, 0]);
      expect(Array.from(s.bystander.force.data)).toEqual(zero);
      expect(s.bystander.angularMomentumWorld.coeffs[1]).toBeCloseTo(0.3, 15);
      expect(s.bystander.angularMomentumWorld.coeffs[4]).toBeCloseTo(0.6, 15);
      return { stops, state: [...state(s), ...s.tip.rotation.left, ...s.tip.rotation.right] };
    };
    const resumed = run(budget, true);
    expect(resumed.state).toEqual(run(96, false).state);
    expect(resumed.stops).toHaveLength(4);
    expect(resumed.stops[0]).toBeCloseTo(budget === 1 ? 0 : 0.125, 13);
  });

  it('extends the original trajectory up to the same real 5 mm limit under gravity', () => {
    const run = (evaluations: number, onStop: boolean) => {
      const s = scene();
      const arm = new RigidBody4({ mass: 1, inertiaDiagonal: unitInertia, position: [1, 0, 0, 0], gravityScale: 0 });
      arm.setAngularVelocityWorld(new BivectorN(4, [Math.PI, 0, 0, 0, 0, 0]));
      s.world.addBody(arm);
      s.pipeline.addCollider(new HyperboxCollider4({ id: 'arm', participant: arm,
        halfExtents: [0.2, 1.5, 0.2, 0.2], material: { friction: 0 } }))
        .addCollider(new HyperboxCollider4({ id: 'block', halfExtents: [0.1, 0.1, 0.1, 0.1],
          material: { friction: 0 } }));
      const stops: number[] = [];
      const result = s.pipeline.stepWorldContinuous(s.world, 1, 1, { castOptions, remainderPolicy: 'stop',
        remainderCheckEvaluations: evaluations, onBudgetStop: onStop ? stop => {
          stops.push(1 - stop.remainingPoseDt);
          expect(s.track.elapsedTime).toBeCloseTo(stops[0]!, 14);
          expect(s.bystander.linearVelocity.data[1]).toBe(2);
          return 1024;
        } : undefined });
      expect(result.status).toBe('partial');
      expect(result.remainingPoseDt).toBeCloseTo(0.5035165945, 9);
      expect(result.substeps[0]!.events).toHaveLength(1);
      expect(result.substeps[0]!.uncertifiedRemainderPairIds).toEqual([contactPairId4('arm', 'block')]);
      return { stops, state: [...state(s), ...arm.position.data, ...arm.rotation.left, ...arm.rotation.right],
        remaining: result.remainingPoseDt };
    };
    const resumed = run(32, true);
    expect(resumed.stops).toHaveLength(1);
    expect(resumed.stops[0]).toBeCloseTo(0.45544744, 7);
    const direct = run(1024, false);
    expect(resumed.remaining).toBe(direct.remaining);
    expect(resumed.state).toEqual(direct.state);
  });

  it('resumes a real bounce sequence without replaying any event or applying another kick', () => {
    const run = (budget: number) => {
      const s = scene();
      const ball = new RigidBody4({ mass: 1, inertiaDiagonal: unitInertia, linearVelocity: [100, 0, 0, 0], gravityScale: 0 });
      s.world.addBody(ball);
      const material = { restitution: 1, friction: 0 };
      s.pipeline.addCollider(new GlomeCollider4({ id: 'ball', participant: ball, radius: 0.5, material }))
        .addCollider(new HyperplaneContactCollider4({ id: 'left', normal: [1, 0, 0, 0], offset: -2, material }))
        .addCollider(new HyperplaneContactCollider4({ id: 'right', normal: [-1, 0, 0, 0], offset: -2, material }));
      const notices: ContactPipelineBudgetStop4[] = [];
      const result = s.pipeline.stepWorldContinuous(s.world, 0.2, 2, { remainderPolicy: 'stop', maxEventsPerSubstep: budget,
        onBudgetStop: stop => { notices.push(stop); return 12; } });
      expect(result.status).toBe('complete');
      expect(result.remainingPoseDt).toBe(0);
      const events = result.substeps.flatMap(step => step.events.map(e => [e.time, e.pairId,
        e.solve.pairs.some(p => p.id === e.pairId && p.responded)]));
      expect(events.length).toBeGreaterThan(4);
      expect(events.every(e => e[2])).toBe(true);
      return { notices, events, state: [...state(s), ...ball.position.data, ...ball.linearVelocity.data] };
    };
    const resumed = run(1), direct = run(12);
    expect(resumed.events).toEqual(direct.events);
    expect(resumed.state).toEqual(direct.state);
    expect(resumed.notices.map(n => n.reason)).toEqual(['event-limit', 'event-limit']);
    expect(resumed.notices[0]!.remainingPoseDt).toBeCloseTo(0.185, 12);
    expect(resumed.notices[0]!.pairIds).toEqual([contactPairId4('ball', 'left')]);
    expect(direct.notices).toEqual([]);
  });

  it('treats a declined, invalid or insufficient extension as a bounded stop', () => {
    for (const answer of [undefined, 0, 1, 1.5, NaN, Infinity, 2]) {
      const s = withTip(1);
      const callback = vi.fn(() => answer);
      const result = s.pipeline.stepWorldContinuous(s.world, 1, 1, { remainderPolicy: 'stop', remainderCheckEvaluations: 1,
        onBudgetStop: callback });
      expect(callback).toHaveBeenCalledTimes(1);
      expect(result.remainingPoseDt).toBe(1);
      expect(result.status).toBe('partial');
      expect(s.track.elapsedTime).toBe(0);
      expect(s.bystander.linearVelocity.data[1]).toBe(2);
    }
  });

  it('extends every pending pair from the same pose and retains only the unresolved contact', () => {
    const s = withTip(1);
    const steep = new RigidBody4({ mass: 1, inertiaDiagonal: unitInertia, position: [5, 0, 0, -1], gravityScale: 0 });
    steep.setAngularVelocityWorld(new BivectorN(4, [0, 0, 1.3, 0, 0, 0]));
    s.world.addBody(steep);
    s.pipeline.addCollider(new HyperboxCollider4({ id: 'steep', participant: steep, halfExtents: [0.1, 0.1, 0.1, 0.1],
      localTransform: new TransformN(4, Rotor4.identity(), new VecN([0.1, 0, 0, 1.1])), material: { friction: 0 } }));
    const steepPair = contactPairId4('steep', 'floor');
    const stops: ContactPipelineBudgetStop4[] = [];
    const result = s.pipeline.stepWorldContinuous(s.world, 1, 1, {
      remainderPolicy: 'stop', remainderCheckEvaluations: 1, onBudgetStop: stop => { stops.push(stop); return 1024; }
    });
    expect(stops.map(stop => stop.remainingPoseDt)).toEqual([1]);
    expect(new Set(stops[0]!.pairIds)).toEqual(new Set([steepPair, contactPairId4('tip', 'floor')]));
    expect(result.substeps[0]!.uncertifiedRemainderPairIds).toEqual([steepPair]);
    expect(s.track.elapsedTime).toBeCloseTo(Math.acos(0.995) / 1.3, 9);
    expect(result.remainingPoseDt).toBeCloseTo(1 - s.track.elapsedTime, 14);
  });

  it('retains the stopped state and clears frame forces when the observer throws', () => {
    const s = withTip(1);
    const peek = (onBudgetStop: ContactPipelineContinuousOptions4['onBudgetStop']) =>
      s.pipeline.stepWorldContinuous(s.world, 1, 1, { remainderPolicy: 'stop', remainderCheckEvaluations: 7, onBudgetStop });
    expect(() => peek(() => {
      expect(() => s.pipeline.stepWorldContinuous(s.world, 1)).toThrow(/active budget callback/);
      expect(() => new ContactPipeline4().stepWorld(s.world, 1)).toThrow(/active budget callback/);
      throw new Error('cancel inspection');
    })).toThrow('cancel inspection');
    const control = withTip(1);
    control.pipeline.stepWorldContinuous(control.world, 1, 1, { remainderPolicy: 'stop', remainderCheckEvaluations: 7 });
    expect(state(s)).toEqual(state(control));
    expect(s.track.elapsedTime).toBe(0.5);
  });
});
