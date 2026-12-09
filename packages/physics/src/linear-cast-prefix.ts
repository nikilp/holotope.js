import { Rotor4, rotationMatrix, type VecN } from '@holotope/core';
import { isBuiltInBox } from './hyperbox4.js';
import {
  GlomeSupportShapeN,
  RoundedSupportShapeN,
  TransformedSupportShapeN,
  supportShapeVerticesN,
  type SupportShapeN
} from './support-shape.js';

interface Interval {
  readonly lower: number;
  readonly upper: number;
}

type ProjectionUpper = (direction: readonly Interval[]) => number;

const float = new Float64Array(1);
const bits = new BigUint64Array(float.buffer);

/** Round one Float64 operation outward, including at underflow. */
export function up(value: number): number {
  if (value === -Infinity) return -Number.MAX_VALUE;
  if (!Number.isFinite(value)) return value;
  if (value === 0) return Number.MIN_VALUE;
  float[0] = value;
  bits[0] = bits[0]! + (value > 0 ? 1n : -1n);
  return float[0]!;
}

export function down(value: number): number {
  return -up(-value);
}

function dotUpper(direction: readonly Interval[], point: ArrayLike<number>, sign = 1): number {
  let sum = 0;
  for (let i = 0; i < direction.length; i++) {
    const coordinate = sign * point[i]!;
    const component = direction[i]!;
    const bound = coordinate < 0 ? component.lower : component.upper;
    if (coordinate !== 0 && bound !== 0) sum = up(sum + up(coordinate * bound));
  }
  return sum;
}

function normUpper(direction: readonly Interval[]): number {
  let squared = 0;
  for (const component of direction) {
    const magnitude = Math.max(Math.abs(component.lower), Math.abs(component.upper));
    if (magnitude !== 0) squared = up(squared + up(magnitude * magnitude));
  }
  if (squared === 0) return 0;
  const root = up(Math.sqrt(squared));
  // Verify the square root's outward direction instead of relying on the
  // platform's last bit. The squared sum was already rounded up.
  if (down(root * root) >= squared) return root;
  const wider = up(root);
  return down(wider * wider) >= squared ? wider : Infinity;
}

/** A Rotor4 matrix column is a signed permutation of the left quaternion
 * multiplied by the right quaternion. Each coefficient is a sum of four
 * products. Enclose the conversion's rounding as well as the later dot. */
function rotorMatrixError(rotation: Rotor4): number {
  const left = Math.max(...rotation.left.map(Math.abs));
  const right = Math.max(...rotation.right.map(Math.abs));
  return up(up(32 * Number.EPSILON * left) * right + 16 * Number.MIN_VALUE);
}

function projectionUpper(shape: SupportShapeN): ProjectionUpper | undefined {
  // These analytic branches apply only to the built-in maps. Custom maps
  // can certify a projection through a complete vertex enumeration.
  if (isBuiltInBox(shape)) {
    if (!shape.halfExtents.every(extent => Number.isFinite(extent) && extent > 0)) return undefined;
    const center = shape.center.data;
    const axes = shape.worldAxes();
    return direction => {
      let bound = dotUpper(direction, center);
      for (let i = 0; i < axes.length; i++) {
        const axis = axes[i]!.data;
        const magnitude = Math.max(dotUpper(direction, axis), dotUpper(direction, axis, -1));
        bound = up(bound + up(magnitude * shape.halfExtents[i]!));
      }
      return bound;
    };
  }
  if (shape instanceof GlomeSupportShapeN && shape.support === GlomeSupportShapeN.prototype.support) {
    const radius = shape.radius;
    if (!Number.isFinite(radius) || radius < 0) return undefined;
    return direction => up(dotUpper(direction, shape.center.data) + up(radius * normUpper(direction)));
  }
  if (shape instanceof RoundedSupportShapeN && shape.support === RoundedSupportShapeN.prototype.support) {
    const margin = shape.margin;
    if (!Number.isFinite(margin) || margin < 0) return undefined;
    const core = projectionUpper(shape.source);
    if (core) return direction => up(core(direction) + up(margin * normUpper(direction)));
  }
  if (shape instanceof TransformedSupportShapeN && shape.support === TransformedSupportShapeN.prototype.support) {
    const local = projectionUpper(shape.source);
    if (local) {
      const rotation = shape.transform.rotation;
      const columns = rotationMatrix(rotation).transpose().data;
      const error = rotation instanceof Rotor4 ? rotorMatrixError(rotation) : 0;
      return direction => {
        // The coefficient error in each column contributes at most
        // error * ||direction||₁ to the whole local component.
        const margin = error === 0 ? 0 : up(error * direction.reduce((sum, component) =>
          up(sum + Math.max(Math.abs(component.lower), Math.abs(component.upper))), 0));
        const localDirection = direction.map((_, i) => {
          const column = columns.subarray(i * shape.dim, (i + 1) * shape.dim);
          return {
            lower: down(-dotUpper(direction, column, -1) - margin),
            upper: up(dotUpper(direction, column) + margin)
          };
        });
        return up(dotUpper(direction, shape.transform.position.data) + local(localDirection));
      };
    }
  }
  const vertices = supportShapeVerticesN(shape);
  if (!vertices) return undefined;
  return direction => {
    let maximum = -Infinity;
    for (const vertex of vertices) maximum = Math.max(maximum, dotUpper(direction, vertex.point.data));
    return maximum;
  };
}

/** Prove an extension of an already safe interval using one fixed direction.
 * The lower bound on the gap is affine over the two original translations. */
export function createLinearCastPrefix(
  shapeA: SupportShapeN,
  shapeB: SupportShapeN,
  deltaA: VecN,
  deltaB: VecN,
  targetDistance: number
): (axis: VecN, start: number) => number {
  const supportA = projectionUpper(shapeA);
  const supportB = projectionUpper(shapeB);
  if (!supportA || !supportB) return (_axis, start) => start;

  return (axis, start) => {
    const direction = Array.from(axis.data, coordinate => ({ lower: coordinate, upper: coordinate }));
    const opposite = direction.map(({ lower, upper }) => ({ lower: -upper, upper: -lower }));
    const target = targetDistance === 0 ? 0 : up(targetDistance * normUpper(direction));
    const originGap = down(down(-supportA(opposite) - supportB(direction)) - target);
    // Bound both original displacements before subtracting. A rounded
    // relative displacement would lose information under common motion.
    const rate = down(-dotUpper(opposite, deltaA.data) - dotUpper(direction, deltaB.data));
    if (!Number.isFinite(originGap) || !Number.isFinite(rate)) return start;
    if (rate >= 0) {
      return down(originGap + down(start * rate)) > 0 ? 1 : start;
    }
    return Math.max(start, Math.min(1, down(originGap / -rate)));
  };
}
