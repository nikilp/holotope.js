import type { ParallelSection4 } from '@holotope/core';
import type { Experiment, Measured } from './model.js';

function save(file: Blob, suffix: string) {
  const link = document.createElement('a');
  link.download = 'holotope-measurement.' + suffix;
  link.href = URL.createObjectURL(file);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export function exportRun(
  pair: Experiment,
  cut: ParallelSection4,
  state: { sliced: string; [key: string]: unknown }
) {
  const summarize = (side: Measured) => ({
    volume: side.body.stats.volume,
    integrated: side.integral,
    relativeError: side.error,
    isotropic: side.body.stats.isotropic,
    condition: side.body.stats.condition,
    covariance: Array.from(side.body.stats.covariance.data),
    slabs: side.slabs,
    worldVerticesIncludingHelpers: Array.from(side.world),
    tetrahedra: Array.from(side.body.boundary.indices),
    tetrahedronToFacet: Array.from(side.tetToCell)
  });
  const n = cut.triangles;
  const result = {
    format: 'holotope-measurement-v1',
    indexBase: 0,
    state,
    product: pair.product,
    productBySlices: pair.bySlices,
    primal: summarize(pair.primal),
    polar: summarize(pair.polar),
    section: {
      sampleHeight: cut.offset,
      triangles: n,
      xyzw: Array.from(cut.points.subarray(0, 12 * n)),
      owners: Array.from(cut.owners.subarray(0, n)),
      edgeVertices: Array.from(cut.edgeVertices.subarray(0, 6 * n)),
      edgeParameters: Array.from(cut.edgeParameters.subarray(0, 3 * n))
    }
  };
  save(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }), 'json');
}

export function exportChart(pair: Experiment) {
  const lines = ['body,w,section_volume_3d,integral_4d,direct_4d'];
  for (const key of ['primal', 'polar'] as const) {
    const m = pair[key];
    for (const v of m.curve)
      lines.push([key, v.w, v.volume, m.integral, m.body.stats.volume].join(','));
  }
  save(new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' }), 'csv');
}

export function exportImage(
  views: HTMLCanvasElement[],
  graph: HTMLCanvasElement,
  pair: Experiment,
  names: readonly string[],
  height: number,
  volume: number,
  pin: number,
  caption: string
) {
  const canvas = document.createElement('canvas');
  canvas.width = 2400;
  canvas.height = 1550;
  const c = canvas.getContext('2d')!;
  c.scale(2, 2);
  c.fillStyle = '#0d1420';
  c.fillRect(0, 0, 1200, 775);
  function label(text: string, x: number, y: number, color = '#edf4ff', font = '16px system-ui') {
    c.fillStyle = color;
    c.font = font;
    c.fillText(text, x, y);
  }
  function fit(img: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
    const scale = Math.min(w / img.width, h / img.height);
    c.drawImage(
      img,
      x + (w - img.width * scale) / 2,
      y + (h - img.height * scale) / 2,
      img.width * scale,
      img.height * scale
    );
  }
  label('Holotope   /   4D measurement lab', 36, 44, '#edf4ff', 'bold 22px system-ui');
  label(caption, 36, 74, '#b2c2db');
  c.textAlign = 'center';
  views.forEach((el, i) => {
    const center = 208 + i * 392;
    label(
      [
        names[0] + ' · Facet ' + (pin + 1),
        'Section · w = ' + height.toFixed(4),
        names[1] + ' · Vertex ' + (pin + 1)
      ][i]!,
      center,
      122,
      '#ffd192'
    );
    fit(el, center - 196, 98, 392, 335);
  });
  c.textAlign = 'left';
  label('Section volume · V₃ = ' + volume.toFixed(6), 36, 470);
  fit(graph, 20, 480, 620, 245);
  label('4D volume', 690, 470);
  label('Source K', 880, 470, '#68e4ce');
  label('Polar K°', 1032, 470, '#baa7ff');
  const a = pair.primal,
    b = pair.polar;
  for (const [i, field] of ['By slices', 'Direct', 'Rel. error'].entries()) {
    const y = 515 + i * 42;
    label(field, 690, y, '#b2c2db');
    [a, b].forEach((v, k) =>
      label(
        [v.integral.toFixed(7), v.body.stats.volume.toFixed(7), v.error.toExponential(3)][i]!,
        880 + 152 * k,
        y,
        '#edf4ff',
        '16px monospace'
      )
    );
  }
  label('Volume product     ' + pair.product.toFixed(8), 690, 666, '#ffd192', '20px system-ui');
  label(
    'K = source   ·   K° = polar   ·   Gold links a facet and its polar vertex.',
    36,
    745,
    '#a2b2c8',
    '14px system-ui'
  );
  canvas.toBlob((blob) => {
    if (blob) save(blob, 'png');
  }, 'image/png');
}
