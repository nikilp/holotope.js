import { createLatchTrial, stepTicks, verticesAt, visibleEvent, type Blade, type Point4 } from './latch.js';

const button = (id: string) => document.querySelector<HTMLButtonElement>(`#${id}`)!;
const play = button('play');
const reveal = button('reveal');
const time = document.querySelector<HTMLInputElement>('#time')!;
const timeValue = document.getElementById('time-value')!;
const xyz = document.getElementById('xyz')!;
const hiddenPlot = document.getElementById('hidden-plot')!;
const concealed = document.getElementById('concealed')!;
const status = document.getElementById('status')!;
const evidence = document.getElementById('evidence')!;
const receipt = document.querySelector<HTMLElement>('.receipt')!;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let selection: Blade = 'blade';
let runId = 0;
let trial = createLatchTrial(selection, runId);
let tick = 0;
let frame: number | undefined;
let revealed = false;

const ordinary = ([x, y, z]: Point4) => [240 + 86 * (x + 0.40 * z), 133 + 70 * (-y + 0.40 * z)];
const sideways = ([x, , , w]: Point4) => [240 + 86 * x, 178 - 34 * w];
const grid = (at: number, vertical: string) => `
  <path d="M68 24V209 M154 24V209 M240 24V209 M326 24V209 M412 24V209"
    stroke="#223743" fill="none"/>
  <path d="M34 ${at}H449" stroke="#59707a" stroke-dasharray="4 4"/>
  <text x="444" y="227" text-anchor="end" fill="#afc1c6" font-size="13">x →</text>
  <text x="20" y="26" fill="#afc1c6" font-size="13">${vertical}</text>`;

function fraction(value: number): string {
  if (value === 0) return '0';
  let denominator = stepTicks;
  while (denominator > 1 && value % 2 === 0) {
    value /= 2;
    denominator /= 2;
  }
  return denominator === 1 ? String(value) : `${value}/${denominator}`;
}

function render() {
  const event = visibleEvent(trial, tick);
  receipt.dataset.fired = String(Boolean(event));
  const triangle = (points: Point4[], project: typeof ordinary, color: string, key: string) =>
    `<polygon data-source="${key}" points="${points.map(point => project(point).join(',')).join(' ')}"
      fill="${color}" fill-opacity="0.24" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>`;

  function shapes(project: typeof ordinary, showW: boolean) {
    const pose = tick / stepTicks;
    const receiver = triangle(verticesAt(trial.receiver, pose), project, event ? '#d9f3a4' : '#e9eadb', 'slot');
    // Both blades have the same XYZ coordinates. Draw their coincident
    // outline once in that view, regardless of which blade is selected.
    const blades = showW ? trial.candidates : trial.candidates.slice(0, 1);
    const outlines = blades.map(candidate => triangle(
      verticesAt(candidate, pose), project, showW && candidate.key === 'decoy' ? '#ffbb85' : '#86cbe7',
      showW || blades.length === 1 && selection !== 'both' ? candidate.key : 'blade decoy'
    )).join('');
    if (!event) return receiver + outlines;
    const [x, y] = project(event.point);
    return receiver + outlines + `<circle cx="${x}" cy="${y}" r="5.5" fill="#d9f3a4" stroke="#15232c" stroke-width="1.5"/>
      <text x="${x! + 10}" y="${y! - 8}" fill="#e1f4b8" font-size="13">first touch</text>`;
  }

  xyz.innerHTML = grid(133, 'screen ↑') + shapes(ordinary, false)
    + '<text x="24" y="225" font-size="13" fill="#86cbe7">Selected blade path</text>';
  if (revealed) {
    hiddenPlot.innerHTML = grid(178, 'w ↑') + shapes(sideways, true)
      + '<text x="24" y="225" fill="#afc1c6" font-size="13">Latch at w = 0</text>'
      + (selection !== 'decoy' ? '<text x="145" y="225" fill="#86cbe7" font-size="13">Blade A</text>' : '')
      + (selection !== 'blade' ? '<text x="212" y="225" fill="#ffbb85" font-size="13">Blade B</text>' : '');
  }
  time.value = String(tick);
  timeValue.textContent = fraction(tick);
  const message = event ? `Latch triggered once at t = ${event.time.numerator}/${event.time.denominator}.`
    : tick < stepTicks ? 'Waiting for contact.'
      : trial.checks.every(check => check.status === 'clear') ? 'Clear for the whole step. The latch stayed closed.'
        : 'The latch stayed closed. See the pair result below.';
  if (status.textContent !== message) status.textContent = message;
  evidence.hidden = !event && tick < stepTicks;
  if (event) {
    const [a, b] = event.pair;
    const decoy = trial.checks.find(check => check.key === 'decoy');
    evidence.textContent = `Source pair ${a} × ${b}. First point (${event.point.join(', ')}).${decoy ? ` Slot × decoy is ${decoy.status}.` : ''}`;
  } else if (!evidence.hidden) {
    evidence.textContent = trial.checks.map(check => `Source pair slot × ${check.key} is ${check.status}.`).join(' ');
  }
}

function pause() {
  if (frame !== undefined) cancelAnimationFrame(frame);
  frame = undefined;
  play.textContent = tick === stepTicks ? 'Replay' : 'Play';
}

function seek(next: number) {
  pause();
  tick = next;
  play.textContent = tick === stepTicks ? 'Replay' : 'Play';
  render();
}

function reset() {
  trial = createLatchTrial(selection, ++runId);
  seek(0);
}

play.addEventListener('click', () => {
  if (frame !== undefined) {
    pause();
    return;
  }
  if (tick === stepTicks) reset();
  if (reduceMotion.matches) {
    seek(stepTicks);
    return;
  }
  const initial = tick;
  const start = performance.now();
  play.textContent = 'Pause';
  function advance(now: number) {
    const next = Math.min(stepTicks, initial + Math.floor((now - start) * stepTicks / 2400));
    if (next !== tick) {
      tick = next;
      render();
    }
    if (tick < stepTicks) frame = requestAnimationFrame(advance);
    else pause();
  }
  frame = requestAnimationFrame(advance);
});

button('step').addEventListener('click', () => seek(Math.min(stepTicks, tick + 8)));
button('reset').addEventListener('click', reset);
time.addEventListener('input', () => seek(Number(time.value)));
document.querySelectorAll<HTMLInputElement>('input[name="trial"]').forEach(input => {
  input.addEventListener('change', () => {
    selection = input.value as Blade;
    reset();
  });
});
reveal.addEventListener('click', () => {
  revealed = !revealed;
  hiddenPlot.toggleAttribute('hidden', !revealed);
  concealed.hidden = revealed;
  reveal.textContent = revealed ? 'Hide w' : 'Reveal w';
  reveal.setAttribute('aria-expanded', String(revealed));
  render();
});

render();
