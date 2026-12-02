import { CellComplex, createSourceCellReferenceN, createSourceSimplexReferenceN } from '@holotope/core';
import {
  sweepParallelTriangles4,
  type SourceTriangleSweepResult4
} from '../../../packages/physics/src/source-simplex-pair-motion.js';

const shifted = document.querySelector<HTMLInputElement>('#separated')!;
const output = document.getElementById('result')!;

function describe(result: SourceTriangleSweepResult4): string {
  if (result.status === 'clear') return 'Clear. The triangles share w at t = 1/3 and remain disjoint in x, y, z.';
  if (result.status !== 'hit') return `${result.status}: ${result.reason}`;
  const format = ({ numerator, denominator }: typeof result.time) =>
    denominator === 1n ? String(numerator) : `${numerator}/${denominator}`;
  return `Contact at t = ${format(result.time)}. Triangle A weights (${result.weightsA.map(format).join(', ')}), triangle B weights (${result.weightsB.map(format).join(', ')}).`;
}

function run() {
  const shift = shifted.checked ? 4 : 0;
  const startA = Float64Array.of(-1, -1, 0, 0, 1, -1, 0, 0, 0, 1, 0, 0);
  const startB = Float64Array.of(-1 + shift, 0, -1, -1, 1 + shift, 0, -1, -1, shift, 0, 1, -1);
  const complex = new CellComplex(4, Float64Array.from([...startA, ...startB]), [
    { key: 'triangles', dim: 2, kind: 'simplex', verticesPerCell: 3, indices: Uint32Array.of(0, 1, 2, 3, 4, 5) }
  ]);
  const start = [startA, startB] as const;
  const motion = (cell: 0 | 1, travelW: number) => ({
    reference: createSourceSimplexReferenceN(createSourceCellReferenceN(complex, complex.groups[0]!, cell)),
    start: start[cell],
    end: start[cell].map((value, i) => value + (i % 4 === 0 ? 1 : i % 4 === 3 ? travelW : 0))
  });
  output.textContent = describe(sweepParallelTriangles4(motion(0, 0), motion(1, 3), [0, 0, 0, 1]));
}

shifted.addEventListener('change', run);
run();
