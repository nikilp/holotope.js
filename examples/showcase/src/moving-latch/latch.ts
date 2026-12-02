import { CellComplex, createSourceCellReferenceN, createSourceSimplexReferenceN } from '@holotope/core';
import {
  sweepSourceTriangles4,
  type SourceTriangleMotion4,
  type SourceTriangleSweepResult4,
  type TriangleSweepRational
} from '@holotope/physics';

export const stepTicks = 64;
export type Blade = 'blade' | 'decoy' | 'both';
export type Point4 = readonly [number, number, number, number];

interface Part {
  readonly key: string;
  readonly motion: SourceTriangleMotion4;
}

export interface LatchTrial {
  readonly receiver: Part;
  readonly candidates: readonly Part[];
  readonly checks: readonly { readonly key: string; readonly status: SourceTriangleSweepResult4['status'] }[];
  readonly event?: {
    readonly run: number;
    readonly step: number;
    readonly pair: readonly [string, string];
    readonly time: { numerator: string; denominator: string };
    readonly point: Point4;
  };
}

function part(key: string, start: readonly number[], dx: number): Part {
  const positions = Float64Array.from(start);
  const group = { key, dim: 2, kind: 'simplex' as const, verticesPerCell: 3, indices: Uint32Array.of(0, 1, 2) };
  const complex = new CellComplex(4, positions, [group]);
  return {
    key,
    motion: {
      reference: createSourceSimplexReferenceN(createSourceCellReferenceN(complex, group, 0)),
      start: positions,
      end: positions.map((value, index) => index % 4 === 0 ? value + dx : value)
    }
  };
}

export function buildLatchParts() {
  const receiver = part('slot', [-1, -1, 0, 0, 1, -1, 0, 0, 0, 1, 0, 0], 0);
  const blade = part('blade', [-2, -1, -1, -1, -2, -1, 1, -1, -2, 1, 0, 1], 4);
  const decoy = part('decoy', [-2, -1, -1, 2, -2, -1, 1, 2, -2, 1, 0, 4], 4);
  return { receiver, blade, decoy };
}

const asNumber = ({ numerator, denominator }: TriangleSweepRational) => Number(numerator) / Number(denominator);

export function verticesAt({ motion }: Part, time: number): Point4[] {
  const coordinate = (i: number) => motion.start[i]! + time * (motion.end[i]! - motion.start[i]!);
  return [0, 4, 8].map(i => [coordinate(i), coordinate(i + 1), coordinate(i + 2), coordinate(i + 3)]);
}

function witnessPoint(receiver: Part, hit: Extract<SourceTriangleSweepResult4, {status: 'hit'}>): Point4 {
  const vertices = verticesAt(receiver, asNumber(hit.time));
  const coordinate = (axis: number) =>
    vertices.reduce((sum, point, i) => sum + asNumber(hit.weightsA[i]!) * point[axis]!, 0);
  return [coordinate(0), coordinate(1), coordinate(2), coordinate(3)];
}

export function runLatch(receiver: Part, candidates: readonly Part[], run: number): LatchTrial {
  const queries = candidates.map(candidate => ({
    key: candidate.key, contact: sweepSourceTriangles4(receiver.motion, candidate.motion)
  }));
  const checks = queries.map(({ key, contact }) => ({ key, status: contact.status }));
  // Other geometric hits may appear in the audit. Only the authored pair
  // can trigger the sensor.
  const contact = queries.find(({ key }) => key === 'blade')?.contact;
  if (receiver.key !== 'slot' || contact?.status !== 'hit') return { receiver, candidates, checks };
  return {
    receiver, candidates, checks,
    event: {
      run, step: 0, pair: [receiver.key, 'blade'],
      time: { numerator: String(contact.time.numerator), denominator: String(contact.time.denominator) },
      point: witnessPoint(receiver, contact)
    }
  };
}

export function createLatchTrial(selection: Blade, run: number): LatchTrial {
  const { receiver, blade, decoy } = buildLatchParts();
  const candidates = selection === 'both' ? [blade, decoy] : [selection === 'blade' ? blade : decoy];
  return runLatch(receiver, candidates, run);
}

export function visibleEvent(trial: LatchTrial, tick: number): LatchTrial['event'] {
  const event = trial.event;
  if (!event) return undefined;
  const { numerator, denominator } = event.time;
  return BigInt(tick) * BigInt(denominator) >= BigInt(stepTicks) * BigInt(numerator) ? event : undefined;
}
