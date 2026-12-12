import { create600Cell, createPoincareCover, icosianToE8Integer, type PoincareCover } from '@holotope/core';

export const cover: PoincareCover = createPoincareCover();
export const letters = 'ABCDEFabcdef';
export const limit = 32;
export const letter = (f: number) => letters[f]!;
export const encode = (faces: readonly number[]) => faces.map(letter).join('');
export function decode(word: string) {
  if (word.length > limit || /[^A-Fa-f]/.test(word)) throw new RangeError('Bad crossing word');
  return Array.from(word, (x) => letters.indexOf(x));
}

// The 600-cell and the E8 icosian basis use opposite permutation parity.
// Exchange the last two coordinates; do not confuse shell rows and cover IDs.
export const rootKeys = cover.centres.map((q) =>
  icosianToE8Integer([q[0]!, q[1]!, q[3]!, q[2]!]).join(',')
);

export const graph = cover.centres.map((_, i) => Array.from(letters, (_, f) => cover.cross(i, f).to));
const order = [0];
const rank = new Map([[0, 0]]);
for (const v of order)
  for (const n of graph[v]!) {
    if (!rank.has(n)) {
      rank.set(n, order.length);
      order.push(n);
    }
  }

// For this specific triangulation, every vertex except 0 has a connected
// lower link in BFS order. Edges in a link are actual 600-cell triangles.
const lowerLink = graph.map(() => new Map<number, number[]>());
const triangles = create600Cell().cellsOfDim(2)[0]!.indices;
for (let i = 0; i < triangles.length; i += 3) {
  const tri = Array.from(triangles.subarray(i, i + 3)).sort((a, b) => rank.get(b)! - rank.get(a)!);
  const link = lowerLink[tri[0]!]!;
  const a = tri[1]!,
    b = tri[2]!;
  for (const [u, v] of [
    [a, b],
    [b, a]
  ] as const) {
    if (!link.has(u)) link.set(u, []);
    link.get(u)!.push(v);
  }
}

function around(peak: number, start: number, end: number) {
  const paths = new Map([[start, [start]]]);
  for (const [v, path] of paths) {
    if (v === end) return path;
    for (const n of lowerLink[peak]!.get(v) ?? []) {
      if (!paths.has(n)) paths.set(n, [...path, n]);
    }
  }
  throw Error('Disconnected lower link');
}

export interface Move {
  readonly kind: 'backtrack' | 'expand' | 'shortcut';
  readonly at: number;
  readonly via: number;
}

// Replace the highest visit a→peak→b with a path through the lower link.
// Insert corners one at a time before deleting peak. Each strip strictly
// decreases the multiset of ranks, even if some individual steps add edges.
export function contract(path: readonly number[]) {
  if (path[0] !== 0 || path.at(-1) !== 0) throw Error('Expected a closed lift based at cell 0');
  const work = [...path];
  const moves: Move[] = [];
  while (work.length > 1) {
    let i = 1;
    for (let j = 2; j < work.length - 1; j++) if (rank.get(work[j]!)! > rank.get(work[i]!)!) i = j;
    const peak = work[i]!,
      a = work[i - 1]!,
      b = work[i + 1]!;
    if (a === b) {
      moves.push({ kind: 'backtrack', at: i, via: peak });
      work.splice(i, 2);
      continue;
    }
    for (const via of around(peak, a, b).slice(1, -1)) {
      moves.push({ kind: 'expand', at: i, via });
      work.splice(i, 0, via);
      i++;
    }
    moves.push({ kind: 'shortcut', at: i, via: peak });
    work.splice(i, 1);
  }
  return moves;
}

export function replay(path: readonly number[], moves: readonly Move[], count: number) {
  const current = [...path];
  for (const { at, kind, via } of moves.slice(0, count)) {
    if (kind === 'expand') current.splice(at, 0, via);
    else current.splice(at, kind === 'backtrack' ? 2 : 1);
  }
  return current;
}

export function study(word: string) {
  const faces = decode(word);
  const cells = cover.lift(faces);
  const end = cells.at(-1)!;
  const shortest = cover.shortestWord(end);
  const crossings = faces.map((face, i) => cover.cross(cells[i]!, face));
  const balance = Array<number>(6).fill(0);
  faces.forEach((f) => {
    balance[f % 6]! += f < 6 ? 1 : -1;
  });
  return {
    word,
    cells,
    end,
    shortest: encode(shortest),
    crossings,
    balance,
    moves: end === 0 ? contract(cells) : []
  };
}
