import type { Solid, Study } from './model.js';

function record(solid: Solid) {
  return {
    vertices: Array.from(solid.positions),
    volume: solid.stats.volume,
    moment: Array.from(solid.stats.covarianceAtCenter.data),
    inertiaVolume: solid.ellipsoid.volume,
    isotropic: solid.metrics.isotropic
  };
}

export function save(s: Study, view: object) {
  const { spectrum } = s;
  const experiment = {
    format: 'holotope/polar-lab/2',
    convention:
      'Row-major matrices; packed xyzw. Pre-shear slabs |normal · x| ≤ bound. Signed one-based slab IDs. Shear x += shear*w; polar w -= shear*x. Unit density.',
    family: s.family,
    radius: s.t / 100,
    shear: s.shear,
    planes: s.planes,
    body: record(s.left),
    polar: record(s.right),
    facetSources: s.facetSources,
    vertexSources: s.vertexSources,
    product: s.product,
    volumeReference: s.volumeReference,
    inertiaProduct: s.inertiaProduct,
    inertiaReference: s.inertiaReference,
    reference: spectrum.reference,
    ratios: Array.from(spectrum.ratios),
    directionsByColumn: Array.from(spectrum.directions.data),
    residual: spectrum.maxResidual,
    axisRatios: s.samples,
    view
  };
  const link = document.createElement('a');
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(experiment, null, 2)], { type: 'application/json' })
  );
  link.download = 'polar-' + s.family + '-' + s.t + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
