import { cover, letter, letters, limit, rootKeys, study, encode, replay } from './model.js';
import { drawGraph, drawPath, drawRoom, drawSeam } from './drawing.js';

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const btn = (id: string) => el<HTMLButtonElement>(id);
const room = document.querySelector<SVGSVGElement>('#room')!;
const destination = el<HTMLSelectElement>('destination');
const frame = el<HTMLInputElement>('frame');
let route = study('ABab'),
  picked = route.word.length,
  front = 0;
let reviewing = false;
const notice = el('notice');
const name = (i: number) => String(i).padStart(3, '0');

function paintSeam() {
  const step = route.crossings[picked - 1];
  const oldFocus = document.activeElement?.getAttribute('data-face');
  room.innerHTML = drawRoom(front, step?.exit);
  if (oldFocus !== null && oldFocus !== undefined)
    room.querySelector<SVGElement>(`[data-face="${oldFocus}"]`)?.focus({ preventScroll: true });
  for (const b of Array.from(el('keys').querySelectorAll('button'))) {
    b.classList.toggle('active', Number(b.value) === step?.exit);
    b.disabled = route.word.length === limit;
  }
  for (const b of Array.from(el('steps').querySelectorAll('button')))
    b.setAttribute('aria-pressed', String(Number(b.value) === picked));
  el('gluing').toggleAttribute('hidden', !step);
  el('pair').textContent = step
    ? `Exit ${letter(step.exit)} · enter ${letter(step.entry)}.`
    : 'A and a are opposites.';
  el('seam-title').textContent = step
    ? `Step ${picked} · out ${letter(step.exit)}, in ${letter(step.entry)}`
    : 'Follow a face';
  el('seam').textContent = step
    ? `Cell ${step.from} and cell ${step.to} share pentagon ${step.pentagon}. Match the corner numbers to see the twist. Both faces are viewed from the exit side.`
    : 'Cross a face to see the paired corners and the source pentagon.';
  el('ids').textContent = step ? 'Global corners 1–5: ' + step.vertices.join(' · ') : '';
  el('gluing').innerHTML = step ? drawSeam(step) : '';
  drawPath(route.cells, picked);
}

function endReplay() {
  reviewing = false;
  el('proof').hidden = true;
  if (route.end === 0) btn('shorter').textContent = 'Show contraction →';
  paintSeam();
}

function inspect(i: number) {
  picked = i;
  endReplay();
}

function render() {
  const { word, end, shortest, cells } = route;
  const closed = end === 0;
  for (const b of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-word]')))
    b.setAttribute('aria-pressed', String(b.dataset.word === word));
  el('steps').innerHTML = word.length
    ? Array.from(
        word,
        (l, i) =>
          `<button value="${i + 1}" aria-label="Inspect step ${i + 1} through ${l}" class="${l === l.toLowerCase() ? 'inverse' : ''}">${l}</button>`
      ).join('')
    : 'Start at cell 0';
  btn('undo').disabled = btn('clear').disabled = !word.length;
  el('end').textContent = 'End · ' + end;
  el('status').textContent = word
    ? `Cell 0 → ${end} · ${closed ? 'Returns' : 'Does not return'} ↓`
    : 'Start at cell 0 ↓';
  el('balance').textContent =
    'Net crossings (capitals minus lowercase): ' +
    route.balance.map((v, i) => letter(i) + ' ' + v).join(' · ') +
    '.';
  destination.value = String(end);
  el('verdict').textContent = !word
    ? 'Choose a first crossing'
    : closed
      ? 'The lift returns. This loop can shrink.'
      : 'The lift ends in a different cell.';
  el('why').textContent = !word
    ? 'Each dot on the right is a different lift of the same starting point.'
    : closed
      ? `Back at cell 0 after ${word.length} crossings. Replay the contraction in ${route.moves.length} moves.`
      : `Cell 0 → cell ${end}. This loop cannot shrink. ` +
        (shortest.length < word.length
          ? `The shorter route ${shortest} reaches the same cell.`
          : 'This route already uses the fewest crossings.');
  btn('shorter').hidden = !word || (!closed && shortest.length === word.length);
  btn('shorter').textContent = closed ? 'Show contraction →' : 'Try ' + shortest + ' →';
  el<HTMLAnchorElement>('root-link').href = './e8.html?root=' + encodeURIComponent(rootKeys[end]!);
  el('root-link').textContent = 'Inspect cell ' + end + ' as an E₈ root →';
  inspect(cells.length - 1);
}

