import { Rotor4, VecN } from '@holotope/core';
import { flipStudy, shellKeys, tesseractStudy } from './facet-neighbour-model';
import { facetStudyTileKey } from './akn/tile-scene.js';
const cube = tesseractStudy(),
  before = flipStudy(false),
  after = flipStudy(true);
const shellBefore = shellKeys(before),
  shellAfter = shellKeys(after);
const unchanged = JSON.stringify(shellBefore) === JSON.stringify(shellAfter);
const occupied = (s: typeof before) => new Set(s.cells.flat().map((i) => s.labels[i]!));
const aSites = occupied(before),
  bSites = occupied(after);
const removed = [...aSites].filter((v) => !bSites.has(v)),
  added = [...bSites].filter((v) => !aSites.has(v));
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const svg = document.querySelector<SVGSVGElement>('#view')!,
  NS = 'http://www.w3.org/2000/svg';
const yaw = $<HTMLInputElement>('yaw');
const pitch = $<HTMLInputElement>('pitch');
const xw = $<HTMLInputElement>('angle');
const yw = $<HTMLInputElement>('hidden-pitch');
const gapInput = $<HTMLInputElement>('gap');
const viewInputs = [yaw, pitch, xw, yw, gapInput];
const hiddenTurn = $<HTMLButtonElement>('hidden-turn');
let turn4D = false;
let akn = location.hash === '#akn',
  post = false,
  picked = 0,
  detail = '',
  revealed = false;
const loops = [
  [0, 2, 6, 4],
  [1, 3, 7, 5],
  [0, 1, 5, 4],
  [2, 3, 7, 6],
  [0, 1, 3, 2],
  [4, 5, 7, 6]
];
function study() {
  return akn ? (post ? after : before) : cube;
}
function button(s: string, cb: () => void, role?: string) {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = s;
  b.onclick = cb;
  if (role) b.dataset.role = role;
  return b;
}
function pick(id: number) {
  picked = id;
  detail = '';
  revealed = false;
  $('prediction-result').textContent = '';
  update();
}
function projectionForView() {
  const radians = (input: HTMLInputElement) => (input.valueAsNumber * Math.PI) / 180;
  const a = radians(yaw), b = radians(pitch);
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  const rotor = akn ? undefined : Rotor4.fromPlanes([
    { i: 0, j: 3, angle: radians(xw) },
    { i: 1, j: 3, angle: radians(yw) }
  ]);
  return (coords: number[]) => {
    const point = rotor ? rotor.applyToPoint(new VecN(coords)).data : coords;
    const [x = 0, y = 0, z = 0, w = 0] = point;
    const scale = rotor ? 3 / (3.9 - w) : 1;
    const rx = ca * x + sa * z;
    const rz = -sa * x + ca * z;
    return [scale * rx, scale * (cb * y - sb * rz), scale * (sb * y + cb * rz)];
  };
}
function render() {
  const S = study(),
    neighbours = new Set(S.index.neighboursOf(picked));
  const project = projectionForView();
  const gap = akn ? 0 : gapInput.valueAsNumber / 100;
  const records: { coords: number[][]; cell: number; depth: number; id: number; owners: number }[] = [];
  const all: number[][] = [];
  const seen = new Set<number>(),
    only = akn && $<HTMLInputElement>('onlyShell').checked;
  S.cells.forEach((cell, c) => {
    const p = cell.map((i) => S.points[i]!);
    const center = p[0]!.map((_, j) => p.reduce((n, v) => n + v[j]!, 0) / 8);
    const verts = p.map((v) =>
      project(v.map((x, j) => x + center[j]! * gap * 1.15))
    );
    all.push(...verts);
    loops.forEach((loop, k) => {
      const id = S.index.facetsOf(c)[k]!,
        owners = S.index.facets[id]!.owners.length;
      if (only && owners !== 1) return;
      // With a shared geometric face, draw once when possible, keeping the
      // selected cell's copy. The cell control exposes every owner independently.
      if (gap === 0) {
        if (c !== picked && S.index.facets[id]!.owners.includes(picked)) return;
        if (seen.has(id)) return;
        seen.add(id);
      }
      const coords = loop.map((i) => verts[i]!);
      records.push({ coords, cell: c, id, owners, depth: coords.reduce((n, v) => n + v[2]!, 0) / 4 });
    });
  });
  const xs = all.map((v) => v[0]!),
    ys = all.map((v) => v[1]!),
    loX = Math.min(...xs),
    hiX = Math.max(...xs),
    loY = Math.min(...ys),
    hiY = Math.max(...ys);
  const scale = Math.min(485 / (hiX - loX || 1), 344 / (hiY - loY || 1));
  const map = (v: number[]) =>
    [
      (280 + (v[0]! - (loX + hiX) / 2) * scale).toFixed(2),
      (210 - (v[1]! - (loY + hiY) / 2) * scale).toFixed(2)
    ].join(',');
  const frag = document.createDocumentFragment();
  for (const r of records.sort((a, b) => a.depth - b.depth)) {
    const poly = document.createElementNS(NS, 'polygon'),
      chosen = r.cell === picked;
    const col = only
      ? '#72e5c0'
      : chosen
        ? '#ffc177'
        : akn
          ? r.owners === 1
            ? '#6edabb'
            : '#c5a8e2'
          : revealed && neighbours.has(r.cell)
            ? '#72e5c0'
            : '#9c9caf';
    poly.setAttribute('points', r.coords.map(map).join(' '));
    poly.setAttribute('fill', col);
    poly.setAttribute('fill-opacity', only ? '.18' : chosen ? '.34' : '.095');
    poly.setAttribute('stroke', col);
    poly.setAttribute('stroke-width', chosen ? '2.2' : '1.1');
    poly.setAttribute('stroke-opacity', chosen ? '1' : '.76');
    poly.dataset.cell = String(r.cell);
    poly.dataset.face = String(r.id);
    const title = document.createElementNS(NS, 'title');
    title.textContent = S.names[r.cell] + ' · ' + r.owners + ' source owner(s)';
    poly.append(title);
    frag.append(poly);
  }
  svg.replaceChildren(frag);
}
function updateViewHelp() {
  hiddenTurn.hidden = akn;
  hiddenTurn.setAttribute('aria-pressed', String(turn4D));
  $('hidden-angles').hidden = akn;
  $('view-action').textContent = turn4D
    ? 'Drag to turn through W. Tap a face to inspect it.'
    : 'Drag to orbit. Tap a face to inspect it.';
  $('view-keyboard').textContent = akn || turn4D ? '' : 'Option/Alt-drag turns through W.';
}

