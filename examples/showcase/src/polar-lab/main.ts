import { explorer } from './explorer.js';
import {
  axes,
  study,
  probeFrame,
  turnFrame,
  slice,
  type Family,
  type Study,
  type Probe,
  type Section
} from './model.js';
import { draw, type Display } from './view.js';
import { save } from './export.js';
import { lift, projection, type Lift } from './paper.js';
import { plot, shellPlot } from './figures.js';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const text = (id: string, value: string) => ($(id).textContent = value);
const input = (id: string) => $<HTMLInputElement>(id);
const canvas = (id: string) => $<HTMLCanvasElement>(id);
const num = (x: number) => x.toFixed(4);
const fmt = (x: number) => (Math.abs(x) < 0.005 ? '0.00' : x.toFixed(2));
let family: Family = 'oblique',
  mode: Display = 'both',
  probe: Probe = 'min';
let lesson = 'space',
  raw = false;
let example: 'weighted' | 'regular' = 'weighted',
  coordinate = 3;
let sample: Study, lifted: Lift;
let baseFrame: ReturnType<typeof probeFrame> | undefined;
let held = false;
let state: Study, left: Section, right: Section;
let normal: number[] = [],
  picked = -1,
  fromRight = false,
  spinning = false;
let eye = { yaw: -0.59, pitch: 0.44 };
const picks = new Map<string, (x: number, y: number) => number>();
const buttons = (id: string) => Array.from($(id).querySelectorAll('button'));
function select(id: string, value: string) {
  for (const el of buttons(id)) el.setAttribute('aria-pressed', String(el.dataset.v === value));
}

function paint() {
  if (lesson !== 'bodies' || !left) return;
  for (const [id, side] of [
    ['body', left],
    ['dual', right]
  ] as const) {
    const here = (id === 'dual') === fromRight;
    picks.set(
      id,
      draw(canvas(id), side, eye, mode, id === 'dual', here ? picked : -1, here ? -1 : picked)
    );
  }
  let msg =
    mode === 'shadow'
      ? 'Drag to orbit · All source edges projected'
      : 'Drag to orbit · Tap a face to find its polar vertex';
  if (picked >= 0)
    msg =
      (fromRight ? 'Polar' : 'Body') +
      ' facet ' +
      (picked + 1) +
      ' ↔ ' +
      (fromRight ? 'body' : 'polar') +
      ' vertex ' +
      (picked + 1) +
      ' · tap empty space to clear';
  text('hint', msg);
}
const probes = ['min', 'X', 'Y', 'Z', 'W', 'max'] as const;
for (const key of probes) {
  const button = document.createElement('button');
  button.dataset.v = key;
  button.innerHTML =
    '<span>' +
    (key === 'min' ? 'Minimum' : key === 'max' ? 'Maximum' : key) +
    '</span><span class="track"><i></i></span><b></b>';
  button.onclick = () => {
    probe = key;
    held = false;
    baseFrame = probeFrame(state, probe);
    input('tip').value = '0';
    observe();
  };
  $('probe').append(button);
}
function observe() {
  const tip = input('tip').valueAsNumber;
  baseFrame ??= probeFrame(state, probe);
  const r = turnFrame(baseFrame, tip);
  $('hold').setAttribute('aria-pressed', String(held));
  text('hold', held ? 'Normal held' : 'Hold normal');
  normal = axes.map((j) => r.get(3, j));
  const ratio = state.spectrum.ratioAlong(normal);
  text('ratio', num(ratio));
  text('localRatio', 'Probe × ' + num(ratio));
  text('coords', normal.map(fmt).join('  '));
  text('tipO', tip + '°');
  select('probe', tip || held ? '' : probe);
  picked = -1;
  if (lesson === 'bodies') {
    left = slice(state.left, r);
    right = slice(state.right, r);
    paint();
  } else if (lesson === 'ellipses') drawProjection();
}

