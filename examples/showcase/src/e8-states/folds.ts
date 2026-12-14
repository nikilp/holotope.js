import { PerspectiveProjection, Rotor4, TransformN, type IcosianE8Data } from '@holotope/core';
import { size } from './model.js';

// Each outer shell is scaled to the same radius on screen. Colour and
// picking use the source index even as the two pictures change.
export function folds(data: IcosianE8Data, pin: (index: number) => void, colours: readonly string[]) {
  const projection = new PerspectiveProjection({ fromDim: 4, viewDistance: 4.5 });
  const world = new Float64Array(size * 4);
  let yaw = 0.43,
    pitch = -0.36;
  let row = 0,
    column = 0,
    values = new Int8Array(size);
  const views = (['parallel', 'perpendicular'] as const).map((name) => {
    const canvas = document.getElementById(name) as HTMLCanvasElement;
    const source = data[`${name}Positions`];
    const edges = data[`${name}MetricSkeletonEdges`];
    const radius = name === 'parallel' ? 1 : (1 + Math.sqrt(5)) / 2;
    const points = new Float32Array(3 * size);
    const ctx = canvas.getContext('2d')!;
    function draw(transform: TransformN) {
      const side = canvas.clientWidth;
      if (!side) return;
      const resolution = Math.round(side * Math.min(devicePixelRatio, 2));
      if (canvas.width !== resolution) canvas.width = canvas.height = resolution;
      ctx.setTransform(resolution / side, 0, 0, resolution / side, 0, 0);
      ctx.clearRect(0, 0, side, side);
      transform.applyToPositions(source, world, size);
      projection.projectPositions(world, size, points);
      const scale = (side * 0.43) / radius;
      for (let i = 0; i < size; i++) {
        points[3 * i] = side / 2 + scale * points[3 * i]!;
        points[3 * i + 1] = side / 2 - scale * points[3 * i + 1]!;
      }
      const line = (i: number, j: number) => {
        ctx.moveTo(points[3 * i]!, points[3 * i + 1]!);
        ctx.lineTo(points[3 * j]!, points[3 * j + 1]!);
      };
      ctx.beginPath();
      for (let k = 0; k < edges.length; k += 2) line(edges[k]!, edges[k + 1]!);
      ctx.lineWidth = 0.65;
      ctx.strokeStyle = '#829eca42';
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < size; i++) if (values[i] === 1) line(row, i);
      ctx.strokeStyle = '#55ddcf75';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.beginPath();
      line(row, column);
      ctx.strokeStyle = '#ffffffce';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);
      const dot = (i: number, ring: boolean) => {
        const v = values[i]!;
        const x = points[3 * i]!,
          y = points[3 * i + 1]!;
        const r = Math.min(1, side / 380) * (Math.abs(v) === 2 ? 6 : 3.3 + points[3 * i + 2]! / radius);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 2 * Math.PI);
        ctx.fillStyle = colours[v + 2]!;
        ctx.fill();
        ctx.strokeStyle = '#070d17';
        ctx.lineWidth = 0.85;
        ctx.stroke();
        if (ring) {
          ctx.beginPath();
          ctx.arc(x, y, r + 4, 0, 2 * Math.PI);
          ctx.strokeStyle = i === row ? colours[4]! : '#fff';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      };
      for (let i = 0; i < size; i++) if (i !== row && i !== column) dot(i, false);
      dot(column, true);
      if (row !== column) dot(row, true);
    }

    let drag: { id: number; x: number; y: number; yaw: number; pitch: number; moved: boolean } | null =
      null;
    canvas.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch, moved: false };
    };
    canvas.onpointermove = (e) => {
      if (drag?.id !== e.pointerId) return;
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      drag.moved = true;
      yaw = drag.yaw + dx * 0.009;
      pitch = drag.pitch + dy * 0.009;
      redraw();
    };
    canvas.onpointerup = (e) => {
      if (drag?.id !== e.pointerId || drag.moved) return;
      const box = canvas.getBoundingClientRect();
      const x = e.clientX - box.left,
        y = e.clientY - box.top;
      let hit = -1,
        best = e.pointerType === 'touch' ? 16 : 9;
      for (let i = 0; i < size; i++) {
        const distance = Math.hypot(points[3 * i]! - x, points[3 * i + 1]! - y);
        if (distance < best) {
          best = distance;
          hit = i;
        }
      }
      if (hit !== -1) pin(hit);
    };
    canvas.onlostpointercapture = () => {
      drag = null;
    };
    return draw;
  });

  function redraw() {
    const transform = new TransformN(
      4,
      Rotor4.fromPlanes([
        { i: 0, j: 3, angle: yaw },
        { i: 1, j: 3, angle: pitch },
        { i: 1, j: 2, angle: 0.47 },
        { i: 0, j: 2, angle: -0.29 }
      ])
    );
    for (const draw of views) draw(transform);
  }
  document.getElementById('reset')!.onclick = () => {
    yaw = 0.43;
    pitch = -0.36;
    redraw();
  };
  new ResizeObserver(redraw).observe(document.querySelector('.folds')!);
  return (i: number, j: number, products: Int8Array) => {
    row = i;
    column = j;
    values.set(products);
    redraw();
  };
}
