import { describe, expect, it } from 'vitest';
import { buildLatchParts, createLatchTrial, runLatch, verticesAt, visibleEvent } from '../src/moving-latch/latch.js';

describe('Hidden Latch', () => {
  it('preserves the same XYZ track and distinguishes the decoy in the source', () => {
    const { blade, decoy } = buildLatchParts();
    for (const t of [0, 3 / 8, 1]) {
      expect(verticesAt(blade, t).map(v => v.slice(0, 3))).toEqual(verticesAt(decoy, t).map(v => v.slice(0, 3)));
    }
    const trial = createLatchTrial('decoy', 0);
    expect(trial.checks).toEqual([{ key: 'decoy', status: 'clear' }]);
    expect(visibleEvent(trial, 64)).toBeUndefined();
  });

  it('seeks and replays one exact, serializable event from the correct pair', () => {
    const trial = createLatchTrial('both', 3);
    expect(visibleEvent(trial, 23)).toBeUndefined();
    const event = visibleEvent(trial, 24);
    expect(JSON.parse(JSON.stringify(event))).toEqual({
      run: 3, step: 0, pair: ['slot', 'blade'], time: { numerator: '3', denominator: '8' }, point: [-0.5, 0, 0, 0]
    });
    expect(visibleEvent(trial, 33)).toBe(event);
    expect(visibleEvent(trial, 64)).toBe(event);
    expect(visibleEvent(trial, 0)).toBeUndefined();
    expect(visibleEvent(createLatchTrial('both', 3), 64)).toEqual(event);
  });

  it('an actual unrelated intersection cannot trigger the sensor', () => {
    const { receiver, blade, decoy } = buildLatchParts();
    const trial = runLatch(receiver, [{ ...blade, key: 'other-blade' }, decoy], 0);
    expect(trial.checks).toContainEqual({ key: 'other-blade', status: 'hit' });
    expect(visibleEvent(trial, 64)).toBeUndefined();
  });
});
