import { raggedItem } from '@holotope/core';
import { deformation, families, preset, study, type Family } from './model.js';
import { draw, rotation } from './draw.js';

const el = (id: string) => document.getElementById(id)!;
const show = (id: string, text: string) => (el(id).textContent = text);
const slider = (id: string) => el(id) as HTMLInputElement;
const facet = el('facet') as HTMLSelectElement;
const stretch = slider('stretch'),
  shear = slider('shear'),
  turn = slider('turn');
const choices = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-shape]'));
const params = new URLSearchParams(location.search);
let revision = 0;
let source: ReturnType<typeof preset>;
let current: ReturnType<typeof study>;

function choose(family: Family) {
  source = preset(family);
  const [name, dual] = families[family];
  show('sourceName', name);
  show('polarName', dual);
  for (const b of choices) b.setAttribute('aria-pressed', String(b.dataset.shape === family));
  const count = source.dual.vertexCount;
  facet.replaceChildren(
    ...Array.from({ length: count }, (_, i) => new Option(i + 1 + ' / ' + count, String(i)))
  );
}

function render(persist = true) {
  if (!el('error').hidden) return;
  const i = facet.selectedIndex;
  const angle = turn.valueAsNumber;
  const camera = rotation(angle);
  draw('primal', current.primal, camera, i);
  draw('polar', current.polar, camera, i);
  show('turnValue', angle + '°');
  const vertices = raggedItem(source.lattice.layers[3]!.vertices, i);
  const y = current.polar.positions.slice(4 * i, 4 * i + 4);
  const support = 1 / Math.hypot(...y);
  show('sourceMark', 'Facet ' + (i + 1) + ' · ' + vertices.length + ' vertices');
  show('polarMark', 'Vertex ' + (i + 1) + ' · length ' + (1 / support).toFixed(4));
  show(
    'witness',
    'Facet ' +
      (i + 1) +
      ' lies ' +
      support.toFixed(5) +
      ' units from the origin. Its polar vertex is y = (' +
      Array.from(y, decimal).join(', ') +
      ').'
  );
  if (persist) saveState();
}

function saveState() {
  const state = new URLSearchParams({
    shape: source.family,
    facet: String(facet.selectedIndex + 1),
    stretch: stretch.value,
    shear: shear.value,
    turn: turn.value
  });
  if (location.protocol !== 'file:' && location.search !== '?' + state)
    history.replaceState(null, '', '?' + state);
}

const decimal = (x: number) => (Math.abs(x) < 0.000005 ? '0.00000' : x.toFixed(5));
function transform(persist = true) {
  const s = stretch.valueAsNumber,
    h = shear.valueAsNumber;
  show('stretchValue', s.toFixed(2) + '×');
  show('shearValue', h.toFixed(2));
  show(
    'rule',
    'x′ = ' + s.toFixed(2) + 'x ' + (h < 0 ? '−' : '+') + ' ' + Math.abs(h).toFixed(2) + 'w'
  );
  try {
    current = study(source, deformation(s, h), ++revision);
    el('error').hidden = true;
  } catch (e) {
    el('error').hidden = false;
    show('error', 'Measurements unavailable. ' + (e instanceof Error ? e.message : String(e)));
    document
      .querySelectorAll<HTMLElement>('.stage,.stats,details')
      .forEach((node) => (node.hidden = true));
    return;
  }
  document
    .querySelectorAll<HTMLElement>('.stage,.stats,details')
    .forEach((node) => (node.hidden = false));
  for (const [key, body] of [
    ['K', current.primal],
    ['P', current.polar]
  ] as const) {
    const stats = body.stats;
    show('v' + key, decimal(stats.volume));
    show('l' + key.toLowerCase(), decimal(stats.isotropic));
    show('c' + key.toLowerCase(), stats.condition.toFixed(2));
    const rows = Array.from({ length: 4 }, (_, r) =>
      Array.from(stats.covariance.data.slice(4 * r, 4 * r + 4), (v) => decimal(v).padStart(8)).join(' ')
    );
    show('cov' + key, rows.join('\n'));
  }
  show('product', decimal(current.product));
  render(persist);
}

for (const b of choices)
  b.onclick = () => {
    choose(b.dataset.shape as Family);
    transform();
  };
for (const id of ['primal', 'polar']) {
  el(id).onclick = (e) => {
    const marker = (e.target as Element).closest('[data-pick]');
    if (marker) {
      facet.selectedIndex = Number(marker.getAttribute('data-pick'));
      render();
    }
  };
}
function step(delta: number) {
  facet.selectedIndex = (facet.selectedIndex + delta + facet.length) % facet.length;
  render();
}
el('prev').onclick = () => step(-1);
el('next').onclick = () => step(1);
facet.onchange = () => render();
// Avoid exhausting the browser's history update budget during a drag.
turn.oninput = () => render(false);
stretch.oninput = shear.oninput = () => transform(false);
turn.onchange = stretch.onchange = shear.onchange = saveState;
el('reset').onclick = () => {
  for (const input of [stretch, shear, turn]) input.value = input.defaultValue;
  transform();
};
const family = choices.find((b) => b.dataset.shape === params.get('shape'))?.dataset.shape;
choose((family as Family | undefined) ?? 'cube');
for (const input of [stretch, shear, turn]) {
  const value = params.get(input.id);
  if (value && Number.isFinite(Number(value))) input.value = value;
}
const which = Number(params.get('facet'));
if (Number.isInteger(which) && which >= 1 && which <= facet.length) facet.selectedIndex = which - 1;
transform();