function loadWord(word: string) {
  notice.textContent = '';
  if (word.length > limit) {
    notice.textContent = '32 crossings reached. Undo a step or clear the route.';
    return;
  }
  route = study(word);
  render();
}
function append(f: number) {
  loadWord(route.word + letter(f));
}
function toCell(i: number) {
  loadWord(encode(cover.shortestWord(i)));
}
function restore() {
  const hash = location.hash.slice(1);
  if (/^v1\.[A-Fa-f]{0,32}$/.test(hash)) return loadWord(hash.slice(3));
  const key = new URLSearchParams(location.search).get('root');
  if (!hash && key !== null && rootKeys.includes(key)) return toCell(rootKeys.indexOf(key));
  loadWord('ABab');
  if (hash || key !== null)
    notice.textContent = 'Unrecognised route or E₈ root. Showing the four-step example.';
}

function showMove() {
  const n = +frame.value,
    { cells, moves } = route;
  const path = replay(cells, moves, n),
    next = moves[n];
  drawPath(path, 0, next);
  btn('back').disabled = n === 0;
  btn('next').disabled = !next;
  const description = !next
    ? 'Only the starting point remains.'
    : next.kind === 'backtrack'
      ? `Retract the trip to cell ${next.via} and back.`
      : next.kind === 'expand'
        ? `Take a detour across the outlined triangle via cell ${next.via}.`
        : `Cross the outlined triangle to skip cell ${next.via}.`;
  el('move').textContent = `${n} / ${moves.length} · ${path.length - 1} edges left. ${description}`;
}
btn('shorter').onclick = () => {
  if (route.end !== 0) return loadWord(route.shortest);
  if (reviewing) return endReplay();
  reviewing = true;
  btn('shorter').textContent = 'Hide replay';
  el('proof').hidden = false;
  frame.max = String(route.moves.length);
  frame.value = '0';
  showMove();
  frame.focus({ preventScroll: true });
  el('proof').scrollIntoView({ block: 'nearest' });
};
el('status').onclick = () => {
  el('answer').scrollIntoView({ block: 'center' });
  el('answer').focus({ preventScroll: true });
};
frame.oninput = showMove;
btn('next').onclick = () => {
  frame.stepUp();
  showMove();
};
btn('back').onclick = () => {
  frame.stepDown();
  showMove();
};
btn('leave').onclick = endReplay;
btn('undo').onclick = () => loadWord(route.word.slice(0, -1));
btn('clear').onclick = () => loadWord('');
btn('flip').onclick = () => {
  front = cover.cross(0, front).entry;
  endReplay();
};
el('steps').onclick = (e) => {
  const b = (e.target as Element).closest('button');
  if (b) inspect(+b.value);
};
const cross = (e: Event) => {
  const id = (e.target as Element).getAttribute('data-face');
  if (id !== null) append(+id);
};
room.addEventListener('click', cross);
room.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    cross(e);
  }
});
for (const [f, l] of Array.from(letters).entries()) {
  const b = document.createElement('button');
  b.value = String(f);
  b.textContent = l;
  b.onclick = () => append(f);
  b.setAttribute('aria-label', 'Append ' + l);
  el('keys').append(b);
}
for (const b of Array.from(document.querySelectorAll<HTMLButtonElement>('[data-word]')))
  b.onclick = () => loadWord(b.dataset.word!);
cover.centres.forEach((_, i) => destination.add(new Option(name(i), String(i))));
destination.onchange = () => toCell(+destination.value);
el('dots').onclick = (e) => {
  const id = (e.target as Element).getAttribute('data-cell');
  if (id !== null) toCell(+id);
};
btn('share').onclick = async () => {
  const url = new URL(location.href);
  url.search = '';
  url.hash = 'v1.' + route.word;
  try {
    await navigator.clipboard.writeText(url.href);
    notice.textContent =
      location.protocol === 'file:'
        ? 'Local link copied. It reopens the route on this computer.'
        : 'Route link copied.';
  } catch {
    notice.textContent = 'Copy this route: ' + url.href;
  }
};
btn('export').onclick = () => {
  const blob = new Blob([JSON.stringify({ schema: 'holotope.poincare-walk/1', ...route }, null, 2)], {
    type: 'application/json'
  });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'holotope-loop-' + (route.word || 'start') + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
window.addEventListener('hashchange', restore);
drawGraph();
restore();
