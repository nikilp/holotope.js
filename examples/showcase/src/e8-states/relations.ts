import {
  doubledIcosianNorm,
  phiConjugate,
  phiRing,
  type DoubledIcosian,
  type ExactValue
} from '@holotope/core';

export const steps = [-3, -2, -1, 0, 1, 2, 3] as const;

// Work in the original two real embeddings, before separate camera fits.
export function squaredDistance(left: DoubledIcosian, right: DoubledIcosian): ExactValue {
  const diff = (k: number) => phiRing.sub(left[k]!, right[k]!);
  const norm = doubledIcosianNorm([diff(0), diff(1), diff(2), diff(3)]);
  if (norm.a % 4n || norm.b % 4n) throw Error('Expected integral E8 root separation');
  return { a: norm.a / 4n, b: norm.b / 4n };
}

// Multiplying both points by φ multiplies squared separations by φ².
// Its inverse square is (φ − 1)² = 2 − φ.
export function inflate(distance: ExactValue, step: number) {
  if (!Number.isInteger(step) || Math.abs(step) > 3) throw RangeError('Invalid inflation step');
  let parallel = distance;
  const scale = step < 0 ? { a: 2n, b: -1n } : { a: 1n, b: 1n };
  for (let i = 0; i < Math.abs(step); i++) parallel = phiRing.mul(scale, parallel);
  const perpendicular = phiConjugate(parallel);
  const product = phiRing.mul(parallel, perpendicular);
  if (product.b !== 0n) throw Error('Expected an integer field norm');
  return { parallel, perpendicular, product: product.a };
}

export function relationGroups(
  roots: readonly DoubledIcosian[],
  row: number,
  get: (i: number, j: number) => number
) {
  const groups = new Map<string, { inner: number; product: bigint; members: number[] }>();
  roots.forEach((partner, j) => {
    const inner = get(row, j);
    const { product } = inflate(squaredDistance(roots[row]!, partner), 0);
    const key = inner + '/' + product;
    let group = groups.get(key);
    if (!group) {
      group = { inner, product, members: [] };
      groups.set(key, group);
    }
    group.members.push(j);
  });
  return [...groups.values()].sort((a, b) => b.inner - a.inner || Number(a.product - b.product));
}

export function expression({ a, b }: ExactValue) {
  if (!b) return String(a).replace('-', '−');
  const m = b < 0n ? -b : b;
  const sign = a ? (b < 0n ? ' − ' : ' + ') : b < 0n ? '−' : '';
  return (a ? String(a).replace('-', '−') : '') + sign + (m === 1n ? '' : m) + 'φ';
}
