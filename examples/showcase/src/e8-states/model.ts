import type { indexE8Neighbourhood } from '../e8-neighbourhood.js';

export const size = 240;
export const stride = size / 3;

// Represent a row of the Gram matrix with one byte per three entries.
// A digit is the inner product shifted up by two, least significant first.
export function digit(byte: number, lane: number) {
  return Math.floor(byte / 5 ** lane) % 5;
}

export function gramTable(index: ReturnType<typeof indexE8Neighbourhood>) {
  const bytes = new Uint8Array(size * stride);
  const row = new Int8Array(size);
  const opposite = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    const negative = index.coordinates[i]!.map((x) => -x).join(',');
    const anti = index.rows.get(negative);
    if (anti === undefined) throw Error('Missing E8 antipode');
    opposite[i] = anti;
    // Norm two gives ±2 at the two poles. Contacts with -r give -1
    // against r. The only remaining integral inner product is zero.
    row.fill(0);
    row[i] = 2;
    row[anti] = -2;
    for (const j of index.neighbours[i]!) row[j] = 1;
    for (const j of index.neighbours[anti]!) row[j] = -1;
    for (let j = 0; j < size; j += 3) {
      bytes[i * stride + j / 3] = row[j]! + 2 + 5 * (row[j + 1]! + 2) + 25 * (row[j + 2]! + 2);
    }
  }
  function get(i: number, j: number) {
    return digit(bytes[i * stride + Math.floor(j / 3)]!, j % 3) - 2;
  }
  return { bytes, opposite, get };
}
