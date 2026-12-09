import { BufferAttribute, BufferGeometry, DoubleSide, Matrix4, Mesh, Vector4 } from 'three';
import {
  IndirectStorageBufferAttribute,
  MeshStandardNodeMaterial,
  StorageBufferAttribute,
} from 'three/webgpu';
import { float, instanceIndex, storage, uint, uniform, wgslFn } from 'three/tsl';
import type { CellComplex, HyperplaneSlice4, TransformN } from '@holotope/core';
import { sliceToGpuUniforms, transformToGpuUniforms } from '@holotope/three/webgpu';

interface IndirectSlicerOptions {
  /** Material for the section mesh; positionNode is installed on it. */
  material?: MeshStandardNodeMaterial;
  /**
   * Signed-distance snap threshold for the degeneracy policy. The kernel
   * runs in Float32, so the default is coarser than the CPU slicer's 1e-9.
   */
  epsilon?: number;
}

/** Minimal slice of the WebGPURenderer API this product needs. */
interface ComputeCapableRenderer {
  compute(node: unknown): void;
}

/** Showcase experiment, deliberately not exported by a published package.
 * One invocation owns all local triangles from a tetrahedron. Jobs append
 * in arbitrary order; within a reservation the CPU's local order is stable.
 * The target is opaque. The source id occupies the output vec4's w lane.
 */
export class IndirectSlicer {
  readonly complex: CellComplex;
  readonly slice: HyperplaneSlice4;
  readonly geometry: BufferGeometry;
  readonly object: Mesh;
  /** Number of tetrahedra marched per dispatch. */
  readonly tetCount: number;

  private readonly passes: { dispose(): void }[];
  private readonly owned: StorageBufferAttribute[];
  private readonly args = new IndirectStorageBufferAttribute(new Uint32Array(4), 1);
  private disposed = false;
  private readonly triangleBuffer: StorageBufferAttribute;
  private readonly rotationUniform = uniform(new Matrix4());
  private readonly translationUniform = uniform(new Vector4(0, 0, 0, 0));
  private readonly frameUniform = uniform(new Matrix4());
  private readonly offsetUniform = uniform(0);
  private readonly identity = new Matrix4();

