import { hopfBasePoint } from '@holotope/core';
import { describeComplex, describeReciprocal, linkForReciprocal, moveSphereMarker, readReciprocalLink } from '../complex-hopf-link.js';
import { createGraph } from './graph.js';
import { evaluateMap, maps, measureLoop, pointOnLoop, reciprocalProjective, type Complex, type MapId } from './model.js';
import { phaseRgb } from './palette.js';

function element<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

const phase = element<HTMLCanvasElement>('phase');
const ctx = phase.getContext('2d')!;
const field = document.createElement('canvas');
field.width = field.height = 240;
const pixels = field.getContext('2d')!;
const rotation = element<HTMLInputElement>('rotation');
const result = element('loop-result');
const trace = element<HTMLButtonElement>('trace');
const graphHost = element('graph');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const prompt = result.textContent!;
const realSource = element<HTMLInputElement>('real-source');
const follow = element<HTMLAnchorElement>('follow-output');
const sphereMarker = document.getElementById('sphere-marker')!;
let mapId: MapId = 'square';
let probe: Complex = maps[mapId].initialProbe;
let loop: Complex = maps[mapId].center;
let frame = 0;
let progress = 0;

function sourceToPixel([x, y]: Complex): [number, number] {
  const { center, halfWidth } = maps[mapId];
  return [
    phase.width * (0.5 + (x - center[0]) / (2 * halfWidth)),
    phase.height * (0.5 - (y - center[1]) / (2 * halfWidth))
  ];
}

function fractionsToSource(x: number, y: number): Complex {
  const { center, halfWidth } = maps[mapId];
  return [center[0] + (2 * x - 1) * halfWidth, center[1] + (1 - 2 * y) * halfWidth];
}

function drawField() {
  const image = pixels.createImageData(field.width, field.height);
  for (let row = 0; row < field.height; row++) {
    for (let col = 0; col < field.width; col++) {
      const point = fractionsToSource((col + 0.5) / field.width, (row + 0.5) / field.height);
      const value = evaluateMap(mapId, point);
      const rgb = value ? phaseRgb(value) : (row + col) % 12 < 3 ? [61, 77, 83] : [15, 24, 30];
      const i = (col + row * field.width) * 4;
      image.data[i] = rgb[0]!;
      image.data[i + 1] = rgb[1]!;
      image.data[i + 2] = rgb[2]!;
      image.data[i + 3] = 255;
    }
  }
  pixels.putImageData(image, 0, 0);
}

