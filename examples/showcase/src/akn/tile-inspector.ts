import type { AKNTileComparison, AKNKeyDifference } from '@holotope/core';
import './tile-inspector.css';
import { createTileScene, CUT_LABELS, regularTileDifference, sourceWeights, tileSection, type Cut } from './tile-scene.js';
import { namedFlipFraction } from './flip-witness.js';
import { barycentrics, drawSection, drawSolid, drawWindow } from './tile-views.js';

const template = document.querySelector<HTMLTemplateElement>('#tile-inspector')!;
document.body.classList.add('tile-inspector');
document.body.replaceChildren(template.content.cloneNode(true));
document.title = 'The Switching Room · Holotope';
document.querySelector('#flip-fraction')!.textContent =
  'Along a straight move from Before to After, this four-tile region switches ' +
  (100 * namedFlipFraction().fraction).toFixed(2) +
  '% of the way through the shift. The percentage measures the shift in the hidden coordinates.';

const cutButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-cut]'));
const wholeBox = document.querySelector<HTMLInputElement>('#whole-box')!;
const orbit = document.querySelector<HTMLInputElement>('#tile-orbit')!;
const level = document.querySelector<HTMLInputElement>('#tile-level')!;
const plane = document.querySelector<HTMLSelectElement>('#tile-plane')!;
const select = document.querySelector<HTMLSelectElement>('#tile-choice')!;
const solids = document.querySelector<SVGSVGElement>('#solids')!;
const sectionView = document.querySelector<SVGSVGElement>('#tile-section')!;
const windowView = document.querySelector<SVGSVGElement>('#tile-window')!;
const details = document.querySelector<HTMLDetailsElement>('#lattice-evidence')!;
const status = document.querySelector('#tile-status')!;
const sectionStatus = document.querySelector('#section-status')!;
const selection = document.querySelector('#tile-selection')!;
const addresses = document.querySelector('#tile-addresses')!;
let cut: Cut = 'before';
let scene = createTileScene(cut, false);
let selectedKey = '';
let result: ReturnType<typeof tileSection> | undefined;
let triangles: ReturnType<typeof drawSection> = [];

function sceneStatus() {
  const differenceLine = document.querySelector<HTMLElement>('#tile-difference')!;
  differenceLine.hidden = !wholeBox.checked || scene.status === 'boundary-hit';
  if (!differenceLine.hidden) {
    const comparison: AKNTileComparison = regularTileDifference();
    const count = (delta: AKNKeyDifference) =>
      delta.retained.length + ' retained, ' + delta.removed.length + ' removed and ' + delta.added.length + ' added';
    differenceLine.textContent = comparison.status === 'compared'
      ? 'Before → After. Tiles: ' + count(comparison.tiles) + '. Sites: ' + count(comparison.sites) + '.'
      : 'Solid comparison is indeterminate. Boundary sites: ' +
        comparison.beforeBoundarySites + ' before and ' + comparison.afterBoundarySites + ' after.';
  }
  const prefix = 'Internal shift ' + CUT_LABELS[cut] + ' · ';
  if (scene.status === 'boundary-hit') {
    status.textContent =
      prefix +
      scene.boundaryCount +
      ' lattice sites meet the boundary in the finite box. Choose Before or After to see solids.';
    return;
  }
  status.textContent =
    prefix +
    scene.tiles.length +
    (wholeBox.checked
      ? ' solid tiles in the coefficient box [−2, 2]⁶.'
      : ' solid tiles inside the same twelve outer faces.');
}

function updateView() {
  if (scene.status !== 'regular-in-box') return;
  drawSolid(
    solids,
    scene,
    scene.tiles.findIndex((tile) => tile.key === selectedKey),
    (Number(orbit.value) * Math.PI) / 180
  );
}

function updateSelection(message?: string, weights?: readonly [number, number][]) {
  if (scene.status !== 'regular-in-box') return;
  const tile = scene.tiles.find((tile) => tile.key === selectedKey);
  selection.textContent =
    message ??
    (tile
      ? result?.tileRows.some(row => scene.status === 'regular-in-box' && scene.tiles[row]?.key === selectedKey)
        ? 'Selected ' + tile.kind + ' tile. Gold marks it in the other views.'
        : 'The slice misses your tile. It is still selected in the solid and the hidden-coordinate window.'
      : 'Pick a tile in the slice to find it in the other views.');
  select.value = selectedKey;
  if (tile) {
    const label = (row: number) => '(' + scene.points[row]!.coefficients.join(', ') + ')';
    const corners = document.createElement('p');
    corners.textContent = 'Eight corners · ' + tile.vertexRows.map(label).join(' · ');
    const source = document.createElement('p');
    source.textContent = 'Base (' + tile.base.join(', ') + ') · lattice axes ' + tile.axes.join(', ');
    addresses.replaceChildren(source, corners);
    if (weights) {
      const point = document.createElement('p');
      point.textContent =
        'Picked point · ' +
        weights.map(([row, weight]) => label(row) + ' × ' + weight.toFixed(4)).join(' + ');
      addresses.append(point);
    }
  } else addresses.replaceChildren();
  details.hidden = !tile;
  const points = scene.points;
  drawWindow(windowView, tile?.vertexRows.map((row) => points[row]!.perpendicular) ?? []);
  updateView();
}

