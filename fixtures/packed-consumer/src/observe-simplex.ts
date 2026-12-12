import { CellComplex, CoordinateProjection } from '@holotope/core';
import {
  createSourceCellReferenceN, createSourceSimplexReferenceN,
  fitSourceSimplexCoordinateToObservationsN, type SourceSimplexProjectionObservationN
} from '@holotope/core/representation';

// One 4-simplex, observed in known units. A repeat cannot recover w.
export function observeSimplex(): void {
  const group = { dim: 4, kind: 'simplex' as const, verticesPerCell: 5,
    indices: Uint32Array.of(0, 1, 2, 3, 4) };
  const source = new CellComplex(4, Float64Array.of(
    0,0,0,0, 1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1
  ), [group]);
  const ref = createSourceSimplexReferenceN(createSourceCellReferenceN(source, group, 0));
  const xyz: SourceSimplexProjectionObservationN = {
    key: 'xyz', projection: new CoordinateProjection({ fromDim: 4, axes: [0, 1, 2] }),
    targetPoint: [0.20, 0.12, 0.08]
  };
  const xyw: SourceSimplexProjectionObservationN = {
    key: 'xyw', projection: new CoordinateProjection({ fromDim: 4, axes: [0, 1, 3] }),
    targetPoint: [0.20, 0.12, 0.18]
  };
  const duplicate = fitSourceSimplexCoordinateToObservationsN(ref, [xyz, { ...xyz, key: 'repeat' }]);
  if (duplicate.kind === 'unavailable' || duplicate.observationRank !== 3 ||
      duplicate.determination === 'unique') throw new Error('Lost an unconstrained axis');
  const fit = fitSourceSimplexCoordinateToObservationsN(ref, [xyz, xyw]);
  if (fit.kind === 'unavailable' || fit.determination !== 'unique' ||
      fit.consistency !== 'compatible' || fit.observationRank !== 4 ||
      Math.abs(fit.ambientPoint.data[3]! - 0.18) > 1e-12) throw new Error('Bad XYW lift');
  const conflict = fitSourceSimplexCoordinateToObservationsN(ref, [
    xyz, { ...xyw, targetPoint: [0.32, 0.12, 0.18] }
  ]);
  if (conflict.kind === 'unavailable' || conflict.consistency !== 'conflicting') {
    throw new Error('Disagreement on x went unreported');
  }
}