$('hold').onclick = () => {
  held = !held;
  if (!held) baseFrame = probeFrame(state, probe, baseFrame);
  observe();
};
function compute() {
  const t = input('t').valueAsNumber,
    shear = input('shear').valueAsNumber / 100;
  try {
    state = study(family, t, shear);
    if (!held) baseFrame = probeFrame(state, probe, baseFrame);
    const { samples, product, spectrum } = state;
    const lo = spectrum.ratios[0]!,
      hi = spectrum.ratios[3]!;
    const miss = Math.min(...samples) - lo;
    const regular = family === 'regular';
    const title = regular
      ? ({ 100: '16-cell', 200: '24-cell', 400: 'Tesseract' } as Record<number, string>)[t]
      : undefined;
    text(
      'name',
      title ? (shear ? 'Sheared ' : '') + title : state.left.lattice.vertexCount + ' vertices'
    );
    text('tO', fmt(t / 100));
    text('sO', fmt(shear));
    input('t').setAttribute('aria-valuetext', fmt(t / 100));
    input('shear').setAttribute('aria-valuetext', fmt(shear));
    text(
      'equation',
      'Before shear: [−1, 1]⁴   ·   |x| + |y| + |z| + ' +
        (family === 'weighted' ? '2' : '') +
        '|w| ≤ ' +
        fmt(t / 100) +
        (family === 'oblique' ? '   ·   |2x + y − z + 3w| ≤ 3' : '')
    );
    for (const [prefix, side] of [
      ['left', state.left],
      ['right', state.right]
    ] as const) {
      text(prefix + 'Count', side.lattice.vertexCount + ' vertices');
      text(prefix + 'V', 'Vol ' + num(side.stats.volume));
    }
    text('product', num(product));
    text('inertia', num(state.inertiaProduct));
    text('inertiaRef', 'Cube reference ' + num(state.inertiaReference));
    text(
      'status',
      family === 'oblique'
        ? 'Opposite points stay paired. This extra cut can break independent sign symmetry; treat the result as numerical evidence.'
        : 'Independent sign symmetry before shear. The preprint proves a minimum ≥ 1 for this class, including its linear images.'
    );
    text(
      'insight',
      hi - lo < 1e-9
        ? 'Every direction gives the same ratio. Try a tilted cut.'
        : miss > 1e-5
          ? 'Best axis: ' +
            num(Math.min(...samples)) +
            '. The minimum is ' +
            ((100 * miss) / Math.min(...samples)).toFixed(2) +
            '% lower.'
          : 'A coordinate axis reaches the minimum. Try shearing the body.'
    );
    buttons('probe').forEach((el, i) => {
      const v = [lo, ...samples, hi][i]!;
      el.querySelector('b')!.textContent = num(v);
      const marker = el.querySelector('i')!;
      marker.style.left =
        (hi - lo < 1e-9 ? 50 : 100 * Math.max(0, Math.min(1, (v - lo) / (hi - lo)))) + '%';
    });
    select('family', family);
    select('display', mode);
    observe();
    $('error').hidden = true;
  } catch (error) {
    $('error').hidden = false;
    text('error', 'Unresolved geometry. Reset or change the cut. ' + String(error));
    throw error;
  }
}

for (const el of buttons('family'))
  el.onclick = () => {
    family = el.dataset.v as Family;
    compute();
  };
for (const el of buttons('display'))
  el.onclick = () => {
    mode = el.dataset.v as Display;
    select('display', mode);
    picked = -1;
    paint();
  };
for (const id of ['t', 'shear']) input(id).oninput = compute;
input('tip').oninput = observe;

let animation = 0,
  last = 0;
