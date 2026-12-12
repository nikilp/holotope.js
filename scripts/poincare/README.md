# Check the Poincaré walk

The public part is `createPoincareCover()`. The alphabet, URL, two charts,
bounded walk, contraction and exports are showcase policy. The core imports
neither Three.js nor a triangulation package. The object is built lazily,
frozen, and shared. Calls to `lift` allocate a fresh path.

## Reproduce

Use the package manager recorded in the repository, with Node 22. From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm exec vitest run packages/core/test/poincare-cover.test.ts examples/showcase/test/poincare-walk.test.ts
pnpm --filter @holotope/showcase build:section-studies
pnpm --filter @holotope/showcase build
pnpm exec playwright install chromium
node scripts/poincare/check-offline.mjs
pnpm test:showcase-browser
```

The browser commands also accept `HOLOTOPE_CHROMIUM_PATH` pointing at an
existing Chromium executable. An optional argument to `check-offline.mjs`
names an existing directory in which to preserve its three JSON downloads.
The offline build needs no server. Open
`examples/showcase/dist-section-studies/poincare-walk.html`. The walk uses SVG;
only the linked E₈ inspector requires WebGL 2.

Choose **Retrace**, **Swap the last two**, then **Ten turns**. For the last
example, click **Show contraction**, then use the arrow keys or drag the
slider. The outlined triangle is the *next* move. Click a route letter to
inspect the corresponding 120-cell pentagon. The E₈ link transfers the
endpoint by exact coordinates. Returning from E₈ gives a shortest word, not
the original route. Use **Copy link** to preserve the route itself.

## Check a downloaded witness

Choose **How the geometry and the check work → Download route evidence**.
From the built checkout, run:

```sh
node scripts/poincare/check-route.mjs /path/to/holotope-loop-AAAAAAAAAA.json
```

The checker reconstructs the walk from its letters and the built core.
It compares every source pentagon, transported corner, opposite face,
endpoint, shortest word and signed count. For a closed lift it checks
the moves against a set of unordered triangles extracted directly from
`create600Cell()`, independent of the showcase reducer and replay code.
For a non-closed lift it checks the endpoint and requires an empty move list.
It does not rely on projected distances, the colour of a point, or an
assertion that a loop shrinks.

- Schema `holotope.poincare-walk/1`: base cell 0, word of at most 32 letters
  `ABCDEFabcdef` in traversal order. The public core uses numeric face IDs
  0–11 and has no such length cap. Hash example: `#v1.ABab`.
- In `crossings`, `vertices[i]` is a global 120-cell vertex. It equals
  `cover.cross(to, entry).vertices[permutation[i]]`. Slots in the diagram
  are numbered 1–5; indices in the data are zero-based.
- In `moves`, `at` is a zero-based index in the **current** path.
  `expand` inserts `via` before that index, `shortcut` removes it, and
  `backtrack` removes it and the immediately following return vertex.
- The reducer orders vertices by a breadth-first traversal from 0. For
  each highest visit `a → p → b`, it finds a path from a to b in the link
  of p using only vertices of lower rank. Each link edge corresponds to a
  triangle incident to p. Sweeping that strip replaces p by lower visits.
  A reversed edge pair retracts directly. The counts of visits, compared
  lexicographically from highest rank down, decrease after each strip.
  This argument is specific to this ordered complex. An arbitrary mesh
  can have disconnected lower links. Neither shortest contraction nor
  a general manifold recogniser is claimed.

## Check the actual gluing independently

Optional, outside the browser and package dependencies:

```sh
python3 -m venv .venv-poincare
.venv-poincare/bin/python -m pip install regina==7.4.1
.venv-poincare/bin/python scripts/poincare/verify.py
```

Use normal Python assertions (no `-O`). The script loads the **computed**
12 face records, subdivides each pentagon into five triangles and cones
them to the centre. It first checks that this is a ball, then pairs the
60 outside triangles using exactly the five-slot maps. It asks Regina
whether the result is closed, connected, orientable, valid and has
trivial first homology. Those checks alone cannot identify the space.
It then simplifies this triangulation and checks combinatorial isomorphism
to Regina's `Example3.poincare()`. The reference has five tetrahedra and
signature `fvPQcdecedekrsnrs`. A signature identifies a triangulation up
to relabelling, not every possible triangulation of a given manifold.
A different simplification strategy may require additional moves.

## Conventions and references

The deck group acts by left multiplication on S³. We express a cell
centre as a unit quaternion q, with real part first, storing 2q in
the integer golden-ratio ring. A local step g acts on the right, q → qg.
Opposites give inverses. The gluing turns a pentagon by one tenth of a
turn. The cover is simply connected, so a based loop shrinks exactly when
its lift closes. Face tallies are descriptive counters, **not** a computation
of the homology group. The E₈ shell match uses a last-coordinate swap to
align the two enumerations. It is a coordinate link, not an identification
of a root with a handle. The plumbing boundary is identified up to orientation.

- [Spherical dodecahedron and group action](https://www.math.u-bordeaux.fr/~mbachelo/PDS.html).
- [Kirby and Scharlemann, Eight faces of the Poincaré homology 3-sphere](https://web.math.ucsb.edu/~mgscharl/papers/Poincare.pdf).
- [Kirby and Melvin, E₈ plumbing, Figure 0.1](https://msp.org/gtm/1999/02/gtm-1999-02-013p.pdf).
- [Regina](https://regina-normal.github.io/), the independent triangulation engine.
- [Burke, Burton and Spreer (2026)](https://doi.org/10.1007/s00454-026-00818-w), for a recent use of combinatorial triangulation signatures in a 4-dimensional census. Here the check is in dimension three.
- [MathAtlas: Poincaré’s Homology Sphere](https://mathatlas.app/poincare-conjecture/poincares-homology-sphere), for another interactive perspective on the quotient.
