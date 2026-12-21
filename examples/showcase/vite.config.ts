import { trails } from './src/catalog.js';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const local = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  // Relative base so the built site works at any mount path (GitHub Pages
  // serves it under /holotope.js/).
  base: './',
  resolve: {
    // Point at package sources so the showcase runs without a prior build
    // step. Order matters: subpath entries must precede their parents.
    alias: [
      { find: '@holotope/three/webgpu', replacement: local('../../packages/three/src/webgpu/index.ts') },
      { find: '@holotope/three', replacement: local('../../packages/three/src/index.ts') },
      { find: '@holotope/physics', replacement: local('../../packages/physics/src/index.ts') },
      { find: '@holotope/experiment-physics', replacement: local('../../packages/experiment-physics/src/index.ts') },
      { find: '@holotope/experiment', replacement: local('../../packages/experiment/src/index.ts') },
      { find: '@holotope/core/tiling', replacement: local('../../packages/core/src/tiling/index.ts') },
      { find: '@holotope/core', replacement: local('../../packages/core/src/index.ts') }
    ]
  },
  build: {
    // The GPU page uses top-level await (renderer.init()); every
    // WebGPU-capable browser supports it.
    target: 'esnext',
    rollupOptions: {
      // Multi-page app: the gallery landing page plus one page per example.
      //
      // `source-linked-sheet.html` is deliberately absent, and its omission is
      // not an oversight to be repaired by adding it back. The page's contact
      // model constrains sheet *vertices* against the support, which is what
      // the barrier family provides; a certified triangle-to-hull audit of its
      // complete run shows the sheet *surface* passing through the support
      // once the sheet drapes past that support's finite edge, with every
      // vertex still legally outside it. Publishing a demonstration that shows
      // material crossing its own support is a correctness-of-communication
      // failure whatever the vertices do, so the page stays out of the built
      // site until surface contact — edge- and face-level candidates — exists
      // to constrain it. It is still served by `vite dev` for that work.
      input: {
        index: local('./index.html'),
        explore: local('./explore.html'),
        ...Object.fromEntries(trails.flatMap(({steps})=>steps
          .filter(([slug])=>slug !== 'cdn')
          .map(([slug])=>[slug,local('./'+slug+'.html')])))
      }
    }
  }
});
