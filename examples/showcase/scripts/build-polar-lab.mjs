import { build } from 'vite';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const base = new URL('../', import.meta.url);
const read = (name) => readFile(new URL(name, base), 'utf8');
const result = await build({
  root: fileURLToPath(base),
  configFile: false,
  publicDir: false,
  build: {
    target: 'es2022',
    write: false,
    lib: {
      entry: fileURLToPath(new URL('src/polar-lab/main.ts', base)),
      formats: ['iife'],
      name: 'PolarLab'
    }
  }
});
const out = (Array.isArray(result) ? result[0] : result).output;
if (out.length !== 1 || out[0].type !== 'chunk' || out[0].imports.length)
  throw Error('Unexpected external chunks');
const [template, css, license] = await Promise.all([
  read('polar-lab.html'),
  read('src/polar-lab/style.css'),
  read('../../LICENSE')
]);
const html = template
  .replace(
    '<link rel="stylesheet" href="./src/polar-lab/style.css">',
    () => '<style>' + css + '</style>'
  )
  .replace(
    '<script type="module" src="./src/polar-lab/main.ts"></script>',
    () =>
      '<!-- Holotope.js · ' +
      license +
      ' --><script>' +
      out[0].code.replace(/<\/script/gi, '<\\/script') +
      '</script>'
  );
if (html.includes('./src/polar-lab/')) throw Error('Unexpected lab template');
await mkdir(new URL('dist/', base), { recursive: true });
await writeFile(new URL('dist/polar-lab-offline.html', base), html);
