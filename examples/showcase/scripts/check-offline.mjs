import { chromium } from 'playwright';
import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const base = process.argv[2]
  ? pathToFileURL(resolve(process.argv[2]) + '/')
  : new URL('../dist-offline/', import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.HOLOTOPE_CHROMIUM_PATH,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
const issues = [];
try {
  const ctx = await browser.newContext({
    offline: true,
    reducedMotion: 'reduce',
    viewport: { width: 1000, height: 750 }
  });
  const page = await ctx.newPage();
  await page.goto(new URL('explore.html', base).href);
  const urls = await page
    .locator('.trail li a')
    .evaluateAll((elements) => elements.map((a) => a.href));
  const files = (await readdir(base)).filter(
    (x) => x.endsWith('.html') && !['explore.html', 'index.html'].includes(x)
  );
  for (const f of files) assert.ok(urls.includes(new URL(f, base).href), f);
  assert.equal(new Set(urls).size, urls.length);
  await page.locator('#topic').selectOption('Foldwater');
  assert.equal(await page.locator('li').count(), 4);
  await page.locator('#q').fill('ecology.html');
  assert.equal(await page.locator('li').count(), 1);
  await page.reload();
  assert.equal(await page.locator('li').count(), 1);
  await page.setViewportSize({ width: 390, height: 810 });
  await page.locator('#q').fill('no-such-example');
  await page.locator('#clear').click();
  assert.equal(await page.locator('li').count(), urls.length);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.close();
  let count = 0;
  for (const url of [
    new URL('index.html', base).href,
    ...urls,
    new URL('akn.html?view=tiles', base).href
  ]) {
    if (url.endsWith('/cdn.html')) continue;
    const p = await ctx.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('requestfailed', (r) => errors.push('Cannot load ' + r.url().slice(0, 110)));
    try {
      await p.goto(url, { timeout: 30000 });
      await p.waitForTimeout(140);
      if (!(await p.title())) errors.push('Untitled');
    } catch (error) {
      errors.push(error.message);
    }
    if (errors.length) issues.push([url, errors.slice(0, 3)]);
    console.log(url.slice(base.href.length), errors.length ? errors.slice(0, 3) : 'OK');
    await p.close();
    count++;
  }
  assert.deepEqual(issues, []);
  console.log(count, 'offline loads and catalog checks passed; external CDN sample excluded.');
} finally {
  await browser.close();
}
