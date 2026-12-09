import {
  CellComplex,
  create120Cell,
  HyperplaneSlice4,
  VecN,
  sliceTetrahedraAmbient,
} from '@holotope/core';

export const seed = 0x6a09e667;
const make = (p, t) =>
  new CellComplex(4, Float64Array.from(p), [
    { dim: 3, kind: 'simplex', verticesPerCell: 4, indices: Uint32Array.from(t) },
  ]);
export const combinedTets = (c) =>
  Uint32Array.from(
    c
      .cellsOfDim(3)
      .filter((g) => g.kind === 'simplex' && g.verticesPerCell === 4)
      .flatMap((g) => Array.from(g.indices)),
  );
export function fixture(name) {
  if (name === '120-cell') return create120Cell({ radius: 1.5 });
  const count = Number(name);
  if (![8192, 32768].includes(count)) throw Error('unknown fixture ' + name);
  let state = seed;
  const rand = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  const p = [],
    t = [];
  for (let i = 0; i < count; i++) {
    const x = rand() * 2 - 1,
      y = rand() * 2 - 1,
      z = rand() * 2 - 1,
      w = (rand() - 0.5) * 0.16;
    const h = i % 32 === 0 ? 1.12 : 0.22 + 0.18 * rand(),
      r = 0.012 + 0.022 * rand();
    for (const [a, b, c, d] of [
      [-1, -1, -1, -h],
      [1, 1, -1, h],
      [1, -1, 1, i % 2 ? h : -h],
      [-1, 1, 1, h],
    ])
      p.push(x + a * r, y + b * r, z + c * r, w + d);
    t.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i + 3);
  }
  return make(p, t);
}
// Independent vertices; the fourth coordinate alone controls the classification.
export function small(ws, anchor = 0) {
  const p = [],
    t = [];
  ws.forEach((w, i) => {
    [
      [0, 0, 0],
      [0.8, 0, 0],
      [0, 0.75, 0],
      [0, 0, 0.7],
    ].forEach((xyz, j) => {
      p.push(xyz[0] + anchor + i * 1.1, xyz[1], xyz[2], w[j]);
      t.push(4 * i + j);
    });
  });
  return make(p, t);
}
export const axis = (offset) => HyperplaneSlice4.axisAligned(3, offset);
export const tilted = () =>
  new HyperplaneSlice4({ normal: new VecN([0.33, -0.24, 0.17, 1]), offset: 0.013 });
export function sweep(name, regime, n) {
  const bounds =
    regime === 'empty'
      ? [1.8, 2.1]
      : regime === 'dense'
        ? [-0.127, 0.131]
        : name === '120-cell'
          ? [1.25, 1.38]
          : [0.82, 1.04];
  return Array.from(
    { length: n },
    (_, i) => bounds[0] + (bounds[1] - bounds[0]) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)),
  );
}
// Retain Float64 through the coordinate projection. The Three CPU product stores its *draw* attribute as f32.
export function oracle(c, tets, slice, epsilon = 1e-9, transform) {
  const world = transform ? new Float64Array(c.positions.length) : c.positions;
  if (transform) transform.applyToPositions(c.positions, world, c.vertexCount);
  const points = new Float64Array(tets.length * 6),
    ids = new Uint32Array(tets.length / 2);
  const count = sliceTetrahedraAmbient(world, tets, slice, points, epsilon, ids);
  const out = new Float64Array(count * 4);
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 4; k++) out[4 * i + j] += points[4 * i + k] * slice.basis[j][k];
    out[4 * i + 3] = ids[Math.floor(i / 3)];
  }
  return out;
}
