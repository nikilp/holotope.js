# Follow a complex output through infinity

Complex Maps draws an input in the plane, a projection of its sampled 4D
graph, and, for the reciprocal, its output on the Riemann sphere. Hopf
shows the whole circle of 4D points over one selected sphere position.

1. Open [Complex Maps](https://nikilp.github.io/holotope.js/complex-maps.html), choose `1/s`, and scrub the
   real input from −1 to +1. At zero the ordinary reciprocal and its phase
   are undefined. The extension on the sphere has the exact value infinity.
   The finite graph keeps its omitted pole region.
2. Use **Follow this output into 4D**. The Hopf page highlights the fiber
   over the selected sphere point. Move **Bead phase** to see the bead's 4D
   coordinates change while the sphere point stays fixed.
3. Use **Return to this input** to repeat the trip with a finite value near
   zero. A display coordinate can round to the pole. The link retains the
   selected input and the output's homogeneous pair, so a finite value
   keeps its own identity.

## Signs and charts

Write a projective point as `[u:v]`, with complex coordinates `u` and
`v`. A finite value is `u/v`; its reverse chart uses `v/u` when `u`
is nonzero. Zero is `[0:1]` at the north pole, and infinity is `[1:0]`
at the south pole. The value `+i` maps toward positive `y`. The reciprocal
swaps the pair and rotates the sphere by a half turn around the x-axis.

For the bead, a common unit complex factor rotates both coordinates by
the same phase. The Hopf base is invariant under that change. The interactive
3D view uses a viewpoint slightly outside the 3-sphere, a regularized
projection of the 4D fiber. The sphere and readouts still work with WebGL disabled.

```ts
import { createHopfFiber, hopfBasePoint } from '@holotope/core';

const north = hopfBasePoint([0, 0, 1, 0]); // zero
const south = hopfBasePoint([1, 0, 0, 0]); // its projective reciprocal
const fiber = createHopfFiber({ base: south, segments: 32 });
const p = fiber.positions; // four coordinates per vertex
const beadBase = hopfBasePoint([p[4]!, p[5]!, p[6]!, p[7]!]);
console.log(north, south, beadBase); // beadBase agrees with south
```
