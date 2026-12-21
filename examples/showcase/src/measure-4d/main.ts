import {
  diagram,
  drawSection,
  graph,
  mint,
  violet,
  type Camera,
  type Hit,
  type Pick
} from './draw.js';
import { experiment, families, preset, support, type Family, type Experiment } from './model.js';
import { exportRun, exportChart, exportImage } from './export.js';

const $ = (id: string) => document.getElementById(id)!;
const input = (id: string) => $(id) as HTMLInputElement;
const canvas = (id: string) => $(id) as HTMLCanvasElement;
const show = (id: string, value: string) => {
  if ($(id).textContent !== value) $(id).textContent = value;
};
const turn = input('turn'),
  stretch = input('stretch'),
  shear = input('shear');
const slider = input('height'),
  value = input('heightValue');
const left = canvas('sourceView'),
  middle = canvas('sectionView'),
  right = canvas('oppositeView');
const chart = canvas('graph');
const defaultCamera = () => ({ yaw: 0.59, pitch: -0.38 });
const fixed = (v: number, digits = 6) => v.toFixed(digits).replace(/^-(?=0\.0+$)/, '');
const error = (n: number) => (n === 0 ? '0' : n.toExponential(2).replace('e-', 'e−'));
const paintTrack = (el: HTMLInputElement) =>
  el.style.setProperty(
    '--pos',
    (100 * (el.valueAsNumber - Number(el.min))) / (Number(el.max) - Number(el.min)) + '%'
  );
const shapeButtons = document.querySelectorAll<HTMLButtonElement>('[data-shape]');
let family: Family = 'cube';
let geometry = preset(family);
let baseline = experiment(geometry, 1, 0, 0);
let pair: Experiment;
let eye: Camera = defaultCamera();
let reverse = false,
  w = 0.18,
  bound = 2;
let pin = -1,
  row = -1;
let current: ReturnType<Experiment['primal']['section']>;
let fromPoint: Pick, cutPoint: Pick, toPoint: Pick;
let graphHeight: (x: number) => number;

const side = () => (reverse ? pair.polar : pair.primal);
const other = () => (reverse ? pair.primal : pair.polar);
const names = () =>
  reverse ? ([families[family][1], families[family][0]] as const) : families[family];
const colors = () => (reverse ? ([violet, mint] as const) : ([mint, violet] as const));

function metrics() {
  const a = pair.primal,
    b = pair.polar;
  const tableRow = (k: string, x: string, y: string) =>
    '<tr><td>' + k + '</td><td>' + x + '</td><td>' + y + '</td></tr>';
  const x = a.body.stats,
    y = b.body.stats;
  $('results').innerHTML =
    tableRow('By slices', fixed(a.integral), fixed(b.integral)) +
    tableRow('Direct', fixed(x.volume), fixed(y.volume)) +
    tableRow('Rel. error', error(a.error), error(b.error));
  const delta = Math.abs(pair.product / baseline.product - 1);
  const ok =
    Math.max(a.error, b.error, delta, Math.abs(pair.bySlices / baseline.product - 1)) < 1e-10;
  show('status', ok ? '✓ Matched' : 'Check values');
  $('status').classList.toggle('warn', !ok);
  show('product', fixed(pair.product));
  show(
    'productDelta',
    delta < 1e-10 ? 'Invariant under this transform' : 'Relative change ' + error(delta)
  );
  $('quantities').innerHTML =
    tableRow('Isotropic L', fixed(x.isotropic), fixed(y.isotropic)) +
    tableRow('Condition κ', fixed(x.condition, 4), fixed(y.condition, 4)) +
    tableRow('log det Σ', fixed(x.logDet, 4), fixed(y.logDet, 4)) +
    tableRow('Slabs', String(a.slabs), String(b.slabs));
  show(
    'slabs',
    'Volume product by slices: ' +
      fixed(pair.bySlices, 9) +
      '. Relative change from the undeformed pair: ' +
      error(delta) +
      '.'
  );
}

function drawDiagrams() {
  fromPoint = diagram(left, side(), eye, pin, true, colors()[0]);
  toPoint = diagram(right, other(), eye, pin, false, colors()[1]);
}

