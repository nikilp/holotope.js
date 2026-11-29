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
  const count = state.stage === 'pier' ? 1 : 512;
  let largest = 0;
  for (let i = 0; i < count; i++) {
    const { record, lamp } = lampAt(state, (i * channelLength) / 511);
    largest = Math.max(largest, Math.abs(record - lamp));
  }
  return largest;
}

export function checkSignal(state: Crossing): CrossingStage {
  if (mismatch(state) > tolerance) return state.stage;
  return state.stage === 'pier' ? 'channel' : 'arrived';
}
