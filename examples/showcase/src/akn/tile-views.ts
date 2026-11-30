import { createAKNModelSet, phiRing } from '@holotope/core';
import type { SolidScene, tileSection } from './tile-scene.js';

const NS = 'http://www.w3.org/2000/svg';
type Point = readonly [number, number];
const FACE_CYCLE = [0, 2, 3, 1] as const;

function polygon(points: readonly Point[], className: string) {
  const element = document.createElementNS(NS, 'polygon');
  element.setAttribute('points', points.map((point) => point.join(',')).join(' '));
  element.setAttribute('class', className);
  return element;
}

function fit(points: readonly Point[], width = 400, height = 290) {
  const xs = points.map((point) => point[0]),
    ys = points.map((point) => point[1]);
  const minX = Math.min(...xs),
    maxX = Math.max(...xs),
    minY = Math.min(...ys),
    maxY = Math.max(...ys);
  const scale = Math.min((width - 30) / (maxX - minX || 1), (height - 30) / (maxY - minY || 1));
  return ([x, y]: Point): Point => [
    width / 2 + (x - (minX + maxX) / 2) * scale,
    height / 2 - (y - (minY + maxY) / 2) * scale
  ];
}

export function drawSolid(svg: SVGSVGElement, scene: SolidScene, selected: number, angle: number) {
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const projection = scene.points.map(({ parallel: p }) => {
    const depth = -sin * p[0]! + cos * p[2]!;
    return { point: [cos * p[0]! + sin * p[2]!, p[1]! - depth * 0.44] as Point, depth };
  });
  const data = scene.incidence.facets.flatMap((face) => {
    if (face.owners.length !== 1 && !face.owners.includes(selected)) return [];
    const owner = face.owners.includes(selected) ? selected : face.owners[0]!;
    const tile = scene.tiles[owner]!;
    // Filtering the original bit order leaves a binary quad. The sorted
    // incidence IDs alone cannot supply a perimeter winding.
    const vertices = tile.vertexRows.filter((row) => face.vertices.includes(row));
    const corners = FACE_CYCLE.map((corner) => projection[vertices[corner]!]!);
    return [
      {
        corners,
        depth: corners.reduce((sum, point) => sum + point.depth, 0),
        className: owner === selected ? 'selected' : tile.kind
      }
    ];
  });
  const frame = fit(data.flatMap((face) => face.corners.map((v) => v.point)));
  const faces = data.sort((a, b) => a.depth - b.depth);
  svg.replaceChildren(
    ...faces.map((face) =>
      polygon(
        face.corners.map((v) => frame(v.point)),
        face.className
      )
    )
  );
}

const internalProjection = ([x = 0, y = 0, z = 0]: Iterable<number>): Point => [
  x - 0.45 * z,
  y - 0.26 * z
];
const internal = createAKNModelSet();
const windowPoints = Array.from({ length: 64 }, (_, mask) => {
  const corner = Array.from({ length: 6 }, (_, bit) => (mask & (1 << bit) ? 1n : -1n));
  return internalProjection(
    internal.flat
      .projectPerpendicular(internal.lattice.point(corner))
      .map((value) => phiRing.toNumber(value) / 2)
  );
});

function silhouette(points: readonly Point[]) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const chain = (ordered: readonly Point[]) => {
    const result: Point[] = [];
    for (const point of ordered) {
      while (result.length >= 2) {
        const a = result[result.length - 2]!,
          b = result[result.length - 1]!;
        const turn = (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]);
        if (turn > 1e-12) break;
        result.pop();
      }
      result.push(point);
    }
    return result.slice(0, -1);
  };
  return [...chain(sorted), ...chain(sorted.reverse())];
}
const windowHull = silhouette(windowPoints);
const windowFrame = fit(windowHull);

export function drawWindow(svg: SVGSVGElement, corners: readonly Float64Array[]) {
  const outline = polygon(windowHull.map(windowFrame), 'window-hull');
  const markers = corners.map((value) => {
    const [x, y] = windowFrame(internalProjection(value));
    const marker = document.createElementNS(NS, 'circle');
    marker.setAttribute('cx', String(x));
    marker.setAttribute('cy', String(y));
    marker.setAttribute('r', '4');
    marker.setAttribute('class', 'window-point');
    return marker;
  });
  svg.replaceChildren(outline, ...markers);
}

export function drawSection(
  svg: SVGSVGElement,
  result: ReturnType<typeof tileSection>,
  selected: number
) {
  const { section, tileRows } = result;
  const points = Array.from({ length: section.vertexCount }, (_, i): Point => [
    section.chartPositions[2 * i]!,
    section.chartPositions[2 * i + 1]!
  ]);
  if (!points.length) {
    svg.replaceChildren();
    return [];
  }
  const project = fit(points);
  const row = new Map<number, { triangles: Point[][]; edges: Map<string, [number, number] | null> }>();
  const triangles: Point[][] = [];
  for (const [i, tile] of tileRows.entries()) {
    const vertices = Array.from(section.cells.subarray(3 * i, 3 * i + 3));
    const triangle = vertices.map((v) => project(points[v]!));
    triangles.push(triangle);
    let entry = row.get(tile);
    if (!entry) {
      entry = { triangles: [], edges: new Map() };
      row.set(tile, entry);
    }
    entry.triangles.push(triangle);
    for (const [j, a] of vertices.entries()) {
      const b = vertices[(j + 1) % 3]!;
      const key = a < b ? a + ',' + b : b + ',' + a;
      entry.edges.set(key, entry.edges.has(key) ? null : [a, b]);
    }
  }
  const parts = document.createDocumentFragment();
  for (const [tile, { triangles, edges }] of row) {
    const group = document.createElementNS(NS, 'g');
    group.setAttribute('class', tile === selected ? 'selected' : 'section-tile');
    group.dataset.tile = String(tile);
    for (const triangle of triangles) group.append(polygon(triangle, 'fill'));
    const outline = document.createElementNS(NS, 'path');
    outline.setAttribute(
      'd',
      [...edges.values()]
        .flatMap((edge) => {
          if (!edge) return [];
          return ['M' + project(points[edge[0]]!).join(' ') + 'L' + project(points[edge[1]]!).join(' ')];
        })
        .join(' ')
    );
    group.append(outline);
    parts.append(group);
  }
  svg.replaceChildren(parts);
  return triangles;
}

export function barycentrics(triangle: readonly Point[], x: number, y: number) {
  const [a, b, c] = triangle;
  const ux = b![0] - a![0],
    uy = b![1] - a![1];
  const vx = c![0] - a![0],
    vy = c![1] - a![1];
  const determinant = ux * vy - uy * vx;
  if (Math.abs(determinant) < 1e-12) return;
  const px = x - a![0],
    py = y - a![1];
  const u = (px * vy - py * vx) / determinant,
    v = (ux * py - uy * px) / determinant;
  const weights = [1 - u - v, u, v];
  if (weights.every((weight) => weight >= -1e-9)) return weights;
}
