import { BivectorN, Rotor4, TransformN, VecN } from '@holotope/core';
import { describe, expect, it } from 'vitest';
import {
  ContactPipeline4, GlomeCollider4, HyperboxCollider4, HyperplaneContactCollider4,
  KinematicBody4, PhysicsWorld4, RigidBody4, RigidTrajectory4, contactPairId4,
  type ContactPipelineContinuousOptions4
} from '../src/index.js';

const zero = [0, 0, 0, 0];
const options = { castOptions: { maxIterations: 96, distanceTolerance: 1e-10 } };
function body(position: number[], linearVelocity = zero) {
  return new RigidBody4({ mass: 1, inertiaDiagonal: [1, 1, 1, 1, 1, 1], position, linearVelocity });
}

function barWorld() {
  const arm = body([1, 0, 0, 0]);
  arm.setAngularVelocityWorld(new BivectorN(4, [Math.PI, 0, 0, 0, 0, 0]));
  const world = new PhysicsWorld4({ gravity: zero }).addBody(arm);
  const pipeline = new ContactPipeline4({ solverOptions: { iterations: 16, baumgarte: 0 } })
    .addCollider(new HyperboxCollider4({ id: 'arm', participant: arm,
      halfExtents: [0.2, 1.5, 0.2, 0.2], material: { friction: 0 } }))
    .addCollider(new HyperboxCollider4({ id: 'obstacle', halfExtents: [0.1, 0.1, 0.1, 0.1],
      material: { friction: 0 } }));
  return { world, arm, pipeline };
}

