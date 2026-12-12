import { describe, expect, it } from 'vitest';
import {
  HyperplaneSlice4,
  MatN,
  TransformN,
  createHypercube,
  resolveRepresentationChartPointToSourceCellN,
  tetrahedralizeCuboidCells
} from '@holotope/core';
import { SlicedComplex3D } from '@holotope/three';
import { Raycaster, Vector3, type BufferAttribute } from 'three';

function makeTesseract() {
  return tetrahedralizeCuboidCells(createHypercube({ dim: 4, size: 2 }));
}

function drawnArea(sliced: SlicedComplex3D): number {
  const positions = sliced.geometry.getAttribute('position').array as Float32Array;
  const vertexCount = sliced.geometry.drawRange.count;
  let area = 0;
  for (let t = 0; t < vertexCount; t += 3) {
    const o = t * 3;
    const ux = positions[o + 3]! - positions[o]!;
    const uy = positions[o + 4]! - positions[o + 1]!;
    const uz = positions[o + 5]! - positions[o + 2]!;
    const vx = positions[o + 6]! - positions[o]!;
    const vy = positions[o + 7]! - positions[o + 1]!;
    const vz = positions[o + 8]! - positions[o + 2]!;
    area +=
      Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  }
  return area;
}

describe('SlicedComplex3D', () => {
  it('bounds and dirties only the current cut, including an empty frame then a translated pick', () => {
    const plane = HyperplaneSlice4.axisAligned();
    const product = new SlicedComplex3D(makeTesseract(), plane, { colorForTet: () => 0x224466 });
    const g = product.geometry;
    g.computeBoundingBox(); // a consumer may cache this before a later update
    const attrs = ['position','normal','color'].map(k => g.getAttribute(k) as BufferAttribute);
    for (const x of attrs) x.clearUpdateRanges();
    const versions = attrs.map(x => x.version);
    plane.offset = 2;
    product.update();
    expect(g.drawRange.count).toBe(0);
    expect(attrs.map(x => x.version)).toEqual(versions);
    expect(g.boundingBox!.isEmpty()).toBe(true);
    plane.offset = 0.25;
    const pose = new TransformN(4);
    pose.position.data[0] = 55;
    product.update(pose);
    product.update(pose);
    for (const x of attrs) expect(x.updateRanges).toEqual([{ start: 0, count: 3 * g.drawRange.count }]);
    expect(g.boundingBox!.min.x).toBeGreaterThan(50);
    const ray = new Raycaster(new Vector3(55.1, 0.17, 3), new Vector3(0, 0, -1));
    const hits = ray.intersectObject(product.object);
    expect(hits.length).toBeGreaterThan(0);
    expect(product.sourceTetOfFace(hits[0]!.faceIndex!)).toBeGreaterThanOrEqual(0);
    product.dispose();
  });
  it('renders the w=0 tesseract section as a cube surface (area 24)', () => {
    const sliced = new SlicedComplex3D(makeTesseract(), HyperplaneSlice4.axisAligned(3, 0));
    expect(sliced.geometry.drawRange.count).toBeGreaterThan(0);
    expect(drawnArea(sliced)).toBeCloseTo(24, 4);
    sliced.dispose();
  });

  it('draws nothing when the hyperplane misses the object', () => {
    const sliced = new SlicedComplex3D(makeTesseract(), HyperplaneSlice4.axisAligned(3, 1.5));
    expect(sliced.geometry.drawRange.count).toBe(0);
    sliced.dispose();
  });

  it('mutating slice offset and calling update() moves the section', () => {
    const slice = HyperplaneSlice4.axisAligned(3, 0);
    const sliced = new SlicedComplex3D(makeTesseract(), slice);
    expect(drawnArea(sliced)).toBeCloseTo(24, 4);
    slice.offset = 1.5;
    sliced.update();
    expect(sliced.geometry.drawRange.count).toBe(0);
    slice.offset = -0.5;
    sliced.update();
    expect(drawnArea(sliced)).toBeCloseTo(24, 4);
    sliced.dispose();
  });

  it('a 90° xw rotation (self-symmetry of the tesseract) preserves the section', () => {
    const sliced = new SlicedComplex3D(makeTesseract(), HyperplaneSlice4.axisAligned(3, 0.25));
    const transform = new TransformN(4, MatN.rotationInPlane(4, 0, 3, Math.PI / 2));
    sliced.update(transform);
    expect(drawnArea(sliced)).toBeCloseTo(24, 4);
    sliced.dispose();
  });

  it('normals over the draw range are unit length', () => {
    const sliced = new SlicedComplex3D(makeTesseract(), HyperplaneSlice4.axisAligned(3, 0.3));
    const normals = sliced.geometry.getAttribute('normal').array as Float32Array;
    const count = sliced.geometry.drawRange.count;
    expect(count).toBeGreaterThan(0);
    for (let v = 0; v < count; v++) {
      const len = Math.hypot(normals[v * 3]!, normals[v * 3 + 1]!, normals[v * 3 + 2]!);
      expect(len).toBeCloseTo(1, 5);
    }
    sliced.dispose();
  });

  it('rejects complexes without tetrahedral cells', () => {
    const raw = createHypercube({ dim: 4, size: 2 }); // cuboid cells only
    expect(() => new SlicedComplex3D(raw, HyperplaneSlice4.axisAligned())).toThrow(
      /tetrahedralizeCuboidCells/
    );
  });

  it('rejects an update transform outside R4 before remarching', () => {
    const sliced = new SlicedComplex3D(
      makeTesseract(),
      HyperplaneSlice4.axisAligned(3, 0.25)
    );
    const before = Array.from(
      sliced.geometry.getAttribute('position').array
    );
    const beforeDrawCount = sliced.geometry.drawRange.count;

    expect(() => sliced.update(new TransformN(3))).toThrow(
      'SlicedComplex3D.update: transform is R3, source complex is in R4'
    );
    expect(Array.from(sliced.geometry.getAttribute('position').array)).toEqual(
      before
    );
    expect(sliced.geometry.drawRange.count).toBe(beforeDrawCount);
    sliced.dispose();
  });
});

