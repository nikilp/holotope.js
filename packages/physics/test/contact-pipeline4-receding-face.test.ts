import { MatN, TransformN, VecN } from '@holotope/core';
import { describe, expect, it } from 'vitest';
import {
  ContactPipeline4, GlomeCollider4, GlomeSupportShapeN, HyperboxCollider4, HyperboxSupportShape4,
  KinematicBody4, PhysicsWorld4, RigidBody4, RigidTrajectory4, contactPairId4
} from '../src/index.js';
import { recedingGlomeBoxFace4 } from '../src/glome-box-face-cast.js';

const zero = [0, 0, 0, 0];
const material = { restitution: 1, friction: 0 };
const half = [1, 1, 1, 1];
const pose = (x: number) => new TransformN(4, undefined, new VecN([x, 0, 0, 0]));

describe('consumed glome–box contacts on a frozen translation', () => {
  it.each(['a', 'z'])('rescans the first wall when the other wall reverses body %s', id => {
    const body = new RigidBody4({ mass: 1, inertiaDiagonal: [1, 1, 1, 1, 1, 1],
      position: [1.25, 0, 0, 0], linearVelocity: [-1, 0, 0, 0] });
    const world = new PhysicsWorld4({ gravity: zero }).addBody(body);
    const pipe = new ContactPipeline4()
      .addCollider(new GlomeCollider4({ id, participant: body, radius: 0.25, material }))
      .addCollider(new HyperboxCollider4({ id: 'left', halfExtents: half, material }))
      .addCollider(new HyperboxCollider4({ id: 'right', halfExtents: half, transform: pose(3.25), material }));
    const result = pipe.stepWorldContinuous(world, 1.75);
    const sub = result.substeps[0]!;
    const left = contactPairId4(id, 'left'), right = contactPairId4(id, 'right');
    expect(sub.initial.pairs.find(pair => pair.id === left)?.responded).toBe(true);
    expect(sub.events.map(event => event.pairId)).toEqual([right, left]);
    expect(sub.events[0]!.time).toBeCloseTo(0.75, 12);
    expect(sub.events[1]!.time).toBeCloseTo(1.5, 12);
    expect(sub.events.every(event => event.solve.pairs.some(p => p.id === event.pairId && p.responded))).toBe(true);
    expect(sub.indeterminatePairIds).toEqual([]);
    expect(sub.unconsumedEventPairIds).toEqual([]);
    expect(result.status).toBe('complete');
    expect(body.position.data[0]).toBeCloseTo(1.5, 12);
  });

  it('requires strict relative recession from a shallow finite face over the whole scan', () => {
    const box = new HyperboxSupportShape4(half);
    const eligible = (c: number[], ballStep: number[], boxStep = zero, block = box) =>
      recedingGlomeBoxFace4(new GlomeSupportShapeN(c, 0.25), block,
        new VecN(ballStep), new VecN(boxStep), 1e-12, 1e-5);
    for (let axis = 0; axis < 4; axis++) {
      for (const sign of [-1, 1]) {
        const c = [...zero], step = [...zero], other = [...zero];
        c[axis] = sign * (1.25 - 1e-6);
        step[axis] = sign * 0.1;
        other[axis] = sign * 0.05;
        expect(eligible(c, step, other)).toBe(true);
        expect(eligible(c, step, step)).toBe(false);
        expect(eligible(c, other, step)).toBe(false);
      }
    }
    const outward = [0.2, 0, 0, 0];
    expect(eligible([1.2, 0, 0, 0], outward)).toBe(false);
    expect(eligible([1.2501, 0, 0, 0], outward)).toBe(false);
    expect(eligible([1.25, 1, 0, 0], outward)).toBe(false);
    expect(eligible([1.25, 0.99, 0, 0], [0.2, 0.02, 0, 0])).toBe(false);
    expect(eligible([1.25, 0, 0, 0], [Number.MIN_VALUE, 0, 0, 0])).toBe(false);
    expect(eligible([2 ** 40 + 1.25, 0, 0, 0], outward, zero,
      new HyperboxSupportShape4(half, pose(2 ** 40)))).toBe(false);
    const skew = MatN.identity(4);
    skew.data[5] = 1 + 2e-11;
    expect(eligible([1.25, 0, 0, 0], outward, zero,
      new HyperboxSupportShape4(half, new TransformN(4, skew)))).toBe(false);
  });

  it('uses the moving wall’s relative translation and defers a rotating wall to the rigid cast', () => {
    for (const spin of [0, 0.02]) {
      const wall = new KinematicBody4({ duration: 1, trajectory: new RigidTrajectory4({
        start: pose(0), linearDisplacement: [1, 0, 0, 0],
        angularDisplacementWorld: [0, 0, 0, 0, 0, spin]
      }) });
      const body = new RigidBody4({ mass: 1, inertiaDiagonal: [1, 1, 1, 1, 1, 1],
        position: [1.25, 0, 0, 0], linearVelocity: zero });
      const pipe = new ContactPipeline4()
        .addCollider(new GlomeCollider4({ id: 'ball', participant: body, radius: 0.25, material }))
        .addCollider(new HyperboxCollider4({ id: 'wall', participant: wall, halfExtents: half, material }));
      const sub = pipe.stepWorldContinuous(new PhysicsWorld4({ gravity: zero }).addBody(body), 0.25).substeps[0]!;
      expect(sub.initial.pairs[0]!.responded).toBe(true);
      expect(body.linearVelocity.data[0]).toBeCloseTo(2, 12);
      if (spin === 0) {
        expect(sub.castPairs).toBe(0);
        expect(body.position.data[0]).toBeCloseTo(1.75, 12);
      } else {
        expect(sub.castPairs).toBeGreaterThan(0);
      }
    }
  });

  it('still casts a near, receding pair that received no response at this pose', () => {
    const body = new RigidBody4({ mass: 1, inertiaDiagonal: [1, 1, 1, 1, 1, 1],
      position: [1.2500001, 0, 0, 0], linearVelocity: [1, 0, 0, 0] });
    const pipe = new ContactPipeline4()
      .addCollider(new GlomeCollider4({ id: 'ball', participant: body, radius: 0.25, material }))
      .addCollider(new HyperboxCollider4({ id: 'wall', halfExtents: half, material }));
    const sub = pipe.stepWorldContinuous(new PhysicsWorld4({ gravity: zero }).addBody(body),
      0.1, 1, { castOptions: { distanceTolerance: 1e-6 } }).substeps[0]!;
    expect(sub.initial.pairs.some(p => p.responded)).toBe(false);
    expect(sub.castPairs).toBe(1);
  });

  it('keeps the normal cast for a standoff target or an offset body pivot', () => {
    const run = (targetDistance: number, offset: number) => {
      const body = new RigidBody4({ mass: 1, inertiaDiagonal: [1, 1, 1, 1, 1, 1],
        position: [1.25 - offset, 0, 0, 0], linearVelocity: [-1, 0, 0, 0] });
      const pipe = new ContactPipeline4()
        .addCollider(new GlomeCollider4({ id: 'ball', participant: body, radius: 0.25,
          localCenter: [offset, 0, 0, 0], material }))
        .addCollider(new HyperboxCollider4({ id: 'wall', halfExtents: half, material }));
      const sub = pipe.stepWorldContinuous(new PhysicsWorld4({ gravity: zero }).addBody(body),
        0.1, 1, { castOptions: { targetDistance } }).substeps[0]!;
      expect(sub.initial.pairs[0]!.responded).toBe(true);
      return sub.castPairs;
    };
    expect(run(0, 0)).toBe(0);
    expect(run(0.001, 0)).toBe(1);
    expect(run(0, 1)).toBe(1);
  });
});
