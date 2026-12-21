// pnpm build first. No server, external requests, or separately loaded chunks.
import { build } from 'vite';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const base = new URL('../', import.meta.url);
const root = fileURLToPath(base);
const source = (path) => readFile(new URL(path, base), 'utf8');
const result = await build({
  root,
  configFile: false,
  publicDir: false,
  build: {
    target: 'es2022',
    write: false,
    lib: {
      entry: fileURLToPath(new URL('src/measure-4d/main.ts', base)),
      formats: ['iife'],
      name: 'HolotopeLab'
    }
  }
});
const js = (Array.isArray(result) ? result[0] : result).output.find((a) => a.type === 'chunk').code;
const template = await source('measure-4d.html');
const css = await source('src/measure-4d/style.css');
const license = await source('../../LICENSE');
const html = template
  .replace(
    '<link rel="stylesheet" href="./src/measure-4d/style.css">',
    () => '<style>' + css + '</style>'
  )
  .replace(
    '<script type="module" src="./src/measure-4d/main.ts"></script>',
    () =>
      '<!-- Holotope.js · ' +
      license +
      ' -->\n<script>' +
      js.replace(/<\/script/gi, '<\\/script') +
      '</script>'
  );
if (html.includes('./src/measure-4d/')) throw Error('Unexpected page template');
await mkdir(new URL('dist/', base), { recursive: true });
await writeFile(new URL('dist/holotope-4d-lab.html', base), html);