  constructor(complex: CellComplex, slice: HyperplaneSlice4, options: IndirectSlicerOptions = {}) {
    if (complex.ambientDim !== 4) {
      throw new Error(`IndirectSlicer: requires ambientDim 4, got ${complex.ambientDim}`);
    }
    const tetGroups = complex
      .cellsOfDim(3)
      .filter((g) => g.kind === 'simplex' && g.verticesPerCell === 4);
    if (tetGroups.length === 0) {
      throw new Error(
        'IndirectSlicer: complex has no tetrahedral 3-cells — call tetrahedralizeCuboidCells(complex) first',
      );
    }
    this.complex = complex;
    this.slice = slice;

    let tetIndexLength = 0;
    for (const g of tetGroups) tetIndexLength += g.indices.length;
    const tets = new Uint32Array(tetIndexLength);
    let offset = 0;
    for (const g of tetGroups) {
      tets.set(g.indices, offset);
      offset += g.indices.length;
    }
    this.tetCount = tets.length / 4;
    // All integer IDs must remain exactly representable in the Float32 w lane.
    if (this.tetCount > 2 ** 24 || this.tetCount === 0)
      throw new RangeError('unsupported tetrahedron count');
    if (
      options.material?.transparent ||
      (options.material?.opacity !== undefined && options.material.opacity < 1)
    )
      throw new Error('indirect study requires opaque rendering');
    const maxVertices = this.tetCount * 6;

    const positions4 = new Float32Array(complex.positions.length);
    positions4.set(complex.positions);
    const positionBuffer = new StorageBufferAttribute(positions4, 4);
    const tetBuffer = new StorageBufferAttribute(tets, 4);
    this.triangleBuffer = new StorageBufferAttribute(new Float32Array(maxVertices * 4), 4);

    const counter = new StorageBufferAttribute(new Uint32Array(1), 1);
    const countNode = storage(counter, 'uint', 1).toAtomic();
    const argsNode = storage(this.args, 'uint', 4);
    this.owned = [positionBuffer, tetBuffer, this.triangleBuffer, counter, this.args];
    // Let Three encode three ordered dispatches in one compute pass.
    const reset = wgslFn(`fn resetCount(n: ptr<storage, array<atomic<u32>>, read_write>) -> void {
      atomicStore(&n[0], 0u);
    }`);
    const finalize = wgslFn(`fn writeDraw(n: ptr<storage, array<atomic<u32>>, read_write>,
        args: ptr<storage, array<u32>, read_write>) -> void {
      args[0] = atomicLoad(&n[0]); args[1] = 1u; args[2] = 0u; args[3] = 0u;
    }`);
    // Crossing point on edge a→b (same interpolation as the CPU
    // emitCrossing), expressed in the slice display frame (rows 0–2 of
    // the frame matrix) and tagged with the source tet index in w.
    const crossing = wgslFn(/* wgsl */ `
      fn crossing(frame: mat4x4f, a: vec4f, b: vec4f, sa: f32, sb: f32, tet: u32) -> vec4f {
        let t = sa / (sa - sb);
        let p = mix(a, b, t);
        return vec4f((frame * p).xyz, f32(tet));
      }
    `);

    // The marching kernel, one thread per tetrahedron. A direct WGSL
    // transcription of sliceTetrahedra's inner loop: same signed-distance
    // snap, same neg/nonneg partition order, same crossing-edge emission
    // order and quad triangulation — parity with the CPU golden path is
    // the whole point.
    const march = wgslFn(
      /* wgsl */ `
      fn march(
        positions: ptr<storage, array<vec4f>, read_write>,
        tets: ptr<storage, array<vec4u>, read_write>,
        tris: ptr<storage, array<vec4f>, read_write>,
        counter: ptr<storage, array<atomic<u32>>, read_write>,
        rotation: mat4x4f,
        translation: vec4f,
        frame: mat4x4f,
        planeOffset: f32,
        epsilon: f32,
        tetCount: u32,
        index: u32
      ) -> void {
        if (index >= tetCount) { return; }
        let tet = tets[index];
        var world: array<vec4f, 4>;
        var dist: array<f32, 4>;
        var neg: array<u32, 4>;
        var nonneg: array<u32, 4>;
        var nn = 0u;
        var np = 0u;
        for (var v = 0u; v < 4u; v++) {
          let p = rotation * positions[tet[v]] + translation;
          world[v] = p;
          var d = (frame * p).w - planeOffset;
          if (abs(d) <= epsilon) { d = 0.0; }
          dist[v] = d;
          if (d < 0.0) { neg[nn] = v; nn++; } else { nonneg[np] = v; np++; }
        }

        if (nn == 0u || nn == 4u) { return; }
        let base = atomicAdd(&counter[0], select(3u, 6u, nn == 2u));

        if (nn == 1u) {
          for (var k = 0u; k < 3u; k++) {
            tris[base + k] = crossing(frame, world[neg[0]], world[nonneg[k]], dist[neg[0]], dist[nonneg[k]], index);
          }
        } else if (nn == 3u) {
          for (var k = 0u; k < 3u; k++) {
            tris[base + k] = crossing(frame, world[neg[k]], world[nonneg[0]], dist[neg[k]], dist[nonneg[0]], index);
          }
        } else {
          // 2-2 split: quad (n0,p0) (n0,p1) (n1,p1) (n1,p0) as two triangles.
          tris[base] = crossing(frame, world[neg[0]], world[nonneg[0]], dist[neg[0]], dist[nonneg[0]], index);
          tris[base + 1u] = crossing(frame, world[neg[0]], world[nonneg[1]], dist[neg[0]], dist[nonneg[1]], index);
          tris[base + 2u] = crossing(frame, world[neg[1]], world[nonneg[1]], dist[neg[1]], dist[nonneg[1]], index);
          tris[base + 3u] = tris[base];
          tris[base + 4u] = tris[base + 2u];
          tris[base + 5u] = crossing(frame, world[neg[1]], world[nonneg[0]], dist[neg[1]], dist[nonneg[0]], index);
        }
      }
    `,
      // The wgslFn proxy forwards build() to its FunctionNode, satisfying
      // CodeNodeInclude at runtime; the typings only miss the proxying.
      [crossing] as unknown as Parameters<typeof wgslFn>[1],
    );

    const marchPass = (
      march({
        positions: storage(positionBuffer, 'vec4', complex.vertexCount),
        tets: storage(tetBuffer, 'uvec4', this.tetCount),
        counter: countNode,
        tris: storage(this.triangleBuffer, 'vec4', maxVertices),
        rotation: this.rotationUniform,
        translation: this.translationUniform,
        frame: this.frameUniform,
        planeOffset: this.offsetUniform,
        epsilon: float(options.epsilon ?? 1e-6),
        tetCount: uint(this.tetCount),
        index: instanceIndex,
      }) as unknown as { compute(count: number): unknown }
    ).compute(this.tetCount);

    type Kernel = { compute(n: number, workgroupSize?: number[]): { dispose(): void } };
    this.passes = [
      (reset({ n: countNode }) as unknown as Kernel).compute(1, [1]),
      marchPass as { dispose(): void },
      (finalize({ n: countNode, args: argsNode }) as unknown as Kernel).compute(1, [1]),
    ];

    // Placeholder attribute for three's draw-count bookkeeping; the
    // vertex stage reads real positions straight from the storage buffer
    // (toAttribute binds it as a per-vertex attribute for the render pass).
    this.geometry = new BufferGeometry();
    this.geometry.setAttribute('position', new BufferAttribute(new Float32Array(maxVertices * 3), 3));

    this.geometry.setIndirect(this.args);

    const material =
      options.material ??
      new MeshStandardNodeMaterial({ color: 0xff9d5c, side: DoubleSide, flatShading: true });
    material.positionNode = storage(this.triangleBuffer, 'vec4', maxVertices).toAttribute().xyz;

    this.object = new Mesh(this.geometry, material);
    this.object.frustumCulled = false; // positions live on the GPU

    this.update();
  }

