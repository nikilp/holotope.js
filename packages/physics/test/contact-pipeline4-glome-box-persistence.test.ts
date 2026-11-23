import { MatN, Rotor4, TransformN, VecN } from '@holotope/core';
import { describe, expect, it } from 'vitest';
import {
  ContactPipeline4, GlomeCollider4, HyperboxCollider4, HyperplaneContactCollider4,
  KinematicBody4, PhysicsWorld4, RigidBody4, RigidTrajectory4, contactPairId4,
  type ContactPipelineContinuousOptions4
} from '../src/index.js';

const pair = contactPairId4('ball', 'box');
const elastic = { restitution: 1, friction: 0 };

function scene(position: number[], options: {
  velocity?: number[], extents?: number[], radius?: number, angular?: number[],
  duration?: number, worldX?: number, wall?: boolean, localCenter?: number[], localTransform?: TransformN,
  step?: ContactPipelineContinuousOptions4
} = {}) {
  const duration = options.duration ?? 1;
  const worldX = options.worldX ?? 0;
  const track = new KinematicBody4({ duration, trajectory: new RigidTrajectory4({
    start: new TransformN(4, Rotor4.identity(), new VecN([worldX, 0, 0, 0])),
    linearDisplacement: [0, 0, 0, 0],
    angularDisplacementWorld: options.angular ?? [0, 0, 0, 0, 0, 0.04]
  }) });
  const ball = new RigidBody4({ mass: 1, inertiaDiagonal: [1, 1, 1, 1, 1, 1],
    position: [position[0]! + worldX, ...position.slice(1)], linearVelocity: options.velocity ?? [0, 0, 0, 0] });
  const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(ball);
  const pipeline = new ContactPipeline4()
    .addCollider(new GlomeCollider4({ id: 'ball', radius: options.radius ?? 0.125, participant: ball,
      ...(options.localCenter ? { localCenter: options.localCenter } : {}), material: elastic }))
    .addCollider(new HyperboxCollider4({ id: 'box', participant: track,
      ...(options.localTransform ? { localTransform: options.localTransform } : {}),
      halfExtents: options.extents ?? [1, 0.1, 0.1, 0.1], material: elastic }));
  if (options.wall) pipeline.addCollider(new HyperplaneContactCollider4({
    id: 'far', normal: [0, 0, 0, -1], offset: -1.125, material: elastic
  }));
  return pipeline.stepWorldContinuous(world, duration, 1, { remainderPolicy: 'stop', ...options.step }).substeps[0]!;
}

// Force a generic support-query refusal. Resolution must then come from geometry.
const limited = { distanceTolerance: 1e-10, gjkOptions: { maxIterations: 1 } };

describe('persistent glome contact with a rotating 4D box', () => {
  it('uses no new event slots for a constant six-nanometre overlap across the W face', () => {
    // Spin only in XY. The glome projects strictly inside the W face throughout,
    // so the signed gap is exactly W - boxHalfWidth - radius for the whole second.
    const step = scene([0.06, -2e-5, 0, 0.12 - 6e-9], {
      extents: [0.1, 0.1, 0.1, 0.1], radius: 0.02, angular: [0.02, 0, 0, 0, 0, 0],
      step: { maxEventsPerSubstep: 1, castOptions: { maxIterations: 96, distanceTolerance: 1e-10 } }
    });
    expect(step.initial.pairs.find(p => p.id === pair)?.responded).toBe(true);
    expect(step.status).toBe('complete');
    expect(step.advancedDt).toBe(1);
    expect(step.events).toEqual([]);
  });

  it.each([1.125 - 1e-7, 1.125 + 1e-5])('resolves constant X-face distance at X=%s', x => {
    const step = scene([x, 0, 0, 0], { step: { castOptions: limited } });
    expect(step.castPairs).toBe(1);
    expect(step.status).toBe('complete');
    expect(step.events).toEqual([]);
  });

  it('keeps uncertainty for deep overlaps, standoff casts, offsets and unresolved world coordinates', () => {
    for (const step of [
      scene([1.115, 0, 0, 0], { step: { castOptions: limited } }),
      scene([1.125 - 1e-7, 0, 0, 0], { step: { castOptions: { ...limited, targetDistance: 0.01 } } }),
      scene([1.125 - 1e-7, 0.1, 0, 0], { localCenter: [0, -0.1, 0, 0], step: { castOptions: limited } }),
      scene([1.125 - 1e-7, 0, 0, 0], { worldX: 2 ** 34, step: { castOptions: limited } })
    ]) {
      expect(step.status).toBe('partial');
      expect(step.indeterminatePairIds).toEqual([pair]);
    }
  });

  it('leaves a nearly orthogonal box frame to the ordinary cast', () => {
    const localTransform = new TransformN(4, MatN.identity(4).set(0, 0, 1 + 2e-11), new VecN(4));
    const step = scene([1.125 + 1e-11, 0, 0, 0], {
      localTransform, step: { castOptions: { ...limited, distanceTolerance: 1e-12 } }
    });
    expect(step.indeterminatePairIds).toEqual([pair]);
  });

  it('retains uncertainty when equal endpoint gaps hide a crossing or a departure and re-entry', () => {
    // Half turn: separated at the ends, the long side reaches Y=0.9 midway.
    const through = scene([0, 0.9, 0, 0], { angular: [Math.PI, 0, 0, 0, 0, 0], step: { castOptions: limited } });
    // One full turn: the ball initially touches the long tip, lies clear at a
    // quarter turn, and touches again when the opposite tip reaches it.
    const returns = scene([1.124, 0, 0, 0], { angular: [2 * Math.PI, 0, 0, 0, 0, 0], step: { castOptions: limited } });
    expect(through.initial.respondingPairs).toBe(0);
    expect(returns.initial.respondingPairs).toBe(1);
    expect(through.indeterminatePairIds).toEqual([pair]);
    expect(returns.indeterminatePairIds).toEqual([pair]);
  });

  it('resolves a genuine second impact on the box after the ball rebounds from another wall', () => {
    const step = scene([0, 0, 0, 0.8], { velocity: [0, 0, 0, -4], radius: 0.125, wall: true,
      extents: [0.125, 0.125, 0.125, 0.125], angular: [0.18, 0, 0, 0, 0, 0], duration: 0.6,
      step: { poseIntervalsPerSubstep: 12, castOptions: { distanceTolerance: 1e-10 } } });
    expect(step.status).toBe('complete');
    expect(step.events.map(e => e.pairId)).toEqual([pair, contactPairId4('ball', 'far'), pair]);
    for (const [i, time] of [0.1375, 0.325, 0.5125].entries()) {
      expect(step.events[i]!.time).toBeCloseTo(time, 6);
      expect(step.events[i]!.solve.response.totalNormalImpulse).toBeCloseTo(8, 6);
    }
  });
});
