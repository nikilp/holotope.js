import { ParallelSections, offsets, solid, incidence, type Body, type Cut } from './model';
import { guide, paint, pick, project } from './view';

const byId = (id: string) => document.getElementById(id)!;
const input = (id: string) => byId(id) as HTMLInputElement;
const center = input('center'),
  step = input('step'),
  turn = input('turn'),
  owner = input('owner');
const body = byId('body') as HTMLSelectElement;
const grid = byId('grid'),
  play = byId('play');
const modes = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-count]'));
const format = (x: number) => (x < -0.0005 ? '−' : '+') + Math.abs(x).toFixed(3);
const percent = (w: number) => Math.min(100, Math.max(0, 50 + 50 * w)) + '%';

let model = new ParallelSections(solid('600'));
let count = 8,
  pin = -1,
  yaw = -0.38,
  pitch = 0.32;
let cuts: Cut[] = [];
let facets: ReturnType<typeof project>[] = [];
let playing = false,
  direction = 1,
  previous = 0,
  frame = 0;

function tile(index: number) {
  const div = document.createElement('div');
  div.className = 'tile';
  const canvas = document.createElement('canvas');
  const height = document.createElement('span'),
    stats = document.createElement('small');
  const selected = document.createElement('strong');
  const marker = document.createElement('b');
  div.append(canvas, height, stats, selected);
  let drag: { id: number; x: number; y: number; yaw: number; pitch: number; moved: boolean } | undefined;
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    stop();
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch, moved: false };
  };
  canvas.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    yaw = drag.yaw + dx * 0.009;
    pitch = Math.max(-1.56, Math.min(1.56, drag.pitch + dy * 0.009));
    redraw();
  };
  canvas.onpointerup = (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.moved) {
      const hit = pick(canvas, facets[index]!, e.clientX, e.clientY);
      if (hit !== undefined) {
        pin = hit;
        display();
      }
    }
    drag = undefined;
  };
  canvas.onlostpointercapture = () => {
    drag = undefined;
  };
  return { div, canvas, height, stats, selected, marker };
}
const tiles = Array.from({ length: 8 }, (_, i) => tile(i));

function display() {
  let hits = 0,
    work = 0;
  cuts.forEach((cut, i) => {
    const t = tiles[i]!;
    const n = incidence(cut, pin);
    work += cut.marched;
    if (n) hits++;
    t.div.classList.toggle('empty', !cut.triangles);
    t.height.textContent = 'w ' + format(cut.offset);
    t.stats.textContent = cut.triangles + ' △';
    t.selected.textContent = n ? '● ' + n + ' pinned' : '';
    t.marker.style.left = percent(cut.offset);
    t.marker.classList.toggle('active', n > 0);
    t.canvas.setAttribute(
      'aria-label',
      'Cut ' +
        (i + 1) +
        ' at ' +
        cut.offset.toFixed(3) +
        ', ' +
        cut.triangles +
        ' triangles, ' +
        n +
        ' from the pinned tetrahedron'
    );
    paint(t.canvas, facets[i]!, pin, i);
  });
  if (document.activeElement !== owner) owner.value = String(pin);
  owner.max = String(model.size - 1);
  byId('hits').textContent = hits + ' / ' + count + ' cuts';
  const min = model.ranges[2 * pin]!,
    max = model.ranges[2 * pin + 1]!;
  byId('range').textContent = 'Pin spans w ' + format(min) + ' to ' + format(max);
  byId('band').style.left = percent(min);
  byId('band').style.right = percent(-max);
  const num = (x: number) => x.toLocaleString('en');
  byId('work').textContent = num(work) + ' / ' + num(model.size * count) + ' cell tests kept';
  grid.dataset.transforms = String(model.generation);
  grid.dataset.marches = String(model.marches);
  grid.dataset.sharedPasses = String(model.sharedPasses);
}

function redraw() {
  facets = cuts.map((cut) => project(cut, yaw, pitch));
  if (pin < 0) pin = guide(facets);
  display();
}

function update() {
  byId('centerValue').textContent = format(center.valueAsNumber);
  byId('stepValue').textContent = count === 1 ? '—' : step.valueAsNumber.toFixed(3);
  byId('turnValue').textContent = turn.value + '°';
  const levels = offsets(count, center.valueAsNumber, step.valueAsNumber);
  cuts = model.update((turn.valueAsNumber * Math.PI) / 180, levels);
  redraw();
}

function layout(n: number) {
  count = n;
  step.disabled = count === 1;
  for (const b of modes) b.setAttribute('aria-pressed', String(Number(b.dataset.count) === n));
  grid.dataset.views = String(count);
  grid.replaceChildren(...tiles.slice(0, n).map((t) => t.div));
  byId('markers').replaceChildren(...tiles.slice(0, n).map((t) => t.marker));
  update();
}
function stop() {
  playing = false;
  cancelAnimationFrame(frame);
  play.textContent = '▶ Sweep';
  play.setAttribute('aria-pressed', 'false');
}
function tick(time: number) {
  if (!playing) return;
  const delta = Math.min(time - previous, 64);
  previous = time;
  const next = center.valueAsNumber + direction * delta * 0.00023;
  if (Math.abs(next) >= 1) direction = -Math.sign(next);
  center.value = String(Math.max(-1, Math.min(1, next)));
  update();
  frame = requestAnimationFrame(tick);
}
play.onclick = () => {
  if (playing) return stop();
  playing = true;
  play.textContent = 'Ⅱ Pause';
  play.setAttribute('aria-pressed', 'true');
  previous = performance.now();
  frame = requestAnimationFrame(tick);
};
for (const b of modes)
  b.onclick = () => {
    stop();
    layout(Number(b.dataset.count));
  };
for (const el of [center, step, turn])
  el.oninput = () => {
    stop();
    update();
  };
owner.onfocus = stop;
owner.onchange = () => {
  stop();
  if (owner.value !== '' && owner.validity.valid) pin = owner.valueAsNumber;
  owner.value = String(pin);
  display();
};
byId('focus').onclick = () => {
  stop();
  const width = model.ranges[2 * pin + 1]! - model.ranges[2 * pin]!;
  center.value = String(model.ranges[2 * pin]! + width / 2);
  if (count > 1) step.value = String((width / (count - 1)) * 0.9);
  update();
};
body.onchange = () => {
  stop();
  center.value = '0';
  model = new ParallelSections(solid(body.value as Body));
  pin = -1;
  update();
};
byId('reset').onclick = () => {
  stop();
  direction = 1;
  body.value = '600';
  center.value = '0';
  step.value = '0.225';
  turn.value = '22';
  model = new ParallelSections(solid('600'));
  pin = -1;
  yaw = -0.38;
  pitch = 0.32;
  layout(8);
};
layout(8);
new ResizeObserver(display).observe(grid);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
});
