import { fromWorld } from './internal/frame.js';
import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  DynamicDrawUsage,
  Mesh,
  MeshStandardMaterial,
  Sphere,
  Vector3,
  type Material
} from 'three';
import {
  VecN,
  affineSectionMapRecipe4,
  affineSliceChartMapRecipe4,
  createRepresentationLineageN,
  createSourceCellReferenceN,
  projectionMapRecipeN,
  sliceTetrahedra,
  sliceTetrahedraAmbient,
  type CellComplex,
  type HyperplaneSlice4,
  type Projection,
  type RepresentationCellChartN,
  type SliceVertexProvenanceBuffers,
  type SourceCellReferenceN,
  type TransformN
} from '@holotope/core';

// Draw range alone does not constrain Three's uploads. Every active slot
// has been rewritten, so a second update before rendering supersedes the
// previous prefix. No version bump for an empty section (zero draw count).
function markActive(attribute: BufferAttribute, vertexCount: number): void {
  if (!vertexCount) return;
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, vertexCount * attribute.itemSize);
  attribute.needsUpdate = true;
}

export interface SlicedComplex3DOptions {
  material?: Material;
  /**
   * When set, the section is rendered **through this projection** — the
   * same 3D space as `ProjectedEdges3D` output — instead of the slice's
   * own display frame. Use it to overlay the cut inside a projected
   * wireframe of the same object.
   */
  projection?: Projection;
  /**
   * Construction-time palette: one hex color is requested for each source
   * tetrahedron and cached. Remarching reuses that palette; it does not call
   * this function again. Use `recolorBySourceTet()` when selection or other
   * application state changes. Map tets to the polytope's own cells (e.g.
   * `Math.floor(tet / tetsPerCell)`) to paint the section as an assembly of
   * cells. Requires a material with `vertexColors: true` to be visible.
   */
  colorForTet?: (tetIndex: number) => number;
}

/** Exact construction record for one emitted section vertex. */
export interface SliceCrossingProvenanceN {
  readonly edgeVertices: readonly [number, number];
  /** Float64 edge parameter in ambient R4. Interior crossings can round to 0 or 1. */
  readonly parameter: number;
}

/**
 * Render product: the exact cross-section of a 4D cell complex with a
 * hyperplane, rendered as a three.js Mesh.
 *
 * The complex must carry tetrahedral 3-cells (run `tetrahedralizeCuboidCells`
 * on cuboid-celled complexes first). Each update transforms the vertices in
 * 4D (Float64 CPU golden path), runs marching tetrahedra against the
 * hyperplane, and uploads the resulting triangle soup expressed in the
 * slice's own display frame.
 *
 * That default frame is intentionally **not** the coordinate system of a
 * projected wireframe. To overlay a section on `ProjectedEdges3D` or
 * `ProjectedSurface3D`, pass that product's same projection through
 * `options.projection`; otherwise the two honest representations occupy
 * different local frames and should be displayed as separate views.
 *
 * Triangle winding is not globally consistent, so the default material is
 * double-sided; flat normals are recomputed per update.
 */
export class SlicedComplex3D {
  readonly complex: CellComplex;
  readonly slice: HyperplaneSlice4;
  readonly geometry: BufferGeometry;
  readonly object: Mesh;

  private readonly tets: Uint32Array;
  private readonly tetReferences: readonly SourceCellReferenceN[];
  private readonly worldPositions: Float64Array;
  private readonly positionAttribute: BufferAttribute;
  private readonly activeBox = new Box3();
  private readonly activePoint = new Vector3();
  /** Optional second reduction applied after the exact ambient R4 section. */
  readonly projection: Projection | undefined;
  private readonly ambientSection: Float64Array | undefined;
  private readonly provenance: Uint32Array;
  private readonly crossingProvenance: SliceVertexProvenanceBuffers;
  private readonly colorAttribute: BufferAttribute | undefined;
  private readonly tetColors: Float32Array | undefined;
  private sourceTransform: TransformN | undefined;

