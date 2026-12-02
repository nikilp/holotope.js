import { exactDyadic } from './exact-dyadic.js';

/** A reduced exact fraction with a strictly positive denominator. */
export interface TriangleSweepRational {
  /** Signed integer numerator. */
  readonly numerator: bigint;
  /** Positive integer denominator. */
  readonly denominator: bigint;
}

function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
}

export function ratio(numerator: bigint, denominator: bigint): TriangleSweepRational {
  const divisor = gcd(numerator, denominator) * (denominator < 0n ? -1n : 1n);
  return { numerator: numerator / divisor, denominator: denominator / divisor };
}

/** One common positive power-of-two scale for a short vector of finite inputs. */
export function toIntegers(values: ArrayLike<number>): bigint[] {
  const parts = Array.from(values, exactDyadic);
  const base = Math.min(...parts.map(part => part.exponent));
  return parts.map(({ mantissa, exponent }) => mantissa << BigInt(exponent - base));
}

/** Reduce augmented integer rows without rounding, mutating the supplied rows. */
export function reduceSystem(rows: bigint[][], columns: number): {
  rank: number;
  inconsistent: boolean;
  solution?: TriangleSweepRational[];
} {
  let rank = 0;
  for (let column = 0; column < columns; column++) {
    const pivot = rows.findIndex((row, index) => index >= rank && row[column] !== 0n);
    if (pivot < 0) continue;
    [rows[rank], rows[pivot]] = [rows[pivot]!, rows[rank]!];
    const source = rows[rank]!;
    for (const [index, row] of rows.entries()) {
      const factor = row[column]!;
      if (index === rank || factor === 0n) continue;
      const reduced = row.map((value, j) => source[column]! * value - factor * source[j]!);
      const common = reduced.reduce(gcd, 0n);
      rows[index] = common > 1n ? reduced.map(value => value / common) : reduced;
    }
    rank++;
  }
  if (rows.slice(rank).some(row => row[columns] !== 0n)) return { rank, inconsistent: true };
  if (rank !== columns) return { rank, inconsistent: false };
  return {
    rank,
    inconsistent: false,
    solution: rows.slice(0, columns).map((row, i) => ratio(row[columns]!, row[i]!))
  };
}
