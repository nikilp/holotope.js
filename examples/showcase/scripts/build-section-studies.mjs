// Build two offline pages using only the release's existing Vite dependency.
import { build } from 'vite';
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url)),
  out = resolve(process.argv[2] || join(root, 'dist-section-studies'));
await mkdir(out, { recursive: true });
const css = await readFile(join(root, 'src/section-atlas.css'), 'utf8');
for (const name of ['topology-sections', 'spectre-walk']) {
  const built = await build({
    root,
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    build: {
      target: 'es2022',
      write: false,
      minify: true,
      lib: { entry: join(root, 'src', name, 'page.ts'), name: 'HolotopeStudy', formats: ['iife'] }
    }
  });
  const js = [built]
    .flat()
    .flatMap((x) => x.output)
    .find((o) => o.type === 'chunk').code;
  let html = await readFile(join(root, name + '.html'), 'utf8');
  html = html
    .replace(
      /<link\s+rel="stylesheet"\s+href="\.\/src\/section-atlas\.css"\s*\/?\s*>/,
      () => '<style>' + css + '</style>'
    )
    .replace(
      /<script\s+type="module"\s+src="[^"]+"\s*>\s*<\/script>/,
      () => '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>'
    )
    .replace(
      /href="\.\/(penrose|facet-neighbours)\.html"/g,
      'href="https://nikilp.github.io/holotope.js/$1.html"'
    );
  if (html.includes('src="./src/') || html.includes('href="./src/'))
    throw Error('Unbundled asset in ' + name);
  await writeFile(join(out, name + '.html'), html);
}
await copyFile(join(root, '../../packages/core/SPECTRE-LICENSE.txt'), join(out, 'spectre-license.txt'));
await copyFile(join(root, '../../LICENSE'), join(out, 'holotope-license.txt'));
await writeFile(
  join(out, 'index.html'),
  '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Holotope studies</title><style>' +
    css +
    '</style><main><header><p class="kicker">HOLOTOPE / FIELD NOTES</p><h1>Two ways to follow a shape</h1></header><h2><a href="./topology-sections.html">01 · What survives the slice?</a></h2><p>Trace a triangle through two sections. Remove a facet and measure the difference.</p><h2><a href="./spectre-walk.html">02 · Walk the Spectre tiling</a></h2><p>Step over an interlocking edge, then find your way back by address.</p><footer><a href="./holotope-license.txt">Holotope license</a> · <a href="./spectre-license.txt">Spectre attribution</a></footer></main>'
);
console.log('Wrote two self-contained studies to ' + out);
