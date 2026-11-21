import { BivectorN } from '@holotope/core';
import { ContactPipeline4, HyperboxCollider4, PhysicsWorld4, RigidBody4, type ContactPipelineBudgetStop4 } from '@holotope/physics';

const bar = new RigidBody4({ mass: 1, inertiaDiagonal: [1, 1, 1, 1, 1, 1], position: [1, 0, 0, 0] });
bar.setAngularVelocityWorld(new BivectorN(4, [Math.PI, 0, 0, 0, 0, 0]));
const world = new PhysicsWorld4({ gravity: [0, 0, 0, 0] }).addBody(bar);
const pipeline = new ContactPipeline4({ solverOptions: { baumgarte: 0, iterations: 16 } })
  .addCollider(new HyperboxCollider4({ id: 'bar', participant: bar,
    halfExtents: [0.2, 1.5, 0.2, 0.2], material: { friction: 0 } }))
  .addCollider(new HyperboxCollider4({ id: 'block',
    halfExtents: [0.1, 0.1, 0.1, 0.1], material: { friction: 0 } }));

const frameDt = 1;
const budgetStops: ContactPipelineBudgetStop4[] = [];
const result = pipeline.stepWorldContinuous(world, frameDt, 1, {
  castOptions: { maxIterations: 96, distanceTolerance: 1e-10 },
  remainderPolicy: 'stop',
  remainderCheckEvaluations: 32,
  onBudgetStop(stop) {
    budgetStops.push(stop);
    if (stop.reason === 'remainder-check') return 1024;
  }
});
for (const event of result.substeps[0]!.events) {
  console.log(`Impact at ${event.time.toFixed(6)} s for pair ${event.pairId}`);
}
for (const stop of budgetStops) {
  const elapsed = frameDt - stop.remainingPoseDt;
  console.log(`At ${elapsed.toFixed(6)} s, ${stop.reason} reached its budget of ${stop.budget} for ${stop.pairIds.join(', ')}.`);
}
if (result.remainingPoseDt > 0) {
  const elapsed = frameDt - result.remainingPoseDt;
  console.log(`Stopped at ${elapsed.toFixed(6)} s with ${result.remainingPoseDt.toFixed(6)} s of pose time left.`);
}
