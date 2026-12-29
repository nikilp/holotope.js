import type { GPUTimer } from 'three/webgpu';

type Timer = Pick<GPUTimer, 'begin' | 'end'>;

// Issue commands synchronously. Three resolves outstanding GPU queries at
// frame boundaries, so awaiting a compute sample before render can stall.
function sample(timer: Timer, issue: () => void): Promise<number | null> {
  timer.begin();
  try {
    issue();
  } catch (error) {
    void timer.end().catch(() => {});
    throw error;
  }
  return timer.end().then(
    (result) => (result && Number.isFinite(result.delta) && result.delta >= 0 ? result.delta : null),
    () => null,
  );
}

/** Profile an extra frame. CPU work is excluded from the GPU pass timings. */
export function profileFrame(
  timer: Timer,
  hasCompute: boolean,
  update: () => void,
  render: () => void,
) {
  if (!hasCompute) update();
  const compute = hasCompute ? sample(timer, update) : null;
  return Promise.all([compute, sample(timer, render)]);
}
