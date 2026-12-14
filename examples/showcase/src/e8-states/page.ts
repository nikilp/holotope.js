import { icosianE8Data } from '@holotope/core';
import { indexE8Neighbourhood } from '../e8-neighbourhood.js';
import { gramTable, digit, size, stride } from './model.js';
import { experiment } from './experiment.js';
import { folds } from './folds.js';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const data = icosianE8Data();
const index = indexE8Neighbourhood(data);
const { bytes, opposite, get } = gramTable(index);
const colours = ['#ff806b', '#c19bff', '#758cae', '#50e1cc', '#ffcf70'];
const labels = ['Antipode', 'Obtuse · 120°', 'Perpendicular · 90°', 'Contact · 60°', 'Pinned root'];
const signed = (v: number) => (v > 0 ? '+' + v : String(v).replace('-', '−'));
const labelIndex = (i: number) => String(i + 1).padStart(3, '0');
const pin = el<HTMLInputElement>('pin'),
  partner = el<HTMLInputElement>('partner');
const strip = el<HTMLCanvasElement>('row'),
  gram = el<HTMLCanvasElement>('gram');
const params = new URLSearchParams(location.search);
let row = index.rows.get(params.get('root') ?? '') ?? 0;
let column = index.rows.get(params.get('other') ?? '') ?? Array.from(index.neighbours[row]!)[0]!;
const modes = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-mode]'));
let mode = modes.find((b) => b.dataset.mode === params.get('view'))?.dataset.mode ?? 'space';
const draw = folds(data, (i) => choose(i, column), colours);
const products = new Int8Array(size);
const relations = experiment(data.roots, get, colours, (j) => choose(row, j));

function button(parent: string, onClick: () => void) {
  const b = document.createElement('button');
  b.onclick = onClick;
  el(parent).appendChild(b);
  return b;
}

const legend = labels.map((label, i) => {
  const b = button('legend', () => {
    // Cycle through every root with this relation to the current pin.
    for (let k = 1; k <= size; k++) {
      const j = (column + k) % size;
      if (products[j] === i - 2) return choose(row, j);
    }
  });
  b.style.setProperty('--dot', colours[i]!);
  b.innerHTML = '<i></i><b>' + signed(i - 2) + '</b><span>' + label + '</span><em></em>';
  return b;
});

function renderMatrix() {
  const ctx = gram.getContext('2d')!;
  for (let i = 0; i < size; i++) {
    for (let j = 0; j < size; j++) {
      ctx.fillStyle = colours[get(i, j) + 2]!;
      ctx.fillRect(j, i, 1, 1);
    }
  }
}
let matrixReady = false;
const byteButtons = Array.from({ length: stride }, (_, i) =>
  button('byteGrid', () => choose(row, i * 3 + (column % 3)))
);
const lanes = [0, 1, 2].map((i) => button('lanes', () => choose(row, column - (column % 3) + i)));

function renderBytes() {
  el('byteTitle').textContent = 'Row ' + labelIndex(row) + ' · hexadecimal';
  const selected = Math.floor(column / 3);
  byteButtons.forEach((b, i) => {
    const code = bytes[row * stride + i]!.toString(16).padStart(2, '0').toUpperCase();
    b.textContent = code;
    b.setAttribute(
      'aria-label',
      'Byte ' + (i + 1) + ', hex ' + code + ', columns ' + (i * 3 + 1) + ' to ' + (i * 3 + 3)
    );
    b.setAttribute('aria-pressed', String(i === selected));
  });
  const byte = bytes[row * stride + selected]!;
  const digits = lanes.map((b, lane) => {
    const d = digit(byte, lane);
    b.style.setProperty('--dot', colours[d]!);
    b.innerHTML =
      '<span>Col ' + labelIndex(3 * selected + lane) + '</span>' + signed(d - 2) + ' → ' + d;
    b.setAttribute('aria-pressed', String(lane === column % 3));
    return d;
  });
  el('equation').textContent =
    digits[0] +
    ' + 5×' +
    digits[1] +
    ' + 25×' +
    digits[2] +
    ' = ' +
    byte +
    ' = 0x' +
    byteButtons[selected]!.textContent;
}

