import { describe, expect, it, vi } from 'vitest';
import { Group, Raycaster, Vector3 } from 'three';
import {
  CellComplex, CoordinateProjection, HyperplaneSlice4, PerspectiveProjection, Rotor4,
  TransformN, VecN, createHypercube, tetrahedralizeCuboidCells
} from '@holotope/core';
import {
  ProjectedEdges3D, ProjectedSurface3D, SlicedComplex3D,
  representationHitFromProjectedEdge, representationHitFromProjectedSurface,
  representationHitFromSlicedComplex
} from '@holotope/three';
import { SharedFrame } from '../src/acceleration-study/frame.js';
import { compileDimensionBridgeDocument, poseForRepresentation } from '../src/dimension-bridge-document.js';

const cube = () => tetrahedralizeCuboidCells(createHypercube({ dim: 4, maxCellDimension: 3 }));
function views(source: CellComplex, plane = HyperplaneSlice4.axisAligned()) {
  const pp = new PerspectiveProjection({ fromDim: 4, viewDistance: 5.4 });
  const cp = new CoordinateProjection({ fromDim: 4, axes: [0, 1, 3] });
  const edge = new ProjectedEdges3D(source, pp);
  const face = new ProjectedSurface3D(source, pp);
  const section = new SlicedComplex3D(source, plane, { colorForTet: i => i * 1301 });
  const overlay = new SlicedComplex3D(source, plane, { projection: pp });
  const products = [edge, face, new ProjectedEdges3D(source, cp), new ProjectedSurface3D(source, cp), section];
  return { pp, plane, edge, face, section, overlay, products, all: [...products, overlay] };
}
const spin = () => new TransformN(4, Rotor4.fromPlanes([{ i: 0, j: 3, angle: 0.24 }]));

function compare(a: ReturnType<typeof views>, b: ReturnType<typeof views>) {
  for (const [i, p] of a.all.entries()) {
    const q = b.all[i]!;
    expect(p.geometry.drawRange).toEqual(q.geometry.drawRange);
    if (p instanceof SlicedComplex3D && q instanceof SlicedComplex3D) {
      for (let f = 0; f < p.triangleCount; f++) {
        expect(p.sourceTetOfFace(f)).toBe(q.sourceTetOfFace(f));
        expect(p.sourceReferenceOfFace(f).group).toBe(q.sourceReferenceOfFace(f).group);
        expect(p.sourceCrossingsOfFace(f)).toEqual(q.sourceCrossingsOfFace(f));
      }
      if (!p.triangleCount) expect(() => p.sourceTetOfFace(0)).toThrow();
    }
    for (const key of Object.keys(p.geometry.attributes)) {
      const x = p.geometry.getAttribute(key), y = q.geometry.getAttribute(key);
      const n = Math.min(x.count, p.geometry.drawRange.count) * x.itemSize;
      const bytes = (data: typeof x) => new Uint8Array(data.array.buffer, data.array.byteOffset,
        n * data.array.BYTES_PER_ELEMENT);
      expect(bytes(x)).toEqual(bytes(y));
    }
    expect(p.geometry.boundingSphere).toEqual(q.geometry.boundingSphere);
  }
}

