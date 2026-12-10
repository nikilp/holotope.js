/** Unit masses in a unit square with periodic boundaries. */
export interface Disk { id: number; x: number; y: number; vx: number; vy: number }
export const radius = 0.035;
export const frameDt = 1 / 60;
const diameter = 2 * radius;

export function initialDisks(): Disk[] {
  let state = 20261210;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
  return Array.from({ length: 24 }, (_, i) => {
    const angle = 2 * Math.PI * random();
    const speed = 0.12 + 0.22 * random();
    return { id: i + 1, x: (i % 6 + 0.35 + 0.3 * random()) / 6,
      y: (Math.floor(i / 6) + 0.35 + 0.3 * random()) / 4,
      vx: speed * Math.cos(angle), vy: speed * Math.sin(angle) };
  });
}

export function totals(disks: readonly Disk[]) {
  let px = 0, py = 0, energy = 0;
  for (const d of disks) {
    px += d.vx; py += d.vy;
    energy += 0.5 * (d.vx ** 2 + d.vy ** 2);
  }
  return { px, py, energy };
}

function nearest(delta: number) { return delta - Math.round(delta); }
function wrap(x: number) { const u = x - Math.floor(x); return u === 1 ? 0 : u; }

function collisionTime(a: Disk, b: Disk): number {
  const dx = nearest(b.x - a.x), dy = nearest(b.y - a.y);
  const vx = b.vx - a.vx, vy = b.vy - a.vy;
  const closing = -(dx * vx + dy * vy);
  if (closing <= 0) return Infinity;
  const gap = dx * dx + dy * dy - diameter ** 2;
  const discriminant = closing ** 2 - (vx * vx + vy * vy) * gap;
  if (discriminant <= 0) return Infinity;
  // Smaller quadratic root, rationalized to retain small positive gaps.
  return Math.max(0, gap) / (closing + Math.sqrt(discriminant));
}

export function advanceFrame(disks: Disk[]): number {
  let remaining = frameDt;
  let collisions = 0;
  // Energy bounds every pair's relative speed, including after impulses.
  // During this horizon an image initially half a box away cannot reach contact.
  const horizon = (0.5 - diameter) / (2 * Math.sqrt(totals(disks).energy));
  while (remaining > 0) {
    let dt = Math.min(remaining, horizon);
    let pair: [Disk, Disk] | undefined;
    for (let i = 0; i < disks.length; i++) {
      for (let j = i + 1; j < disks.length; j++) {
        const a = disks[i]!, b = disks[j]!;
        const t = collisionTime(a, b);
        if (t < dt || (t === dt && !pair)) { dt = t; pair = [a, b]; }
      }
    }
    for (const d of disks) {
      d.x = wrap(d.x + dt * d.vx); d.y = wrap(d.y + dt * d.vy);
    }
    remaining -= dt;
    if (pair) {
      const [a,b] = pair;
      const dx = nearest(b.x - a.x), dy = nearest(b.y - a.y);
      const distance = Math.hypot(dx, dy);
      const nx = dx / distance, ny = dy / distance;
      const impulse = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      collisions++;
    }
  }
  return collisions;
}

export interface Bin { ids: number[]; px: number; py: number }
const bin = (): Bin => ({ ids: [], px: 0, py: 0 });
const add = (b: Bin, d: Disk) => { b.ids.push(d.id); b.px += d.vx; b.py += d.vy; };

// Half-open vx intervals, with explicit tails so fast particles stay counted.
export const thresholds = [-0.4,-0.3,-0.2,-0.1,0,0.1,0.2,0.3,0.4] as const;
export function observe(disks: readonly Disk[], divisions: number) {
  const cells = Array.from({ length: divisions ** 2 }, bin);
  const velocity = Array.from({ length: thresholds.length + 1 }, bin);
  for (const disk of disks) {
    const col = Math.floor(disk.x * divisions), row = Math.floor(disk.y * divisions);
    add(cells[row * divisions + col]!, disk);
    const upper = thresholds.findIndex(cut => disk.vx < cut);
    add(velocity[upper < 0 ? thresholds.length : upper]!, disk);
  }
  return { cells, velocity, cellArea: 1 / divisions ** 2 };
}
