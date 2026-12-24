import { blockPair, charts, linkedSections, type Pair, type Charts } from './linked.js';
import { drawLinked, type Layers } from './linked-view.js';
import type { Study } from './model.js';

const el = (id: string) => document.getElementById(id)!;
const field = (id: string) => el(id) as HTMLInputElement;
const text = (id: string, x: string) => (el(id).textContent = x);
const group = (id: string) => Array.from(el(id).querySelectorAll('button'));
const select = (id: string, v: string) =>
  group(id).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
const sides = [0, 1] as const;
const triple = [0, 1, 2];
const places = (x: number) => (Math.abs(x) < 0.0005 ? '0.000' : x.toFixed(3));
const views = ['point', 'line', 'flat', 'solid'];
const initial = () => new Float64Array([0.38, -0.14, 0.22, 0.57, 0.23, -0.19]);
const cameras = () => [
  { yaw: -0.61, pitch: 0.39 },
  { yaw: 0.62, pitch: 0.42 }
];
const presets = [
  [0, 0, 0],
  [32, -41, 23],
  [90, 90, 90]
];

export function explorer(
  change: (family: 'regular' | 'weighted', t: number, i: number) => void,
  trace: (polar: boolean, radius: number) => void
) {
  let sample: Study,
    axis: number,
    pair: Pair,
    chart: Charts,
    observation: ReturnType<typeof linkedSections>;
  let polar = false,
    angles = [0, 0, 0],
    point: Float64Array = initial(),
    eye = cameras(),
    mode: Layers = 'both';
  let request = 0,
    labels: string[] = [];
  const canvases = sides.map((i) => el('link' + i) as HTMLCanvasElement);
  const hit: ReturnType<typeof drawLinked>[] = [];
  function paint() {
    if (el('space').hidden || !observation) return;
    const { a, b, left, right, gauge } = observation;
    const scale = Math.max(chart.radius, Math.hypot(...a), Math.hypot(...b));
    for (const i of sides) {
      const view = i ? chart.right : chart.left;
      hit[i] = drawLinked(
        canvases[i]!,
        eye[i]!,
        view.shadow,
        i ? right : left,
        i ? b : a,
        scale,
        labels.slice(i * 3, i * 3 + 3),
        i,
        mode,
        gauge <= 1 + 1e-8
      );
    }
  }
  function blockRadius() {
    const values = point.slice(3).map(Math.abs);
    return polar ? values.reduce((s, x) => s + x, 0) : Math.max(...values);
  }
  function update() {
    observation = linkedSections(chart, point);
    const { a, b, left, right, gauge } = observation;
    for (const i of sides) {
      const region = i ? right : left,
        view = i ? chart.right : chart.left;
      text('volume' + i, region.volume.toFixed(4));
      text('total' + i, view.shadow.volume.toFixed(4));
      text(
        'rank' + i,
        region.rank < 0 ? 'Empty slice' : views[region.rank]! + ' · ' + region.faces.length + ' faces'
      );
      for (const j of triple) {
        const k = i * 3 + j,
          x = (i ? b : a)[j]!;
        const range = field('pt' + k);
        const limit = Math.max(2.5, Math.ceil(Math.abs(x) * 2) / 2);
        range.min = String(-limit);
        range.max = String(limit);
        range.value = String(x);
        text('value' + k, places(x));
      }
    }
    const outside = gauge > 1 + 1e-8;
    text(
      'membership',
      outside ? 'Outside the 6D body' : gauge >= 1 - 1e-8 ? 'On the 6D boundary' : 'Inside the 6D body'
    );
    el('membership').classList.toggle('out', outside);
    text('gauge', 'Gauge ' + gauge.toFixed(4) + ' · boundary 1');
    const side = polar ? 'Body' : 'Polar';
    const relation = outside ? ' > ' : gauge >= 1 - 1e-8 ? ' ≈ ' : ' < ';
    text(
      'witness6',
      side +
        ' generator ' +
        (observation.polarIndex + 1) +
        ' · dot product ' +
        gauge.toFixed(8) +
        relation +
        '1'
    );
    text(
      'feedback',
      left.rank < 0 || right.rank < 0
        ? left.rank < 0 && right.rank < 0
          ? 'Both dots miss their shadows. Center the point to recover both slices.'
          : left.rank < 0
            ? 'The right dot misses its shadow. No left triple can complete this point.'
            : 'The left dot misses its shadow. No right triple can complete this point.'
        : outside
          ? 'Both dots fit their shadows, but their six coordinates cannot coexist in this body. Move a dot onto its solid slice.'
          : gauge >= 1 - 1e-8
            ? 'Both dots mark the same boundary point in 6D. Mix the axes to see how its two views change.'
            : 'Each dot fixes three coordinates of the opposite slice. The two dots together are one point in 6D.'
    );
    const source = Array.from(point.slice(0, 3));
    source.splice(axis, 0, blockRadius());
    text(
      'source6',
      '6D · ' +
        [...('XYZW'.replace('XYZW'[axis]!, '') + 'UVT')]
          .map((x, i) => x + ' ' + places(point[i]!))
          .join('  ')
    );
    text(
      'collapsed',
      (polar ? 'Sum' : 'Max') +
        ' |U,V,T| → ' +
        'XYZW'[axis] +
        ' · ' +
        (polar ? 'K°' : 'K') +
        ' (' +
        source.map(places).join(', ') +
        ')'
    );
    paint();
  }

  function orient() {
    chart = charts(pair, polar, angles);
    const names = [...('XYZW'.replace('XYZW'[axis]!, '') + 'UVT')];
    labels = names.slice();
    for (const j of triple) {
      const angle = angles[j]!;
      field('mix' + j).value = String(angle);
      text('angle' + j, angle + '°');
      text('pair' + j, names[j] + ' ↔ ' + names[j + 3]);
      if (angle) {
        labels[j] = Math.abs(angle) === 90 ? (angle < 0 ? '−' : '') + names[j + 3] : names[j] + '′';
        labels[j + 3] = Math.abs(angle) === 90 ? (angle > 0 ? '−' : '') + names[j] : names[j + 3] + '′';
      }
    }
    labels.forEach((x, j) => text('label' + j, x));
    for (const i of sides)
      text(
        'plane' + i,
        labels.slice(3 * i, 3 * i + 3).join(' · ') +
          (angles.some(Boolean) ? '  /  rotated' : i ? '  /  added' : '  /  retained')
      );
    select('pose', String(presets.findIndex((arr) => arr.every((x, i) => x === angles[i]))));
    select('solid', polar ? 'polar' : 'body');
    select('layers', mode);
    update();
  }
  function setup(next: Study, i: number) {
    stop();
    if (sample && axis !== i) point = initial();
    axis = i;
    sample = next;
    pair = blockPair(sample, i);
    field('size6').value = String(sample.t);
    text('sizeO', (sample.t / 100).toFixed(2));
    field('kind').value = sample.family;
    field('drop').value = String(i);
    orient();
  }
  function move(i: number, values: number[]) {
    const pos = chart.left.coordinates(point);
    pos.set(values, i * 3);
    point = chart.left.source(pos);
    update();
  }
  function stop() {
    cancelAnimationFrame(request);
    request = 0;
    text('sweep', '▶ Sweep');
  }
  el('sweep').onclick = () => {
    if (request) {
      stop();
      return;
    }
    const start = performance.now(),
      amplitude = chart.radius * 1.06;
    const phase = Math.asin(Math.max(-1, Math.min(1, observation.b[0]! / amplitude)));
    const step = (time: number) => {
      move(1, [
        amplitude * Math.sin(phase + (time - start) * 0.00085),
        observation.b[1]!,
        observation.b[2]!
      ]);
      request = requestAnimationFrame(step);
    };
    text('sweep', 'Ⅱ Pause');
    request = requestAnimationFrame(step);
  };
  const edits = () =>
    change(
      field('kind').value as 'regular' | 'weighted',
      field('size6').valueAsNumber,
      Number(field('drop').value)
    );
  field('size6').oninput = edits;
  field('kind').onchange = field('drop').onchange = edits;
  el('origin').onclick = () => {
    stop();
    point.fill(0);
    update();
  };
  el('miss').onclick = () => {
    stop();
    polar = false;
    mode = 'both';
    angles = [0, 0, 0];
    eye = cameras();
    change('weighted', 235, 3);
    point = Float64Array.of(0.65, 0.55, 0.1, 0.72, 0.22, -0.14);
    update();
  };

  for (const b of group('solid'))
    b.onclick = () => {
      stop();
      polar = b.dataset.v === 'polar';
      orient();
    };
  for (const b of group('layers'))
    b.onclick = () => {
      mode = b.dataset.v as Layers;
      select('layers', mode);
      paint();
    };
  for (const b of group('pose'))
    b.onclick = () => {
      stop();
      angles = presets[Number(b.dataset.v)]!.slice();
      orient();
    };
  for (const j of triple)
    field('mix' + j).oninput = () => {
      stop();
      angles[j] = field('mix' + j).valueAsNumber;
      orient();
    };
  for (let j = 0; j < 6; j++)
    field('pt' + j).oninput = () => {
      stop();
      const pos = chart.left.coordinates(point);
      pos[j] = field('pt' + j).valueAsNumber;
      point = chart.left.source(pos);
      update();
    };

  for (const i of sides) {
    const c = canvases[i]!;
    let active: number | undefined,
      x = 0,
      y = 0,
      yaw = 0,
      pitch = 0,
      drag = false,
      dx = 0,
      dy = 0;
    let start: ReturnType<typeof drawLinked>;
    function local(e: PointerEvent) {
      const rect = c.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }
    c.onpointerdown = (e) => {
      if (active !== undefined) return;
      stop();
      start = hit[i]!;
      active = e.pointerId;
      c.setPointerCapture(active);
      const p = local(e);
      x = p.x;
      y = p.y;
      yaw = eye[i]!.yaw;
      pitch = eye[i]!.pitch;
      dx = start.mark.x - x;
      dy = start.mark.y - y;
      drag = Math.hypot(dx, dy) < 20;
    };
    c.onpointermove = (e) => {
      if (active !== e.pointerId) return;
      const p = local(e);
      if (drag) {
        const values = start.move(p.x + dx, p.y + dy);
        const k = Math.max(1, Math.hypot(...values) / (chart.radius * 1.22));
        move(
          i,
          values.map((t) => t / k)
        );
      } else {
        eye[i] = { yaw: yaw + (p.x - x) * 0.011, pitch: pitch + (p.y - y) * 0.011 };
        paint();
      }
    };
    c.onpointerup = (e) => {
      if (active !== e.pointerId) return;
      const p = local(e);
      active = undefined;
      if (!drag && Math.hypot(x - p.x, y - p.y) < 5) {
        const q = hit[i]!.pick(p.x, p.y);
        if (q) move(i, q);
      }
    };
    c.onlostpointercapture = () => {
      active = undefined;
    };
    new ResizeObserver(paint).observe(c);
  }
  el('trace').onclick = () => trace(polar, blockRadius());
  function reset() {
    stop();
    polar = false;
    angles = [0, 0, 0];
    eye = cameras();
    mode = 'both';
    point = initial();
  }
  function enterShell(isPolar: boolean, r: number) {
    reset();
    polar = isPolar;
    point = Float64Array.of(0, 0, 0, r, 0, 0);
    orient();
  }
  function snapshot() {
    return {
      lesson: 'space',
      side: polar ? 'polar' : 'body',
      axis,
      angles,
      eye,
      mode,
      order:
        'Retained XYZW coordinates in original order, then U V T. First three frame rows map to the left view.',
      point: Array.from(point),
      frame: Array.from(chart.frame.data),
      gauge: observation.gauge,
      gaugeWitness: {
        side: polar ? 'body' : 'polar',
        index: observation.polarIndex
      },
      generators: { body: Array.from(pair.body), polar: Array.from(pair.polar) },
      left: {
        marker: Array.from(observation.a),
        shadow: chart.left.shadow,
        slice: observation.left
      },
      right: {
        marker: Array.from(observation.b),
        shadow: chart.right.shadow,
        slice: observation.right
      }
    };
  }
  return { setup, reset, stop, snapshot, enterShell };
}
