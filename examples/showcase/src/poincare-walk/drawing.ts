import type { PoincareCrossing } from '@holotope/core';
import { chart, projected, seamDiagram, type Point } from './projection.js';
import { cover, graph, letter, type Move } from './model.js';

const amber = '#ffbf78',
  mint = '#82e7cc';
const vertex = (p: Point, k: number) => p.map((x) => (x * k).toFixed(2)).join(',');
const spot = (i: number) => vertex(projected[i]!, 173);
const ring = (i: number, r: number, fill: string, stroke: string, width: number) =>
  `<circle transform="translate(${spot(i)})" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${width}"/>`;

export function drawRoom(front: number, active: number | undefined) {
  const slot = cover.cross(0, front).entry;
  const shown = chart(front);
  const palette = ['#204955', '#1b3a49', '#1a3540', '#305662', '#25505a', '#28505b'];
  return (
    shown
      .map(({ face, polygon, centre }, i) => {
        const picked = face === active;
        const opposite = active !== undefined && face === cover.cross(0, active).entry;
        const tint = picked ? amber : opposite ? '#28786d' : palette[i]!;
        const text = letter(face);
        return `<g><polygon role="button" tabindex="0" data-face="${face}" aria-label="Cross face ${text}" points="${polygon.map((p) => vertex(p, 445)).join(' ')}" fill="${tint}"><title>Cross ${text} · enter ${letter(cover.cross(0, face).entry)}</title></polygon>
      <text x="${centre[0]! * 445}" y="${centre[1]! * 445}" class="${picked ? 'active' : ''}">${text}</text></g>`;
      })
      .join('') + `<title>Viewing face ${letter(front)}; ${letter(slot)} is behind it.</title>`
  );
}

export function drawGraph() {
  const paths = graph.flatMap((row, i) => row.filter((j) => i < j).map((j) => `M${spot(i)}L${spot(j)}`));
  document.getElementById('web')!.innerHTML =
    `<path d="${paths.join('')}" fill="none" stroke="#65b5bc" stroke-opacity=".25" stroke-width=".6"/>`;
  document.getElementById('dots')!.innerHTML = graph
    .map(
      (_, i) =>
        `<circle transform="translate(${spot(i)})" data-cell="${i}" r="2.65" stroke="transparent" stroke-width="6" fill="#80b6bc"><title>Shortest route to cell ${i}</title></circle>`
    )
    .join('');
}

export function drawPath(path: readonly number[], active: number, move?: Move) {
  const end = path.at(-1)!;
  const route = path.map(spot).join(' L');
  const focus =
    path[active] !== undefined && active > 0
      ? `M${spot(path[active - 1]!)} L${spot(path[active]!)}`
      : '';
  let triangle = '';
  if (move && move.kind !== 'backtrack') {
    const a = path[move.at - 1]!,
      b = path[move.at + (move.kind === 'expand' ? 0 : 1)]!;
    triangle = `<polygon points="${[a, move.via, b].map(spot).join(' ')}" fill="#ffbc7655" stroke="${amber}" stroke-dasharray="4 2"/>`;
  }
  document.getElementById('trail')!.innerHTML =
    triangle +
    `<path d="M${route}" stroke="#07161f" stroke-width="7"/><path d="M${route}" stroke="${mint}" stroke-width="3.6"/>
      <path d="${focus}" stroke="${amber}" stroke-width="3.6"/>`;
  document.getElementById('markers')!.innerHTML =
    Array.from(new Set(path))
      .map((i) => ring(i, 4, mint, '#102129', 1.4))
      .join('') +
    ring(0, 8, '#0b1922', mint, 2.8) +
    ring(end, end === 0 ? 4.3 : 6, amber, '#0b1922', 1.6);
}

export function drawSeam(step: PoincareCrossing) {
  const { before, after } = seamDiagram(step);
  const pentagon = (pts: Point[], x: number, col: string) =>
    `<g transform="translate(${x},77)"><polygon points="${pts.map((p) => vertex(p, 58)).join(' ')}" fill="${col}14" stroke="${col}" stroke-width="1.5"/>
      ${pts
        .map(
          (
            p,
            i
          ) => `<g transform="translate(${vertex(p, 58)})"><circle r="12" fill="#102129" stroke="${col}"/>
      <text text-anchor="middle" y="5" fill="${col}" font-size="15">${i + 1}</text></g>`
        )
        .join('')}</g>`;
  return (
    pentagon(before, 83, amber) +
    pentagon(after, 317, mint) +
    '<path d="M169 79h62l-7 -6m7 6l-7 6" stroke="#b7dada" fill="none"/><text x="200" y="66" text-anchor="middle" font-size="16" fill="#d5ebe8">36°</text>'
  );
}
