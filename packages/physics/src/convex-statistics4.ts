import { MatN, symmetricEigenDecomposition } from '@holotope/core';
import type { MassProperties4 } from './mass-properties4.js';

/**
 * Recover the uniform coordinate covariance, its condition and log determinant,
 * and the dimensionless isotropic constant L from integrated 4D mass properties.
 * The isotropic constant is independent of uniform density. Throws if rank
 * cannot be resolved or the integrated principal moments are subnormal.
 *
 * @param properties - A full-dimensional solid integrated at constant positive density.
 * @returns Volume, normalized covariance, spectral condition, log determinant and L.
 */
export function convexStatistics4(
  properties: Pick<MassProperties4, 'volume' | 'mass' | 'covarianceAtCenter'>
) {
  const { volume, mass, covarianceAtCenter } = properties;
  if (
    covarianceAtCenter.n !== 4 ||
    !Number.isFinite(volume) ||
    volume <= 0 ||
    !Number.isFinite(mass) ||
    mass <= 0
  )
    throw Error('Expected finite positive volume, mass and a 4D covariance');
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
  // Dividing by mass cannot restore precision lost to underflow during integration.
  if (Math.min(volume, mass, min * scale, min * scale * mass) < 2 ** -1022)
    throw Error('Subnormal mass, volume or principal moment');
  const logDet = 4 * Math.log(scale) + values.reduce((sum, v) => sum + Math.log(v), 0);
  return {
    volume,
    covariance,
    condition: max / min,
    logDet,
    isotropic: Math.exp((logDet - 2 * Math.log(volume)) / 8)
  };
}
