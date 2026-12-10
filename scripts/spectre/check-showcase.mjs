// Point at the built showcase, a dev server, or the archive's offline directory.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { writeFile, readFile } from 'node:fs/promises';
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
  const text = (id) => page.locator('#' + id).textContent();
  const preview = async (route, id) => {
    if (!process.env.THUMBNAILS) return;
    const markup = await page.locator('#' + id).evaluate((svg) => {
      const width = svg.viewBox.baseVal.width,
        height = svg.viewBox.baseVal.height;
      return (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' +
        svg.getAttribute('viewBox') +
        '"><rect x="' +
        svg.viewBox.baseVal.x +
        '" y="' +
        svg.viewBox.baseVal.y +
        '" width="' +
        width +
        '" height="' +
        height +
        '" fill="#0d1e29"/>' +
        svg.innerHTML.replace(/ data-(?:tile|id)="\d+"/g, '').replace(/<title>[^<]*<\/title>/g, '') +
        '</svg>\n'
      );
    });
    await writeFile(process.env.THUMBNAILS + '/' + route + '.svg', markup);
  };
  await page.goto(new URL('topology-sections.html', base).href);
  await page.waitForSelector('#view polygon');
  await preview('topology-sections', 'view');
  assert.match(await text('trace'), /original 4-simplex/);
  const count = await page.locator('#view polygon').count();
  assert.equal(count, 20);
  await page.getByRole('button', { name: 'Pin source facet F2' }).click();
  await page.locator('#offset').fill('0.08');
  assert.equal(await page.locator('#view [data-facet="2"][data-pinned="true"]').count(), 3);
  assert.equal(await page.locator('#view [data-id="7"]').getAttribute('data-facet'), '1');
  assert.equal(await page.locator('#pick').inputValue(), '');
  assert.match(await text('pinStatus'), /Pinned F2 contributes 3/);
  await page.selectOption('#remove', '2');
  assert.match(await text('pinStatus'), /Pinned F2 was removed/);
  await page.selectOption('#remove', '-1');
  assert.match(await text('pinStatus'), /Pinned F2 contributes 3/);
  await page.locator('#offset').press('End');
  assert.match(await text('pinStatus'), /cut misses pinned F2/);
  await page.click('#reset');
  await page.selectOption('#pick', '5');
  assert.match(await text('trace'), /Triangle 5 →/);
  await page.selectOption('#remove', '1');
  assert.match(await text('known'), /4-ball/);
  assert.equal(await page.locator('#stats tr').first().locator('td').last().textContent(), '5');
  await page.locator('#offset').press('End');
  assert.equal(await page.locator('#view polygon').count(), 0);
  await page.click('#reset');
  assert.equal(await page.locator('#view polygon').count(), 20);
  await page.locator('#view polygon').last().click({ force: true });
  assert.match(await text('weights'), /Corner 2:/);
  await page.locator('a[href="./spectre-walk.html"]').click();
  await page.waitForSelector('#map [data-tile]');
  await preview('spectre-walk', 'map');
  const initial = await text('address');
  for (let i = 0; (await page.locator('#step').isDisabled()) && i < 14; i++)
    await page.selectOption('#edge', String(i));
  await page.click('#step');
  assert.notEqual(await text('address'), initial);
  await page.click('#step');
  assert.equal(await text('address'), initial);
  await page.locator('button[aria-label="Pan right"]').click();
  await page.locator('#zoom').fill('32');
  assert.equal(await text('address'), initial);
  await page.selectOption('#outline', 'straight');
  assert.ok(!(await page.locator('#map [data-tile]').first().getAttribute('d')).includes('C'));
  await page.selectOption('#depth', '10');
  assert.match(await text('address'), /depth 10/);
  await page.setViewportSize({ width: 375, height: 812 });
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log(
    'OK: trace, hole, empty/reset, pick, cross-links, reciprocal edge walk, pan/zoom, depth 10, mobile width; no page errors.'
  );
} finally {
  await browser.close();
  server?.close();
}
