import {
  AxisPrismCastN,
  type AxisPrismWitnessN,
  type AxisPrismMotionN,
  type AxisPrismResultN
} from '@holotope/physics';

type Stop = { value: number; contact: AxisPrismWitnessN | null };
type Swim = {
  z: number;
  w: number;
  goal: Stop | null;
  contact: AxisPrismWitnessN | null;
  state: 'ready' | 'forward' | 'back' | 'clear' | 'blocked';
};

// The nursery curtain fills the whole reachable X,Y cross-section. Its
// footprint in Z,W is a rectangle. The animal's stroke never changes Z,W.
// Thus for these translations this is a full body test, not a bounding box.
export const lip = 0.105,
  span = 0.56,
  startZ = -3.18,
  endZ = 5.31;

export function makeChannel({ base, tets }: { base: Float64Array; tets: Uint32Array }) {
  const body = new AxisPrismCastN(4, base, tets, 4);
  const zBounds = [-lip, lip] as const, wBounds = [-span, span] as const;
  return function sweep(axis: 'z' | 'w', from: number, to: number, fixed: number): Stop {
    const z = axis === 'z';
    const motion: AxisPrismMotionN = {
      axis: z ? 2 : 3, transverseAxis: z ? 3 : 2,
      from, to, transverseOffset: fixed,
      interval: z ? zBounds : wBounds,
      transverseInterval: z ? wBounds : zBounds,
      tolerance: 1e-10
    };
    const result: AxisPrismResultN = body.cast(motion);
    if (result.status === 'initial-overlap')
      throw Error('Invalid channel placement at tetrahedron ' + result.simplex);
    return { value: result.offset, contact: result.status === 'impact' ? result.witness : null };
  };
}
export const reach = 2.5;
export function passage(sweep: ReturnType<typeof makeChannel>) {
  const p: Swim = { z: startZ, w: 0, goal: null, contact: null, state: 'ready' };
  function plan(goal: number) {
    p.contact = null;
    p.goal = sweep('z', p.z, goal, p.w);
    p.state = goal === endZ ? 'forward' : 'back';
  }
  function adjust(w: number) {
    const stop = sweep('w', p.w, w, p.z);
    p.w = stop.value;
    if (stop.contact) {
      p.contact = stop.contact;
      p.goal = null;
      p.state = 'blocked';
    } else if (p.goal) plan(p.state === 'forward' ? endZ : startZ);
    else {
      p.contact = null;
      p.state = p.z === endZ ? 'clear' : 'ready';
    }
  }
  function tick(delta: number) {
    if (!p.goal) return false;
    const deltaZ = p.goal.value - p.z,
      stride = delta * 2.3;
    if (Math.abs(deltaZ) > stride) {
      p.z += Math.sign(deltaZ) * stride;
      return false;
    }
    p.z = p.goal.value;
    p.contact = p.goal.contact;
    p.goal = null;
    p.state = p.contact ? 'blocked' : p.z === endZ ? 'clear' : 'ready';
    return true;
  }
  return Object.assign(p, { tick, adjust, forward: () => plan(endZ), reverse: () => plan(startZ) });
}
