import { fourierMagnitude, sampleProfile } from './model.js';

function plot(
  canvas: HTMLCanvasElement,
  traces: Float64Array[],
  lo: number,
  hi: number,
  left: string,
  right: string,
  showGraded: boolean
) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  const c = canvas.getContext('2d')!;
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  const top = 8,
    bottom = h - 23;
  c.strokeStyle = '#405956';
  c.lineWidth = 1;
  for (const fraction of [0, 0.5, 1]) {
    const y = top + (bottom - top) * fraction;
    c.beginPath();
    c.moveTo(0, y);
    c.lineTo(w, y);
    c.stroke();
  }
  for (const [j, values] of traces.entries()) {
    if (j === 2 && !showGraded) continue;
    c.strokeStyle = ['#f1e7cf', '#ffbd77', '#9ae0d8'][j]!;
    c.lineWidth = j === 0 ? 2.4 : 1.8;
    c.setLineDash([[], [6, 4], [1, 4]][j]!);
    c.beginPath();
    values.forEach((v, i) => {
      const x = (i * w) / (values.length - 1),
        y = bottom - ((v - lo) * (bottom - top)) / (hi - lo);
      if (i === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    });
    c.stroke();
  }
  c.fillStyle = '#cad8d1';
  c.font = '11px system-ui';
  c.fillText(left, 0, h - 4);
  c.textAlign = 'right';
  c.fillText(right, w, h - 4);
}

export function setupNotebook() {
  const notes = document.querySelector<HTMLDetailsElement>('#notebook')!;
  const approx = document.querySelector<HTMLSelectElement>('#approx')!;
  const span = document.querySelector<HTMLInputElement>('#span')!;
  const graded = document.querySelector<HTMLInputElement>('#graded')!;
  function draw() {
    if (!notes.open) return;
    const width = Number(span.value),
      profile = sampleProfile(approx.selectedIndex, width);
    const traces = [profile.direct, profile.fixed, profile.graded];
    document.querySelector('#width')!.textContent = String(width);
    plot(
      document.querySelector('#profile')!,
      traces,
      -2,
      2,
      String(-width / 2),
      ((0.5 - 1 / 512) * width).toFixed(2) + ' units',
      graded.checked
    );
    plot(
      document.querySelector('#spectrum')!,
      traces.map((v) => fourierMagnitude(v, 49)),
      0,
      1,
      '0',
      (48 / width).toFixed(2) + ' cycles/unit',
      graded.checked
    );
    document.querySelector('#errors')!.textContent =
      'Maximum error · fixed ' +
      profile.fixedError.toExponential(2) +
      ' · corrected ' +
      profile.gradedError.toExponential(2);
  }
  notes.addEventListener('toggle', draw);
  for (const el of [approx, span, graded]) el.addEventListener('input', draw);
  new ResizeObserver(draw).observe(document.querySelector('#profile')!);
  if (location.hash === '#notebook') notes.open = true;
  document.querySelector<HTMLAnchorElement>('a[href="#notebook"]')!.addEventListener('click', () => {
    notes.open = true;
  });
}