function drawPhase() {
  ctx.drawImage(field, 0, 0, phase.width, phase.height);
  const { center, loopRadius, halfWidth } = maps[mapId];
  const [cx, cy] = sourceToPixel(center);
  ctx.beginPath();
  ctx.moveTo(cx, 0);
  ctx.lineTo(cx, phase.height);
  ctx.moveTo(0, cy);
  ctx.lineTo(phase.width, cy);
  ctx.strokeStyle = '#10212490';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const [lx, ly] = sourceToPixel(loop);
  const r = phase.width * loopRadius / (2 * halfWidth);
  ctx.beginPath();
  ctx.arc(lx, ly, r, 0, 2 * Math.PI);
  ctx.strokeStyle = '#102124';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.setLineDash([6, 6]);
  ctx.strokeStyle = '#f8f0d9';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.setLineDash([]);
  if (progress > 0) {
    ctx.beginPath();
    ctx.arc(lx, ly, r, 0, -progress * 2 * Math.PI, true);
    ctx.strokeStyle = '#fdffed';
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  const [px, py] = sourceToPixel(probe);
  ctx.beginPath();
  ctx.arc(px, py, 7, 0, 2 * Math.PI);
  ctx.fillStyle = '#fff1cc';
  ctx.fill();
  ctx.strokeStyle = '#14272a';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function stopTrace() {
  if (frame) {
    cancelAnimationFrame(frame);
    frame = 0;
    result.textContent = prompt;
  }
  progress = 0;
}

function choose(point: Complex) {
  stopTrace();
  updateProbe(point);
}

let graph: ReturnType<typeof createGraph> | undefined;
try {
  graph = createGraph(graphHost, choose, delta => {
    const degrees = Math.max(-180, Math.min(180, Math.round(Number(rotation.value) + delta)));
    rotation.value = String(degrees);
    turnOutput();
  });
} catch (error) {
  console.warn('Complex Maps could not initialize WebGL', error);
  element('graph-error').hidden = false;
  rotation.disabled = true;
}

const format = ([re, im]: Complex) => {
  const fmt = (n: number) => Math.abs(n) < 0.0000005 ? '0.000000' : n.toFixed(6);
  return `${fmt(re)} ${im < -0.0000005 ? '−' : '+'} ${fmt(Math.abs(im))}i`;
};

function updateProbe(point: Complex) {
  probe = point;
  element('input-value').textContent = format(probe);
  const value = evaluateMap(mapId, probe);
  const atPole = mapId === 'reciprocal' && point[0] === 0 && point[1] === 0;
  element('output-value').textContent = value ? format(value) : atPole
    ? 'Undefined at s = 0 (omitted from the finite graph)' : 'Inside omitted pole region';
  drawPhase();
  const markerVisible = graph?.setProbe(probe);
  element('probe-rim').hidden = !value || markerVisible !== false;
  if (mapId === 'reciprocal') {
    const [x, y] = point;
    realSource.value = String(x);
    element('sphere-input').textContent = describeComplex(point);
    element('sphere-output').textContent = describeReciprocal(point);
    element('sphere-phase').textContent = x === 0 && y === 0 ? 'Undefined at the pole' : `${Math.atan2(-y, x).toFixed(4)} rad`;
    follow.href = linkForReciprocal('hopf', point);
    moveSphereMarker(sphereMarker, hopfBasePoint(reciprocalProjective([x, y, 1, 0])));
  }
}

function turnOutput() {
  const degrees = Number(rotation.value);
  const label = degrees === 0 ? 'Re f(s)' : degrees === 90 ? 'Im f(s)' : degrees === -90
    ? '−Im f(s)' : Math.abs(degrees) === 180 ? '−Re f(s)' : 'rotated output';
  element('degrees').textContent = `${degrees}°`;
  element('height-component').textContent = label;
  graph?.turn(degrees * Math.PI / 180);
  const markerVisible = graph?.setProbe(probe);
  element('probe-rim').hidden = !evaluateMap(mapId, probe) || markerVisible !== false;
}

function resetMap(initial?: Complex) {
  stopTrace();
  const map = maps[mapId];
  loop = map.center;
  probe = initial ?? map.initialProbe;
  rotation.value = '0';
  result.textContent = prompt;
  element('map-note').textContent = map.note;
  element('reciprocal-sphere').hidden = mapId !== 'reciprocal';
  drawField();
  graph?.setMap(mapId);
  turnOutput();
  updateProbe(probe);
}

phase.addEventListener('click', event => {
  const rect = phase.getBoundingClientRect();
  choose(fractionsToSource((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height));
});
const arrow: Record<string, Complex> = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1]
};
phase.addEventListener('keydown', event => {
  const direction = arrow[event.key];
  if (!direction) return;
  event.preventDefault();
  const { center, halfWidth } = maps[mapId];
  const step = halfWidth * (event.shiftKey ? 0.2 : 0.025);
  const clamp = (i: 0 | 1) => Math.max(center[i] - halfWidth,
    Math.min(center[i] + halfWidth, probe[i] + direction[i] * step));
  choose([clamp(0), clamp(1)]);
});
rotation.addEventListener('input', turnOutput);
element('reset').addEventListener('click', () => resetMap());
realSource.addEventListener('input', () => choose([Number(realSource.value), 0]));
element('source-zero').addEventListener('click', () => choose([0, 0]));
document.querySelectorAll<HTMLInputElement>('input[name="map"]').forEach(input => {
  input.addEventListener('change', () => {
    mapId = input.value as MapId;
    resetMap();
  });
});

element('move-loop').addEventListener('click', () => {
  stopTrace();
  const { center, halfWidth, loopRadius } = maps[mapId];
  const edgeDistance = halfWidth - Math.max(Math.abs(probe[0] - center[0]), Math.abs(probe[1] - center[1]));
  if (edgeDistance < loopRadius) {
    result.textContent = 'Choose a probe farther from the edge so the whole loop fits in the window.';
  } else {
    loop = probe;
    result.textContent = 'Loop moved. Trace again to measure its winding.';
  }
  drawPhase();
});

trace.addEventListener('click', () => {
  stopTrace();
  const winding = measureLoop(mapId, loop);
  const { loopRadius } = maps[mapId];
  const completed = winding === undefined
    ? 'Winding unresolved. The loop passes too close to a zero, the omitted pole region, or a rapid phase change.'
    : winding === 0 ? 'Winding 0. The output makes zero net turns.'
      : `Winding ${winding > 0 ? '+' : '−'}${Math.abs(winding)}. The output turns ${winding > 0 ? 'counterclockwise' : 'clockwise'}.`;
  const start = performance.now();
  function advance(time: number) {
    progress = reduceMotion.matches ? 1 : Math.min(1, (time - start) / 1450);
    updateProbe(pointOnLoop(loop, loopRadius, progress));
    if (progress < 1) {
      frame = requestAnimationFrame(advance);
    } else {
      frame = 0;
      result.textContent = completed;
    }
  }
  result.textContent = 'Following the loop counterclockwise…';
  if (reduceMotion.matches) advance(start);
  else frame = requestAnimationFrame(advance);
});

const restored = readReciprocalLink(location.search);
if (restored) {
  mapId = 'reciprocal';
  document.querySelector<HTMLInputElement>('input[value="reciprocal"]')!.checked = true;
}
element('bad-link').hidden = restored !== null;
resetMap(restored?.source);
