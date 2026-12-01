import { checkSignal, lampAt, mismatch, newCrossing, tolerance } from './crossing.js';
import { paintHarbour } from './harbour.js';
import { setupNotebook } from './notebook.js';

const canvas = document.querySelector<HTMLCanvasElement>('#harbour')!;
const dial = document.querySelector<HTMLInputElement>('#dial')!;
const act = document.querySelector<HTMLButtonElement>('#act')!;
const reset = document.querySelector<HTMLButtonElement>('#reset')!;
const hint = document.querySelector<HTMLElement>('#hint')!;
const showCrossing = setupNotebook();
const set = (id: string, text: string) => {
  document.getElementById(id)!.textContent = text;
};
let state = newCrossing();
let progress = 0,
  frame = 0;

function update() {
  const pier = state.stage === 'pier',
    arrived = state.stage === 'arrived';
  const value = pier ? state.offset : state.rate;
  dial.min = pier ? '0' : '-4';
  dial.max = pier ? '12' : '4';
  dial.value = String(value);
  set('dial-value', String(value));
  set('dial-label', pier ? 'Starting dial' : 'Rate of change');
  set('low', pier ? 'Earlier' : 'Slower');
  set('high', pier ? 'Later' : 'Faster');
  set('step', pier ? 'Pier · 1 of 2' : arrived ? 'Crossing complete' : 'Channel · 2 of 2');
  set(
    'task',
    pier
      ? 'Match the pier light'
      : arrived
        ? 'The ferry has a way home'
        : 'Carry the match across the bay'
  );
  set(
    'guide',
    pier
      ? 'Move the dial until the amber light sits inside the pale ring. This sets the starting point for every beacon.'
      : arrived
        ? 'One setting placed the first light. The second kept the lights in step all the way to the island.'
        : 'The first light still matches. Farther out, the lights drift. Adjust how fast the hidden dial turns with distance, then send the ferry.'
  );
  canvas.setAttribute(
    'aria-label',
    arrived
      ? 'The beacons match the record and the ferry can cross to the island.'
      : 'Pale rings show the recorded heights. Amber diamonds show your lamps. ' +
          (pier ? 'The highlighted light is at the pier.' : 'All eight channel markers are visible.')
  );
  reset.hidden = pier;
  reset.textContent = arrived ? 'Play again' : 'Start over';
  document.querySelector<HTMLElement>('#tuning')!.hidden = arrived;
  act.textContent = pier ? 'Check the pier light' : arrived ? 'Why did the far lamps line up?' : 'Send the ferry';
  if (arrived) hint.textContent = '';
  else if (mismatch(state) <= tolerance)
    hint.textContent = pier ? 'Pier light aligned.' : 'The whole channel is aligned.';
  else if (pier)
    hint.textContent =
      lampAt(state, 0).lamp > lampAt(state, 0).record
        ? 'Amber is above the ring.'
        : 'Amber is below the ring.';
  else hint.textContent = 'The outer lights are still slipping.';
  paintHarbour(canvas, state, progress);
}

function restart() {
  cancelAnimationFrame(frame);
  progress = 0;
  state = newCrossing();
  update();
  dial.focus();
}
dial.addEventListener('input', () => {
  if (state.stage === 'pier') state.offset = Number(dial.value);
  if (state.stage === 'channel') state.rate = Number(dial.value);
  update();
});
act.addEventListener('click', () => {
  if (state.stage === 'arrived') {
    showCrossing(state);
    return;
  }
  const next = checkSignal(state);
  if (next === state.stage) {
    hint.textContent =
      state.stage === 'pier'
        ? 'Still off at the pier. Try one click ' + (state.offset < 6 ? 'later.' : 'earlier.')
        : 'The ferry is holding. Try a ' + (state.rate < 2 ? 'faster' : 'slower') + ' rate.';
    return;
  }
  state.stage = next;
  update();
  if (next === 'channel') {
    dial.focus();
    return;
  }
  const start = performance.now();
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function travel(now: number) {
    progress = reduced ? 1 : Math.min(1, (now - start) / 2300);
    paintHarbour(canvas, state, progress);
    if (progress < 1) frame = requestAnimationFrame(travel);
  }
  travel(start);
});
reset.addEventListener('click', restart);
new ResizeObserver(() => paintHarbour(canvas, state, progress)).observe(canvas);
update();
