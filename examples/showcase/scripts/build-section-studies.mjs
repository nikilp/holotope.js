// Keep cross-study links working from file:// with no dev server.
import { build } from 'vite';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url)),
  out = resolve(process.argv[2] || join(root, 'dist-section-studies'));
await mkdir(out, { recursive: true });
const css = await readFile(join(root, 'src/section-atlas.css'), 'utf8');
const studies = [
  [
    'poincare-walk',
    'Same steps, different loop',
    'Swap two crossings. Trace a lift to the 120-cell or replay a contraction.'
  ],
  [
    'e8-plumbing',
    'Eight roots, eight handles',
    'Compare the E₈ lattice with the intersection matrix of a plumbing.'
  ],
  [
    'e8',
    'The E₈ neighbour inspector',
    'Pick an exact root in either projection. This view requires WebGL 2.'
  ],
  [
    'topology-sections',
    'What survives the slice?',
    'Trace a triangle through two sections. Remove a facet and measure the difference.'
  ],
  [
    'spectre-walk',
    'Walk the Spectre tiling',
    'Step over an interlocking edge, then find your way back by address.'
  ]
];
for (const [name] of studies) {
  let html = await readFile(join(root, name + '.html'), 'utf8');
  const sheet = html.match(/<link\s+rel="stylesheet"\s+href="\.\/(src\/[\w/-]+\.css)"\s*\/?\s*>/);
  if (sheet) {
    const style = (await readFile(join(root, sheet[1]), 'utf8')).replace(
      "@import './section-atlas.css';",
      () => css
    );
    html = html.replace(sheet[0], () => '<style>' + style + '</style>');
  }
  const entry = html.match(/<script\s+type="module"\s+src="\.?\/(src\/[\w/-]+\.ts)"\s*>\s*<\/script>/);
  if (!entry) throw Error('Missing page module in ' + name);
  const built = await build({
    root,
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    build: {
      target: 'es2022',
      write: false,
      minify: true,
      lib: { entry: join(root, entry[1]), name: 'HolotopeStudy', formats: ['iife'] }
    }
  });
  const js = [built]
    .flat()
    .flatMap((x) => x.output)
    .find((o) => o.type === 'chunk').code;
  html = html
    .replace(entry[0], () => '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>')
    .replace(
      /href="\.\/(penrose|facet-neighbours)\.html"/g,
      'href="https://nikilp.github.io/holotope.js/$1.html"'
    );
  if (/(?:src|href)="\.?\/src\//.test(html)) throw Error('Unbundled asset in ' + name);
  await writeFile(join(out, name + '.html'), html);
}
await copyFile(join(root, '../../packages/core/SPECTRE-LICENSE.txt'), join(out, 'spectre-license.txt'));
await copyFile(join(root, '../../LICENSE'), join(out, 'holotope-license.txt'));
await copyFile(join(root, 'node_modules/three/LICENSE'), join(out, 'three-license.txt'));
await writeFile(
  join(out, 'index.html'),
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Holotope studies</title><style>' +
    css +
    '</style><main><header><p class="kicker">HOLOTOPE / FIELD NOTES</p><h1>Five ways to follow a shape</h1></header>' +
    studies
      .map(
        ([name, title, blurb], i) =>
          `<h2><a href="./${name}.html">0${i + 1} · ${title}</a></h2><p>${blurb}</p>`
      )
      .join('') +
    '<footer><a href="./holotope-license.txt">Holotope license</a> · <a href="./three-license.txt">Three.js license</a> · <a href="./spectre-license.txt">Spectre attribution</a></footer></main>'
);
console.log('Wrote ' + studies.length + ' self-contained studies to ' + out);
