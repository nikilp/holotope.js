import { VecN } from '@holotope/core';
import { gjkDistanceFromSimplex, type GjkSimplexVertexN, type GjkOptions } from './gjk.js';
import { createLinearCastPrefix, down, up } from './linear-cast-prefix.js';
import type { HyperplaneLinearCastOptionsN } from './linear-cast.js';
import { isBuiltInBox } from './hyperbox4.js';
import { GlomeSupportShapeN, type SupportShapeN } from './support-shape.js';

/** Identify one axis-aligned face whose three tangent intervals contain the
 * glome center's foot over the entire frozen translation. */
function interiorGlomeBoxSweep4(
  a: SupportShapeN, b: SupportShapeN, da: VecN, db: VecN, target: number, tolerance: number
) {
  const glomeFirst = a instanceof GlomeSupportShapeN;
  const glome = glomeFirst ? a : b;
  const box = glomeFirst ? b : a;
  if (!(glome instanceof GlomeSupportShapeN) || !isBuiltInBox(box) ||
      Object.getPrototypeOf(glome) !== GlomeSupportShapeN.prototype ||
      Object.hasOwn(glome, 'support') || !(glome.radius > 0) ||
      !box.halfExtents.every(h => Number.isFinite(h) && h > 0)) return;
  // Vertex mask bits below refer directly to positive world axes.
  if (!box.worldAxes().every((v, i) => v.data.every((x, j) => x === Number(i === j)))) return;

  const ballStep = glomeFirst ? da : db;
  const boxStep = glomeFirst ? db : da;
  const center = box.center;
  const local = glome.center.clone().sub(center);
  const relative = ballStep.clone().sub(boxStep);
  // Keep the numerical simplex and world-space witnesses away from scales
  // where their roundoff could consume the contact band. The actual interval
  // and sampled face checks below bound each arithmetic operation separately.
  const scale = Math.max(target, tolerance, glome.radius, ...box.halfExtents,
    ...[center, glome.center, da, db].flatMap(v => Array.from(v.data, Math.abs)));
  const witnessRoundoff = 32 * Number.EPSILON * scale + 32 * Number.MIN_VALUE;
  if (!(witnessRoundoff < tolerance / 2)) return;

  // Upper bound on side * (ballCenter - boxCenter) at t, using each
  // original displacement. Negating the opposite bound gives a lower bound.
  const upper = (axis: number, side: number, t: number) => {
    const ball = up(side * glome.center.data[axis]! + up(t * (side * ballStep.data[axis]!)));
    const block = down(side * center.data[axis]! + down(t * (side * boxStep.data[axis]!)));
    return up(ball - block);
  };
  const tangents: number[] = [];
  let face = -1;
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const u = local.data[i]!;
    const h = box.halfExtents[i]!;
    // A strict interior foot at both ends stays inside this tangent interval.
    if (Math.max(upper(i, 1, 0), upper(i, -1, 0), upper(i, 1, 1), upper(i, -1, 1)) < h) {
      tangents.push(i);
      continue;
    }
    if (face >= 0) return;
    face = i;
    sign = Math.sign(u);
  }
  if (face < 0) return;
  const h = box.halfExtents[face]!;
  const minGap = (t: number) => down(down(-upper(face, -sign, t) - h) - glome.radius);
  const maxGap = (t: number) => up(up(upper(face, sign, t) - h) - glome.radius);
  const rate = sign * relative.data[face]!;
  return { glomeFirst, glome, box, face, sign, tangents, h, local, minGap, maxGap, rate, witnessRoundoff };
}

/** An already-consumed contact cannot produce a new impact while its signed
 * face gap stays affine and strictly increases. A shallow starting overlap
 * is permitted here; this is a pipeline event decision, not a safe prefix. */
export function recedingGlomeBoxFace4(
  a: SupportShapeN, b: SupportShapeN, da: VecN, db: VecN, tolerance: number, slop: number
): boolean {
  const sweep = interiorGlomeBoxSweep4(a, b, da, db, 0, tolerance);
  if (!sweep || !(down(sweep.rate) > sweep.witnessRoundoff) || !Number.isFinite(sweep.maxGap(1))) return false;
  // Allow for separately rounded body poses at an intermediate event. Stay
  // outside the box core and within the solver's already-handled penetration.
  const floor = down(sweep.minGap(0) - sweep.witnessRoundoff);
  return floor > -sweep.glome.radius && floor >= -slop && sweep.maxGap(0) <= tolerance;
}

