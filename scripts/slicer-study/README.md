# WebGPU slice draw study

The showcase compares CPU slicing, fixed-slot compute and indirect compute using one WebGPU renderer. A second comparison times CPU and vertex-shader projection of 4D edges and surfaces. The indirect path still marches every tetrahedron and reserves the same worst-case output capacity. It draws only the vertices from tetrahedra that intersect the plane. Output order between tetrahedra is unspecified, so this experiment uses opaque materials. Three r188 is pinned for the showcase.

From the repository root:

```sh
pnpm build
pnpm --filter @holotope/showcase build
pnpm --filter @holotope/showcase exec vite preview --host 127.0.0.1
```

Open `slicer-study.html` on the preview server, or follow the link from the GPU compute slicing example. Scrub the offset and switch between Fixed slots and Indirect. **Verify geometry** checks both modes against the Float64 CPU slicer. The test includes oblique cuts, full-to-empty transitions, exact vertices and facets, and declared Float32 classification differences. A browser without WebGPU can show the CPU section when WebGL 2 is available.

The Playwright runner starts a loopback server and closes it and its browser when finished. Set `CHROMIUM` to a browser executable to override Playwright’s bundled Chromium. `--swiftshader` explicitly requests software rendering. Check the recorded adapter before describing any run as hardware.

```sh
RESULT=/tmp/slicer-geometry.json node scripts/slicer-study/run.mjs --verify
RESULT=/tmp/slicer-ui.json node scripts/slicer-study/run.mjs --smoke --canvas --verify
RESULT=/tmp/slicer-timers.json STUDY_OPTIONS='{"names":["8192"],"frames":4,"blocks":1,"warm":1,"profile":2}' node scripts/slicer-study/run.mjs --require-timestamps
RESULT=/tmp/gpu-normal.json node scripts/slicer-study/run.mjs
RESULT=/tmp/gpu-reverse.json node scripts/slicer-study/run.mjs --reverse
```

Omit `--canvas` to test modes using the same offscreen target on adapters that struggle with canvas presentation. The timing runner compares completed offscreen frames from identical slice sweeps, with readback confined to the untimed verification and optional timestamp sampling. Measure on separate integrated and discrete physical GPUs before proposing a public library mode or a default change.

## Check profiling after a renderer upgrade

Run the timer check above on a device with `timestamp-query`. Geometry verification skips the timing path. The check requires separate GPU render samples for every mode and compute samples for fixed and indirect slicing. The r188 study uses `GPUTimer` on extra frames, closes each interval before the next pass and submits the render before awaiting either result.

The interactive comparison uses queue-complete wall times. If optional timer results are missing, that block keeps its wall samples and exports empty timing arrays. A measured zero is valid at coarse timer resolution. Geometry, command and device validation errors still fail the run.

## Decide per workload

Use **Run full comparison** on localhost and download the raw JSON. Close the tab, reopen it, select **Reverse order**, then run and download again. Use the same browser, scene and power settings. Repeat the pair on a different physical GPU class. Record the machine model separately when the browser hides it. A fallback or unreported adapter cannot pass the hardware test.

1. Verify geometry before timing. The slicer checks source tetrahedron IDs, local triangle order, positions and areas, including a deliberate Float32 boundary mismatch. Its default tolerances are 1e-9 on CPU and 1e-6 on GPU. The two timed sweep extremes are compared against CPU geometry and emitted counts are checked on each offset. Edges and surfaces use the same pose and perspective clamp on both sides. The image test limits both foreground coverage disagreement and normalized RGB error to 1% of foreground union. This is a visual test. Keep Float64 decisions and CPU source records for selection, topology and export.
2. Compare `measurement.runs` for slices and `projectionRuns` for projections. Each mode gets eight warm-up frames and 32 measured frames in each of six balanced blocks. The 480 × 320 offscreen wall time covers product update, uploads, rendering and queue completion with one frame in flight. The CPU rows also render on WebGPU. These are warmed, isolated workloads. They exclude startup, input latency, CPU picking and presentation. Compute and render timestamps come from separate profiling frames where supported.
3. Treat a row in `measurement.summary` as a timing candidate only if the GPU lowers pooled median by at least 15%, reaches that gain in at least five of six paired blocks and increases p95 by no more than 5%. Check both launches. Empty, sparse and dense rows are separate workloads. Each GPU mode is compared with CPU. A pass for indirect does not establish that it beats fixed slots.
4. Before changing a default, repeat on both physical GPU classes, check a representative interactive scene with input-to-paint, startup, memory and a CPU fallback, and test selection after changing pose. Restrict any switch to workloads that pass. Keep the CPU path available for unsupported devices and authoritative queries. The study never changes a renderer policy.
