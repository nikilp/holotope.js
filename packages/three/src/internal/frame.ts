import { isHomogeneousProjection, type DisplayMap3D } from '@holotope/core';

// Deliberately absent from the package entry points. The showcase study
// owns the lifetime of these CPU buffers. No dependency on its scheduler.
export const fromWorld = Symbol('fromWorld');

export interface ProjectionRows {
  readonly display: Float32Array;
  readonly homogeneous: Float64Array;
  readonly valid: Uint8Array;
}

export function allocateRows(count: number): ProjectionRows {
  return {
    display: new Float32Array(count * 3),
    homogeneous: new Float64Array(count * 4),
    valid: new Uint8Array(count)
  };
}

export function projectRows(
  map: DisplayMap3D, world: Float64Array, count: number, rows: ProjectionRows
): void {
  map.projectPositions(world, count, rows.display);
  if (isHomogeneousProjection(map)) {
    map.projectHomogeneousPositions(world, count, rows.homogeneous, rows.valid);
  } else {
    rows.valid.fill(0);
  }
}