  /**
   * Builds the section product and allocates for the largest section the
   * tetrahedra can produce, so a moving cut never reallocates.
   *
   * @param complex - Source complex in R⁴, carrying tetrahedral 3-cells.
   * Marching proceeds over tetrahedra, so a cuboid-celled complex must be
   * decomposed with `tetrahedralizeCuboidCells` first.
   * @param slice - The cutting hyperplane. It is retained rather than copied,
   * so changing its `offset` or normal moves the cut on the next update.
   * @param options - `material` overrides the appearance; `projection`
   * expresses the section in a projection's frame instead of the slice's own,
   * which is what allows a cut to be drawn inside the wireframe it came from.
   *
   * @example
   * A section that sweeps as the offset moves. It is empty once the
   * hyperplane passes beyond the object's extent.
   * ```ts
   * const solid = tetrahedralizeCuboidCells(
   *   createHypercube({ dim: 4, maxCellDimension: 3 })
   * );
   * const slice = HyperplaneSlice4.axisAligned(3, 0);
   * const section = new SlicedComplex3D(solid, slice);
   * scene.add(section.object);
   *
   * slice.offset = 0.25;
   * section.update(new TransformN(4));
   * section.triangleCount; // reflects this cut, not the source
   * ```
   */
  constructor(
    complex: CellComplex,
    slice: HyperplaneSlice4,
    options: SlicedComplex3DOptions = {}
  ) {
    if (complex.ambientDim !== 4) {
      throw new Error(`SlicedComplex3D: requires ambientDim 4, got ${complex.ambientDim}`);
    }
    const tetGroups = complex
      .cellsOfDim(3)
      .filter((g) => g.kind === 'simplex' && g.verticesPerCell === 4);
    if (tetGroups.length === 0) {
      throw new Error(
        'SlicedComplex3D: complex has no tetrahedral 3-cells — call tetrahedralizeCuboidCells(complex) first'
      );
    }
    this.complex = complex;
    this.slice = slice;

    let tetIndexLength = 0;
    for (const g of tetGroups) tetIndexLength += g.indices.length;
    this.tets = new Uint32Array(tetIndexLength);
    const tetReferences: SourceCellReferenceN[] = [];
    let offset = 0;
    for (const g of tetGroups) {
      this.tets.set(g.indices, offset);
      offset += g.indices.length;
      const cellCount = g.indices.length / g.verticesPerCell;
      for (let cell = 0; cell < cellCount; cell++) {
        tetReferences.push(createSourceCellReferenceN(complex, g, cell));
      }
    }
    this.tetReferences = tetReferences;

    this.projection = options.projection;
    if (this.projection && this.projection.fromDim !== 4) {
      throw new Error(
        `SlicedComplex3D: projection fromDim must be 4, got ${this.projection.fromDim}`
      );
    }

    this.worldPositions = new Float64Array(complex.positions.length);
    const maxVertices = (this.tets.length / 4) * 6; // 2 triangles per tetra worst case
    this.ambientSection = this.projection ? new Float64Array(maxVertices * 4) : undefined;
    this.provenance = new Uint32Array((this.tets.length / 4) * 2);
    this.crossingProvenance = {
      edgeVertices: new Uint32Array(maxVertices * 2),
      edgeParameters: new Float64Array(maxVertices)
    };
    this.positionAttribute = new BufferAttribute(new Float32Array(maxVertices * 3), 3);
    this.positionAttribute.setUsage(DynamicDrawUsage);

    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', this.positionAttribute);
    this.geometry.setAttribute(
      'normal',
      new BufferAttribute(new Float32Array(maxVertices * 3), 3).setUsage(DynamicDrawUsage)
    );

    if (options.colorForTet) {
      const tetCount = this.tets.length / 4;
      this.tetColors = buildTetColorPalette(options.colorForTet, tetCount);
      this.colorAttribute = new BufferAttribute(new Float32Array(maxVertices * 3), 3);
      this.colorAttribute.setUsage(DynamicDrawUsage);
      this.geometry.setAttribute('color', this.colorAttribute);
    }

    const material =
      options.material ??
      new MeshStandardMaterial({ color: 0xff9d5c, side: DoubleSide, flatShading: true });
    this.object = new Mesh(this.geometry, material);
    this.object.frustumCulled = false; // section changes every update

    this.update();
  }

