// Point at the built showcase, a dev server, or the archive's offline directory.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { checkSectionStudies } from './check-interactions.mjs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, sep, extname } from 'node:path';
let base = process.argv[2];
if (!base) throw Error('Pass a built directory or a base URL ending in /');
let server;
if (!/^(https?|file):/.test(base)) {
  const root = resolve(base);
  server = createServer(async (req, res) => {
    try {
      const p = resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
      if (!p.startsWith(root + sep)) throw Error();
      const bytes = await readFile(p);
      res
        .writeHead(200, {
          'Content-Type':
            {
              '.html': 'text/html',
              '.js': 'application/javascript',
              '.css': 'text/css',
              '.svg': 'image/svg+xml'
            }[extname(p)] ?? 'application/octet-stream'
        })
        .end(bytes);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + server.address().port + '/';
}
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1060, height: 900 } }),
    errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await checkSectionStudies(page, base);
  assert.deepEqual(errors, []);
  console.log(
    'OK: trace, hole, empty/reset, pick, cross-links, reciprocal edge walk, pan/zoom, depth 10, mobile width; no page errors.'
  );
} finally {
  await browser.close();
  server?.close();
}
