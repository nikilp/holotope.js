import { ratio, reduceSystem, type TriangleSweepRational } from './source-simplex-pair-exact.js';

const axes = [0, 1, 2, 3];

const boundaryRows = [
  [1, 0, 0, 0, 0, 0], [0, 1, 0, 0, 0, 0], [1, 1, 0, 0, 0, 1],
  [0, 0, 1, 0, 0, 0], [0, 0, 0, 1, 0, 0], [0, 0, 1, 1, 0, 1],
  [0, 0, 0, 0, 1, 0], [0, 0, 0, 0, 1, 1]
].map(row => row.map(BigInt));

function displacement(points: readonly bigint[][], start: number): bigint[] | undefined {
  const delta = axes.map(axis => points[start + 6]![axis]! - points[start]![axis]!);
  for (const i of [start + 1, start + 2]) {
    if (!axes.every(axis => points[i + 6]![axis]! - points[i]![axis]! === delta[axis])) return undefined;
  }
  return delta;
}

function firstWeight(a: TriangleSweepRational, b: TriangleSweepRational): TriangleSweepRational {
  const denominator = a.denominator * b.denominator;
  return ratio(denominator - a.numerator * b.denominator - b.numerator * a.denominator, denominator);
}

/** Points are packed A0, B0, A1, B1 and scaled to exact integers together. */
export function firstTranslationIntersection(points: readonly bigint[][]):
  | { status: 'clear' }
  | { status: 'hit'; time: TriangleSweepRational; weights: readonly TriangleSweepRational[] }
  | undefined {
  const va = displacement(points, 0);
  const vb = displacement(points, 3);
  if (!va || !vb) return undefined;

  // Eliminate the first barycentric weight of each triangle. The unknowns
  // are the two remaining weights per triangle, followed by time.
  const rows = axes.map(axis => {
    const [a0, a1, a2, b0, b1, b2] = points.slice(0, 6).map(point => point[axis]!);
    return [
      a1! - a0!, a2! - a0!, b0! - b1!, b0! - b2!,
      va[axis]! - vb[axis]!, b0! - a0!
    ];
  });
  const base = reduceSystem(rows.map(row => row.slice()), 5);
  if (base.inconsistent) return { status: 'clear' };

  let best: { status: 'hit'; time: TriangleSweepRational; weights: readonly TriangleSweepRational[] } | undefined;
  const active: bigint[][] = [];

  // The feasible set is compact. Its earliest time occurs at a vertex.
  // Enumerate the independent active bounds that can complete the rank.
  function visit(from: number, left: number): void {
    if (left > 0) {
      for (let i = from; i <= boundaryRows.length - left; i++) {
        active.push(boundaryRows[i]!);
        visit(i + 1, left - 1);
        active.pop();
      }
      return;
    }
    const { solution } = reduceSystem([...rows, ...active].map(row => row.slice()), 5);
    if (!solution || solution.some(value => value.numerator < 0n)) return;
    const [u, v, p, q, time] = solution;
    if (time!.numerator > time!.denominator) return;
    if (best && best.time.numerator * time!.denominator <= time!.numerator * best.time.denominator) return;
    const a0 = firstWeight(u!, v!);
    const b0 = firstWeight(p!, q!);
    if (a0.numerator < 0n || b0.numerator < 0n) return;
    best = { status: 'hit', time: time!, weights: [a0, u!, v!, b0, p!, q!] };
  }

  visit(0, 5 - base.rank);
  return best ?? { status: 'clear' };
}
