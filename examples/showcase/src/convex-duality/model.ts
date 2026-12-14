import {
  coxeterA4,
  coxeterB4,
  coxeterF4,
  createWythoffPolytope,
  MatN,
  tetrahedralizeLattice,
  type FaceLattice
} from '@holotope/core';
import { dualLattice, polarVertices } from './polar.js';
import { measure } from './measurements.js';

export const families = {
  cube: ['Tesseract', '16-cell'],
  cross: ['16-cell', 'Tesseract'],
  simplex: ['5-cell', '5-cell'],
  cell24: ['24-cell', '24-cell']
} as const;
export type Family = keyof typeof families;

export function preset(family: Family) {
  const diagram = family === 'simplex' ? coxeterA4() : family === 'cell24' ? coxeterF4() : coxeterB4();
  // Edge two for the cube, edge √2 for the simplex, unit radius otherwise.
  const radius = family === 'cube' ? 2 : family === 'simplex' ? Math.sqrt(4 / 5) : 1;
  const { lattice, complex } = createWythoffPolytope(
    diagram,
    [family !== 'cube', false, false, family === 'cube'],
    { radius }
  );
  const base = complex.positions.slice(0, lattice.vertexCount * 4);
  const dual = dualLattice(lattice);
  return { family, base, lattice, dual };
}

export function deformation(stretch: number, shear: number) {
  return MatN.identity(4).set(0, 0, stretch).set(0, 3, shear);
}

function body(lattice: FaceLattice, positions: Float64Array, revision: number) {
  const boundary = tetrahedralizeLattice(lattice, positions);
  const stats = measure(boundary, revision);
  if (stats.status !== 'full') throw Error(stats.reason);
  return { lattice, positions, stats };
}

export function study(source: ReturnType<typeof preset>, map: MatN, revision: number) {
  if (map.n !== 4) throw Error('Expected an R4 deformation');
  const { lattice, dual, base } = source;
  const positions = new Float64Array(base.length);
  map.applyToPositions(base, positions, lattice.vertexCount);
  const vertices = polarVertices(lattice, positions);
  const primal = body(lattice, positions, revision);
  const polar = body(dual, vertices, revision);
  return { primal, polar, product: primal.stats.volume * polar.stats.volume };
}
