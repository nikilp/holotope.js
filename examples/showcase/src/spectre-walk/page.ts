import { SpectreTiling } from '@holotope/core/tiling';
import type { SpectreAddress, SpectreTile, SpectreBounds, SpectreKind } from '@holotope/core/tiling';
const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const edge = el<HTMLSelectElement>('edge'),
  depth = el<HTMLSelectElement>('depth'),
  outline = el<HTMLSelectElement>('outline'),
  zoom = el<HTMLInputElement>('zoom');
for (let i = 0; i < 14; i++) edge.add(new Option(String(i), String(i)));
let atlas: SpectreTiling,
  address: SpectreAddress,
  x = 0,
  y = 0,
  tiles: SpectreTile[] = [];
const key = (a: SpectreAddress) => a.path.join('.') + '/' + a.leaf;
const label = (kind: SpectreKind) => (kind === 'Gamma' ? 'Γ (Mystic)' : kind);
function center() {
  const pts = atlas.tile(address).vertices;
  x = pts.reduce((s, p) => s + p[0], 0) / 14;
  y = pts.reduce((s, p) => s + p[1], 0) / 14;
}
function reset() {
  atlas = new SpectreTiling(Number(depth.value));
  address = { depth: atlas.depth, root: atlas.root, path: Array(atlas.depth).fill(1), leaf: 0 };
  center();
  edge.value = '0';
  paint();
}
function paint(message = '') {
  const scale = Number(zoom.value);
  const box: SpectreBounds = [
    x - 240 / scale - 0.61,
    y - 180 / scale - 0.61,
    x + 240 / scale + 0.61,
    y + 180 / scale + 0.61
  ];
  tiles = atlas.query(box);
  const svg = document.getElementById('map')!,
    sel = key(address);
  const project = (p: readonly number[]) =>
    ((p[0]! - x) * scale).toFixed(3) + ',' + ((y - p[1]!) * scale).toFixed(3);
  let highlight = '';
  svg.innerHTML =
    tiles
      .map((tile, n) => {
        const k = key(tile.address),
          p = tile.vertices;
        const tint = tile.address.path.slice(0, -1).reduce((s, i) => (s * 7 + i) % 47, 0);
        const color =
          k === sel
            ? '#f3bd71'
            : 'hsl(' + (158 + tint) + ' 30% ' + (34 + (tile.address.path.at(-1) ?? 0)) + '%)';
        let d = 'M' + project(p[0]!);
        for (let i = 0; i < 14; i++) {
          const a = p[i]!,
            b = p[(i + 1) % 14]!,
            dx = b[0] - a[0],
            dy = b[1] - a[1],
            amp = ((i + atlas.depth) % 2 ? 1 : -1) * 0.6;
          const curve =
            outline.value === 'straight'
              ? 'L' + project(b)
              : 'C' +
                [0.33, 0.67]
                  .map((t) => project([a[0] + t * dx - amp * dy, a[1] + t * dy + amp * dx]))
                  .join(' ') +
                ' ' +
                project(b);
          d += curve;
          if (k === sel && i === Number(edge.value))
            highlight =
              '<path d="M' +
              project(a) +
              curve +
              '" fill="none" stroke="#ff655c" stroke-width="4" pointer-events="none"/>';
        }
        return (
          '<path data-tile="' +
          n +
          '" d="' +
          d +
          'Z" fill="' +
          color +
          '" stroke="#0c2025" stroke-width="1"><title>' +
          k +
          '</title></path>'
        );
      })
      .join('') + highlight;
  const t = atlas.tile(address),
    next = atlas.neighbour(address, Number(edge.value));
  el('address').textContent =
    atlas.root +
    ' / depth ' +
    atlas.depth +
    ' → slots ' +
    address.path.join(' · ') +
    ' → ' +
    label(t.kind) +
    ' / leaf ' +
    address.leaf;
  el('status').textContent =
    (message ? message + ' ' : '') +
    (next
      ? 'Next: ' + key(next.address) + ', entering at edge ' + next.edge + '.'
      : 'Finite root boundary: no neighbour on this side.');
  el<HTMLButtonElement>('step').disabled = !next;
  el('count').textContent = tiles.length + ' candidate tiles in this window; no full root mesh was built.';
}
el('map').onclick = (e) => {
  const id = (e.target as Element).closest('[data-tile]')?.getAttribute('data-tile');
  if (id != null) {
    address = tiles[+id]!.address;
    paint();
  }
};
el('step').onclick = () => {
  const next = atlas.neighbour(address, +edge.value);
  if (next) {
    address = next.address;
    edge.value = String(next.edge);
    center();
    paint('Crossed. Press again to return.');
  }
};
el('center').onclick = () => {
  center();
  paint();
};
document.querySelectorAll<HTMLButtonElement>('[data-pan]').forEach(
  (b) =>
    (b.onclick = () => {
      const [dx, dy] = b.dataset.pan!.split(',').map(Number);
      x += (dx! * 120) / +zoom.value;
      y += (dy! * 90) / +zoom.value;
      paint();
    })
);
edge.onchange = () => paint();
outline.onchange = () => paint();
depth.onchange = reset;
zoom.oninput = () => paint();
reset();
