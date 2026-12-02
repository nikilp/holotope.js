import type { HopfProjectivePoint } from '@holotope/core';
import { maps, reciprocalProjective, type Complex } from './complex-maps/model.js';

interface HopfSelection {
  readonly source: Complex;
  readonly output: HopfProjectivePoint;
}

const required = ['sre', 'sim', 'chart', 're', 'im'] as const;
const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

function readNumber(params: URLSearchParams, name: string): number | undefined {
  const entries = params.getAll(name);
  const text = entries[0];
  if (entries.length !== 1 || !text || !decimal.test(text)) return undefined;
  const n = Number(text);
  // An underflowing nonzero literal must never turn into an infinity sentinel.
  if (!Number.isFinite(n) || (n === 0 && /[1-9]/.test(text.split(/[eE]/, 1)[0]!))) return undefined;
  return n;
}

function chart([x, y]: Complex): { name: 'infinity' } |
  { name: 'reverse' | 'finite'; re: number; im: number } {
  if (x === 0 && y === 0) return { name: 'infinity' };
  const normSquared = x * x + y * y;
  if (normSquared <= 1) return { name: 'reverse', re: x, im: y };
  return { name: 'finite', re: x / normSquared, im: -y / normSquared };
}

export function linkForReciprocal(page: 'hopf' | 'complex-maps', source: Complex): string {
  const [re, im] = source;
  const bounded = chart(source);
  const query = new URLSearchParams({ sre: String(re), sim: String(im), chart: bounded.name });
  if (bounded.name !== 'infinity') {
    query.set('re', String(bounded.re));
    query.set('im', String(bounded.im));
  }
  return `./${page}.html?${query}`;
}

/** A missing handoff is undefined. An inconsistent or malformed handoff is null. */
export function readReciprocalLink(query: string): HopfSelection | null | undefined {
  const params = new URLSearchParams(query);
  if (!required.some(key => params.has(key))) return undefined;
  const re = readNumber(params, 'sre');
  const im = readNumber(params, 'sim');
  const limit = maps.reciprocal.halfWidth;
  if (re === undefined || im === undefined || Math.abs(re) > limit || Math.abs(im) > limit) return null;
  const source: Complex = [re, im];
  const expected = chart(source);
  const tags = params.getAll('chart');
  if (tags.length !== 1 || tags[0] !== expected.name) return null;
  if (expected.name === 'infinity') {
    if (params.has('re') || params.has('im')) return null;
  } else if (readNumber(params, 're') !== expected.re || readNumber(params, 'im') !== expected.im) {
    return null;
  }
  // The bounded chart checks the link. The original source numbers retain
  // the exact homogeneous pair, even if a small chart coordinate rounds.
  return { source, output: reciprocalProjective([re, im, 1, 0]) };
}

export function describeReciprocal([x, y]: Complex): string {
  if (x === 0 && y === 0) return '∞ · exact infinity';
  return `Finite · [1 : ${describeComplex([x, y])}]`;
}

export function describeComplex([x, y]: Complex): string {
  if (y === 0) return String(x);
  return `${x} ${y < 0 ? '−' : '+'} ${Math.abs(y)}i`;
}

/** Draw the x–z view. The dashed marker denotes the back hemisphere. */
export function moveSphereMarker(marker: Element, [x, y, z]: readonly number[]): void {
  marker.setAttribute('cx', String(64 + 45 * x!));
  marker.setAttribute('cy', String(64 - 45 * z!));
  marker.setAttribute('stroke-dasharray', y! < 0 ? '2 2' : '');
}