function animate(now: number) {
  eye.yaw += Math.min(now - last, 50) * 0.00042;
  last = now;
  paint();
  animation = requestAnimationFrame(animate);
}
function spin(value: boolean) {
  cancelAnimationFrame(animation);
  spinning = value;
  $('spin').setAttribute('aria-pressed', String(value));
  text('spin', value ? 'Stop orbit' : 'Auto orbit');
  if (value) {
    last = performance.now();
    animation = requestAnimationFrame(animate);
  }
}
$('spin').onclick = () => spin(!spinning);
$('save').onclick = () => {
  if (lesson === 'space') {
    sixView.stop();
    save(sample, sixView.snapshot());
    return;
  }
  if (lesson === 'proof') {
    const fraction = input('progress').valueAsNumber / 100;
    const read = (s: Lift['body']) => ({
      ...s,
      radius: fraction * s.maximum,
      sectionVolume: s.section(fraction * s.maximum),
      contribution: s.density(fraction * s.maximum)
    });
    save(sample, {
      lesson,
      fraction,
      ...lifted,
      body: read(lifted.body),
      polar: read(lifted.polar)
    });
    return;
  }
  save(state, {
    lesson,
    projection:
      lesson === 'ellipses'
        ? projection(state, probe, input('tip').valueAsNumber, raw, baseFrame)
        : undefined,
    probe,
    normal,
    held,
    baseFrame: Array.from(baseFrame!.data),
    ratio: state.spectrum.ratioAlong(normal),
    tip: input('tip').valueAsNumber,
    eye,
    mode,
    selectedFacet: picked < 0 ? null : { side: fromRight ? 'polar' : 'body', index: picked }
  });
};
$('reset').onclick = () => {
  spin(false);
  eye = { yaw: -0.59, pitch: 0.44 };
  mode = 'both';
  family = 'oblique';
  probe = 'min';
  raw = false;
  example = 'weighted';
  coordinate = 3;
  for (const id of ['t', 'tip', 'shear', 'cut', 'progress'])
    input(id).value = input(id).defaultValue;
  held = false;
  baseFrame = undefined;
  sixView.reset();
  compute();
  show('space');
};
for (const id of ['body', 'dual']) {
  const c = canvas(id);
  let active: number | undefined,
    x = 0,
    y = 0,
    yaw = 0,
    pitch = 0;
  c.onpointerdown = (e) => {
    if (active !== undefined) return;
    active = e.pointerId;
    spin(false);
    x = e.clientX;
    y = e.clientY;
    yaw = eye.yaw;
    pitch = eye.pitch;
    c.setPointerCapture(active);
  };
  c.onpointermove = (e) => {
    if (e.pointerId !== active) return;
    eye.yaw = yaw + (e.clientX - x) * 0.011;
    eye.pitch = pitch + (e.clientY - y) * 0.011;
    paint();
  };
  c.onpointerup = (e) => {
    if (e.pointerId !== active) return;
    if (Math.hypot(e.clientX - x, e.clientY - y) < 5) {
      const r = c.getBoundingClientRect();
      fromRight = id === 'dual';
      picked = picks.get(id)!(e.clientX - r.left, e.clientY - r.top);
      paint();
    }
    active = undefined;
  };
  c.onlostpointercapture = () => {
    active = undefined;
  };
}
new ResizeObserver(paint).observe($('body'));

function drawProjection() {
  if (!state || lesson !== 'ellipses') return;
  const p = projection(state, probe, input('tip').valueAsNumber, raw, baseFrame);
  select('comparison', raw ? 'raw' : 'bound');
  text('innerLabel', raw ? 'Inertia of K' : 'Scaled polar of E(K)');
  text('innerH', num(p.inner.support));
  text('outerH', num(p.outer.support));
  text(
    'reading',
    raw
      ? 'E(K) and E(K°) at true relative size. The probe still compares against the dashed reference in Containment.'
      : 'Drag the white handle. Measure from the center to each tangent line. The squared ratio (gold / teal)² must reach at least 1 in every direction for containment.'
  );
  plot(canvas('chart'), p);
}
for (const el of buttons('comparison'))
  el.onclick = () => {
    raw = el.dataset.v === 'raw';
    drawProjection();
  };
const chart = canvas('chart');
function turn(e: PointerEvent) {
  const bounds = chart.getBoundingClientRect();
  const x = e.clientX - bounds.left - bounds.width / 2,
    y = bounds.top + bounds.height / 2 - e.clientY;
  if (Math.hypot(x, y) < 10) return;
  let a = (Math.atan2(y, x) * 180) / Math.PI;
  if (a > 90) a -= 180;
  if (a < -90) a += 180;
  input('tip').value = String(Math.round(a));
  observe();
}
chart.onpointerdown = (e) => {
  chart.setPointerCapture(e.pointerId);
  turn(e);
};
chart.onpointermove = (e) => {
  if (chart.hasPointerCapture(e.pointerId)) turn(e);
};
new ResizeObserver(drawProjection).observe(chart);

