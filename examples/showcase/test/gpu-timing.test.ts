import { GPUTimer } from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { profileFrame } from '../src/slicer-study/timing.js';

describe('GPU comparison profiling', () => {
  it('closes compute before rendering and submits both before waiting for results', async () => {
    const events: string[] = [];
    const finish: (() => void)[] = [];
    // Use the pinned Three.js timer with a backend that resolves only at frame end.
    const timer = new GPUTimer({
      _initialized: true,
      backend: {
        beginTimer() {
          events.push('begin');
          return finish.length;
        },
        endTimer(id: number) {
          events.push('end');
          return new Promise((resolve) => finish.push(() => resolve({ delta: id + 0.25 })));
        },
      },
    } as unknown as ConstructorParameters<typeof GPUTimer>[0]);
    const frame = profileFrame(
      timer,
      true,
      () => events.push('compute'),
      () => events.push('render'),
    );
    expect(events).toEqual(['begin', 'compute', 'end', 'begin', 'render', 'end']);
    finish.reverse().forEach((resolve) => resolve());
    await expect(frame).resolves.toEqual([0.25, 1.25]);
  });

  it('keeps CPU updates outside the timer and accepts a measured zero', async () => {
    const events: string[] = [];
    const timer = {
      begin: () => events.push('begin'),
      end: async () => ({ start: 10, end: 10, delta: 0 }),
    };
    const frame = profileFrame(
      timer,
      false,
      () => events.push('update'),
      () => events.push('render'),
    );
    expect(events).toEqual(['update', 'begin', 'render']);
    await expect(frame).resolves.toEqual([null, 0]);
  });

  it('distinguishes absent samples from command errors', async () => {
    const noop = () => {};
    const timer = { begin: noop, end: async () => null };
    await expect(profileFrame(timer, true, noop, noop)).resolves.toEqual([null, null]);
    const broken = {
      begin: noop,
      end: async () => {
        throw Error('readback');
      },
    };
    await expect(profileFrame(broken, true, noop, noop)).resolves.toEqual([null, null]);
    expect(() =>
      profileFrame(timer, false, noop, () => {
        throw Error('draw');
      }),
    ).toThrow('draw');
  });
});
