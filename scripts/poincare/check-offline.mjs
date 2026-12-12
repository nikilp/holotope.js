import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { checkWalk } from './check-interactions.mjs';

const base = new URL('../../examples/showcase/dist-section-studies/', import.meta.url).href;
const browser = await chromium.launch({
  executablePath: process.env.HOLOTOPE_CHROMIUM_PATH,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
try {
  const page = await browser.newPage({ offline: true, reducedMotion: 'reduce' });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push('Network request: ' + r.url());
  });
  await page.goto(base + 'index.html');
  const studies = await page.locator('h2 a').evaluateAll((links) => links.map((a) => a.href));
  assert.equal(studies.length, 5);
  for (const url of studies) {
    await page.goto(url);
    assert.equal(await page.locator('script[src],link[rel=stylesheet]').count(), 0);
  }
  await checkWalk(page, base, process.argv[2]);
  assert.deepEqual(errors, []);
  console.log(
    'Five file:// studies opened offline without HTTP requests or script errors. Chromium ' +
      browser.version()
  );
} finally {
  await browser.close();
}
