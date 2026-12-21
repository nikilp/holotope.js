// Bundle the normal entry points into HTML that also runs over file://.
// Keep import() lazy (the two AKN instruments replace the same document).
import { build } from 'esbuild';
import { loadConfigFromFile } from 'vite';
import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { basename, join } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = join(root, 'dist-offline');
const { config } = await loadConfigFromFile(
  { command: 'build', mode: 'production' },
  join(root, 'vite.config.ts')
);
const alias = Object.fromEntries(
  config.resolve.alias.map(({ find, replacement }) => [find, replacement])
);
const license = await readFile(join(root, '../../LICENSE'), 'utf8');
const three = await readFile(join(root, 'node_modules/three/LICENSE'), 'utf8');
const notices = '\n<!-- Holotope.js\n' + license + '\nThree.js\n' + three + '\n-->\n';
await rm(out, { recursive: true, force: true });
await mkdir(out);
await cp(join(root, 'public'), out, { recursive: true });
const files = Object.values(config.build.rollupOptions.input);
const specifier = (path) => JSON.stringify(path.replace(/^\//, './'));
const moduleTag = /<script type="module"(?: src="([^"]+)")?>((?:.|\n)*?)<\/script>/;
const styleTag = /<link\s+rel="stylesheet"\s+href="([^"]+)"\s*\/?\s*>/g;
for (const file of files) {
  let html = await readFile(file, 'utf8');
  const entry = html.match(moduleTag);
  const imports = [];
  html = html.replace(styleTag, (_, path) => {
    imports.push('import ' + specifier(path) + ';');
    return '';
  });
  if (entry) imports.push(entry[1] ? 'import ' + specifier(entry[1]) + ';' : entry[2]);
  const { outputFiles, metafile } = await build({
    stdin: { contents: imports.join('\n'), resolveDir: root, loader: 'ts' },
    absWorkingDir: root,
    alias,
    bundle: true,
    write: false,
    minify: true,
    metafile: true,
    format: 'esm',
    target: 'es2022',
    outfile: 'page.js',
    loader: { '.webp': 'dataurl' },
    define: { 'import.meta.env.DEV': 'false', 'import.meta.env.PROD': 'true' }
  });
  for (const item of Object.values(metafile.outputs))
    for (const imp of item.imports)
      if (!imp.path.startsWith('data:'))
        throw Error('External dependency in ' + file + ': ' + imp.path.slice(0, 140));
  for (const item of outputFiles) {
    if (item.path.endsWith('.css'))
      html = html.replace('</head>', () => '<style>' + item.text + '</style>\n</head>');
    else if (entry)
      html = html.replace(
        moduleTag,
        () =>
          '<script type="module">' + item.text.replace(/<\/script/gi, '<\\/script') + '</script>'
      );
  }
  if (/<(?:script|link)[^>]*(?:href|src)="\.?\/src\//.test(html))
    throw Error('Unbundled asset in ' + file);
  await writeFile(join(out, basename(file)), html + notices);
}
console.log(files.length + ' local pages plus public assets in ' + out);
