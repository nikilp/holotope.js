# WebGPU slice draw study

The showcase compares the existing fixed-slot renderer with an opt-in indirect draw. The compact path still marches every tetrahedron and reserves the same worst-case output capacity. It draws only the vertices from tetrahedra that intersect the plane. Output order between tetrahedra is unspecified, so this experiment uses opaque materials. Three r187 is pinned for the showcase.

From the repository root:

```sh
pnpm --filter @holotope/showcase build
pnpm --filter @holotope/showcase exec vite preview --host 127.0.0.1
```

Open `slicer-study.html` on the preview server, or follow the link from the GPU compute slicing example. Scrub the offset and switch between Fixed slots and Indirect. **Verify geometry** checks both modes against the Float64 CPU slicer. The test includes oblique cuts, full-to-empty transitions, exact vertices and facets, and declared Float32 classification differences. A browser without WebGPU can show the CPU section when WebGL 2 is available.

The Playwright runner starts a loopback server and closes it and its browser when finished. Set `CHROMIUM` to a browser executable to override Playwright’s bundled Chromium. `--swiftshader` explicitly requests software rendering. Check the recorded adapter before describing any run as hardware.

```sh
RESULT=/tmp/slicer-geometry.json node scripts/slicer-study/run.mjs --verify
RESULT=/tmp/slicer-ui.json node scripts/slicer-study/run.mjs --smoke --canvas --verify
RESULT=/tmp/slicer-timings.json node scripts/slicer-study/run.mjs
```

Omit `--canvas` to test modes using the same offscreen target on adapters that struggle with canvas presentation. The timing runner compares completed offscreen frames from identical slice sweeps, with readback confined to the untimed verification and optional timestamp sampling. Measure on separate integrated and discrete physical GPUs before proposing a public library mode or a default change.
