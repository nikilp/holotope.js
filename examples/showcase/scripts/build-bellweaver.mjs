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
      entry: fileURLToPath(new URL('src/bellweaver/main.js', base)),
      formats: ['iife'],
      name: 'Bellweaver'
    }
  }
});
const output = (Array.isArray(result) ? result[0] : result).output;
if (output.length !== 1 || output[0].type !== 'chunk' || output[0].imports.length) {
  throw Error('Standalone Bellweaver requires a self-contained chunk');
}
const code = output[0].code.replace(/<\/script/gi, '<\\/script');
const template = await source('bellweaver.html');
const css = await source('src/bellweaver/style.css');
const license = await source('../../LICENSE');
const three = await source('node_modules/three/LICENSE');
const html = template
  .replace('<link rel="stylesheet" href="./src/bellweaver/style.css">', () => '<style>' + css + '</style>')
  .replace('<script type="module" src="./src/bellweaver/main.js"></script>', () => '<script>' + code + '</script>');
if (html.includes('./src/bellweaver/') || !html.includes('<script>')) {
  throw Error('Unexpected Bellweaver template');
}
await mkdir(new URL('dist/', base), { recursive: true });
await writeFile(new URL('dist/bellweaver-offline.html', base),
  html + '\n<!--\nHolotope.js\n' + license + '\nThree.js\n' + three + '\n-->\n');
