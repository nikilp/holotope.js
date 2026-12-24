import {
  create120Cell,
  create600Cell,
  createCrossPolytope,
  ParallelSectionPlan4,
  type ParallelSection4,
  Rotor4,
  TransformN,
  type CellComplex
} from '@holotope/core';

export type Body = '600' | '120' | '16';
export function solid(body: Body): CellComplex {
  if (body === '120') return create120Cell({ radius: 1 });
  if (body === '16') return createCrossPolytope({ dim: 4, radius: 1 });
  return create600Cell({ radius: 1 });
}

export function pose(angle: number): TransformN {
  return new TransformN(
    4,
    Rotor4.fromPlanes([
      { i: 0, j: 3, angle },
      { i: 1, j: 3, angle: 0.27 },
      { i: 2, j: 3, angle: -0.16 }
    ])
  );
}

export function offsets(count: number, center: number, spacing: number): number[] {
  return Array.from({ length: count }, (_, i) => center + (i - (count - 1) / 2) * spacing);
}

export type Cut = ParallelSection4;
export function incidence(cut: Cut, id: number) {
  let hits = 0;
  for (let i = 0; i < cut.triangles; i++) if (cut.owners[i] === id) hits++;
  return hits;
}

// This exhibit owns an immutable source and can reuse a prepared pose.
export class ParallelSections {
  readonly tets: Uint32Array;
  readonly world: Float64Array;
  private readonly plan: ParallelSectionPlan4;
  private angle = NaN;

  constructor(private readonly source: CellComplex) {
    const groups = source.cellsOfDim(3);
    const group = groups[0];
    if (source.ambientDim !== 4 || groups.length !== 1 ||
        group?.kind !== 'simplex' || group.verticesPerCell !== 4)
      throw Error('Expected one 4D tetrahedron group');
    this.tets = group.indices;
    this.world = new Float64Array(source.positions.length);
    this.plan = new ParallelSectionPlan4(this.tets, 1e-9);
  }

  get size() { return this.plan.size; }
  get generation() { return this.plan.generation; }
  get marches() { return this.plan.marches; }
  get sharedPasses() { return this.plan.sharedPasses; }
  rangeOf(id: number) { return this.plan.rangeOf(id); }

  update(angle: number, levels: readonly number[]): Cut[] {
    if (angle !== this.angle) {
      pose(angle).applyToPositions(this.source.positions, this.world, this.source.vertexCount);
      this.plan.prepare(this.world);
      this.angle = angle;
    }
    return this.plan.slice(levels);
  }
}