function turnInputs(hidden: boolean) {
  return hidden ? [xw, yw] as const : [yaw, pitch] as const;
}

function applyTurn(horizontal: HTMLInputElement, vertical: HTMLInputElement, x: number, y: number) {
  horizontal.value = String(((x + 180) % 360 + 360) % 360 - 180);
  vertical.value = String(vertical === pitch
    ? Math.max(-85, Math.min(85, y))
    : ((y + 180) % 360 + 360) % 360 - 180);
  render();
}

let gesture: {
  id: number;
  startX: number;
  startY: number;
  horizontal: HTMLInputElement;
  vertical: HTMLInputElement;
  yaw: number;
  pitch: number;
  speed: number;
  face?: { cell: number; id: number };
  moved: boolean;
} | undefined;

function releaseGesture(pointerId: number) {
  if (gesture?.id !== pointerId) return;
  gesture = undefined;
  delete svg.dataset.dragging;
  if (svg.hasPointerCapture(pointerId)) svg.releasePointerCapture(pointerId);
}

svg.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0 || gesture || event.metaKey || event.ctrlKey) return;
  const [horizontal, vertical] = turnInputs(!akn && (turn4D || event.altKey));
  const polygon = (event.target as Element).closest<SVGPolygonElement>('polygon[data-face]');
  gesture = {
    id: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    horizontal,
    vertical,
    yaw: horizontal.valueAsNumber,
    pitch: vertical.valueAsNumber,
    speed: event.shiftKey ? 0.13 : 0.52,
    ...(polygon ? { face: { cell: Number(polygon.dataset.cell), id: Number(polygon.dataset.face) } } : {}),
    moved: false
  };
  svg.focus({ preventScroll: true });
  svg.setPointerCapture(event.pointerId);
});
svg.addEventListener('pointermove', (event) => {
  if (!gesture || gesture.id !== event.pointerId) return;
  const dx = event.clientX - gesture.startX, dy = event.clientY - gesture.startY;
  if (!gesture.moved && Math.hypot(dx, dy) < 5) return;
  gesture.moved = true;
  svg.dataset.dragging = '';
  applyTurn(gesture.horizontal, gesture.vertical,
    gesture.yaw + dx * gesture.speed, gesture.pitch + dy * gesture.speed);
});
svg.addEventListener('pointerup', (event) => {
  if (!gesture || gesture.id !== event.pointerId) return;
  const face = gesture.moved ? undefined : gesture.face;
  releaseGesture(event.pointerId);
  if (!face) return;
  picked = face.cell;
  $('prediction-result').textContent = '';
  detail = describe(face.id);
  update();
});
for (const type of ['pointercancel', 'lostpointercapture'] as const) {
  svg.addEventListener(type, (event) => releaseGesture(event.pointerId));
}
svg.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || gesture) return;
  const x = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
  const y = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
  if (!x && !y) return;
  event.preventDefault();
  const [horizontal, vertical] = turnInputs(!akn && (turn4D || event.altKey));
  const step = event.shiftKey ? 1 : 4;
  applyTurn(horizontal, vertical, horizontal.valueAsNumber + x * step, vertical.valueAsNumber + y * step);
});
hiddenTurn.onclick = () => {
  if (gesture) releaseGesture(gesture.id);
  turn4D = !turn4D;
  updateViewHelp();
};
$('reset-view').onclick = () => {
  if (gesture) releaseGesture(gesture.id);
  for (const input of viewInputs) input.value = input.defaultValue;
  turn4D = false;
  updateViewHelp();
  render();
};
function describe(id: number) {
  const S = study(),
    f = S.index.facets[id]!;
  return (
    'Source vertices: ' +
    f.vertices.map((v) => S.labels[v]).join(' · ') +
    ' | Owners: ' +
    f.owners.map((c) => S.names[c]).join(', ') +
    '.'
  );
}
function restoreTile() {
  const params = new URLSearchParams(location.search);
  post = params.get('cut') === 'after';
  const key = params.get('tile');
  picked = key ? study().cells.findIndex((_, row) => facetStudyTileKey(post, row) === key) : 0;
  if (picked < 0) picked = 0;
}

