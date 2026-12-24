import {
  MatN,
  HyperplaneSlice4,
  ParallelSectionPlan4,
  intersectSlabs4,
  inertiaEllipsoidN,
  polarMomentSpectrumN,
  tetrahedralizeLattice,
  type IntegerSlab4,
  type PolarMomentSpectrumN,
  type SlabIntersection4,
  type SlabBody4
} from '@holotope/core';
import { convexStatistics4, massPropertiesFromConvexBoundary4 } from '@holotope/physics';

export type Family = 'regular' | 'weighted' | 'oblique';
export const axes = [0, 1, 2, 3];
export const axis = (j: number) => axes.map((i) => +(i === j));

// t is encoded in hundredths. Opposite planes belong to the same slab.
export function cuts(family: Family, t: number): IntegerSlab4[] {
  const planes: IntegerSlab4[] = axes.map((i) => ({ normal: axis(i), bound: 1 }));
  for (let i = 0; i < 8; i++) {
    const normal = [
      100,
      ...[0, 1, 2].map(
        (j) => (i & (1 << j) ? 100 : -100) * (family === 'weighted' && j === 2 ? 2 : 1)
      )
    ];
    planes.push({ normal, bound: t });
  }
  if (family === 'oblique') planes.push({ normal: [2, 1, -1, 3], bound: 3 });
  return planes;
}

function measure(source: SlabBody4, map: MatN) {
  const { lattice } = source;
  const positions = new Float64Array(source.positions.length);
  map.applyToPositions(source.positions, positions, lattice.vertexCount);
  const boundary = tetrahedralizeLattice(lattice, positions);
  const stats = massPropertiesFromConvexBoundary4(boundary);
  return {
    lattice,
    positions,
    boundary,
    stats,
    metrics: convexStatistics4(stats),
    ellipsoid: inertiaEllipsoidN(stats.covarianceAtCenter)
  };
}

export function study(family: Family, t: number, shear: number) {
  const planes = cuts(family, t);
  const { body, polar, vertexSources, facetSources }: SlabIntersection4 = intersectSlabs4(planes);
  const left = measure(body, MatN.identity(4).set(0, 3, shear));
  const right = measure(polar, MatN.identity(4).set(3, 0, -shear));
  const spectrum: PolarMomentSpectrumN = polarMomentSpectrumN(
    left.stats.covarianceAtCenter,
    right.stats.covarianceAtCenter
  );
  const product = left.stats.volume * right.stats.volume;
  const samples = axes.map((i) => spectrum.ratioAlong(axis(i)));
  return {
    family,
    t,
    shear,
    left,
    right,
    planes,
    vertexSources,
    facetSources,
    spectrum,
    product,
    volumeReference: 32 / 3,
    inertiaProduct: left.ellipsoid.volume * right.ellipsoid.volume,
    inertiaReference: ((Math.PI ** 2 / 2) * spectrum.reference) ** 2,
    samples
  };
}
export type Study = ReturnType<typeof study>;
export type Solid = Study['left'];
export type Probe = 'X' | 'Y' | 'Z' | 'W' | 'min' | 'max' | 'view';

export function direction(s: Study, p: Probe) {
  if (p === 'view') return [0.42, 0.29, -0.51, 0.81];
  if (p === 'min' || p === 'max') {
    const v = axes.map((i) => s.spectrum.directions.get(i, p === 'min' ? 0 : 3));
    const k = v.findIndex((x) => Math.abs(x) === Math.max(...v.map(Math.abs)));
    return v[k]! < 0 ? v.map((x) => -x) : v;
  }
  return axis('XYZW'.indexOf(p));
}

// Send the chosen normal to +W, with a deterministic orthogonal complement.
// A further XW rotation continuously tips the actual section plane.
export function frame(direction: number[], degrees: number) {
  const len = Math.hypot(...direction);
  const u = direction.map((x) => x / len);
  const sign = u[3]! < 0 ? -1 : 1;
  const v = u.slice();
  v[3]! += sign;
  const m = MatN.identity(4);
  for (const i of axes)
    for (const j of axes)
      m.set(
        i,
        j,
        ((i === j ? 1 : 0) - (v[i]! * v[j]!) / (1 + Math.abs(u[3]!))) * (i === 3 ? -sign : 1)
      );
  return MatN.rotationInPlane(4, 0, 3, (degrees * Math.PI) / 180).multiply(m);
}

// Carry one chart for both the ellipsoid plane and the 3D central sections.
export function probeFrame(s: Study, probe: Probe, previous?: MatN) {
  if (!previous || (probe !== 'min' && probe !== 'max')) return frame(direction(s, probe), 0);
  const before = axes.map((i) => previous.get(3, i));
  const next = s.spectrum.alignedDirection(probe, before);
  const chart = new HyperplaneSlice4({ normal: before });
  chart.basis.forEach((row, i) => row.set(previous.data.subarray(i * 4, i * 4 + 4)));
  chart.setNormal(next, { frame: 'continuous' });
  const result = new MatN(4);
  chart.basis.forEach((row, i) => result.data.set(row, i * 4));
  result.data.set(chart.normal.data, 12);
  return result;
}

export function turnFrame(base: MatN, degrees: number) {
  return MatN.rotationInPlane(4, 0, 3, (degrees * Math.PI) / 180).multiply(base);
}

export function slice(solid: Solid, rotation: MatN) {
  const { positions, indices, tetToCell } = solid.boundary;
  const world = new Float64Array(positions.length);
  rotation.applyToPositions(positions, world, positions.length / 4);
  const cut = new ParallelSectionPlan4(indices, 1e-10).prepare(world).slice([0])[0]!;
  const faces = new Map<number, number[]>();
  for (let i = 0; i < cut.triangles; i++) {
    const id = tetToCell[cut.owners[i]!]!;
    if (!faces.has(id)) faces.set(id, []);
    faces.get(id)!.push(3 * i, 3 * i + 1, 3 * i + 2);
  }
  return { world, cut, faces, solid };
}
export type Section = ReturnType<typeof slice>;