function redraw(orbit = false) {
  const a = side(),
    b = other(),
    cut = current.cut;
  const faces = drawSection(middle, a, eye, cut, pin, row, reverse);
  cutPoint = faces.pick;
  if (pin < 0) pin = Math.max(0, faces.pin);
  if (orbit) drawDiagrams();
  $('empty').hidden = !faces.empty;
  show('empty', !cut.triangles ? 'Outside the solid' : 'Degenerate cut');
  const id = pin + 1;
  show('pin', 'Facet ' + id + ' / ' + b.body.lattice.vertexCount);
  show('facetTag', 'Facet ' + id);
  show('vertexTag', 'Vertex ' + id);
  const span = a.span(pin);
  const coincident = Math.max(Math.abs(w - span.low), Math.abs(w - span.high)) < 1e-13;
  show(
    'sectionTag',
    coincident
      ? 'Cut fills pinned facet'
      : faces.empty
        ? 'V₃ = 0'
        : current.limit
          ? 'Interior limit'
          : !faces.count
            ? 'Pin outside cut'
            : faces.count +
              ' linked triangle' +
              (faces.count === 1 ? '' : 's') +
              (faces.behind ? ' · hidden' : '')
  );
  const line = row >= 0 ? 'Triangle ' + (row + 1) + ' → Tet ' + (cut.owners[row]! + 1) + ' → ' : '';
  show('lineage', line + 'Facet ' + id + ' ↔ Vertex ' + id);
  show(
    'rangeText',
    'Facet ' + id + ' spans w = ' + fixed(span.low, 4) + ' to ' + fixed(span.high, 4) + '.'
  );
  const percent = (x: number) => 50 * (1 + x / bound) + '%';
  $('band').style.left = percent(span.low);
  $('band').style.right = percent(-span.high);
  let residual = 0,
    hits = 0;
  for (let t = 0; t < cut.triangles; t++) {
    if (a.tetToCell[cut.owners[t]!] !== pin) continue;
    hits++;
    residual = Math.max(residual, support(cut, t, pin, b.world));
  }
  show(
    'support',
    coincident
      ? 'The plane coincides with this entire 3D facet. Its neighbours supply the boundary triangles shown in the interior limit.'
      : hits
        ? 'For every corner x of the linked triangles, vertex y supports the facet at x · y = 1. Largest |x · y − 1|: ' +
          error(residual) +
          '.'
        : 'This height misses the selected facet. Its polar vertex stays pinned.'
  );
  middle.dataset.triangles = String(cut.triangles);
  middle.dataset.facet = String(id);
  middle.dataset.hits = String(hits);
}

function updateHeight(next: number) {
  w = Math.max(-bound, Math.min(bound, next));
  row = -1;
  current = side().section(w);
  slider.value = String(w);
  if (document.activeElement !== value) value.value = fixed(w, 4);
  paintTrack(slider);
  show('liveVolume', 'V₃ = ' + fixed(current.volume, 4));
  redraw();
  graphHeight = graph(chart, side(), w, current.volume, bound, colors()[0]);
}
function refresh() {
  const a = side();
  bound = Math.ceil(Math.max(-a.minimum, a.maximum) * 11) / 10;
  slider.min = value.min = String(-bound);
  slider.max = value.max = String(bound);
  document.documentElement.classList.toggle('reverse', reverse);
  show('fromName', names()[0]);
  show('toName', names()[1]);
  show('fromLabel', reverse ? 'Polar · K°' : 'Source · K');
  show('toLabel', reverse ? 'Source · K' : 'Polar · K°');
  show('swapLabel', reverse ? 'Slice source' : 'Slice polar');
  show('curveName', names()[0] + ' · V₃(w)');
  show('area', '∫ V₃ dw = ' + fixed(a.integral));
  updateHeight(w);
  drawDiagrams();
}

function rebuild() {
  try {
    pair = experiment(geometry, stretch.valueAsNumber, shear.valueAsNumber, turn.valueAsNumber);
    for (const el of [stretch, shear, turn]) paintTrack(el);
    show('turnOut', turn.value + '°');
    show('stretchOut', fixed(stretch.valueAsNumber, 2) + '×');
    show('shearOut', fixed(shear.valueAsNumber, 2));
    metrics();
    refresh();
    $('failure').hidden = true;
  } catch (err) {
    $('failure').hidden = false;
    show('failure', 'Cannot resolve this geometry. Reset the lab to try again. ' + String(err));
    throw err;
  }
}

let playing = false,
  frame = 0,
  direction = 1,
  previous = 0;
function animate(time: number) {
  if (!playing) return;
  const dt = previous ? Math.min(75, time - previous) : 0;
  previous = time;
  const next = w + (direction * bound * dt) / 4000;
  if (Math.abs(next) >= bound) direction = next > 0 ? -1 : 1;
  updateHeight(next);
  frame = requestAnimationFrame(animate);
}
function play(active = false) {
  playing = active;
  cancelAnimationFrame(frame);
  $('play').setAttribute('aria-pressed', String(active));
  $('play').setAttribute('aria-label', active ? 'Pause' : 'Sweep');
  $('playIcon').setAttribute('href', active ? '#pause-icon' : '#play-icon');
  $('play').querySelector('span')!.textContent = active ? 'Pause' : 'Sweep';
  if (active) {
    previous = 0;
    frame = requestAnimationFrame(animate);
  }
}

function choose(shape: Family) {
  play();
  family = shape;
  geometry = preset(family);
  baseline = experiment(geometry, 1, 0, 0);
  shapeButtons.forEach((el) =>
    el.setAttribute('aria-pressed', String(el.dataset.shape === family))
  );
  pin = -1;
  reverse = false;
  w = 0.18;
  direction = 1;
  rebuild();
}

function select(hit: Hit) {
  play();
  pin = hit.id;
  row = hit.row ?? -1;
  redraw(true);
}
function step(by: number) {
  const n = other().body.lattice.vertexCount;
  select({ id: (pin + by + n) % n });
}