function coords(id: string, i: number) {
  const cells = index.coordinates[i]!.map((x) => {
    const cell = document.createElement('span');
    cell.textContent = signed(Number(x));
    return cell;
  });
  el(id).replaceChildren(...cells);
}

const percent = (i: number) => ((i + 0.5) * 100) / size + '%';
function choose(i: number, j: number) {
  row = i;
  column = j;
  pin.value = String(row + 1);
  partner.value = String(column + 1);
  coords('coords', row);
  coords('other', column);
  const counts = new Uint16Array(5);
  const ctx = strip.getContext('2d')!;
  for (let k = 0; k < size; k++) {
    const value = (products[k] = get(row, k));
    counts[value + 2]!++;
    ctx.fillStyle = colours[value + 2]!;
    ctx.fillRect(k, 0, 1, 1);
  }
  const value = products[column]!;
  legend.forEach((b, k) => {
    b.querySelector('em')!.textContent = String(counts[k]);
    b.setAttribute('aria-pressed', String(k === value + 2));
  });
  el('rowTitle').textContent = 'Row ' + labelIndex(row) + ' × Col ' + labelIndex(column);
  el('cursor').style.left = percent(column);
  el('pair').textContent = '⟨a, b⟩ = ' + signed(value);
  el('pair').style.color = colours[value + 2]!;
  el('distance').textContent = 'd² = ' + (4 - 2 * value);
  el<HTMLButtonElement>('swap').disabled = row === column;
  for (const b of modes) {
    const visible = b.dataset.mode === mode;
    b.setAttribute('aria-pressed', String(visible));
    el(b.dataset.mode!).hidden = !visible;
  }
  if (mode === 'space') draw(row, column, products);
  if (mode === 'relations') relations.render(row, column);
  if (mode === 'packed') renderBytes();
  if (mode === 'matrix') {
    if (!matrixReady) renderMatrix();
    matrixReady = true;
    el('crossX').style.left = percent(column);
    el('crossY').style.top = percent(row);
  }
  const root = index.keys[row]!;
  el<HTMLAnchorElement>('fold').href = './e8.html?root=' + encodeURIComponent(root);
  const query = new URLSearchParams({ root, other: index.keys[column]!, view: mode });
  if (relations.power) query.set('power', String(relations.power));
  if (location.protocol !== 'file:' && location.search !== '?' + query)
    history.replaceState(null, '', '?' + query);
}

for (const b of modes)
  b.onclick = () => {
    mode = b.dataset.mode!;
    choose(row, column);
  };
function bind(input: HTMLInputElement, first: boolean) {
  input.onchange = () => {
    const i = input.valueAsNumber - 1;
    if (!Number.isInteger(i) || i < 0 || i >= size) input.value = String((first ? row : column) + 1);
    else choose(first ? i : row, first ? column : i);
  };
}
bind(pin, true);
bind(partner, false);
el('prev').onclick = () => choose((row + size - 1) % size, column);
el('next').onclick = () => choose((row + 1) % size, column);
el('opposite').onclick = () => choose(opposite[row]!, column);
el('swap').onclick = () => choose(column, row);
const cellAt = (fraction: number) => Math.max(0, Math.min(size - 1, Math.floor(size * fraction)));
for (const canvas of [gram, strip])
  canvas.onclick = (e) => {
    const box = canvas.getBoundingClientRect();
    choose(
      canvas === gram ? cellAt((e.clientY - box.top) / box.height) : row,
      cellAt((e.clientX - box.left) / box.width)
    );
  };
gram.onkeydown = (e) => {
  const dx = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft');
  const dy = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp');
  if (!dx && !dy) return;
  e.preventDefault();
  choose((row + dy + size) % size, (column + dx + size) % size);
};
choose(row, column);
