/** Geometry is ordered X, Y, Z, W; time is always in seconds. */
export type P = [number, number, number, number];
export type Resident = {
  name: string;
  start: P;
  goal: P;
  size: P;
  color: string;
  hunter: boolean;
  speed: number;
  delay: number;
};
export type Bay = {
  name: string;
  text: string;
  budget: number;
  reef: Uint8Array;
  actors: Resident[];
  pin: P;
  duration: number;
  seed: number;
};
