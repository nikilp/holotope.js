import { CoordinateProjection, HyperplaneSlice4, PerspectiveProjection, Rotor4,
  type CellComplex, type TransformN } from '@holotope/core';
import { SlicedComplex3D, type ProjectedEdges3D, type ProjectedSurface3D } from '@holotope/three';
import type { Object3D } from 'three';

export type Product = ProjectedEdges3D | ProjectedSurface3D | SlicedComplex3D;

export function visible(object: Object3D): boolean {
  for (let node: Object3D | null = object; node; node = node.parent) {
    if (!node.visible) return false;
  }
  return true;
}

// Compare the actual backend coefficients: converting a rotor to a matrix
// would also change the operation order at the snap band.
function poseKey(pose: TransformN): number[] {
  const r = pose.rotation;
  return r instanceof Rotor4
    ? [...r.left, ...r.right, ...pose.position.data]
    : [...r.data, ...pose.position.data];
}

function same(a: readonly unknown[] | undefined, b: readonly unknown[]): boolean {
  return !!a && a.length === b.length && a.every((value, i) => Object.is(value, b[i]));
}

function mapKey(product: Product): unknown[] {
  const map = product.projection;
  const key: unknown[] = [map];
  if (map instanceof PerspectiveProjection) key.push(map.viewDistance, map.epsilon);
  else if (map instanceof CoordinateProjection) key.push(...map.axes);
  if (product instanceof SlicedComplex3D) {
    const s = product.slice;
    key.push(s.offset, ...s.normal.data, ...s.basis[0], ...s.basis[1], ...s.basis[2]);
    key.push(s.signedDistance);
  }
  return key;
}

/**
 * One fixed-topology R4 source. The small authored demo can afford to check
 * the actual coordinates. Large, editable studies pass a monotonic revision
 * instead (including for writes into the same Float64Array).
 */
export class BridgeUpdates {
  private readonly positions: Float64Array;
  private readonly count: number;
  private snapshot?: Float64Array;
  private pose: number[] | undefined;
  private revision: number | undefined;
  private keys = new Map<Product, unknown[]>();

  constructor(readonly source: CellComplex, readonly products: readonly Product[]) {
    this.positions = source.positions;
    this.count = source.vertexCount;
    this.validate();
  }

  protected current(product: Product): boolean {
    this.validate();
    return visible(product.object) && same(this.keys.get(product), mapKey(product)) &&
      (this.revision !== undefined || !!this.snapshot?.every((x, i) => Object.is(this.positions[i], x)));
  }

  private validate(): void {
    if (this.source.ambientDim !== 4 || this.source.positions !== this.positions ||
        !(this.positions instanceof Float64Array) || this.positions.length !== 4 * this.count ||
        this.products.some(p => p.complex !== this.source ||
          (p.projection && p.projection.fromDim !== 4))) {
      throw new Error('Bridge: incompatible source, projection or layout; rebuild products');
    }
  }

  update(pose: TransformN, revision?: number): boolean {
    this.validate();
    if (pose.dim !== 4) throw new Error('Bridge: expected R4 pose');
    if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 0 ||
        (this.revision !== undefined && revision < this.revision))) {
      throw new Error('Bridge: invalid or stale source revision');
    }
    const values = poseKey(pose);
    const edited = revision !== this.revision || (revision === undefined &&
      (!this.snapshot || this.snapshot.some((value, i) => !Object.is(value, this.positions[i]))));
    const moved = edited || !same(this.pose, values);
    const next = new Map<Product, unknown[]>();
    const dirty: Product[] = [];
    for (const product of this.products) {
      if (!visible(product.object)) continue;
      const key = mapKey(product);
      // A custom distance function can depend on mutable closure state.
      const customDistance = product instanceof SlicedComplex3D &&
        product.slice.signedDistance !== HyperplaneSlice4.prototype.signedDistance;
      const map = product.projection;
      const unknownMap = map && !(map instanceof PerspectiveProjection || map instanceof CoordinateProjection);
      if (moved || customDistance || unknownMap || !same(this.keys.get(product), key)) dirty.push(product);
      next.set(product, key);
    }
    const changed = dirty.length > 0 || next.size !== this.keys.size;
    if (changed || moved) {
      try {
        this.refresh(pose, dirty, moved);
      } catch (error) {
        // A custom projection or distance can throw partway through. Never
        // allow picks or a later no-op to treat partial products as current.
        this.keys.clear();
        this.pose = undefined;
        throw error;
      }
    }
    if (revision === undefined && edited) {
      this.snapshot ??= new Float64Array(this.positions.length);
      this.snapshot.set(this.positions);
    }
    this.pose = values;
    this.keys = next;
    this.revision = revision;
    return changed;
  }

  protected refresh(pose: TransformN, dirty: Product[], _moved: boolean): void {
    for (const product of dirty) product.update(pose);
  }
}