describe.each([false, true])('shared R4 frame (paired projections: %s)', paired => {
  it('matches the independent streams, cell order, crossings and bounds after changes', () => {
    const source = cube(), a = views(source), b = views(source, a.plane);
    const driver = new SharedFrame(source, a.all, paired);
    let revision = 0;
    const tick = (pose: TransformN) => {
      driver.update(pose, revision);
      b.all.forEach(p => p.update(pose));
      compare(a, b);
    };
    for (const pose of [new TransformN(4), spin()]) {
      for (const normal of [[0, 0, 0, 1], [1, 2, 3, 4]]) {
        a.plane.setNormal(normal);
        for (const offset of [0, 3, 0.45, -0.1]) {
          a.plane.offset = offset;
          tick(pose);
        }
      }
    }
    a.pp.viewDistance = b.pp.viewDistance = 7;
    tick(spin());
    source.positions[1]! += 0.15;
    revision++;
    tick(spin());
    let d = -0.2;
    a.plane.signedDistance = (_x, _y, _z, w) => w - d;
    tick(spin());
    d = 2;
    tick(spin());
    expect(a.section.triangleCount).toBe(0);
    // Back to the ordinary, unposed path must not reuse a borrowed frame.
    for (const p of [...a.all, ...b.all]) p.update();
    compare(a, b);
    driver.dispose();
    b.all.forEach(p => p.dispose());
  });

  it('uses one transform on change, none on scrubs, current restores or map edits', () => {
    const source = cube(), a = views(source), pose = spin();
    const frame = new SharedFrame(source, a.products, paired);
    const transform = vi.spyOn(pose, 'applyToPositions');
    const display = vi.spyOn(a.pp, 'projectPositions');
    const witness = vi.spyOn(a.pp, 'projectHomogeneousPositions');
    frame.update(pose, 0);
    expect(transform).toHaveBeenCalledTimes(1);
    expect(display).toHaveBeenCalledTimes(paired ? 1 : 2);
    expect(witness).toHaveBeenCalledTimes(paired ? 1 : 2);
    display.mockClear();
    frame.update(pose.clone(), 0);
    a.plane.offset = 0.12;
    frame.update(pose, 0);
    expect(display).not.toHaveBeenCalled();
    a.pp.epsilon *= 2;
    frame.update(pose, 0);
    expect(display).toHaveBeenCalledTimes(paired ? 1 : 2);
    expect(transform).toHaveBeenCalledTimes(1);
    source.positions[0]! -= 0.125;
    frame.update(pose, 1);
    expect(transform).toHaveBeenCalledTimes(2);
    const hidden = new Group();
    hidden.add(a.face.object);
    const point = new Vector3().fromBufferAttribute(a.face.geometry.getAttribute('position'), 0);
    const original = a.face.liftTrianglePoint(0, point.toArray());
    expect(original.kind).toBe('exact');
    hidden.visible = false;
    for (let i = 1; i <= 4; i++) {
      pose.position.data[0] = i;
      frame.update(pose, 1);
    }
    expect(a.face.liftTrianglePoint(0, point.toArray())).toEqual(original);
    hidden.visible = true;
    frame.update(pose, 1);
    expect(transform).toHaveBeenCalledTimes(6);
    const check = new ProjectedSurface3D(source, a.pp);
    check.update(pose);
    expect(a.face.geometry.getAttribute('position').array).toEqual(check.geometry.getAttribute('position').array);
    frame.dispose();
    check.dispose();
    a.overlay.dispose();
  });

  it('traces real parented rays, a projected refusal and an indexed edge through two poses', () => {
    const source = cube(), a = views(source), b = views(source, a.plane);
    const frame = new SharedFrame(source, a.all, paired);
    const group = new Group();
    group.position.set(1.2, -0.75, 0.9);
    group.rotation.set(0.1, -0.2, 0.02);
    group.scale.setScalar(1.25);
    for (const product of [...a.all, ...b.all]) group.add(product.object);
    group.updateMatrixWorld();
    const origin = group.localToWorld(new Vector3(0.17, 0.13, 5));
    const ray = new Raycaster(origin, new Vector3(0, 0, -1).transformDirection(group.matrixWorld));
    for (const pose of [new TransformN(4), spin()]) {
      a.plane.offset += 0.06;
      frame.update(pose);
      b.all.forEach(p => p.update(pose));
      for (const key of ['section', 'overlay', 'face'] as const) {
        const pick = (v: typeof a) => {
          const product = v[key];
          const first = ray.intersectObject(product.object, false)[0]!;
          return product instanceof SlicedComplex3D
            ? representationHitFromSlicedComplex(product, first)
            : representationHitFromProjectedSurface(product, first);
        };
        const hit = frame.read(frame.stamp, a[key], () => pick(a));
        const ref = pick(b);
        if (hit.source.kind !== 'cell' || ref.source.kind !== 'cell') throw Error('Lost source');
        expect(hit.source.complex).toBe(source);
        expect(hit.source.id).toEqual(ref.source.id);
        expect(hit.ambientPoint?.data).toEqual(ref.ambientPoint?.data);
        if (key === 'overlay') {
          expect(hit.ambientPointStatus).toBe('unavailable');
          expect(hit.ambiguity).toBe('projection-overlap');
          expect(hit.ambientPoint).toBeUndefined();
          expect(a.overlay.sourceCellChart().pointLift).toEqual({
            kind: 'unavailable', reason: 'projection-ambiguous'
          });
        } else {
          expect(hit.ambientPointStatus).toBe('exact');
          if (key === 'section') {
            expect(hit.ambientPoint!.data[3]).toBeCloseTo(a.plane.offset, 12);
            expect(a.section.sourceCellChart().sourceTransform).not.toBe(pose);
            expect(a.section.sourceCellChart().sourceTransform).toEqual(pose);
          }
        }
      }
      const segment = 3;
      const [v] = a.edge.edgeVertices(segment);
      const local = new Vector3().fromBufferAttribute(a.edge.geometry.getAttribute('position'), v);
      const edgeHit = representationHitFromProjectedEdge(a.edge, {
        index: 2 * segment, point: group.localToWorld(local)
      });
      if (edgeHit.source.kind !== 'cell') throw Error('No indexed edge');
      expect(edgeHit.source.vertexIndices).toEqual(a.edge.edgeVertices(segment));
      expect(edgeHit.ambientPoint!.distanceTo(pose.applyToPoint(new VecN(source.getPosition(v))))).toBeLessThan(1e-6);
    }
    frame.dispose();
    b.all.forEach(p => p.dispose());
  });
});

