import { MatN, symmetricEigenDecomposition, type Tetrahedralization } from '@holotope/core';
import { massPropertiesFromConvexBoundary4 } from '@holotope/physics';

// Input comes from a validated complete convex boundary. A flat or
// numerically unresolved direction must not produce a positive invariant.
export function measure(boundary: Tetrahedralization, revision: number, density = 1) {
  try {
    const { mass, volume, covarianceAtCenter } = massPropertiesFromConvexBoundary4(boundary, {
      density
    });
    const covariance = new MatN(
      4,
      covarianceAtCenter.data.map((x) => x / mass)
    );
    const scale = Math.max(...covariance.data.map(Math.abs));
    if (!(scale > 0 && Number.isFinite(scale))) throw Error('Invalid mass-normalized covariance');
    const normalized = new MatN(
      4,
      covariance.data.map((x) => x / scale)
    );
    const { values, maxResidual } = symmetricEigenDecomposition(normalized, { tolerance: 1e-14 });
    const min = values[0]!,
      max = values[3]!;
    if (!(min > Math.max(1e-12 * max, 10 * maxResidual))) throw Error('Covariance rank is unresolved');
    const logDet = 4 * Math.log(scale) + values.reduce((sum, v) => sum + Math.log(v), 0);
    return {
      status: 'full' as const,
      revision,
      volume,
      covariance,
      condition: max / min,
      logDet,
      isotropic: Math.exp((logDet - 2 * Math.log(volume)) / 8)
    };
  } catch (e) {
    return {
      status: 'indeterminate' as const,
      revision,
      reason: e instanceof Error ? e.message : String(e)
    };
  }
}