function drawSlice() {
  if (scene.status !== 'regular-in-box' || !result) return;
  triangles = drawSection(
    sectionView,
    result,
    scene.tiles.findIndex((tile) => tile.key === selectedKey)
  );
}

function updateSection(centerOnSelection = false) {
  if (scene.status !== 'regular-in-box') return;
  const normal = plane.value === 'z' ? [0, 0, 1] : [0.45, 0.2, 0.87];
  const length = Math.hypot(...normal);
  const project = scene.tiles.flatMap((tile) =>
    tile.vertexRows.map((row) =>
      scene.points[row]!.parallel.reduce((sum, value, i) => sum + (value * normal[i]!) / length, 0)
    )
  );
  const low = Math.min(...project) - 0.15;
  const high = Math.max(...project) + 0.15;
  const selected = centerOnSelection ? scene.tiles.find(tile => tile.key === selectedKey) : undefined;
  let offset = low + ((high - low) * Number(level.value)) / 100;
  if (selected) {
    offset = selected.vertexRows.reduce((sum, row) => sum +
      scene.points[row]!.parallel.reduce((dot, value, i) => dot + value * normal[i]!, 0) / length /
      selected.vertexRows.length, 0);
    level.value = String(100 * (offset - low) / (high - low));
  }
  result = tileSection(scene, normal, offset);
  const ids = [...new Set(result.tileRows)].sort((a, b) => a - b);
  const tiles = scene.tiles;
  select.replaceChildren(
    new Option('Choose a tile', ''),
    ...ids.map(
      (row) =>
        new Option(
          tiles[row]!.kind +
            ' · ' +
            tiles[row]!.base.join(',') +
            ' · axes ' +
            tiles[row]!.axes.join(','),
          tiles[row]!.key
        )
    )
  );
  select.disabled = !ids.length;
  sectionStatus.textContent = ids.length
    ? ids.length + ' tiles meet the plane at ' + offset.toFixed(2) + '.'
    : 'No filled section at this position. Move the slice toward the middle.';
  drawSlice();
}

function setCut(next: Cut, centerOnSelection = false) {
  cut = next;
  const previousKey = selectedKey;
  scene = createTileScene(cut, wholeBox.checked);
  for (const button of cutButtons)
    button.setAttribute('aria-pressed', String(button.dataset.cut === cut));
  sceneStatus();
  if (scene.status === 'boundary-hit') {
    result = undefined;
    triangles = [];
    selectedKey = '';
    drawWindow(windowView, []);
    solids.replaceChildren();
    sectionView.replaceChildren();
    addresses.replaceChildren();
    select.replaceChildren(new Option('Choose a regular cut', ''));
    selection.textContent = 'The centered cut has no solid tile selection.';
    sectionStatus.textContent = '';
    details.hidden = true;
    for (const item of [select, level, plane, orbit]) item.disabled = true;
    return;
  }
  for (const item of [level, plane, orbit]) item.disabled = false;
  if (!scene.tiles.some((tile) => tile.key === previousKey)) selectedKey = '';
  updateSection(centerOnSelection);
  updateSelection(
    previousKey && !selectedKey
      ? centerOnSelection
        ? 'That tile is not in this cut. Pick another in the slice.'
        : 'The previous tile is absent from this source. Pick another in the slice.'
      : undefined
  );
}

sectionView.addEventListener('click', (event) => {
  if (!result || scene.status !== 'regular-in-box') return;
  const matrix = sectionView.getScreenCTM();
  if (!matrix) return;
  const { x, y } = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  const hits = new Map<number, { triangle: number; weights: number[] }>();
  for (const [triangle, shape] of triangles.entries()) {
    const weights = barycentrics(shape, x, y);
    const tile = result.tileRows[triangle]!;
    if (weights && !hits.has(tile)) hits.set(tile, { triangle, weights });
  }
  if (!hits.size) return;
  const tileList = scene.tiles;
  const current = tileList.findIndex((tile) => tile.key === selectedKey);
  const chosen = hits.has(current) ? current : hits.keys().next().value!;
  const first = hits.get(chosen)!;
  selectedKey = tileList[chosen]!.key;
  const message =
    hits.size === 1
      ? undefined
      : 'This point borders ' +
        [...hits.keys()]
          .map((row) => '(' + tileList[row]!.base.join(', ') + ') axes ' + tileList[row]!.axes.join(','))
          .join(' and ') +
        '. The address weights below are for the highlighted tile.';
  updateSelection(message, sourceWeights(result.section, first.triangle, first.weights));
  drawSlice();
  details.open = true;
});
for (const button of cutButtons) button.onclick = () => setCut(button.dataset.cut as Cut);
wholeBox.onchange = () => setCut(cut);
orbit.oninput = updateView;
for (const input of [level, plane])
  input.oninput = () => {
    updateSection();
    updateSelection();
  };
select.onchange = () => {
  selectedKey = select.value;
  updateSelection();
  drawSlice();
  if (selectedKey) details.open = true;
};
const params = new URLSearchParams(location.search);
const requestedCut = params.get('cut');
const initialCut = requestedCut === 'after' || requestedCut === 'singular' ? requestedCut : 'before';
selectedKey = params.get('tile') ?? '';
setCut(initialCut, selectedKey !== '');
if (selectedKey) details.open = true;