describe('certified pose stop on a rotating contact', () => {
  it('keeps the responding impact and stops all poses together before a later collision', () => {
    const { world, arm, pipeline } = barWorld();
    const bystander = body([0, 10, 0, 0], [1, 0, 0, 0]);
    world.addBody(bystander);
    pipeline.addCollider(new GlomeCollider4({ id: 'traveller', participant: bystander, radius: 0.1 }))
      .addCollider(new GlomeCollider4({ id: 'late', center: [1.1, 10, 0, 0], radius: 0.1 }));
    const track = new KinematicBody4({ duration: 1, trajectory: new RigidTrajectory4({
      start: new TransformN(4, Rotor4.identity(), new VecN([0, -10, 0, 0])),
      linearDisplacement: [0, 0, 0, 2], angularDisplacementWorld: [0.5, 0, 0, 0, 0, 0]
    }) });
    pipeline.addCollider(new GlomeCollider4({ id: 'track', participant: track, radius: 0.1 }));
    const result = pipeline.stepWorldContinuous(world, 1, 1, { ...options, remainderPolicy: 'stop' });
    const step = result.substeps[0]!;
    const pair = contactPairId4('arm', 'obstacle');
    expect(step.status).toBe('partial');
    expect(step.events.map(e => e.pairId)).toEqual([pair]);
    expect(step.events[0]!.solve.pairs.some(p => p.id === pair && p.responded)).toBe(true);
    expect(step.advancedDt).toBeGreaterThan(step.events[0]!.time);
    expect(step.advancedDt).toBeLessThan(0.9);
    expect(step.uncertifiedRemainderPairIds).toEqual([pair]);
    expect(step.remainingDt + step.advancedDt).toBeCloseTo(1, 14);
    expect(result.remainingPoseDt).toBe(step.remainingDt);
    expect(bystander.position.data[0]).toBeCloseTo(step.advancedDt, 14);
    expect(track.elapsedTime).toBeCloseTo(step.advancedDt, 14);
    expect(track.position.data[3]).toBeCloseTo(2 * step.advancedDt, 13);
    expect(arm.position.data[0]).toBeGreaterThan(1);
  });

  it('reports the unstarted substeps and the existing force kick when the pose budget is one', () => {
    const world = new PhysicsWorld4({ gravity: zero });
    const slider = body([0, 0, 0, 0.2], [1, 0, 0, 0]);
    slider.setAngularVelocityWorld(new BivectorN(4, [0.7, 0, 0, 0, 0, 0]));
    const spectator = body([0, -10, 0, 0]);
    spectator.applyForce([0, 2, 0, 0]);
    world.addBody(slider).addBody(spectator);
    const pipeline = new ContactPipeline4().addCollider(new HyperboxCollider4({ id: 'slider',
      participant: slider, halfExtents: [0.2, 0.2, 0.2, 0.2], material: { friction: 0 } }))
      .addCollider(new HyperplaneContactCollider4({ id: 'floor', normal: [0, 0, 0, 1] }));
    const result = pipeline.stepWorldContinuous(world, 1, 4, { remainderPolicy: 'stop', remainderCheckEvaluations: 1 });
    expect(result.status).toBe('partial');
    expect(result.substeps).toHaveLength(1);
    expect(result.substeps[0]!.advancedDt).toBe(0);
    expect(result.substeps[0]!.remainingDt).toBe(0.25);
    expect(result.remainingPoseDt).toBe(1);
    expect(spectator.position.data[1]).toBe(-10);
    expect(spectator.linearVelocity.data[1]).toBe(0.5);
    expect(Array.from(spectator.force.data)).toEqual(zero);
  });

  it('takes the earlier certified limit across pairs regardless of pair order', () => {
    const run = (rates: number[]) => {
      const world = new PhysicsWorld4({ gravity: zero });
      const pipeline = new ContactPipeline4({ solverOptions: { baumgarte: 0 } })
        .addCollider(new HyperplaneContactCollider4({ id: 'floor', normal: [0, 0, 0, 1] }));
      for (const [i, omega] of rates.entries()) {
        // Relative to the pivot, the lowest face has w=1 and x in [0, 0.2].
        // Its minimum world w is cos(omega*t)-1 up to a quarter turn.
        const tip = body([5 * i, 0, 0, -1]);
        tip.setAngularVelocityWorld(new BivectorN(4, [0, 0, omega, 0, 0, 0]));
        world.addBody(tip);
        pipeline.addCollider(new HyperboxCollider4({ id: 'tip' + i, participant: tip,
          halfExtents: [0.1, 0.1, 0.1, 0.1], material: { friction: 0 },
          localTransform: new TransformN(4, Rotor4.identity(), new VecN([0.1, 0, 0, 1.1])) }));
      }
      return pipeline.stepWorldContinuous(world, 1, 4, { ...options, remainderPolicy: 'stop' });
    };
    const fast = run([1.3]).substeps[0]!.advancedDt;
    const slow = run([0.65]).substeps[0]!.advancedDt;
    expect(fast).toBeCloseTo(Math.acos(0.995) / 1.3, 8);
    expect(slow).toBeCloseTo(2 * fast, 8);
    for (const rates of [[1.3, 0.65], [0.65, 1.3]]) {
      const result = run(rates);
      const step = result.substeps[0]!;
      expect(result.substeps).toHaveLength(1);
      expect(step.events).toHaveLength(0);
      expect(step.advancedDt).toBeCloseTo(fast, 12);
      expect(result.remainingPoseDt).toBeCloseTo(1 - fast, 12);
      expect(step.uncertifiedRemainderPairIds).toEqual([
        contactPairId4('tip0', 'floor'), contactPairId4('tip1', 'floor')
      ].sort());
    }
  });

  it('finishes safe spinning motion with the same poses and velocities in both policies', () => {
    function run(remainderPolicy: 'report' | 'stop') {
      const slider = body([0, 0, 0, 0.2], [1, 0, 0, 0]);
      slider.setAngularVelocityWorld(new BivectorN(4, [0.7, 0, 0, 0, 0, 0]));
      const world = new PhysicsWorld4({ gravity: zero }).addBody(slider);
      const pipeline = new ContactPipeline4().addCollider(new HyperboxCollider4({ id: 'slider',
        participant: slider, halfExtents: [0.2, 0.2, 0.2, 0.2], material: { friction: 0 } }))
        .addCollider(new HyperplaneContactCollider4({ id: 'floor', normal: [0, 0, 0, 1] }));
      const result = pipeline.stepWorldContinuous(world, 1, 4, { remainderPolicy, remainderCheckEvaluations: 2 });
      expect(result.status).toBe('complete');
      expect(result.remainingPoseDt).toBe(0);
      expect(result.substeps).toHaveLength(4);
      return [...slider.position.data, ...slider.rotation.left, ...slider.rotation.right,
        ...slider.linearVelocity.data, ...slider.angularMomentumWorld.coeffs];
    }
    expect(run('stop')).toEqual(run('report'));
  });

  it('retains reporting as the default and rejects an unknown policy before stepping', () => {
    const run = (overrides: ContactPipelineContinuousOptions4) => {
      const { world, arm, pipeline } = barWorld();
      const result = pipeline.stepWorldContinuous(world, 1, 1, { ...options, ...overrides });
      return [result.remainingPoseDt, result.substeps[0]!.advancedDt, ...arm.position.data, ...arm.rotation.left];
    };
    expect(run({})).toEqual(run({ remainderPolicy: 'report' }));
    expect(run({}).slice(0, 2)).toEqual([0, 1]);
    const { world, arm, pipeline } = barWorld();
    expect(() => pipeline.stepWorldContinuous(world, 1, 1, {
      remainderPolicy: 'invalid' as 'stop'
    })).toThrow(/remainderPolicy/);
    expect(Array.from(arm.position.data)).toEqual([1, 0, 0, 0]);
  });

  it('leaves later substeps unstarted when the event budget stops a bouncing ball', () => {
    const ball = body(zero, [100, 0, 0, 0]);
    const world = new PhysicsWorld4({ gravity: zero }).addBody(ball);
    const material = { restitution: 1, friction: 0 };
    const pipeline = new ContactPipeline4({ solverOptions: { baumgarte: 0 } })
      .addCollider(new GlomeCollider4({ id: 'ball', participant: ball, radius: 0.5, material }))
      .addCollider(new HyperplaneContactCollider4({ id: 'left', normal: [1, 0, 0, 0], offset: -2, material }))
      .addCollider(new HyperplaneContactCollider4({ id: 'right', normal: [-1, 0, 0, 0], offset: -2, material }));
    const result = pipeline.stepWorldContinuous(world, 0.2, 2, { maxEventsPerSubstep: 1, remainderPolicy: 'stop' });
    expect(result.status).toBe('event-limit');
    expect(result.substeps).toHaveLength(1);
    expect(result.substeps[0]!.events).toHaveLength(1);
    expect(result.substeps[0]!.uncertifiedRemainderPairIds).toEqual([]);
    expect(result.remainingPoseDt).toBeCloseTo(0.185, 10);
    expect(ball.position.data[0]).toBeCloseTo(1.5, 9);
    expect(ball.linearVelocity.data[0]).toBeCloseTo(-100, 9);
  });
});