  /**
   * Writes the 4D transform and slice frame to uniforms, then dispatches
   * the marching kernel — no CPU geometry work, no buffer re-upload.
   * Without a renderer this only updates uniforms (useful for tests).
   */
  update(transform?: TransformN, renderer?: ComputeCapableRenderer): void {
    if (this.disposed) throw new Error('IndirectSlicer disposed');
    if (transform) {
      transformToGpuUniforms(
        transform,
        this.rotationUniform.value as Matrix4,
        this.translationUniform.value as Vector4,
      );
    } else {
      (this.rotationUniform.value as Matrix4).copy(this.identity);
      (this.translationUniform.value as Vector4).set(0, 0, 0, 0);
    }
    sliceToGpuUniforms(this.slice, this.frameUniform.value as Matrix4);
    this.offsetUniform.value = this.slice.offset;
    if (renderer) renderer.compute(this.passes);
  }

  /** Handles for the separate verification harness; no mapping on the render path. */
  get verificationBuffers() {
    return { vertices: this.triangleBuffer, args: this.args };
  }

  /** Uniform snapshot of the hyperplane frame — rows b0, b1, b2, normal. */
  get frameMatrix(): Matrix4 {
    return this.frameUniform.value as Matrix4;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.passes.forEach((node) => node.dispose());
    this.geometry.dispose();
    this.owned.forEach((attr) => attr.dispose());
    const material = this.object.material;
    if (Array.isArray(material)) material.forEach((m) => m.dispose());
    else material.dispose();
  }
}
