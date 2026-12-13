import {
  AmbientLight,
  Color,
  DirectionalLight,
  PerspectiveCamera,
  Scene
} from 'three';
import { WebGPURenderer } from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  HyperplaneSlice4,
  Rotor4,
  TransformN,
  create120Cell
} from '@holotope/core';
import { DragRotation4D, SlicedComplex3D } from '@holotope/three';
import { SlicedComplexGPU } from '@holotope/three/webgpu';
import { setupShowcaseUI } from './ui';

const container = document.getElementById('app')!;

const scene = new Scene();
scene.background = new Color(0x0a0a12);

const camera = new PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0, 2.4, 7.4);

const renderer = new WebGPURenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
container.appendChild(renderer.domElement);
await renderer.init();

const isWebGPU = (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true;
document.getElementById('backend')!.textContent = isWebGPU
  ? 'WebGPU (WGSL compute)'
  : 'WebGL 2 — no compute shaders; showing the CPU path only';

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;

const drag4d = new DragRotation4D().attach(renderer.domElement);

scene.add(new AmbientLight(0xffffff, 0.45));
const sun = new DirectionalLight(0xffffff, 2.2);
sun.position.set(3, 5, 4);
scene.add(sun);

const cell120 = create120Cell({ radius: 1.5 });
const slice = HyperplaneSlice4.axisAligned(3, 0);

// GPU compute path (left): the marching-tetrahedra kernel runs on the
// GPU when the cut changes. Only uniforms cross the bus.
const gpu = isWebGPU ? new SlicedComplexGPU(cell120, slice) : null;
if (gpu) scene.add(gpu.object);

// CPU golden path (right): the Float64 reference of the exact same cut.
const cpu = new SlicedComplex3D(cell120, slice);
scene.add(cpu.object);

// Responsive layout: side by side in landscape, stacked in portrait.
let wasPortrait: boolean | null = null;
const layout = (): void => {
  const portrait = window.innerHeight > window.innerWidth;
  gpu?.object.position.set(portrait ? 0 : -2.2, portrait ? 2.0 : 0, 0);
  cpu.object.position.set(gpu ? (portrait ? 0 : 2.2) : 0, gpu && portrait ? -2.0 : 0, 0);
  if (portrait !== wasPortrait) {
    camera.position.set(0, portrait ? 1.6 : 2.4, portrait ? 10.5 : 7.4);
    wasPortrait = portrait;
  }
};
layout();

const bindRange = (id: string, onInput: (value: number) => void): void => {
  const input = document.getElementById(id) as HTMLInputElement;
  const label = document.getElementById(`${id}Value`);
  const apply = () => {
    const value = Number(input.value);
    if (label) label.textContent = value.toFixed(2);
    onInput(value);
  };
  input.addEventListener('input', apply);
  apply();
};

let xwSpeed = 0.25;
let yzSpeed = 0.15;
bindRange('sliceOffset', (v) => (slice.offset = v));
bindRange('xwSpeed', (v) => (xwSpeed = v));
bindRange('yzSpeed', (v) => (yzSpeed = v));
const cpuToggle = document.getElementById('showCpu') as HTMLInputElement;
cpuToggle.disabled = !isWebGPU;
cpuToggle.checked = true;
const paused = document.getElementById('paused') as HTMLInputElement;
let current: TransformN | undefined;
let lastDrag = drag4d.rotor;
let lastOffset = NaN;
let cpuCurrent = false;
cpuToggle.addEventListener('change', () => {
  cpu.object.visible = cpuToggle.checked;
  cpuCurrent = false;
});

// Scrubbing the normal showcase never reads a GPU buffer. Differential
// verification and timing have their own explicit entry point.
document.getElementById('stats')!.textContent = isWebGPU
  ? 'Fixed slots · live readback off'
  : 'GPU compute unavailable on this backend';

setupShowcaseUI({ drag4d });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  layout();
});

let xwAngle = 0;
let yzAngle = 0;
let lastTime = 0;

renderer.setAnimationLoop((timeMs) => {
  const dt = Math.min((timeMs - lastTime) / 1000, 0.1);
  lastTime = timeMs;
  const dx = paused.checked ? 0 : dt * xwSpeed;
  const dy = paused.checked ? 0 : dt * yzSpeed;
  xwAngle += dx;
  yzAngle += dy;

  controls.enabled = !drag4d.active && drag4d.modifier !== 'none';

  // This page owns one immutable source and a fixed normal. DragRotation4D
  // replaces its rotor on every drag or reset. Orbit only changes the camera.
  const moved = !current || dx !== 0 || dy !== 0 || lastDrag !== drag4d.rotor;
  if (moved || slice.offset !== lastOffset) {
    if (!current || moved) {
      current = new TransformN(4, drag4d.rotor.multiply(Rotor4.fromPlanes([
        { i: 0, j: 3, angle: xwAngle },
        { i: 1, j: 2, angle: yzAngle }
      ])));
      lastDrag = drag4d.rotor;
    }
    gpu?.update(current, renderer);
    lastOffset = slice.offset;
    cpuCurrent = false;
  }
  if (cpu.object.visible && !cpuCurrent) {
    cpu.update(current);
    cpuCurrent = true;
  }
  controls.update();
  renderer.render(scene, camera);
});
