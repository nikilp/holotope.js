import { CellComplex, createHypercube, PerspectiveProjection, Rotor4, TransformN, VecN } from '@holotope/core';
import { ProjectedEdges3D, ProjectedSurface3D } from '@holotope/three';
import { ProjectedEdgesGPU, ProjectedSurfaceGPU } from '@holotope/three/webgpu';
import { DoubleSide } from 'three';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { fixture } from './fixtures.mjs';

// The large fixture uses the same 8,192 tetrahedra for all products.
export function model(size) {
  if (size === 16) return createHypercube({ dim: 4, size: 1.6 });
  if (size !== 32768) throw Error('Unknown projection fixture');
  const source = fixture('8192');
  const tets = source.cellsOfDim(3)[0];
  const group = (dim, local) => {
    const indices = new Uint32Array((tets.indices.length / 4) * local.length);
    for (let i = 0; i < indices.length; i++) {
      const cell = Math.floor(i / local.length);
      indices[i] = tets.indices[cell * 4 + local[i % local.length]];
    }
    return { dim, kind: 'simplex', verticesPerCell: dim + 1, indices };
  };
  return new CellComplex(4, source.positions, [
    group(1, [0,1, 0,2, 0,3, 1,2, 1,3, 2,3]),
    group(2, [0,2,1, 0,1,3, 0,3,2, 1,2,3]), tets,
  ]);
}

export function pair(source, kind) {
  const options = { viewDistance: 5.4, epsilon: 1e-4 };
  const projection = new PerspectiveProjection({ fromDim: 4, ...options });
  if (kind === 'edges') return {
    cpu: new ProjectedEdges3D(source, projection),
    vertex: new ProjectedEdgesGPU(source, options),
  };
  const material = () => new MeshStandardNodeMaterial({
    color: 0x7fd4ff, side: DoubleSide, flatShading: true,
  });
  return {
    cpu: new ProjectedSurface3D(source, projection, { material: material() }),
    vertex: new ProjectedSurfaceGPU(source, { ...options, material: material() }),
  };
}

export function pose(angle) {
  return new TransformN(4, Rotor4.fromPlanes([
    { i: 0, j: 3, angle }, { i: 1, j: 2, angle: -0.7 * angle },
  ]), new VecN([0.05 * Math.sin(angle), 0, 0, 0.12]));
}

// Compare the real shader output with CPU geometry on the same renderer.
// Exclude row padding and count the union of foreground pixels so blank
// background cannot dominate the score. Reading pixels is verification only.
export async function readImage({ g, target }) {
  const { width, height } = target;
  const pixels = await g.readRenderTargetPixelsAsync(target, 0, 0, width, height);
  const pitch = pixels.length === width * height * 4 ? width * 4 : Math.ceil(width * 4 / 256) * 256;
  if (pixels.length < pitch * (height - 1) + width * 4) throw Error('Incomplete frame');
  const image = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++)
    image.set(pixels.subarray(y * pitch, y * pitch + width * 4), y * width * 4);
  return image;
}

export function difference(cpu, gpu, background) {
  let union = 0, changed = 0, rgb = 0;
  const occupied = (p, i) => p[i] !== background[i] || p[i+1] !== background[i+1] || p[i+2] !== background[i+2];
  for (let i = 0; i < cpu.length; i += 4) {
    const a = occupied(cpu, i), b = occupied(gpu, i);
    if (!a && !b) continue;
    union++;
    if (a !== b) changed++;
    for (let j = 0; j < 3; j++) rgb += Math.abs(cpu[i+j] - gpu[i+j]);
  }
  return { union, changed, coverageError: changed / Math.max(1, union), rgbError: rgb / (765 * Math.max(1, union)) };
}

export async function checkProjections(env, scene) {
  const { g, camera } = env;
  const checks = [];
  g.render(scene, camera);
  const background = await readImage(env);
  for (const size of [16, 32768]) {
    const c = model(size);
    for (const kind of ['edges', 'surface']) {
      const products = pair(c, kind);
      try {
        for (const angle of [0, 0.31, -0.42, 0]) {
          const images = [];
          for (const p of Object.values(products)) {
            scene.add(p.object);
            p.update(pose(angle));
            g.render(scene, camera);
            scene.remove(p.object);
            images.push(await readImage(env));
          }
          const diff = difference(images[0], images[1], background);
          if (diff.union < 100 || diff.coverageError > 0.01 || diff.rgbError > 0.01)
            throw Error('Projection image mismatch ' + JSON.stringify({ size, kind, angle, ...diff }));
          checks.push({ size, kind, angle, ...diff });
        }
      } finally {
        for (const p of Object.values(products)) {
          scene.remove(p.object);
          p.dispose();
        }
      }
    }
  }
  return checks;
}