it('rejects incompatible, stale and reentrant work before writes; owns disposal once', () => {
  const source = cube(), a = views(source), unrelated = views(cube());
  expect(() => new SharedFrame(source, [a.face, unrelated.edge])).toThrow(/incompatible/);
  const driver = new SharedFrame(source, a.all);
  const pose = spin();
  driver.update(pose, 2);
  const stamp = driver.stamp;
  const before = a.face.geometry.getAttribute('position').array.slice();
  const saved = source.positions;
  source.positions = source.positions.slice();
  expect(() => driver.update(pose, 3)).toThrow(/layout/);
  source.positions = saved;
  expect(() => driver.update(new TransformN(5), 3)).toThrow(/pose/);
  expect(() => driver.update(pose, 1)).toThrow(/revision/);
  expect(a.face.geometry.getAttribute('position').array).toEqual(before);
  driver.read(stamp, a.face, () => {
    expect(() => driver.update(pose, 4)).toThrow(/in use/);
    expect(() => driver.dispose()).toThrow(/in use/);
  });
  a.plane.offset += 0.01;
  expect(() => driver.read(stamp, a.section, () => 0)).toThrow(/Stale/);
  driver.update(pose, 2);
  expect(() => driver.read(stamp, a.section, () => 0)).toThrow(/Stale/);
  const distance = a.plane.signedDistance;
  a.plane.signedDistance = () => { throw Error('custom failure'); };
  expect(() => driver.update(pose, 2)).toThrow(/custom failure/);
  expect(() => driver.read(driver.stamp, a.face, () => 0)).toThrow(/Stale/);
  a.plane.signedDistance = distance;
  expect(driver.update(pose, 2)).toBe(true);
  const releases = a.all.map(p => vi.spyOn(p.geometry, 'dispose'));
  driver.dispose();
  driver.dispose();
  releases.forEach(spy => expect(spy).toHaveBeenCalledTimes(1));
  expect(() => driver.update(pose)).toThrow(/disposed/);
  expect(() => driver.read(driver.stamp, a.face, () => 0)).toThrow(/disposed/);
  unrelated.all.forEach(p => p.dispose());
});

it('uses the compiled relative pose across a step, a hidden view and snapshot restore', async () => {
  const bridge = await compileDimensionBridgeDocument();
  const a = views(bridge.source.complex);
  const frame = new SharedFrame(bridge.source.complex, a.products);
  const pose = () => poseForRepresentation(bridge.compilation, bridge.perspective)!;
  const coordinates = () => a.face.geometry.getAttribute('position').array.slice();
  frame.update(pose());
  const initial = coordinates();
  a.face.object.visible = false;
  expect(bridge.compilation.advance(6).ok).toBe(true);
  frame.update(pose());
  expect(() => frame.read(frame.stamp, a.face, coordinates)).toThrow(/Stale/);
  a.face.object.visible = true;
  frame.update(pose());
  expect(coordinates()).not.toEqual(initial);
  expect(bridge.compilation.restore(bridge.initialSnapshot).ok).toBe(true);
  frame.update(pose());
  expect(frame.read(frame.stamp, a.face, coordinates)).toEqual(initial);
  frame.dispose();
  a.overlay.dispose();
  bridge.compilation.dispose();
});

it('does not turn an interior crossing with rounded parameter 1 into a snapped endpoint', () => {
  const h = 2 ** 55;
  const source = new CellComplex(4, Float64Array.of(
    -h,0,0,-h, 1,0,0,1, 1,1,0,1, 1,0,1,1
  ), [{ dim: 3, kind: 'simplex', verticesPerCell: 4, indices: Uint32Array.of(0,1,2,3) }]);
  const plane = HyperplaneSlice4.axisAligned();
  const cut = new SlicedComplex3D(source, plane);
  const driver = new SharedFrame(source, [cut]);
  const positions = () => cut.geometry.getAttribute('position');
  driver.update(new TransformN(4), 0);
  expect(cut.sourceCrossingOfFaceVertex(0, 0).parameter).toBe(1);
  expect(positions().getX(0)).toBe(0);
  plane.offset = 1;
  driver.update(new TransformN(4), 0);
  expect(cut.triangleCount).toBe(1);
  expect(positions().getX(0)).toBe(1);
  driver.dispose();
});