/** Seed GJK with four real box vertices opposite the glome's facing pole.
 * The regular cast still certifies advancement on the original support maps. */
export function glomeBoxFaceImpact4(
  a: SupportShapeN, b: SupportShapeN, da: VecN, db: VecN,
  options: Required<HyperplaneLinearCastOptionsN> & { gjkOptions: GjkOptions },
  move: (time: number) => readonly [SupportShapeN, SupportShapeN]
) {
  const { targetDistance: target, distanceTolerance: tolerance, speedTolerance, timeTolerance } = options;
  const sweep = interiorGlomeBoxSweep4(a, b, da, db, target, tolerance);
  if (!sweep) return;
  const { glomeFirst, glome, box, face, sign, tangents, h, local } = sweep;
  const closingSpeed = -sweep.rate;
  if (!(down(sweep.minGap(0) - target) > tolerance) ||
      !(closingSpeed > speedTolerance + sweep.witnessRoundoff)) return;

  const outward = VecN.basis(4, face).multiplyScalar(sign);
  const inward = outward.clone().multiplyScalar(-1);
  const normal = glomeFirst ? outward : inward;
  const initialGap = sign * local.data[face]! - box.halfExtents[face]! - glome.radius;
  const crossing = (initialGap - target) / closingSpeed;
  const time = Math.min(1, crossing);
  if (!(time > timeTolerance) || crossing - 1 > timeTolerance) return;

  // The plane supplies an upper bound on distance here only because the
  // projected foot is interior. Check the proposed pose against the band.
  const minGap = sweep.minGap(time);
  const excess = up(sweep.maxGap(time) - target);
  if (!(excess <= tolerance && up(target - minGap) <= tolerance)) return;
  // The rounded crossing is only a proposal. When clamping, bound the
  // remaining gap by the least travel over the caller's extra time window.
  if (crossing > 1 && excess > down(down(closingSpeed) * timeTolerance)) return;
  // Both endpoints strictly outside the target certify this entire affine
  // sweep, even when the sampled endpoint is inside the contact band.
  const safeTime = time === 1 && minGap > target
    ? 1 : Math.min(time, createLinearCastPrefix(a, b, da, db, target)(normal, 0));
  if (!(safeTime > 0)) return;
  const [movedA, movedB] = move(time);
  const ball = glomeFirst ? movedA : movedB;
  const block = glomeFirst ? movedB : movedA;
  const foot = ball.center.clone().sub(block.center);
  // Sorting unit-cube coordinates selects the face tetrahedron containing
  // the foot. Walk from its all-low corner, raising one mask bit at a time.
  const fraction = (i: number) => foot.data[i]! / box.halfExtents[i]!;
  const order = [...tangents].sort((i, j) => fraction(j) - fraction(i));
  const pole = ball.support(inward);
  let mask = sign > 0 ? 1 << face : 0;
  const corner = (): GjkSimplexVertexN => {
    const vertex = block.resolveFeature!(mask)!;
    const [left, right] = glomeFirst ? [pole, vertex] : [vertex, pole];
    return { point: left.point.clone().sub(right.point), pointA: left.point, pointB: right.point,
      featureA: left.featureId, featureB: right.featureId };
  };
  const simplex = [corner()];
  for (const i of order) {
    mask |= 1 << i;
    simplex.push(corner());
  }
  const query = gjkDistanceFromSimplex(movedA, movedB, { ...options.gjkOptions, absoluteTolerance: tolerance, maxIterations: 1 }, simplex);
  // A projection that needed other smooth supports could yield an interior
  // glome witness. Only accept a simplex on the original pole and face.
  if (query.status === 'iteration-limit' || !query.simplex.every(v => simplex.includes(v)) ||
      !(query.closestPointA.distanceTo(query.closestPointB) <= target + tolerance)) return;
  const facePoint = ball.center.clone();
  facePoint.data[face] = block.center.data[face]! + sign * h;
  const pointOnGlome = glomeFirst ? query.closestPointA : query.closestPointB;
  const pointOnBox = glomeFirst ? query.closestPointB : query.closestPointA;
  if (!(pointOnGlome.distanceTo(pole.point) <= tolerance &&
        pointOnBox.distanceTo(facePoint) <= tolerance)) return;
  return { time, safeTime, normal, query, initialGap, closingSpeed };
}
