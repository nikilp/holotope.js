import { MatN } from '@holotope/core';
const plane = (i, j, t) => MatN.rotationInPlane(4, i, j, t);

// The XY map is seen head-on while editing. Tilt its 3D projection in
// Inspect, revealing either Z or W as the third displayed coordinate.
export function lens(yaw, pitch, tilt) {
  const mat = plane(1, 2, pitch)
    .multiply(plane(0, 2, yaw))
    .multiply(plane(2, 3, -tilt));
  return mat.data;
}
export function project(m, [x, y, z, w]) {
  return [0, 4, 8].map((i) => m[i] * x + m[i + 1] * y + m[i + 2] * z + m[i + 3] * w);
}

export const tideView = new Float64Array([0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0]);

// Householder reflection maps the last basis vector to ±the normal.
// Its other three columns form a frame of the bell's ambient 3-flat.
export function shellFrame(bell, view) {
  const n = bell.normal.map((x) => x / Math.hypot(...bell.normal));
  const q = n.slice();
  q[3] += n[3] < 0 ? -1 : 1;
  const d = q.reduce((s, x) => s + x * x, 0);
  const columns = [0, 1, 2].map((i) =>
    project(
      view,
      q.map((v, j) => (i === j ? 1 : 0) - (2 * v * q[i]) / d),
    ),
  );
  const normal = project(view, n);
  return {
    columns,
    ratio: Math.sqrt(Math.max(0, 1 - normal[0] ** 2 - normal[1] ** 2)),
    angle: Math.atan2(-normal[1], normal[0]) + Math.PI / 2,
  };
}