describe('SlicedComplex3D with projection (section-in-projection overlay)', () => {
  it('projected section scales by V/(V−w) relative to the slice frame', async () => {
    const { PerspectiveProjection } = await import('@holotope/core');
    const viewDistance = 4;
    for (const offset of [0, 0.5, -0.75]) {
      const slice = HyperplaneSlice4.axisAligned(3, offset);
      const inFrame = new SlicedComplex3D(makeTesseract(), slice);
      const projected = new SlicedComplex3D(makeTesseract(), slice, {
        projection: new PerspectiveProjection({ fromDim: 4, viewDistance })
      });
      const expectedScale = viewDistance / (viewDistance - offset);
      const a = inFrame.geometry.getAttribute('position');
      const b = projected.geometry.getAttribute('position');
      const count = inFrame.geometry.drawRange.count;
      expect(projected.geometry.drawRange.count).toBe(count);
      expect(count).toBeGreaterThan(0);
      for (let v = 0; v < count; v++) {
        expect(b.getX(v)).toBeCloseTo(a.getX(v) * expectedScale, 4);
        expect(b.getY(v)).toBeCloseTo(a.getY(v) * expectedScale, 4);
        expect(b.getZ(v)).toBeCloseTo(a.getZ(v) * expectedScale, 4);
      }
      inFrame.dispose();
      projected.dispose();
    }
  });

  it('rejects projections with the wrong dimension', async () => {
    const { PerspectiveProjection } = await import('@holotope/core');
    expect(
      () =>
        new SlicedComplex3D(makeTesseract(), HyperplaneSlice4.axisAligned(), {
          projection: new PerspectiveProjection({ fromDim: 5 })
        })
    ).toThrow(/fromDim/);
  });
});