  /**
   * Recomputes the cross-section. Call whenever the 4D transform, the slice
   * offset/normal, or the source positions change.
   *
   * @param transform - Optional R4 source transform. A transform of another
   * dimension is rejected before the section geometry is remarched.
   */
  update(transform?: TransformN): void {
    if (transform !== undefined && transform.dim !== this.complex.ambientDim) {
      throw new Error(
        `SlicedComplex3D.update: transform is R${transform.dim}, source complex is in R${this.complex.ambientDim}`
      );
    }
    const count = this.complex.vertexCount;
    if (transform) {
      transform.applyToPositions(this.complex.positions, this.worldPositions, count);
    } else {
      this.worldPositions.set(this.complex.positions);
    }
    this[fromWorld](this.worldPositions, transform);
  }

  /** @internal Keep the source and chart, borrowing only world positions. */
  [fromWorld](world: Float64Array, transform?: TransformN): void {
    this.sourceTransform = transform?.clone();
    let vertexCount: number;
    if (this.projection && this.ambientSection) {
      // Section as ambient 4D points, then through the projection — lands
      // in the same 3D space as ProjectedEdges3D of the same object.
      vertexCount = sliceTetrahedraAmbient(
        world,
        this.tets,
        this.slice,
        this.ambientSection,
        undefined,
        this.provenance,
        this.crossingProvenance
      );
      this.projection.projectPositions(
        this.ambientSection,
        vertexCount,
        this.positionAttribute.array as Float32Array
      );
    } else {
      vertexCount = sliceTetrahedra(
        world,
        this.tets,
        this.slice,
        this.positionAttribute.array as Float32Array,
        undefined,
        this.provenance,
        this.crossingProvenance
      );
    }
    this.geometry.setDrawRange(0, vertexCount);
    markActive(this.positionAttribute, vertexCount);
    // Picking still tests bounds when frustum culling is disabled. Enclose
    // just the live Float32 positions during the normal pass. The sphere
    // around the AABB is conservative and ignores stale tail slots.
    this.activeBox.makeEmpty();
    if (vertexCount > 0) this.computeFlatNormals(vertexCount);
    this.geometry.boundingBox?.copy(this.activeBox);
    const sphere = this.geometry.boundingSphere ??= new Sphere();
    if (vertexCount === 0) sphere.makeEmpty();
    else {
      this.activeBox.getBoundingSphere(sphere);
      sphere.radius *= 1 + 8 * Number.EPSILON;
    }

    if (this.colorAttribute && this.tetColors) {
      this.applyActiveColors(vertexCount);
    }
  }

  /**
   * Rebuild the cached source-tetrahedron palette and recolor the current
   * section without remarching its geometry.
   *
   * The product must have been constructed with `colorForTet`, which opts it
   * into a vertex-color buffer. The callback is evaluated exactly once per
   * source tetrahedron; invalid colors are rejected before the existing
   * palette is changed.
   */
  recolorBySourceTet(colorForTet: (tetIndex: number) => number): void {
    if (this.tetColors === undefined || this.colorAttribute === undefined) {
      throw new Error(
        'SlicedComplex3D.recolorBySourceTet: construct with colorForTet to allocate vertex colors'
      );
    }
    const replacement = buildTetColorPalette(colorForTet, this.tets.length / 4);
    this.tetColors.set(replacement);
    this.applyActiveColors(this.geometry.drawRange.count);
  }