function inspectShell() {
  text('handoffInfo', 'Open the actual slice at this radius with U = r and V = T = 0.');
  const fraction = input('progress').valueAsNumber / 100;
  text('progressO', input('progress').value + '%');
  for (const [i, s] of [lifted.body, lifted.polar].entries()) {
    const r = s.maximum * fraction;
    $('plots' + i).innerHTML = shellPlot(s, !!i, fraction);
    text(
      'slice' + i,
      'r ' + num(r) + ' · section ' + num(s.section(r)) + ' · curve ' + num(s.density(r))
    );
  }
}
function work() {
  const t = input('cut').valueAsNumber;
  sample = study(example, t, 0);
  lifted = lift(sample, coordinate);
  select('example', example);
  select('coordinate', String(coordinate));
  text('cutO', fmt(t / 100));
  text(
    'liftEquation',
    'Inside [−1, 1]⁴ · |x| + |y| + |z| + ' +
      (example === 'weighted' ? '2' : '') +
      '|w| ≤ ' +
      fmt(t / 100) +
      ' · replace ' +
      'XYZW'[coordinate]
  );
  for (const [i, s] of [lifted.body, lifted.polar].entries()) {
    text('liftV' + i, s.volume.toFixed(7));
    text('checkV' + i, s.predicted.toFixed(7));
  }
  text('six', num(lifted.product));
  text('four', num(lifted.momentProduct));
  const err = Math.max(lifted.body.relativeError, lifted.polar.relativeError);
  text(
    'agreement',
    'Largest relative difference: ' + (err === 0 ? '0 at this precision' : err.toExponential(1))
  );
  inspectShell();
}

const sixView = explorer(
  (f, t, i) => {
    example = f;
    coordinate = i;
    input('cut').value = String(t);
    sample = study(f, t, 0);
    sixView.setup(sample, i);
  },
  (isPolar, radius) => {
    show('proof');
    const total = (isPolar ? lifted.polar : lifted.body).maximum;
    input('progress').value = String(Math.min(100, Math.round((radius / total) * 100)));
    inspectShell();
    text(
      'handoffInfo',
      (isPolar ? 'Polar' : 'Lift') +
        ' radius ' +
        num(radius) +
        (radius > total + 1e-9
          ? ' exceeds the support. Showing its endpoint.'
          : ' · nearest 1% sample. Open either slice at the displayed fraction.')
    );
  }
);
function jumpToSlice(isPolar: boolean) {
  const r =
    ((isPolar ? lifted.polar : lifted.body).maximum * input('progress').valueAsNumber) / 100;
  show('space');
  sixView.enterShell(isPolar, r);
}
$('seeBody').onclick = () => jumpToSlice(false);
$('seePolar').onclick = () => jumpToSlice(true);
function show(value: string) {
  sixView.stop();
  lesson = value;
  spin(false);
  select('lesson', lesson);
  $('workspace').hidden = lesson === 'proof' || lesson === 'space';
  $('space').hidden = lesson !== 'space';
  for (const id of ['bodies', 'ellipses', 'proof']) $(id).hidden = id !== lesson;
  text(
    'question',
    lesson === 'space'
      ? 'Can a point fit both shadows and still miss the body?'
      : lesson === 'proof'
        ? 'How does a 4D moment become a 6D volume?'
        : lesson === 'bodies'
          ? 'How does the polar respond to a new cut?'
          : 'Can all four axes miss the weakest direction?'
  );
  if (lesson === 'space') {
    sample = study(example, input('cut').valueAsNumber, 0);
    sixView.setup(sample, coordinate);
  } else if (lesson === 'proof') work();
  else if (state) observe();
}
for (const el of buttons('lesson')) el.onclick = () => show(el.dataset.v!);
for (const el of buttons('example'))
  el.onclick = () => {
    example = el.dataset.v === 'regular' ? 'regular' : 'weighted';
    work();
  };
for (const el of buttons('coordinate'))
  el.onclick = () => {
    coordinate = Number(el.dataset.v);
    work();
  };
input('cut').oninput = work;
input('progress').oninput = inspectShell;
compute();
show('space');