function update() {
  if (gesture) releaseGesture(gesture.id);
  const active = document.activeElement as HTMLElement | null;
  const focusedFace = active?.dataset.crossFace;
  const focusedCell = active?.dataset.sourceCell;
  const S = study(),
    N = new Set(S.index.neighboursOf(picked));
  $('cubeTab').setAttribute('aria-pressed', String(!akn));
  $('aknTab').setAttribute('aria-pressed', String(akn));
  $('flipControls').hidden = !akn;
  $('tilesLink').hidden = !akn;
  $('selected-addresses').hidden = !akn;
  if (akn) {
    const params = new URLSearchParams({ cut: post ? 'after' : 'before', tile: facetStudyTileKey(post, picked) });
    $<HTMLAnchorElement>('slice-tile').href = './akn.html?view=tiles&' + params.toString();
    const stateUrl = '?' + params.toString() + '#akn';
    if (location.search + location.hash !== stateUrl) history.replaceState(history.state, '', stateUrl);
    $('selected-addresses').textContent =
      'Eight corners · ' + S.cells[picked]!.map(row => '(' + S.labels[row]!.split(',').join(', ') + ')').join(' · ');
  }
  $('prediction-panel').hidden = akn;
  $('stats').hidden = !akn && !revealed;
  $('cross-heading').hidden = !akn && !revealed;
  $('faces').hidden = !akn && !revealed;
  $('reveal-neighbours').hidden = revealed;
  $('separateLabel').hidden = akn;
  updateViewHelp();
  $('before').setAttribute('aria-pressed', String(!post));
  $('after').setAttribute('aria-pressed', String(post));
  $('lead').textContent = akn
    ? 'Switch between two fillings of the same region. Do the faces you could touch from outside change?'
    : 'Choose one of eight cubes. Predict which other cube shares no square with it. Then reveal the shared faces and cross one.';
  $('kind').textContent = akn ? 'AKN · bounded four-cell region' : 'Tesseract · boundary of the 4-cube';
  $('question').textContent = 'Selected: ' + S.names[picked];
  $('stats').textContent =
    N.size +
    ' neighbours · ' +
    S.index.facetsOf(picked).length +
    ' faces of this cell · ' +
    S.index.facets.length +
    ' distinct faces in this study';
  $('shell').textContent = akn
    ? unchanged
      ? shellBefore.length + ' identical exterior faces in both states.'
      : 'Exterior faces differ.'
    : revealed
      ? 'The opposite cube shares no square with the selected cube.'
      : '';
  $('legend').textContent = akn
    ? $<HTMLInputElement>('onlyShell').checked
      ? 'Teal: outer shell only. The same source quads enclose both fillings.'
      : 'Gold: selected cell. On other cells: teal for the shell, violet for a shared interior face.'
    : revealed
      ? 'Gold: selected cube. Mint: shares a square. Gray: opposite cube.'
      : 'Gold: selected cube. Rotate or separate the drawing before you make a prediction.';
  $('exchange').hidden = !akn;
  $('exchange').textContent = akn
    ? 'Interior site (6D): ' +
      (post ? added : removed).map((s) => '(' + s + ')').join(', ') +
      (post ? ' enters.' : ' leaves on the next cut.')
    : '';
  $('method').textContent = akn
    ? 'The two internal offsets are (1,1,2)/7 and (2,1,2)/7. Six-dimensional addresses identify the vertices. One owner means exposed in this four-cell region, not a free surface of a crystal. Switching cuts resets the selected cell.'
    : 'Two cells are neighbours only if they own the same source square. Shared pixels, projected crossings and apparent distances do not enter this test.';
  $('cells').replaceChildren(
    ...S.names.map((name, i) => {
      const b = button(
        name,
        () => pick(i),
        i === picked ? 'selected' : !akn && !revealed ? undefined : N.has(i) ? 'neighbour' : 'opposite'
      );
      b.setAttribute('aria-pressed', String(i === picked));
      b.dataset.sourceCell = String(i);
      return b;
    })
  );
  const prediction = $<HTMLSelectElement>('prediction');
  const previous = prediction.value;
  prediction.replaceChildren(
    new Option('Choose a cube', ''),
    ...S.names.flatMap((name, i) => (i === picked ? [] : [new Option(name, String(i))]))
  );
  prediction.value = Array.from(prediction.options).some((option) => option.value === previous)
    ? previous
    : '';
  $('faces').replaceChildren(
    ...S.index.facetsOf(picked).map((id) => {
      const other = S.index.facets[id]!.owners.find((c) => c !== picked);
      const cross = button(other === undefined ? 'Exposed #' + id : 'Cross to ' + S.names[other], () => {
        if (other !== undefined) picked = other;
        $('prediction-result').textContent = '';
        detail = describe(id);
        update();
      });
      cross.dataset.crossFace = String(id);
      return cross;
    })
  );
  $('detail').textContent = detail || 'Select a face to see its source vertices and owners.';
  render();
  if (focusedFace !== undefined) document.querySelector<HTMLElement>('[data-cross-face="' + focusedFace + '"]')?.focus({ preventScroll: true });
  else if (focusedCell !== undefined) document.querySelector<HTMLElement>('[data-source-cell="' + focusedCell + '"]')?.focus({ preventScroll: true });
}
function tab(next: boolean) {
  if (gesture) releaseGesture(gesture.id);
  turn4D = false;
  akn = next;
  post = false;
  picked = 0;
  detail = '';
  revealed = false;
  $('prediction-result').textContent = '';
  $<HTMLInputElement>('onlyShell').checked = next;
  if (next) restoreTile();
  update();
}
$('cubeTab').onclick = () => {
  location.hash = 'tesseract';
  tab(false);
};
$('aknTab').onclick = () => {
  location.hash = 'akn';
  tab(true);
};
window.addEventListener('hashchange', () => {
  const next = location.hash === '#akn';
  if (akn !== next) tab(next);
});
$('before').onclick = () => {
  post = false;
  pick(0);
};
$('after').onclick = () => {
  post = true;
  pick(0);
};
$('onlyShell').addEventListener('input', update);
$('check-prediction').onclick = () => {
  const guess = $<HTMLSelectElement>('prediction').value;
  if (guess === '') {
    $('prediction-result').textContent = 'Choose a cube first.';
    return;
  }
  const shared = cube.index.neighboursOf(picked).includes(Number(guess));
  $('prediction-result').textContent = shared
    ? 'That cube shares a square with yours. The gray cube across the same axis is the one you were looking for.'
    : 'Correct. The opposite cube shares no square. Try crossing one of the six shared faces.';
  revealed = true;
  update();
};
$('reveal-neighbours').onclick = () => {
  revealed = true;
  update();
};
for (const input of viewInputs) input.addEventListener('input', () => {
  if (gesture) releaseGesture(gesture.id);
  render();
});
if (akn) {
  $<HTMLInputElement>('onlyShell').checked = true;
  restoreTile();
}
update();
