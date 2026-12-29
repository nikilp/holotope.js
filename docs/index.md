---
layout: home

hero:
  name: Holotope.js
  text: 4D and N-dimensional geometry for TypeScript
  tagline: Keep the state N-dimensional. Make every lower-dimensional view an explicit, traceable observation of it.
  actions:
    - theme: brand
      text: The mental model
      link: /learn/mental-model
    - theme: alt
      text: Cookbook
      link: /learn/cookbook
    - theme: alt
      text: Playground
      link: /learn/playground
    - theme: alt
      text: API reference
      link: /api/core/
    - theme: alt
      text: Live showcase
      link: https://nikilp.github.io/holotope.js/

features:
  - title: The source is never the picture
    details: Simulation and editing act on the N-dimensional source. A 3D pick carries the identity of the source geometry that produced it.
    link: /learn/representation-provenance
    linkText: Representation provenance

  - title: Projections, slices, and fields
    details: Choose which part of the geometry to show in an ordinary Three.js scene. The renderer provides wireframes, projected surfaces, cross-sections, and raymarched fields.
    link: /learn/architecture
    linkText: Architecture

  - title: Exact where it matters
    details: Coxeter groups, E8 and the icosians, and cut-and-project model sets are computed over exact rings as bigint pairs. Float64 conversion happens once, at the end, when a renderer finally needs it.
    link: /learn/theory/model-sets
    linkText: Exact constructions

  - title: Higher-dimensional mechanics
    details: Headless 4D rigid bodies, contact queries with explicit guarantees, and a dimension-generic XPBD kernel. Change the slice to inspect the dynamics from another view.
    link: /learn/physics/
    linkText: Mechanics
---

## Install

```sh
npm install @holotope/core @holotope/three three@0.188.0
```

Install `@holotope/core` alone for headless geometry. The Three.js adapter
uses `three` as a peer dependency. The command uses the revision tested by
the showcase. `@holotope/physics` depends on core and runs headlessly.

For strict TypeScript builds use `@types/three@0.188.0`. With TypeScript 5,
also install `@webgpu/types` and add it to `compilerOptions.types`.
TypeScript 6 and 7 include WebGPU in the DOM library, so omit the extra types.

## Project and rotate a 4D cube

Add the projected edges to an ordinary Three.js scene.

```ts
import { Scene } from 'three';
import {
  PerspectiveProjection, TransformN, createHypercube, rotationFromPlanes
} from '@holotope/core';
import { ProjectedEdges3D } from '@holotope/three';

const scene = new Scene();
const cube = createHypercube({ dim: 4, size: 2 });
const projection = new PerspectiveProjection({ fromDim: 4, viewDistance: 4 });
const product = new ProjectedEdges3D(cube, projection);

scene.add(product.object);
const rotation = rotationFromPlanes(4, [{ i: 0, j: 3, angle: Math.PI / 5 }]);
product.update(new TransformN(4, rotation));
```

The xw rotation acts on the 4D cube before the view is recomputed. For a
complete scene that also shows a cross-section, see the
[rendering cookbook](/learn/cookbook#render-one-r4-complex-as-a-projection-and-an-exact-section).

::: tip Pre-1.0
The API is expected to move. The reference on this site is generated from source
at build time, so it always matches the commit it was built from.
:::
