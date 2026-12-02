import { OrthographicProjection, Rotor4, TransformN, VecN } from '@holotope/core';
import { ProjectedSurface3D, representationHitFromProjectedSurface } from '@holotope/three';
import {
  AmbientLight, BufferAttribute, Color, DirectionalLight, DoubleSide, GridHelper, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Raycaster, Scene, SphereGeometry,
  SRGBColorSpace, Vector2, Vector3, WebGLRenderer
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { maps, sampleGraph, type Complex, type MapId } from './model.js';
import { phaseRgb } from './palette.js';

export function createGraph(host: HTMLElement, select: (point: Complex) => void, turnBy: (degrees: number) => void) {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  host.append(canvas);
  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.01, 200);
  camera.up.set(0, 0, 1);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  const light = new DirectionalLight(0xfff0dc, 2.2);
  light.position.set(-1.1, -2, 4);
  scene.add(new AmbientLight(0xbfd7eb, 1.65), light);
  const ray = new Raycaster();
  const down = new Vector3(0, 0, -1);
  const origin = new Vector3();
  const marker = new Mesh(new SphereGeometry(1, 20, 12), new MeshBasicMaterial({
    color: 0xfff1cc, depthTest: false
  }));
  marker.renderOrder = 1;
  marker.visible = false;
  scene.add(marker);
  let surface: ProjectedSurface3D | undefined;
  let grid: GridHelper | undefined;
  let center: Complex = [0, 0];
  let extent = 1;

  const render = () => renderer.render(scene, camera);
  const resize = () => {
    const { width, height } = host.getBoundingClientRect();
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render();
  };
  new ResizeObserver(resize).observe(host);
  controls.addEventListener('change', render);

  // A drag belongs to the orbit camera. Only an unmoved, single-pointer
  // release is allowed to select a sample.
  const pointers = new Set<number>();
  let pick: { id: number; x: number; y: number } | undefined;
  let turning: { id: number; x: number } | undefined;
  canvas.addEventListener('pointerdown', event => {
    if (turning) {
      event.stopImmediatePropagation();
      return;
    }
    if (!event.altKey || event.button !== 0 || pointers.size > 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    turning = { id: event.pointerId, x: Math.round(event.clientX) };
    canvas.setPointerCapture(event.pointerId);
  }, { capture: true });
  canvas.addEventListener('pointerdown', event => {
    pointers.add(event.pointerId);
    pick = pointers.size === 1 && event.button === 0
      ? { id: event.pointerId, x: event.clientX, y: event.clientY } : undefined;
  });
  canvas.addEventListener('pointermove', event => {
    if (turning?.id === event.pointerId) {
      const x = Math.round(event.clientX);
      if (x !== turning.x) turnBy(x - turning.x);
      turning.x = x;
      return;
    }
    if (pick?.id === event.pointerId && Math.hypot(event.clientX - pick.x, event.clientY - pick.y) > 4) {
      pick = undefined;
    }
  });
  const cancelPointer = (event: PointerEvent) => {
    if (turning?.id === event.pointerId) turning = undefined;
    pointers.delete(event.pointerId);
    if (pick?.id === event.pointerId) pick = undefined;
  };
  canvas.addEventListener('pointercancel', cancelPointer);
  canvas.addEventListener('lostpointercapture', cancelPointer);
  canvas.addEventListener('pointerup', event => {
    if (turning?.id === event.pointerId) {
      cancelPointer(event);
      return;
    }
    pointers.delete(event.pointerId);
    if (pick?.id !== event.pointerId || !surface) return;
    pick = undefined;
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(
      2 * (event.clientX - rect.left) / rect.width - 1,
      1 - 2 * (event.clientY - rect.top) / rect.height
    ), camera);
    const intersection = ray.intersectObject(surface.object)[0];
    if (!intersection) return;
    const hit = representationHitFromProjectedSurface(surface, intersection);
    if (hit.ambientPointStatus === 'exact' && hit.ambientPoint) {
      select([hit.ambientPoint.data[0]! + center[0], hit.ambientPoint.data[1]! + center[1]]);
    }
  });

  function turn(angle: number) {
    const pose = new TransformN(4, Rotor4.fromPlane(2, 3, -angle), new VecN([-center[0], -center[1], 0, 0]));
    surface?.update(pose);
  }

  return {
    setMap(id: MapId) {
      if (surface) {
        scene.remove(surface.object);
        surface.dispose();
      }
      if (grid) {
        scene.remove(grid);
        grid.dispose();
      }
      const source = sampleGraph(id);
      const { center: nextCenter, halfWidth } = maps[id];
      center = nextCenter;
      surface = new ProjectedSurface3D(source, new OrthographicProjection({ fromDim: 4 }), {
        material: new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.91 })
      });
      const sourceColors: Color[] = [];
      extent = halfWidth;
      for (let i = 0; i < source.positions.length; i += 4) {
        const re = source.positions[i + 2]!;
        const im = source.positions[i + 3]!;
        const [r, g, b] = phaseRgb([re, im]);
        sourceColors.push(new Color().setRGB(r / 255, g / 255, b / 255, SRGBColorSpace));
        extent = Math.max(extent, Math.hypot(source.positions[i]! - center[0], source.positions[i + 1]! - center[1], re, im));
      }
      const colors = new Float32Array(surface.geometry.getAttribute('position').count * 3);
      for (let face = 0; face < colors.length / 9; face++) {
        const vertices = surface.faceVertices(face);
        for (const [corner, index] of vertices.entries()) {
          sourceColors[index]!.toArray(colors, face * 9 + corner * 3);
        }
      }
      surface.geometry.setAttribute('color', new BufferAttribute(colors, 3));
      scene.add(surface.object);
      grid = new GridHelper(4 * halfWidth, 12, 0x4c7177, 0x294348);
      grid.rotation.x = Math.PI / 2;
      grid.position.z = -extent * 0.56;
      grid.material.transparent = true;
      grid.material.opacity = 0.55;
      scene.add(grid);
      marker.scale.setScalar(0.035 * extent);
      marker.visible = false;
      turn(0);
      camera.position.set(id === 'zeta' ? -2.2 : 2.2, -3, 2.5).setLength(extent * 2.8);
      controls.target.set(0, 0, 0);
      controls.minDistance = extent * 0.75;
      controls.maxDistance = extent * 7;
      controls.update();
      resize();
    },
    turn,
    setProbe(point: Complex) {
      if (!surface) return;
      // Place the marker on the rendered triangle at this (Re s, Im s).
      // This also hides it when a probe lies in the omitted pole region.
      origin.set(point[0] - center[0], point[1] - center[1], extent + 1);
      ray.set(origin, down);
      const hit = ray.intersectObject(surface.object)[0];
      marker.visible = Boolean(hit);
      if (hit) marker.position.copy(hit.point);
      render();
      return Boolean(hit);
    }
  };
}