describe('SlicedComplex3D picking provenance', () => {
  it('reconstructs every rendered corner from its retained source-edge crossing', () => {
    const complex = makeTesseract();
    const slice = new HyperplaneSlice4({ normal: [1, -2, 0.5, 3], offset: 0.2 });
    const sliced = new SlicedComplex3D(complex, slice);
    const positions = sliced.geometry.getAttribute('position');
    for (let face = 0; face < sliced.triangleCount; face++) {
      for (let corner = 0; corner < 3; corner++) {
        const crossing = sliced.sourceCrossingOfFaceVertex(face, corner);
        const [from, to] = crossing.edgeVertices;
        const ambient = new Float64Array(4);
        for (let coordinate = 0; coordinate < 4; coordinate++) {
          ambient[coordinate] = complex.positions[from * 4 + coordinate]! +
            crossing.parameter * (
              complex.positions[to * 4 + coordinate]! -
              complex.positions[from * 4 + coordinate]!
            );
        }
        const vertex = face * 3 + corner;
        for (let axis = 0; axis < 3; axis++) {
          let expected = 0;
          for (let coordinate = 0; coordinate < 4; coordinate++) {
            expected += slice.basis[axis]![coordinate]! * ambient[coordinate]!;
          }
          expect(positions.array[vertex * 3 + axis]!).toBeCloseTo(expected, 5);
        }
      }
    }
    expect(() => sliced.sourceCrossingOfFaceVertex(0, 3)).toThrow(/corner/);
    sliced.dispose();
  });

  it('maps every rendered face to a straddling source tet', () => {
    const complex = makeTesseract();
    const slice = HyperplaneSlice4.axisAligned(3, 0.2);
    const sliced = new SlicedComplex3D(complex, slice);
    const faces = sliced.triangleCount;
    expect(faces).toBeGreaterThan(0);
    for (let f = 0; f < faces; f++) {
      const tet = sliced.sourceTetOfFace(f);
      const verts = sliced.sourceTetVertices(tet);
      let hasNeg = false;
      let hasNonneg = false;
      for (const v of verts) {
        const d = slice.signedDistance(
          complex.positions[v * 4]!,
          complex.positions[v * 4 + 1]!,
          complex.positions[v * 4 + 2]!,
          complex.positions[v * 4 + 3]!
        );
        if (d < -1e-9) hasNeg = true;
        else hasNonneg = true;
      }
      expect(hasNeg && hasNonneg).toBe(true);
    }
    sliced.dispose();
  });

  it('tesseract faces map to the 6 lateral cubes (6 Kuhn tets each)', () => {
    const sliced = new SlicedComplex3D(makeTesseract(), HyperplaneSlice4.axisAligned(3, 0));
    const cubes = new Set<number>();
    for (let f = 0; f < sliced.triangleCount; f++) {
      cubes.add(Math.floor(sliced.sourceTetOfFace(f) / 6));
    }
    expect(cubes.size).toBe(6);
    sliced.dispose();
  });

  it('provenance stays valid after update with a transform', async () => {
    const { MatN: M, TransformN: T } = await import('@holotope/core');
    const sliced = new SlicedComplex3D(makeTesseract(), HyperplaneSlice4.axisAligned(3, 0.3));
    sliced.update(new T(4, M.rotationInPlane(4, 0, 3, 0.6)));
    const tetCount = 48;
    for (let f = 0; f < sliced.triangleCount; f++) {
      expect(sliced.sourceTetOfFace(f)).toBeLessThan(tetCount);
    }
    expect(() => sliced.sourceTetOfFace(sliced.triangleCount)).toThrow(/out of range/);
    sliced.dispose();
  });

  it('inverts one source tet to its currently rendered faces', () => {
    const slice = HyperplaneSlice4.axisAligned(3, 0.3);
    const sliced = new SlicedComplex3D(makeTesseract(), slice);
    const tetCount = 48;
    for (let tet = 0; tet < tetCount; tet++) {
      const expected: number[] = [];
      for (let face = 0; face < sliced.triangleCount; face++) {
        if (sliced.sourceTetOfFace(face) === tet) expected.push(face);
      }
      expect(sliced.facesOfSourceTet(tet)).toEqual(expected);
    }
    expect(() => sliced.facesOfSourceTet(tetCount)).toThrow(/tetIndex/);

    slice.offset = 1.5;
    sliced.update();
    expect(sliced.facesOfSourceTet(0)).toEqual([]);
    sliced.dispose();
  });

  it('lets a renderer chart carry Float32-appropriate resolver defaults', () => {
    const sliced = new SlicedComplex3D(
      makeTesseract(),
      new HyperplaneSlice4({ normal: [0.2, -0.3, 0.4, 1], offset: 0.137 })
    );
    const chart = sliced.sourceCellChart();
    expect(chart.defaultTolerances).toEqual({ chart: 1e-6, source: 1e-6 });
    const positions = sliced.geometry.getAttribute('position');
    const point = [
      (positions.getX(0) + positions.getX(1) + positions.getX(2)) / 3,
      (positions.getY(0) + positions.getY(1) + positions.getY(2)) / 3,
      (positions.getZ(0) + positions.getZ(1) + positions.getZ(2)) / 3
    ];
    const resolved = resolveRepresentationChartPointToSourceCellN(
      chart,
      point,
      { triangleIndex: 0 }
    );
    expect(resolved.kind).toBe('resolved');
    sliced.dispose();
  });

  it('colorForTet paints every triangle with its source cell color', () => {
    // Color by cube: 6 Kuhn tets per cube share a color.
    const palette = [0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0xff00ff, 0x00ffff, 0xffffff, 0x808080];
    const sliced = new SlicedComplex3D(makeTesseract(), HyperplaneSlice4.axisAligned(3, 0.3), {
      colorForTet: (tet) => palette[Math.floor(tet / 6)]!
    });
    const colors = sliced.geometry.getAttribute('color');
    expect(colors).toBeDefined();
    for (let f = 0; f < sliced.triangleCount; f++) {
      const hex = palette[Math.floor(sliced.sourceTetOfFace(f) / 6)]!;
      const expected = [((hex >> 16) & 0xff) / 255, ((hex >> 8) & 0xff) / 255, (hex & 0xff) / 255];
      for (let v = 0; v < 3; v++) {
        for (let c = 0; c < 3; c++) {
          expect(colors.array[(f * 3 + v) * 3 + c]).toBeCloseTo(expected[c]!, 6);
        }
      }
    }
    sliced.dispose();
  });

  it('caches construction colors and recolors explicitly without remarching', () => {
    let calls = 0;
    const sliced = new SlicedComplex3D(makeTesseract(), HyperplaneSlice4.axisAligned(3, 0.3), {
      colorForTet: () => {
        calls++;
        return 0x112233;
      }
    });
    expect(calls).toBe(48);
    const positionsBefore = Array.from(
      sliced.geometry.getAttribute('position').array as Float32Array
    );

    sliced.update();
    expect(calls).toBe(48);

    sliced.recolorBySourceTet(() => {
      calls++;
      return 0xa0b0c0;
    });
    expect(calls).toBe(96);
    expect(Array.from(
      sliced.geometry.getAttribute('position').array as Float32Array
    )).toEqual(positionsBefore);
    const colors = sliced.geometry.getAttribute('color');
    expect(colors.getX(0)).toBeCloseTo(0xa0 / 0xff, 6);
    expect(colors.getY(0)).toBeCloseTo(0xb0 / 0xff, 6);
    expect(colors.getZ(0)).toBeCloseTo(0xc0 / 0xff, 6);

    expect(() => sliced.recolorBySourceTet(() => Number.NaN)).toThrow(/must return an integer/);
    // Invalid replacement is transactional: the existing palette remains.
    expect(colors.getX(0)).toBeCloseTo(0xa0 / 0xff, 6);
    sliced.dispose();
  });

  it('refuses recoloring when no vertex-color buffer was authored', () => {
    const sliced = new SlicedComplex3D(makeTesseract(), HyperplaneSlice4.axisAligned());
    expect(() => sliced.recolorBySourceTet(() => 0xffffff)).toThrow(/construct with colorForTet/);
    sliced.dispose();
  });
});