  /** Write cached source-tet colors onto the current triangle soup. */
  private applyActiveColors(vertexCount: number): void {
    const colors = this.colorAttribute!.array as Float32Array;
    for (let face = 0; face < vertexCount / 3; face++) {
      const color = this.provenance[face]! * 3;
      for (let vertex = 0; vertex < 3; vertex++) {
        colors[face * 9 + vertex * 3] = this.tetColors![color]!;
        colors[face * 9 + vertex * 3 + 1] = this.tetColors![color + 1]!;
        colors[face * 9 + vertex * 3 + 2] = this.tetColors![color + 2]!;
      }
    }
    markActive(this.colorAttribute!, vertexCount);
  }

  /** Per-face normals over the active draw range only. */
  private computeFlatNormals(vertexCount: number): void {
    const positions = this.positionAttribute.array as Float32Array;
    const normalAttribute = this.geometry.getAttribute('normal') as BufferAttribute;
    const normals = normalAttribute.array as Float32Array;
    for (let t = 0; t < vertexCount; t += 3) {
      const o = t * 3;
      const ux = positions[o + 3]! - positions[o]!;
      const uy = positions[o + 4]! - positions[o + 1]!;
      const uz = positions[o + 5]! - positions[o + 2]!;
      const vx = positions[o + 6]! - positions[o]!;
      const vy = positions[o + 7]! - positions[o + 1]!;
      const vz = positions[o + 8]! - positions[o + 2]!;
      let nx = uy * vz - uz * vy;
      let ny = uz * vx - ux * vz;
      let nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz);
      if (len > 0) {
        nx /= len;
        ny /= len;
        nz /= len;
      }
      for (let v = 0; v < 3; v++) {
        this.activeBox.expandByPoint(this.activePoint.fromArray(positions, o + v * 3));
        normals[o + v * 3] = nx;
        normals[o + v * 3 + 1] = ny;
        normals[o + v * 3 + 2] = nz;
      }
    }
    markActive(normalAttribute, vertexCount);
  }

  /** Number of triangles in the current section. */
  get triangleCount(): number {
    return this.geometry.drawRange.count / 3;
  }

  /**
   * Provenance lookup for picking: the source tetrahedron of a rendered
   * triangle. `faceIndex` is what `Raycaster` reports when intersecting
   * `object`; the returned index counts into this complex's concatenated
   * tetrahedral cells.
   */
  sourceTetOfFace(faceIndex: number): number {
    if (faceIndex < 0 || faceIndex >= this.triangleCount) {
      throw new Error(`SlicedComplex3D: faceIndex ${faceIndex} out of range`);
    }
    return this.provenance[faceIndex]!;
  }

  /**
   * Current rendered face indices produced by one source tetrahedron.
   *
   * The result reflects the latest `update()` and is empty when that
   * tetrahedron does not intersect the current slice. This is the inverse of
   * `sourceTetOfFace()` for the current remarch, not a general visibility
   * abstraction shared with projections.
   */
  facesOfSourceTet(tetIndex: number): number[] {
    this.sourceTetVertices(tetIndex);
    const faces: number[] = [];
    for (let face = 0; face < this.triangleCount; face++) {
      if (this.provenance[face] === tetIndex) faces.push(face);
    }
    return faces;
  }

  /** The four source-complex vertex indices of a tetrahedron by index. */
  sourceTetVertices(tetIndex: number): [number, number, number, number] {
    if (!Number.isSafeInteger(tetIndex) || tetIndex < 0 || tetIndex >= this.tets.length / 4) {
      throw new Error(`SlicedComplex3D: tetIndex ${tetIndex} out of range`);
    }
    const base = tetIndex * 4;
    return [this.tets[base]!, this.tets[base + 1]!, this.tets[base + 2]!, this.tets[base + 3]!];
  }

  /** Lifecycle-aware reference to one concatenated source tetrahedron. */
  sourceReferenceOfTet(tetIndex: number): SourceCellReferenceN {
    this.sourceTetVertices(tetIndex);
    return this.tetReferences[tetIndex]!;
  }

  /** Lifecycle-aware reference to the source tetrahedron of a rendered face. */
  sourceReferenceOfFace(faceIndex: number): SourceCellReferenceN {
    return this.sourceReferenceOfTet(this.sourceTetOfFace(faceIndex));
  }

  /**
   * Renderer-independent chart record used to resolve visible points back to
   * retained source cells. A projected section preserves the triangle-to-cell
   * record but honestly marks its point lift unavailable.
   */
  sourceCellChart(): RepresentationCellChartN {
    const pointLift = this.projection === undefined
      ? {
          kind: 'exact' as const,
          lift: (point: ArrayLike<number>) => new VecN(this.slice.embedPoint(point))
        }
      : {
          kind: 'unavailable' as const,
          reason: 'projection-ambiguous' as const
        };
    return {
      kind: 'representation-cell-chart',
      lineage: createRepresentationLineageN(4, [
        affineSectionMapRecipe4(this.slice),
        this.projection === undefined
          ? affineSliceChartMapRecipe4(this.slice)
          : projectionMapRecipeN(this.projection)
      ]),
      trianglePositions: this.positionAttribute.array as Float32Array,
      triangleCount: this.triangleCount,
      sourceCellIndices: this.provenance,
      sourceCells: this.tetReferences,
      // The visible chart is uploaded and read back as Float32. Its source
      // reconstruction must therefore use a tolerance appropriate to those
      // stored coordinates rather than the headless Float64 default.
      defaultTolerances: { chart: 1e-6, source: 1e-6 },
      pointLift,
      ...(this.sourceTransform === undefined
        ? {}
        : { sourceTransform: this.sourceTransform.clone() })
    };
  }

  /** Source edge and Float64 interpolation parameter of one rendered corner. */
  sourceCrossingOfFaceVertex(
    faceIndex: number,
    corner: number
  ): SliceCrossingProvenanceN {
    this.sourceTetOfFace(faceIndex);
    if (!Number.isSafeInteger(corner) || corner < 0 || corner > 2) {
      throw new Error(`SlicedComplex3D: corner ${corner} out of range`);
    }
    const vertex = faceIndex * 3 + corner;
    return {
      edgeVertices: [
        this.crossingProvenance.edgeVertices[vertex * 2]!,
        this.crossingProvenance.edgeVertices[vertex * 2 + 1]!
      ],
      parameter: this.crossingProvenance.edgeParameters[vertex]!
    };
  }

  /** Exact construction records for the three corners of one rendered face. */
  sourceCrossingsOfFace(
    faceIndex: number
  ): readonly [SliceCrossingProvenanceN, SliceCrossingProvenanceN, SliceCrossingProvenanceN] {
    return [
      this.sourceCrossingOfFaceVertex(faceIndex, 0),
      this.sourceCrossingOfFaceVertex(faceIndex, 1),
      this.sourceCrossingOfFaceVertex(faceIndex, 2)
    ];
  }

  dispose(): void {
    this.geometry.dispose();
    const material = this.object.material;
    if (Array.isArray(material)) material.forEach((m) => m.dispose());
    else material.dispose();
  }
}

function buildTetColorPalette(
  colorForTet: (tetIndex: number) => number,
  tetCount: number
): Float32Array {
  const colors = new Float32Array(tetCount * 3);
  for (let tet = 0; tet < tetCount; tet++) {
    const hex = colorForTet(tet);
    if (!Number.isSafeInteger(hex) || hex < 0 || hex > 0xffffff) {
      throw new Error(
        `SlicedComplex3D: colorForTet(${tet}) must return an integer from 0x000000 to 0xffffff`
      );
    }
    colors[tet * 3] = ((hex >> 16) & 0xff) / 255;
    colors[tet * 3 + 1] = ((hex >> 8) & 0xff) / 255;
    colors[tet * 3 + 2] = (hex & 0xff) / 255;
  }
  return colors;
}
