import {
  create120Cell,
  create600Cell,
  createCrossPolytope,
  HyperplaneSlice4,
  Rotor4,
  sliceTetrahedraAmbient,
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

export function buffers(n: number) {
  return {
    points: new Float64Array(24 * n),
    owners: new Uint32Array(2 * n),
    edgeVertices: new Uint32Array(12 * n),
    edgeParameters: new Float64Array(6 * n),
    triangles: 0,
    offset: NaN,
    generation: -1,
    marched: 0
  };
}
export type Cut = ReturnType<typeof buffers>;
export function incidence(cut: Cut, id: number) {
  let hits = 0;
  for (let i = 0; i < cut.triangles; i++) if (cut.owners[i] === id) hits++;
  return hits;
}

const epsilon = 1e-9;

// The three authored sources have a single, immutable tetrahedron group.
// Rotate the object once, then use world w directly for every parallel cut.
// These buffers belong to the exhibit. Never retain a triangle row as a pin.
export class ParallelSections {
  readonly tets: Uint32Array;
  readonly world: Float64Array;
  readonly ranges: Float64Array;
  readonly size: number;
  private readonly indices: Uint32Array;
  private readonly original: Uint32Array;
  private readonly plane = HyperplaneSlice4.axisAligned(3);
  private readonly pool: Cut[] = [];
  private overlapMin = 0;
  private overlapMax = 0;
  private angle = NaN;
  generation = 0;
  marches = 0;

  constructor(private readonly source: CellComplex) {
    const groups = source.cellsOfDim(3);
    const group = groups[0];
    if (
      source.ambientDim !== 4 ||
      groups.length !== 1 ||
      group?.kind !== 'simplex' ||
      group.verticesPerCell !== 4
    )
      throw Error('Expected one 4D tetrahedron group');
    this.tets = group.indices;
    this.size = this.tets.length / 4;
    this.world = new Float64Array(source.positions.length);
    this.ranges = new Float64Array(this.size * 2);
    this.indices = new Uint32Array(this.tets.length);
    this.original = new Uint32Array(this.size);
  }

  private prepare(angle: number) {
    if (angle === this.angle) return;
    pose(angle).applyToPositions(this.source.positions, this.world, this.source.vertexCount);
    let low = -Infinity,
      high = Infinity;
    const w = (i: number) => this.world[this.tets[i]! * 4 + 3]!;
    for (let i = 0; i < this.size; i++) {
      const j = 4 * i,
        a = w(j),
        b = w(j + 1),
        c = w(j + 2),
        d = w(j + 3);
      const min = Math.min(a, b, c, d),
        max = Math.max(a, b, c, d);
      this.ranges[2 * i] = min;
      this.ranges[2 * i + 1] = max;
      low = Math.max(low, min);
      high = Math.min(high, max);
    }
    this.overlapMin = low;
    this.overlapMax = high;
    this.angle = angle;
    this.generation++;
  }

  private candidates(offset: number) {
    // Every interval covers this offset. Bypass compaction and owner remapping.
    if (offset >= this.overlapMin && offset <= this.overlapMax) return this.tets;
    let kept = 0;
    for (let i = 0; i < this.size; i++) {
      // No dot product approximation here. Preserve the entire snap band,
      // including exact endpoints, for the built-in Float64 predicate.
      if (this.ranges[2 * i]! - offset > epsilon || this.ranges[2 * i + 1]! - offset < -epsilon)
        continue;
      this.original[kept] = i;
      for (let k = 0; k < 4; k++) this.indices[kept * 4 + k] = this.tets[4 * i + k]!;
      kept++;
    }
    return this.indices.subarray(0, 4 * kept);
  }

  update(angle: number, levels: readonly number[]): Cut[] {
    this.prepare(angle);
    return levels.map((level, i) => {
      const out = (this.pool[i] ??= buffers(this.size));
      if (out.generation === this.generation && out.offset === level) return out;
      const cells = this.candidates(level);
      this.plane.offset = level;
      const written = sliceTetrahedraAmbient(
        this.world,
        cells,
        this.plane,
        out.points,
        epsilon,
        out.owners,
        out
      );
      out.triangles = written / 3;
      if (cells !== this.tets) {
        for (let k = 0; k < out.triangles; k++) out.owners[k] = this.original[out.owners[k]!]!;
      }
      out.offset = level;
      out.marched = cells.length / 4;
      out.generation = this.generation;
      this.marches++;
      return out;
    });
  }
}
