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
function project(coords: readonly number[], t: number): number[] {
  let [x = 0, y = 0, z = 0, w = 0] = coords;
  if (!akn) {
    const c = Math.cos(t),
      s = Math.sin(t);
    [x, w] = [c * x - s * w, s * x + c * w];
    const f = 3 / (3.9 - w);
    x *= f;
    y *= f;
    z *= f;
  }
  const a = akn ? t + 0.45 : 0.62,
    b = 0.38;
  const rx = Math.cos(a) * x + Math.sin(a) * z,
    rz = -Math.sin(a) * x + Math.cos(a) * z;
  return [rx, Math.cos(b) * y - Math.sin(b) * rz, Math.sin(b) * y + Math.cos(b) * rz];
}
function render() {
  const S = study(),
    neighbours = new Set(S.index.neighboursOf(picked)),
    t = (Number($<HTMLInputElement>('angle').value) * Math.PI) / 180;
  const gap = akn ? 0 : Number($<HTMLInputElement>('gap').value) / 100;
  const records: { coords: number[][]; cell: number; depth: number; id: number; owners: number }[] = [];
  const all: number[][] = [];
  const seen = new Set<number>(),
    only = akn && $<HTMLInputElement>('onlyShell').checked;
  S.cells.forEach((cell, c) => {
    const p = cell.map((i) => S.points[i]!);
    const center = p[0]!.map((_, j) => p.reduce((n, v) => n + v[j]!, 0) / 8);
    const verts = p.map((v) =>
      project(
        v.map((x, j) => x + center[j]! * gap * 1.15),
        t
      )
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
    poly.style.cursor = 'pointer';
    const title = document.createElementNS(NS, 'title');
    title.textContent = S.names[r.cell] + ' · ' + r.owners + ' source owner(s)';
    poly.append(title);
    poly.onclick = () => {
      picked = r.cell;
      $('prediction-result').textContent = '';
      detail = describe(r.id);
      update();
    };
    frag.append(poly);
  }
  svg.replaceChildren(frag);
}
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
for (const id of ['angle', 'gap']) $(id).addEventListener('input', render);
if (akn) {
  $<HTMLInputElement>('onlyShell').checked = true;
  restoreTile();
}
update();
