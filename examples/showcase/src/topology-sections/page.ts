import { inspectSections } from './model.js';
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const rem = el<HTMLSelectElement>('remove'),
  pick = el<HTMLSelectElement>('pick'),
  offset = el<HTMLInputElement>('offset'),
  angle = el<HTMLInputElement>('angle');
for (let i = 0; i < 6; i++) rem.add(new Option('Remove facet ' + i, String(i)));
const defaultTriangle = 7;
let model = inspectSections();
let selected: number | null = defaultTriangle;
let parent = model.trace(defaultTriangle).parent;
const facetButtons = Array.from({ length: 6 }, (_, id) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = 'F' + id;
  button.onclick = () => {
    parent = id;
    selected = null;
    paint();
  };
  return button;
});
el('parents').replaceChildren(...facetButtons);
function paint() {
  const b = model.b,
    a = (Number(angle.value) * Math.PI) / 180;
  const project = (i: number) => {
    const j = i * 3,
      x = b.chartPositions[j]!,
      y = b.chartPositions[j + 1]!,
      z = b.chartPositions[j + 2]!;
    const u = x * Math.cos(a) + z * Math.sin(a),
      d = z * Math.cos(a) - x * Math.sin(a);
    return [u * 345, (-y * 0.94 + d * 0.34) * 345, y * 0.34 + d * 0.94] as const;
  };
  const view = document.getElementById('view')!;
  const chosen = selected === null ? undefined : model.trace(selected);
  const pin = model.pinnedFacet(parent);
  const faces = Array.from({ length: b.cellCount }, (_, i) => {
    const p = Array.from(b.cells.subarray(3 * i, 3 * i + 3), project),
      d = p.reduce((s, q) => s + q[2], 0) / 3;
    const col =
      i === selected ? '#f1b665' : parent === model.parents[i] ? '#4fbaaa' : '#355767';
    return {
      d,
      svg:
        '<polygon data-id="' +
        i +
        '" data-facet="' +
        model.parents[i] +
        '" data-pinned="' +
        (model.parents[i] === parent) +
        '" points="' +
        p.map((q) => q[0] + ',' + q[1]).join(' ') +
        '" fill="' +
        col +
        '" stroke="#12242c" stroke-width="1.7"><title>Triangle ' +
        i +
        '</title></polygon>'
    };
  }).sort((p, q) => p.d - q.d);
  const border = model.stats[2]!.boundary.map((f) => {
    const p = f.vertices.map(project);
    return (
      '<line x1="' +
      p[0]![0] +
      '" y1="' +
      p[0]![1] +
      '" x2="' +
      p[1]![0] +
      '" y2="' +
      p[1]![1] +
      '" stroke="#ff837b" stroke-width="2.5" pointer-events="none"/>'
    );
  });
  view.innerHTML = b.cellCount
    ? faces.map((f) => f.svg).join('') + border.join('')
    : '<text text-anchor="middle" fill="#c5d8d5">No triangles at this offset</text>';
  el('pinStatus').textContent = pin.kind === 'removed'
    ? `Pinned F${parent} was removed from the source. Restore it to see its sections again.`
    : pin.kind === 'missed'
      ? `The cut misses pinned F${parent} at this offset.`
      : `Pinned F${parent} contributes ${pin.triangles.length} ${pin.triangles.length === 1 ? 'triangle' : 'triangles'} at this offset.`;
  pick.value = selected === null ? '' : String(selected);
  el('trace').textContent = chosen
    ? 'Triangle ' +
      selected +
      ' → first-cut tetrahedron ' +
      chosen.tetra +
      ' → original 4-simplex F' +
      chosen.parent +
      '.'
    : pin.kind === 'present' ? 'Pick a triangle for its corner weights.' : '';
  for (const [i, button] of facetButtons.entries()) {
    const removed = !model.ids.includes(i);
    button.classList.toggle('active', i === parent);
    button.classList.toggle('removed', removed);
    button.setAttribute('aria-pressed', String(i === parent));
    button.setAttribute('aria-label', `Pin source facet F${i}${removed ? ' (removed)' : ''}`);
  }
  el('weights').innerHTML = chosen
    ? chosen.weights
        .map(
          (w, i) =>
            'Corner ' + i + ': ' + w.map((p) => 'v' + p.id + ' × ' + p.weight.toFixed(3)).join(' + ')
        )
        .join('<br>')
    : '';
}
function rebuild(initial = false) {
  model = inspectSections(Number(rem.value), Number(offset.value));
  el('offsetValue').textContent = Number(offset.value).toFixed(3);
  selected = initial ? defaultTriangle : null;
  if (initial) parent = model.trace(defaultTriangle).parent;
  pick.replaceChildren(
    new Option('Choose a triangle', ''),
    ...Array.from({ length: model.b.cellCount }, (_, i) => new Option(String(i), String(i)))
  );
  pick.disabled = !model.b.cellCount;
  el('stats').innerHTML = model.stats
    .map(
      (s, i) =>
        '<tr><th>' +
        ['Source', 'First cut', 'Second cut'][i] +
        '</th><td>' +
        s.f.join(', ') +
        '</td><td>' +
        s.betti.join(', ') +
        '</td><td>' +
        s.boundary.length +
        '</td></tr>'
    )
    .join('');
  el('known').textContent =
    Number(rem.value) < 0
      ? 'The source is the entire boundary of a convex 5-simplex: a model of S⁴. Successive cuts through its interior give sphere boundaries of lower dimension.'
      : 'Removing one top facet leaves a 4-ball. A slice need not meet the missing facet; compare each stage separately.';
  el('grazing').textContent =
    'Second cut: ' +
    model.b.diagnostics.suppressedOnPlaneCells +
    ' suppressed on one side; ' +
    model.b.diagnostics.collapsedSectionCells +
    ' collapsed. Counts use only vertices belonging to emitted cells.';
  paint();
}
rem.onchange = () => rebuild();
offset.oninput = () => rebuild();
angle.oninput = paint;
function inspectTriangle(id: string) {
  selected = id === '' ? null : Number(id);
  if (selected !== null) parent = model.trace(selected).parent;
  paint();
}
pick.onchange = () => inspectTriangle(pick.value);
el('view').onclick = (e) => {
  const id = (e.target as Element).closest('polygon')?.getAttribute('data-id');
  if (id != null) inspectTriangle(id);
};
el('reset').onclick = () => {
  rem.value = '-1';
  offset.value = '.031';
  angle.value = '-120';
  rebuild(true);
};
rebuild(true);
