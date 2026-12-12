import { CoordinateProjection, PerspectiveProjection, type CellComplex,
  type DisplayMap3D, type TransformN } from '@holotope/core';
import { SlicedComplex3D } from '@holotope/three';
import {
  allocateRows, fromWorld, projectRows, type ProjectionRows
} from '../../../../packages/three/src/internal/frame.js';
import { BridgeUpdates, type Product } from './updates.js';

// A hidden product may keep picking data from a much older generation. Two
// alternating slots alone would overwrite it. Reuse only unreferenced slots.
class Pool<T> {
  private slots: T[] = [];
  private held = new Map<Product, T>();

  take(create: () => T, staging: readonly T[] = []): T {
    const busy = new Set([...this.held.values(), ...staging]);
    const slot = this.slots.find(s => !busy.has(s));
    if (slot) return slot;
    const fresh = create();
    this.slots.push(fresh);
    return fresh;
  }

  bind(product: Product, slot: T | undefined): void {
    if (slot) this.held.set(product, slot);
    else this.held.delete(product);
  }

  clear(): void {
    this.slots.length = 0;
    this.held.clear();
  }
}

/**
 * Study only. The driver is the sole writer to these fixed-topology products.
 * Resolve intersections synchronously in read(); retain IDs/coordinates, not
 * charts or face indices. No implicit cache across independent update calls.
 */
export class SharedFrame extends BridgeUpdates {
  private worlds = new Pool<Float64Array>();
  private projections = new Pool<ProjectionRows>();
  private world: Float64Array | undefined;
  private token = {};
  private busy = false;
  private disposed = false;

  constructor(source: CellComplex, products: readonly Product[], private readonly pairMaps = false) {
    super(source, products);
  }

  get stamp(): object { return this.token; }

  private guard(): void {
    if (this.disposed) throw new Error('Bridge frame disposed');
    if (this.busy) throw new Error('Bridge frame in use');
  }

  override update(pose: TransformN, revision?: number): boolean {
    this.guard();
    this.busy = true;
    try {
      return super.update(pose, revision);
    } finally {
      this.busy = false;
    }
  }

  read<T>(stamp: object, product: Product, resolve: () => T): T {
    this.guard();
    if (stamp !== this.token || !this.current(product)) throw new Error('Stale bridge frame');
    this.busy = true;
    try {
      return resolve();
    } finally {
      this.busy = false;
    }
  }

  protected override refresh(pose: TransformN, dirty: Product[], moved: boolean): void {
    this.token = {};
    if (!dirty.length) {
      if (moved) this.world = undefined;
      return;
    }
    const { positions, vertexCount } = this.source;
    let world = this.world;
    if (moved || !world) {
      world = this.worlds.take(() => new Float64Array(positions.length));
      pose.applyToPositions(positions, world, vertexCount);
    }

    // Stage only identical built-in maps *in this refresh*. A changed
    // projection does not invalidate the world or the other map's witnesses.
    const pairs = new Map<DisplayMap3D, ProjectionRows>();
    if (this.pairMaps) {
      const seen = new Set<DisplayMap3D>();
      for (const product of dirty) {
        if (product instanceof SlicedComplex3D) continue;
        const map = product.projection;
        if (!(map instanceof PerspectiveProjection || map instanceof CoordinateProjection)) continue;
        if (seen.has(map) && !pairs.has(map)) {
          const rows = this.projections.take(() => allocateRows(vertexCount), [...pairs.values()]);
          projectRows(map, world, vertexCount, rows);
          pairs.set(map, rows);
        }
        seen.add(map);
      }
    }
    for (const product of dirty) {
      if (product instanceof SlicedComplex3D) {
        product[fromWorld](world, pose);
      } else {
        const rows = pairs.get(product.projection);
        product[fromWorld](world, rows);
        this.projections.bind(product, rows);
        this.worlds.bind(product, world);
      }
    }
    this.world = world;
  }

  dispose(): void {
    if (this.disposed) return;
    this.guard();
    this.disposed = true;
    this.world = undefined;
    this.worlds.clear();
    this.projections.clear();
    for (const product of this.products) product.dispose();
  }
}