shapeButtons.forEach((el) => (el.onclick = () => choose(el.dataset.shape as Family)));
$('play').onclick = () => play(!playing);
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('zero').onclick = () => {
  play();
  updateHeight(0);
};
$('locate').onclick = () => {
  play();
  const { low, high } = side().span(pin);
  updateHeight((low + high) / 2);
};
$('swap').onclick = () => {
  play();
  reverse = !reverse;
  pin = -1;
  w = 0;
  refresh();
};
$('reset').onclick = () => {
  turn.value = '34';
  stretch.value = '1';
  shear.value = '0';
  eye = defaultCamera();
  choose('cube');
};
$('align').onclick = () => {
  play();
  turn.value = '0';
  w = 0;
  rebuild();
};
for (const el of [turn, shear, stretch])
  el.oninput = () => {
    play();
    rebuild();
  };
slider.oninput = () => {
  play();
  updateHeight(slider.valueAsNumber);
};
value.onfocus = () => play();
value.onchange = () => {
  if (Number.isFinite(value.valueAsNumber)) updateHeight(value.valueAsNumber);
  value.value = fixed(w, 4);
};
value.onkeydown = (e) => {
  if (e.key === 'Enter') value.blur();
};

function bind(canvas: HTMLCanvasElement, pick?: () => Pick) {
  let drag: { x: number; y: number; eye: Camera; orbit: boolean } | undefined;
  const position = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    play();
    canvas.setPointerCapture(e.pointerId);
    drag = { ...position(e), eye, orbit: false };
    if (!pick) updateHeight(graphHeight(drag.x));
  };
  canvas.onpointermove = (e) => {
    if (!e.isPrimary) return;
    const { x, y } = position(e);
    if (!drag) {
      if (pick) canvas.style.cursor = pick()(x, y) ? 'pointer' : 'grab';
      return;
    }
    if (!pick) {
      updateHeight(graphHeight(x));
      return;
    }
    const dx = x - drag.x,
      dy = y - drag.y;
    drag.orbit ||= Math.hypot(dx, dy) > 4;
    if (!drag.orbit) return;
    eye = { yaw: drag.eye.yaw + dx / 105, pitch: drag.eye.pitch + dy / 105 };
    canvas.style.cursor = 'grabbing';
    redraw(true);
  };
  canvas.onpointerup = (e) => {
    if (!drag || !e.isPrimary) return;
    const { x, y } = position(e);
    if (!drag.orbit && pick) {
      const hit = pick()(x, y);
      if (hit) select(hit);
    }
    canvas.style.cursor = '';
    drag = undefined;
  };
  canvas.onlostpointercapture = () => {
    drag = undefined;
    canvas.style.cursor = '';
  };
}
bind(left, () => fromPoint);
bind(middle, () => cutPoint);
bind(right, () => toPoint);
bind(chart);

const guide = $('guide') as HTMLDialogElement,
  downloads = $('downloads') as HTMLDialogElement;
$('help').onclick = () => {
  play();
  guide.showModal();
};
$('export').onclick = () => {
  play();
  downloads.showModal();
};
document
  .querySelectorAll<HTMLButtonElement>('[data-close]')
  .forEach((btn) => (btn.onclick = () => btn.closest('dialog')!.close()));
$('json').onclick = () => {
  exportRun(pair, current.cut, {
    family,
    stretch: stretch.valueAsNumber,
    shear: shear.valueAsNumber,
    rotationDegrees: turn.valueAsNumber,
    sliced: reverse ? 'polar' : 'primal',
    height: w,
    oneSidedLimit: current.limit,
    sectionVolume: current.volume,
    facet: pin,
    triangle: row < 0 ? null : row,
    camera: eye
  });
  downloads.close();
};
$('csv').onclick = () => {
  exportChart(pair);
  downloads.close();
};
$('png').onclick = () => {
  exportImage(
    [left, middle, right],
    chart,
    pair,
    names(),
    w,
    current.volume,
    pin,
    (reverse ? 'Polar' : 'Source') +
      ' cut · Turn ' +
      turn.value +
      '° · Stretch ' +
      stretch.value +
      '× · Shear ' +
      shear.value
  );
  downloads.close();
};

window.addEventListener('keydown', (e) => {
  if (
    e.altKey ||
    e.metaKey ||
    e.ctrlKey ||
    guide.open ||
    downloads.open ||
    (e.target instanceof HTMLElement && e.target.closest('input,button,summary'))
  )
    return;
  if (e.key === ' ') play(!playing);
  else if (e.key === '[' || e.key === ']') step(e.key === '[' ? -1 : 1);
  else if (e.key === '0' || e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    play();
    updateHeight(e.key === '0' ? 0 : w + ((e.key === 'ArrowRight' ? 1 : -1) * bound) / 100);
  } else return;
  e.preventDefault();
});

rebuild();
new ResizeObserver(() => {
  redraw(true);
  graphHeight = graph(chart, side(), w, current.volume, bound, colors()[0]);
}).observe(document.querySelector('main')!);
