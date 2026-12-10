import { clasps, determinant, diagramBonds, framings, gram, intersection, roots } from './model.js';

const at = (id: string) => document.getElementById(id)!;
const radius = 47;
const centres = roots.map((_, i) => i === 7 ? { x: 235, y: 50 } : { x: 67 + 84 * i, y: 134 });
const color = '#80d8cb';
const gold = '#ffd095';
const button = (i: number, name: string) =>
  `data-row="${i}" role="button" tabindex="0" aria-label="${name} ${i + 1}"`;

const bonds = diagramBonds.map(([a,b]) =>
  `<line x1="${centres[a]!.x}" y1="${centres[a]!.y - 18}" x2="${centres[b]!.x}" y2="${centres[b]!.y - 18}" stroke="#68878c" stroke-width="3"/>`
);
at('dynkin').innerHTML = bonds.join('') + centres.map(({x,y}, i) =>
  `<g ${button(i, 'Select root')} transform="translate(${x} ${y - 18})">
    <circle r="22" fill="#102632" stroke="currentColor" stroke-width="2.5"/><text y="6">α${i + 1}</text></g>`
).join('');

// Use one crossing gap on each component of a positive Hopf clasp. With
// counterclockwise orientations and SVG's downward y axis, A goes under at
// midpoint + leftNormal * height and B goes under at the other crossing.
const gaps = centres.map(() => [] as string[]);
for (const [a,b] of clasps) {
  const p = centres[a - 1]!, q = centres[b - 1]!;
  const dx = q.x - p.x, dy = q.y - p.y;
  const length = Math.hypot(dx, dy);
  const offset = Math.sqrt(radius ** 2 - length ** 2 / 4) / length;
  for (const [index, side] of [[a - 1, 1], [b - 1, -1]] as const) {
    gaps[index]!.push(`<circle cx="${(p.x + q.x) / 2 - side * dy * offset}"
      cy="${(p.y + q.y) / 2 + side * dx * offset}" r="6" fill="black"/>`);
  }
}
at('handles').innerHTML = '<defs>' + gaps.map((holes, i) =>
  `<mask id="strand${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="640" height="190">
   <rect width="640" height="190" fill="white"/>${holes.join('')}</mask>`).join('') + '</defs>' +
  centres.map(({x,y}, i) =>
    `<g ${button(i, 'Select handle')}>
      <circle cx="${x}" cy="${y}" r="36" fill="transparent"/>
      <circle cx="${x}" cy="${y}" r="${radius}" fill="none" stroke="currentColor" stroke-width="4" mask="url(#strand${i})"/>
      <path d="M ${x-5} ${y+radius-5} l 11 5 -11 5 z" fill="currentColor"/>
      <text x="${x}" y="${y-2}">H${i+1}</text><text x="${x}" y="${y+19}">−2</text></g>`
  ).join('');

function matrix(id: string, title: string, prefix: string, values: bigint[][]) {
  at(id).innerHTML = `<table><caption>${title}</caption><thead><tr><td></td>${roots.map((_, j) =>
    `<th scope="col">${prefix}${j+1}</th>`).join('')}</tr></thead><tbody>${values.map((row, i) =>
    `<tr data-matrix-row="${i}"><th scope="row"><button data-row="${i}" aria-label="Select ${prefix}${i+1}">${prefix}${i+1}</button></th>${row.map(value =>
      `<td class="${value === 0n ? 'zero' : ''}">${value.toString().replace('-', '−')}</td>`).join('')}</tr>`
  ).join('')}</tbody></table>`;
}
matrix('gram', 'Root Gram matrix G', 'α', gram);
matrix('intersection', 'Intersection matrix Q', 'S', intersection);
const agree = gram.every((row, i) => row.every((value, j) => value === -intersection[i]![j]!));
at('comparison').textContent = `${agree ? 'Q = −G in all 64 entries' : 'Matrix comparison failed'} · det(Q) = ${determinant(intersection)}`;

function select(i: number) {
  const n = i + 1;
  for (const node of Array.from(document.querySelectorAll<HTMLElement | SVGElement>('[data-row]'))) {
    const active = Number(node.dataset.row) === i;
    node.setAttribute('aria-pressed', String(active));
    node.style.color = active ? gold : color;
  }
  for (const row of Array.from(document.querySelectorAll<HTMLElement>('[data-matrix-row]')))
    row.dataset.selected = String(Number(row.dataset.matrixRow) === i);
  at('selected').textContent = `Root α${n} · sphere S${n}`;
  at('coordinates').textContent = '[' + roots[i]!.join(', ') + ']';
  at('sphere').textContent = `Handle H${n} represents the zero-section S${n} of a disk bundle over a sphere. Its framing ${framings[i]} gives S${n} its self-intersection.`;
  const neighbours = intersection[i]!.flatMap((value, j) => value === 1n ? ['S' + (j+1)] : []);
  at('neighbours').textContent = `S${n} meets ${neighbours.join(', ')} once each with positive sign.`;
  const shellLink = at('shell-link') as HTMLAnchorElement;
  shellLink.href = './e8.html?root=' + encodeURIComponent(roots[i]!.join(','));
  shellLink.textContent = 'Inspect this root in the 240-root shell →';
}
for (const node of Array.from(document.querySelectorAll<HTMLElement | SVGElement>('[data-row]'))) {
  const activate = () => select(Number(node.dataset.row));
  node.addEventListener('click', activate);
  if (node instanceof SVGElement) node.addEventListener('keydown', event => {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); activate(); }
  });
}
const linkedKey = new URLSearchParams(location.search).get('root');
const linkedRow = roots.findIndex(v => v.join(',') === linkedKey);
if (linkedKey && linkedRow < 0) {
  // A shell root outside this basis has no corresponding labelled handle.
  at('selected').textContent = 'Outside this basis';
  at('coordinates').textContent = linkedKey;
  at('sphere').textContent = 'These coordinates have no handle in the chosen basis. Select one of the eight simple roots to inspect its sphere class.';
  const back = at('shell-link') as HTMLAnchorElement;
  back.href = './e8.html?root=' + encodeURIComponent(linkedKey);
  back.textContent = 'Return to the shell viewer →';
} else {
  select(linkedRow >= 0 ? linkedRow : 2);
}
