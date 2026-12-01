import { correctedPotential, potential, sourceSlope, startingPhase } from './model.js';

export type CrossingStage = 'pier' | 'channel' | 'arrived';
export interface Crossing {
  stage: CrossingStage;
  offset: number;
  rate: number;
}

export function newCrossing(): Crossing {
  return { stage: 'pier', offset: 2, rate: 0 };
}

const harbourSlope = 7 / 5;
export const channelLength = 12;
export const channelStations = [0, 1.72, 3.41, 5.13, 6.89, 8.54, 10.3, channelLength] as const;
const channelSampleCount = 512;
const sampleDistance = (index: number) => (index * channelLength) / (channelSampleCount - 1);
export const tolerance = 0.025; // Game rule, in the authored potential's units.
export function lampAt(state: Crossing, distance: number) {
  const phase = startingPhase + (state.offset - 6) * 0.022;
  const grade = (state.rate / 2) * (sourceSlope - harbourSlope);
  return {
    record: potential(distance, startingPhase + sourceSlope * distance),
    lamp: correctedPotential(distance, harbourSlope, phase, grade)
  };
}

export function mismatch(state: Crossing): number {
  const count = state.stage === 'pier' ? 1 : channelSampleCount;
  let largest = 0;
  for (let i = 0; i < count; i++) {
    const { record, lamp } = lampAt(state, sampleDistance(i));
    largest = Math.max(largest, Math.abs(record - lamp));
  }
  return largest;
}

export function replayProfile(state: Readonly<Crossing>) {
  const direct = new Float64Array(channelSampleCount);
  const fixed = new Float64Array(channelSampleCount);
  const graded = new Float64Array(channelSampleCount);
  const baseline = { ...state, rate: 0 };
  let fixedError = 0;
  let gradedError = 0;
  for (let i = 0; i < channelSampleCount; i++) {
    const distance = sampleDistance(i);
    const { record, lamp } = lampAt(state, distance);
    direct[i] = record;
    fixed[i] = lampAt(baseline, distance).lamp;
    graded[i] = lamp;
    fixedError = Math.max(fixedError, Math.abs(record - fixed[i]!));
    gradedError = Math.max(gradedError, Math.abs(record - lamp));
  }
  return {
    direct, fixed, graded,
    fixedError,
    gradedError,
    period: channelSampleCount * sampleDistance(1)
  };
}

export function checkSignal(state: Crossing): CrossingStage {
  if (mismatch(state) > tolerance) return state.stage;
  return state.stage === 'pier' ? 'channel' : 'arrived';
}
