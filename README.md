# Holotope.js

**4D and N-dimensional geometry, rendering, and physics for TypeScript.**

Holotope.js keeps shapes and simulation in their original dimensions. It
projects or slices them into ordinary Three.js scenes and lets you trace a
3D pick back to the source geometry. Use it to build browser visualizations,
interactive geometry tools, and experiments with higher-dimensional motion
and contact.

[Live showcase](https://nikilp.github.io/holotope.js/) ·
[Documentation and API reference](https://nikilp.github.io/holotope.js/docs/) ·
[Changelog](CHANGELOG.md)

## Try it in the browser

| Demo | What you can do |
| --- | --- |
| [The Hidden Direction](https://nikilp.github.io/holotope.js/spatial-4d-turn.html#arrival) | Turn and move a 3D slice through a 4D scene. |
| [The Hidden Latch](https://nikilp.github.io/holotope.js/moving-latch.html) | Reveal the hidden coordinate and inspect the exact first contact of two moving triangles. |
| [Complex Maps → Hopf](https://nikilp.github.io/holotope.js/complex-maps.html?sre=-1&sim=0&chart=reverse&re=-1&im=0) | Follow the reciprocal through infinity and explore the circle of 4D points over the selected sphere point. |

## Install

Use `npm install @holotope/core` for headless geometry. To render with the
Three.js revision used by the showcase:

```sh
npm install @holotope/core @holotope/three three@0.188.0
```

For strict TypeScript builds use `@types/three@0.188.0`. With TypeScript 5,
also install `@webgpu/types` and add it to `compilerOptions.types`.
TypeScript 6 and 7 include WebGPU in the DOM library, so omit the extra types.

## Quick start

Add a 4D cube to an ordinary Three.js scene and update its projection after a
rotation in the xw plane.

```ts
import { Scene } from 'three';
import {
  PerspectiveProjection, TransformN, createHypercube, rotationFromPlanes
} from '@holotope/core';
import { ProjectedEdges3D } from '@holotope/three';

const scene = new Scene();
const cube = createHypercube({ dim: 4, size: 2 });
const view = new ProjectedEdges3D(
  cube,
  new PerspectiveProjection({ fromDim: 4, viewDistance: 4 })
);
scene.add(view.object);
view.update(new TransformN(4, rotationFromPlanes(4, [
  { i: 0, j: 3, angle: Math.PI / 5 }
])));
```

For a complete scene with both a projection and a slice, see the
[rendering cookbook](https://nikilp.github.io/holotope.js/docs/learn/cookbook.html#render-one-r4-complex-as-a-projection-and-an-exact-section).
The [standalone CDN example](https://nikilp.github.io/holotope.js/cdn.html) runs
in the browser.

## Packages and guides

| Package | Use it for |
| --- | --- |
| `@holotope/core` | N-dimensional math, polytopes, cell complexes, projections, sections, and source identity |
| `@holotope/three` | Three.js render products and picking, with optional WebGPU paths |
| `@holotope/physics` | Headless 4D rigid bodies and contact, dimension-generic collision queries, and XPBD |
| `@holotope/experiment` and `@holotope/experiment-physics` | Validated experiment documents, runtime compilation, and replay |

Start with the [mental model](https://nikilp.github.io/holotope.js/docs/learn/mental-model.html),
then use the [cookbook](https://nikilp.github.io/holotope.js/docs/learn/cookbook.html)
or the [mechanics guide](https://nikilp.github.io/holotope.js/docs/learn/physics/).
See [representation provenance](https://nikilp.github.io/holotope.js/docs/learn/representation-provenance.html)
for what a 3D pick can recover. [Architecture](https://nikilp.github.io/holotope.js/docs/learn/architecture.html),
[package guides](packages), and the [API reference](https://nikilp.github.io/holotope.js/docs/api/core/)
cover capabilities and limits.

## Development

```sh
pnpm install --frozen-lockfile
pnpm verify
pnpm --filter @holotope/showcase dev
```

Open `/explore.html` on the showcase dev server for the field guide or
`/polar-lab.html` for the [Polar Lab](POLAR-LAB.md). Select **Try a hidden
miss**, then lower U to 0.500. Both views share one point. The point enters
the body even though its two projections were already inside their shadows.
For a standalone copy, run `pnpm --filter @holotope/showcase build:polar-lab`
after building the packages and open `examples/showcase/dist/polar-lab-offline.html`.

For the [4D measurement lab](examples/showcase/measure-4d.html), open
`/measure-4d.html` on the showcase dev server. For an offline copy, run
`pnpm --filter @holotope/showcase build:measure-4d` after building the packages.
Open `examples/showcase/dist/holotope-4d-lab.html` in a browser. Pick a section
triangle, trace it to a source facet and polar vertex, then sweep the cut and
compare the integrated volume with a direct measurement.

To try the [Poincaré walk](scripts/poincare/README.md) offline, run
`pnpm --filter @holotope/showcase build:section-studies` after building the
packages, then open `examples/showcase/dist-section-studies/index.html`.
Compare the two loops, inspect a source pentagon and test the exported
contraction against the 600-cell.

Holotope.js is pre-1.0 and the API is evolving. Licensed under [MIT](LICENSE).
