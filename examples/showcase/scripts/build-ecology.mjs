// Run the package build first. Inline the same entry used by the gallery.
import { build } from 'vite';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const base = new URL('../', import.meta.url);
const source = (path) => readFile(new URL(path, base), 'utf8');
const result = await build({
  root: fileURLToPath(base),
  configFile: false,
  publicDir: false,
  build: {
    target: 'es2022',
    write: false,
    lib: {
      entry: fileURLToPath(new URL('src/ecology/main.js', base)),
      formats: ['iife'],
      name: 'Ecology'
    }
  }
});
const output = (Array.isArray(result) ? result[0] : result).output;
if (output.length !== 1 || output[0].type !== 'chunk' || output[0].imports.length) {
  throw Error('Standalone Ecology requires a self-contained chunk');
}
const code = output[0].code.replace(/<\/script/gi, '<\\/script');
const template = await source('ecology.html');
const css = await source('src/ecology/style.css');
const license = await source('../../LICENSE');
const three = await source('node_modules/three/LICENSE');
const html = template
  .replace('<link rel="stylesheet" href="./src/ecology/style.css">', () => '<style>' + css + '</style>')
  .replace('<script type="module" src="./src/ecology/main.js"></script>', () => '<script>' + code + '</script>');
if (html.includes('./src/ecology/') || !html.includes('<script>')) {
  throw Error('Unexpected Ecology template');
}
await mkdir(new URL('dist/', base), { recursive: true });
await writeFile(new URL('dist/ecology-offline.html', base),
  html + '\n<!--\nHolotope.js\n' + license + '\nThree.js\n' + three + '\n-->\n');
