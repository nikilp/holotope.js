import { MatN, PerspectiveProjection, raggedItem } from '@holotope/core';
import type { study } from './model.js';

type Body = ReturnType<typeof study>['primal'];

export function rotation(turn: number) {
  return MatN.rotationInPlane(4, 0, 1, 0.15)
    .multiply(MatN.rotationInPlane(4, 1, 2, 0.64))
    .multiply(MatN.rotationInPlane(4, 0, 2, -0.51))
    .multiply(MatN.rotationInPlane(4, 1, 3, -0.41))
    .multiply(MatN.rotationInPlane(4, 0, 3, 0.54 + (turn * Math.PI) / 180));
}

// Project vertices and source facet centers with the same camera. Fit
// each diagram independently, with one uniform scale about its origin.
export function draw(id: 'primal' | 'polar', body: Body, turn: MatN, selected: number) {
  const { positions, lattice } = body;
  const n = lattice.vertexCount;
  const facets = lattice.layers[3]!.vertices;
  const primal = id === 'primal';
  const count = primal ? facets.offsets.length - 1 : 0;
  const points = new Float64Array(4 * (n + count));
  points.set(positions);
  for (let f = 0; f < count; f++) {
    const vertices = raggedItem(facets, f);
    for (const v of vertices)
      for (let k = 0; k < 4; k++) points[(n + f) * 4 + k]! += positions[v * 4 + k]! / vertices.length;
  }
  const world = new Float64Array(points.length);
  turn.applyToPositions(points, world, n + count);
  const radius = Math.max(
    ...Array.from({ length: n }, (_, i) => Math.hypot(...world.subarray(i * 4, i * 4 + 4)))
  );
  const projected = new Float32Array(3 * (n + count));
  new PerspectiveProjection({ fromDim: 4, viewDistance: radius * 3.2 }).projectPositions(
    world,
    n + count,
    projected
  );
  const xy = Array.from({ length: n + count }, (_, i) => {
    const s = 1 / (1 - projected[3 * i + 2]! / (3.4 * radius));
    return { x: projected[3 * i]! * s, y: projected[3 * i + 1]! * s };
  });
  const scale = 1 / Math.max(...xy.map(({ x, y }) => Math.max(Math.abs(x) / 188, Math.abs(y) / 144)));
  const screen = xy.map(({ x, y }) => [210 + scale * x, 163 - scale * y] as const);
  const point = (i: number) => screen[i]!.join(',');
  const shapes: string[] = [];
  const facet = primal ? raggedItem(facets, selected) : null;
  if (facet) {
    for (const f of raggedItem(lattice.boundary[3]!, selected)) {
      const loop = Array.from(raggedItem(lattice.layers[2]!.vertices, f), point).join(' ');
      shapes.push('<polygon points="' + loop + '"/>');
    }
  }
  const edges = lattice.layers[1]!.vertices.data;
  const lines = ['', ''];
  for (let k = 0; k < edges.length; k += 2) {
    const a = edges[k]!,
      b = edges[k + 1]!;
    const active = facet ? facet.includes(a) && facet.includes(b) : a === selected || b === selected;
    lines[Number(active)] += 'M' + point(a) + 'L' + point(b);
  }
  shapes.push('<path d="' + lines[0] + '"/><path class="active" d="' + lines[1] + '"/>');
  if (primal) {
    for (let i = 0; i < n; i++) {
      const [x, y] = screen[i]!;
      shapes.push('<circle class="corner" cx="' + x + '" cy="' + y + '" r="2.6"/>');
    }
  }
  const marker = (i: number) => {
    const [x, y] = screen[primal ? n + i : i]!;
    return (
      '<g data-pick="' +
      i +
      '" class="' +
      (i === selected ? 'selected' : '') +
      '" transform="translate(' +
      x +
      ' ' +
      y +
      ')"><title>' +
      (primal ? 'Facet ' : 'Vertex ') +
      (i + 1) +
      '</title><circle r="11"/><circle r="5"/></g>'
    );
  };
  for (let i = 0; i < (primal ? count : n); i++) if (i !== selected) shapes.push(marker(i));
  shapes.push(marker(selected));
  document.getElementById(id)!.innerHTML = shapes.join('');
}
