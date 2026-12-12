import { describe, expect, it } from 'vitest';
import { Group, type BufferAttribute } from 'three';
import { CoordinateProjection, HyperplaneSlice4, PerspectiveProjection, Rotor4,
  TransformN, createHypercube, tetrahedralizeCuboidCells } from '@holotope/core';
import { ProjectedEdges3D, ProjectedSurface3D, SlicedComplex3D } from '@holotope/three';
import { BridgeUpdates } from '../src/acceleration-study/updates.js';

export function makeViews() {
  const source = tetrahedralizeCuboidCells(createHypercube({ dim: 4, maxCellDimension: 3 }));
  const pp = new PerspectiveProjection({ fromDim: 4, viewDistance: 5.4 });
  const cp = new CoordinateProjection({ fromDim: 4, axes: [0, 1, 3] });
  const plane = HyperplaneSlice4.axisAligned(3);
  const edges = new ProjectedEdges3D(source, pp);
  const surface = new ProjectedSurface3D(source, pp);
  const cut = new SlicedComplex3D(source, plane);
  const products = [edges, surface, new ProjectedEdges3D(source, cp), new ProjectedSurface3D(source, cp), cut];
  const versions = () => products.map(p => (p.geometry.getAttribute('position') as BufferAttribute).version);
  return { source, pp, plane, products, edges, surface, cut, versions };
}

describe('Bridge product invalidation', () => {
  it('tracks exact pose, plane, projection, visibility and source edits independently', () => {
    const { products, source, pp, plane, versions, edges, surface } = makeViews();
    const driver = new BridgeUpdates(source, products);
    const pose = new TransformN(4, Rotor4.identity());
    const group = new Group();
    group.add(edges.object, surface.object);
    const tick = () => {
      const before = versions();
      driver.update(pose.clone());
      return versions().map((v, i) => v - before[i]!);
    };
    expect(tick()).toEqual([1, 1, 1, 1, 1]);
    expect(tick()).toEqual([0, 0, 0, 0, 0]);
    plane.offset += 1e-13;
    expect(tick()).toEqual([0, 0, 0, 0, 1]);
    plane.setNormal([1, 2, 3, 4]);
    expect(tick()).toEqual([0, 0, 0, 0, 1]);
    pp.viewDistance++;
    expect(tick()).toEqual([1, 1, 0, 0, 0]);
    pp.epsilon *= 2;
    expect(tick()).toEqual([1, 1, 0, 0, 0]);
    group.visible = false;
    pose.position.data[2] = 0.03125;
    expect(tick()).toEqual([0, 0, 1, 1, 1]);
    group.visible = true;
    expect(tick()).toEqual([1, 1, 0, 0, 0]);
    source.positions[0]! += 0.125;
    expect(tick()).toEqual([1, 1, 1, 1, 1]);
    expect(tick()).toEqual([0, 0, 0, 0, 0]);
    products.forEach(p => p.dispose());
  });
});
