import { fourierMagnitude, sampleProfile } from './model.js';
import { channelLength, channelStations, replayProfile, type Crossing } from './crossing.js';

function plot(
  canvas: HTMLCanvasElement,
  traces: Float64Array[],
  lo: number,
  hi: number,
  left: string,
  right: string,
  showGraded: boolean,
  stations?: readonly number[]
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
  if (stations) {
    c.strokeStyle = '#b5c2b5';
    c.setLineDash([2, 3]);
    for (const position of stations) {
      const x = Math.max(1, (position / channelLength) * w);
      c.beginPath();
      c.moveTo(x, top);
      c.lineTo(x, bottom);
      c.stroke();
    }
    c.setLineDash([]);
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
  const mode = document.querySelector<HTMLSelectElement>('#profile-mode')!;
  const replayOption = document.querySelector<HTMLOptionElement>('#replay-option')!;
  const context = document.querySelector<HTMLElement>('#profile-context')!;
  const longer = document.querySelector<HTMLButtonElement>('#longer')!;
  const approx = document.querySelector<HTMLSelectElement>('#approx')!;
  const span = document.querySelector<HTMLInputElement>('#span')!;
  const graded = document.querySelector<HTMLInputElement>('#graded')!;
  const profileCanvas = document.querySelector<HTMLCanvasElement>('#profile')!;
  const summary = notes.querySelector('summary')!;
  let crossing: Crossing | undefined;
  function draw() {
    if (!notes.open) return;
    const replay = mode.value === 'replay' ? crossing : undefined;
    const width = Number(span.value);
    const played = replay && replayProfile(replay);
    const profile = played ?? sampleProfile(approx.selectedIndex, width);
    const far = channelStations[channelStations.length - 2]!;
    approx.disabled = !!played;
    span.disabled = !!played;
    longer.hidden = !played;
    context.textContent = replay
      ? `Your start dial was ${replay.offset} and your rate was ${replay.rate}. The dashed trace holds your start dial and uses rate zero. The vertical marks are the pier (0) and the far lamp (${far}).`
      : 'The independent instrument is centred on zero. Use its slope and window controls to try a different comparison.';
    const traces = [profile.direct, profile.fixed, profile.graded];
    document.querySelector('#width')!.textContent = String(width);
    plot(
      profileCanvas,
      traces,
      -2,
      2,
      played ? '0 · Pier' : String(-width / 2),
      (played ? channelLength.toFixed(0) : ((0.5 - 1 / 512) * width).toFixed(2)) + ' units',
      graded.checked,
      played ? [0, far] : undefined
    );
    plot(
      document.querySelector('#spectrum')!,
      traces.map((v) => fourierMagnitude(v, 49)),
      0,
      1,
      '0',
      (48 / (played?.period ?? width)).toFixed(2) + ' cycles/unit',
      graded.checked
    );
    document.querySelector('#errors')!.textContent =
      'Maximum error · fixed ' +
      profile.fixedError.toExponential(2) +
      ' · corrected ' +
      profile.gradedError.toExponential(2);
  }
  notes.addEventListener('toggle', draw);
  for (const el of [mode, approx, span, graded]) el.addEventListener('input', draw);
  longer.addEventListener('click', () => {
    mode.value = 'centred';
    approx.value = '7/5';
    span.value = String(channelLength * 2);
    draw();
    span.focus();
  });
  new ResizeObserver(draw).observe(profileCanvas);
  if (location.hash === '#notebook') notes.open = true;
  document.querySelector<HTMLAnchorElement>('a[href="#notebook"]')!.addEventListener('click', () => {
    notes.open = true;
  });
  return (state: Crossing) => {
    crossing = { ...state };
    replayOption.disabled = false;
    mode.value = 'replay';
    graded.checked = true;
    notes.open = true;
    draw();
    summary.focus();
    notes.scrollIntoView({ block: 'start' });
  };
}
