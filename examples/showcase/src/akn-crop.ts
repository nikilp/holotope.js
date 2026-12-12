import type { AKNPatch } from '@holotope/core';

// One finite, exact cut serves every radius up to its original crop.
// Do not share this index across changes to the window or source lattice.
export function indexAKNRadii(source: AKNPatch) {
  const radii = Float64Array.from(source.points, p =>
    Math.hypot(p.parallel[0]!, p.parallel[1]!, p.parallel[2]!));
  const row = new Int32Array(source.points.length);
  return (radius: number): AKNPatch => {
    let count = 0;
    const points = source.points.filter((_, i) => {
      const visible = radii[i]! <= radius + 1e-12;
      row[i] = visible ? count++ : -1;
      return visible;
    });
    const visible = new Uint32Array(source.edges.length);
    let next = 0;
    for (let i = 0; i < source.edges.length; i += 2) {
      const a = row[source.edges[i]!]!, b = row[source.edges[i + 1]!]!;
      if (a >= 0 && b >= 0) {
        visible[next++] = a;
        visible[next++] = b;
      }
    }
    // Both counts describe the full coefficient box before physical cropping.
    return { ...source, points, edges: visible.subarray(0, next) };
  };
}
