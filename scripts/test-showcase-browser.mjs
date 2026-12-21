import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { checkSectionStudies } from './spectre/check-interactions.mjs';
import { checkParallelSections } from './bridge/parallel-sections.mjs';
import { checkConvexDuality } from './bridge/convex-duality.mjs';
import { checkMeasurementLab } from './bridge/measurement-lab.mjs';
import { checkE8States } from './bridge/e8-states.mjs';
import { checkBridge } from './bridge/check-interactions.mjs';
import { checkWalk } from './poincare/check-interactions.mjs';

// Serve the built showcase at the same path prefix used by GitHub Pages.
const root = fileURLToPath(new URL('../examples/showcase/dist/', import.meta.url));
const prefix = '/holotope.js/';
const contentTypes = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg'
};
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const target = resolve(root, pathname.slice(prefix.length));
    if (!pathname.startsWith(prefix) || !target.startsWith(resolve(root) + sep)) {
      response.writeHead(404).end();
      return;
    }
    const body = await readFile(target);
    response.setHeader('Content-Type', contentTypes[extname(target)] ?? 'application/octet-stream');
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}${prefix}`;
const read = (page, selector) => page.locator(selector).textContent();
const open = async (page, route) => assert.equal((await page.goto(base + route)).status(), 200);
async function followLink(page, link, route) {
  const target = new URL(await link.getAttribute('href'), page.url());
  assert.equal(target.pathname, prefix + route);
  // A click can finish at navigation commit. Wait for the destination's
  // module script before reading the selection it restores from the URL.
  await Promise.all([
    page.waitForURL(target.href, { waitUntil: 'domcontentloaded' }),
    link.click()
  ]);
}
const snapshot = (page, name) => process.env.HOLOTOPE_BROWSER_SCREENSHOTS &&
  page.screenshot({ path: resolve(process.env.HOLOTOPE_BROWSER_SCREENSHOTS, name), fullPage: true });

// Locate a real pointer coordinate where the old wrapped phase sum would
// lose a turn. This adapts to viewport geometry instead of pinning a pixel.
function tangentProbe(box) {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  for (let px = Math.floor(cx); px < cx + box.width * 0.2; px++) {
    for (let py = Math.floor(cy - box.height * 0.2); py < cy; py++) {
      const sr = (px - cx) * 2.5 / box.width;
      const si = (cy - py) * 2.5 / box.height;
      const distance = Math.hypot(sr, si);
      if (Math.abs(distance - 0.47) > 0.00065 || distance === 0.47) continue;
      let previous;
      let total = 0;
      for (let step = 0; step <= 256; step++) {
        const angle = step * Math.PI / 128;
        const x = sr + 0.47 * Math.cos(angle);
        const y = si + 0.47 * Math.sin(angle);
        if (x * x + y * y < 1e-9) break;
        const output = Math.atan2(2 * x * y, x * x - y * y);
        if (previous !== undefined) {
          const delta = output - previous;
          const change = Math.atan2(Math.sin(delta), Math.cos(delta));
          if (Math.abs(change) > Math.PI / 3) break;
          total += change;
        }
        if (step === 256 && Math.round(total / (2 * Math.PI)) === 1) return { px, py };
        previous = output;
      }
    }
  }
  throw new Error('The test did not find a near-tangent browser probe');
}

async function checkMaps(page) {
  await open(page, 'complex-maps.html');
  await page.locator('#trace').click();
  assert.match(await read(page, '#loop-result'), /Winding \+2/);
  await page.locator('#reset').click();
  const { px, py } = tangentProbe(await page.locator('#phase').boundingBox());
  await page.mouse.click(px, py);
  await page.locator('#move-loop').click();
  await page.locator('#trace').click();
  assert.match(await read(page, '#loop-result'), /Winding unresolved/);
  await page.locator('#reset').click();
  const graph = page.locator('#graph canvas');
  const box = await graph.boundingBox();
  for (const angle of ['0', '90']) {
    await page.locator('#rotation').fill(angle);
    await graph.click({ position: { x: box.width * 0.58, y: box.height * 0.51 } });
    const probe = await read(page, '#input-value');
    assert.notEqual(probe, '0.400000 + 0.280000i');
    const numbers = value => value.replaceAll('−', '-').match(/[+-]?\s*\d+\.\d+/g).map(part => Number(part.replaceAll(' ', '')));
    const [x, y] = numbers(probe);
    const [a, b] = numbers(await read(page, '#output-value'));
    assert.ok(Math.hypot(a - (x*x - y*y), b - 2*x*y) < 4e-6);
  }
  await page.locator('#reset').click();
  const pinned = await read(page, '#input-value');
  const drag = async alt => {
    const rect = await graph.boundingBox();
    const x = Math.round(rect.x + rect.width / 2);
    const y = Math.round(rect.y + rect.height / 2);
    if (alt) await page.keyboard.down('Alt');
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 32, y + 8, { steps: 4 });
    await page.mouse.up();
    if (alt) await page.keyboard.up('Alt');
  };
  await drag(false);
  assert.equal(await page.locator('#rotation').inputValue(), '0');
  await drag(true);
  assert.equal(await page.locator('#rotation').inputValue(), '32');
  assert.equal(await read(page, '#input-value'), pinned);
}

async function checkLatch(page) {
  await open(page, 'moving-latch.html');
  const step = page.getByRole('button', { name: 'Step', exact: true });
  await step.click();
  await step.press('Enter');
  await step.press('Enter');
  assert.match(await read(page, '#status'), /once at t = 3\/8/);
  assert.match(await read(page, '#evidence'), /slot × blade/);
  await page.locator('input[value=decoy]').check();
  await page.locator('#play').press('Enter');
  assert.match(await read(page, '#status'), /Clear for the whole step/);
  await page.locator('input[value=both]').check();
  await page.locator('#play').press('Enter');
  await page.getByRole('button', { name: 'Replay', exact: true }).press('Enter');
  assert.match(await read(page, '#evidence'), /Slot × decoy is clear/);
}

async function roundTrip(page, label, hasWebGL) {
  const readout = await read(page, '#sphere-output');
  assert.match(readout, label);
  const follow = page.locator('#follow-output');
  const href = await follow.getAttribute('href');
  await followLink(page, follow, 'hopf.html');
  await page.reload();
  await page.locator('#selected-output').waitFor({ state: 'visible' });
  assert.equal(await read(page, '#selected-point'), readout);
  assert.equal(await page.locator('#no-renderer').isVisible(), !hasWebGL);
  const marker = page.locator('#selected-marker');
  const stable = [await marker.getAttribute('cx'), await marker.getAttribute('cy')];
  const beadCoordinates = async () => (await read(page, '#bead-point')).split(' · ')[1];
  const bead = await beadCoordinates();
  await page.locator('#bead-phase').press('End');
  await page.locator('#bead-phase').press('ArrowLeft');
  assert.notEqual(await beadCoordinates(), bead);
  assert.deepEqual([await marker.getAttribute('cx'), await marker.getAttribute('cy')], stable);
  if (/exact infinity/.test(readout) && hasWebGL) {
    const canvas = page.locator('#app canvas');
    const rect = await canvas.boundingBox();
    await page.mouse.move(rect.width * 0.45, rect.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(rect.width * 0.52, rect.height * 0.53, { steps: 5 });
    await page.mouse.up();
    assert.equal(await read(page, '#selected-point'), readout);
    assert.deepEqual([await marker.getAttribute('cx'), await marker.getAttribute('cy')], stable);
    await snapshot(page, 'hopf-infinity.png');
  }
  await followLink(page, page.locator('#return-output'), 'complex-maps.html');
  await page.locator('#reciprocal-sphere').waitFor({ state: 'visible' });
  assert.equal(await read(page, '#sphere-output'), readout);
  assert.equal(await page.locator('#follow-output').getAttribute('href'), href);
}

async function checkHandoff(page, hasWebGL) {
  await open(page, 'index.html');
  const entry = page.getByRole('link', { name: 'Follow a value through infinity →', exact: true });
  const card = page.locator('#fields .card').filter({ hasText: 'Complex Maps' });
  assert.equal(await card.getAttribute('href'), await entry.getAttribute('href'));
  await followLink(page, entry, 'complex-maps.html');
  await page.locator('#reciprocal-sphere').waitFor({ state: 'visible' });
  assert.equal(await page.locator('input[value=reciprocal]').isChecked(), true);
  assert.equal(await read(page, '#sphere-input'), '-1');
  const slider = page.locator('#real-source');
  await slider.press('Home');
  assert.match(await read(page, '#sphere-output'), /Finite.*-1/);
  await page.locator('#source-zero').press('Enter');
  assert.match(await read(page, '#output-value'), /Undefined at s = 0/);
  assert.match(await read(page, '#sphere-phase'), /Undefined at the pole/);
  if (hasWebGL) await snapshot(page, 'reciprocal-infinity.png');
  await roundTrip(page, /exact infinity/, hasWebGL);
  await slider.press('End');
  assert.match(await read(page, '#sphere-output'), /Finite.*1/);
  for (const x of ['-0.000001', '0.000001', '-1e-300', '1e-300']) {
    await open(page, `complex-maps.html?sre=${x}&sim=0&chart=reverse&re=${x}&im=0`);
    assert.equal(await read(page, '#sphere-input'), x);
    await roundTrip(page, /Finite/, hasWebGL);
  }
  await open(page, 'hopf.html?sre=1e-999&sim=0&chart=infinity');
  assert.equal(await page.locator('#bad-selection').isVisible(), true);
}

async function checkRootSelection(page) {
  await page.setViewportSize({ width: 1280, height: 880 });
  await open(page, 'e8.html');
  const pin = page.locator('#rootPin');
  await page.waitForFunction(() => document.querySelector('#rootPin').options.length === 241);
  assert.equal(await page.locator('#motion').isChecked(), false);
  // This root is isolated in both projections of the reduced-motion start
  // pose. Clear between picks so a miss in the second view cannot pass.
  const key = '1,-1,-1,1,1,1,-1,-1';
  for (const [x, y, view] of [[391, 328, 'parallel'], [883, 471, 'perpendicular']]) {
    await pin.selectOption('');
    await page.locator('#app canvas').click({ position: { x, y } });
    assert.equal(await pin.inputValue(), key);
    assert.match(await read(page, '#rootStatus'), /56 shell contacts at d² = 2/);
    assert.ok((await read(page, '#rootNearMiss')).includes('in ' + view + ' space'));
  }
  // Rotate the other construction while the root views are hidden. Restore
  // with the animation paused and only the points using the shell buffer.
  await page.locator('#shells').uncheck();
  await page.selectOption('#mode', 'germ');
  assert.match(await read(page, '#rootStatus'), /pin is hidden/);
  await page.keyboard.down('Alt');
  await page.mouse.move(385, 437);
  await page.mouse.down();
  await page.mouse.move(445, 464, { steps: 7 });
  await page.mouse.up();
  await page.keyboard.up('Alt');
  await page.selectOption('#mode', 'roots');
  assert.doesNotMatch(await read(page, '#rootStatus'), /hidden/);
  assert.equal(await pin.inputValue(), key);
  await page.locator('#roots').uncheck();
  assert.match(await read(page, '#rootStatus'), /pin is hidden/);
  await page.locator('#roots').check();
  assert.equal(await pin.inputValue(), key);
  assert.doesNotMatch(await read(page, '#rootStatus'), /hidden/);

  await followLink(page, page.locator('#statesLink'), 'e8-states.html');
  await page.locator('#legend button').first().waitFor();
  assert.equal(new URL(page.url()).searchParams.get('root'), key);
  await followLink(page, page.locator('#fold'), 'e8.html');
  await page.waitForFunction(k => document.querySelector('#rootPin')?.value === k, key);
  await followLink(page, page.locator('#plumbingLink'), 'e8-plumbing.html');
  await page.getByText('Outside this basis', { exact: true }).waitFor();
  assert.equal(await page.locator('[aria-pressed=true]').count(), 0);
  assert.equal(await read(page, '#coordinates'), key);
}

async function checkResearchExhibits(page) {
  await open(page, 'index.html');
  for (const name of ['e8-states', 'e8-plumbing', 'hard-disks']) {
    const card = page.locator('a.card[href="./' + name + '.html"]');
    await card.scrollIntoViewIfNeeded();
    await card.locator('img').evaluate(img => img.decode());
  }
  await followLink(page, page.locator('a.card[href="./e8-plumbing.html"]'), 'e8-plumbing.html');
  await page.locator('#handles [role=button]').first().waitFor();
  assert.match(await read(page, '#comparison'), /64 entries.*det\(Q\) = 1/);
  for (let i = 0; i < 8; i++) {
    await page.getByRole('button', { name: 'Select handle ' + (i + 1), exact: true }).click();
    assert.equal(await page.locator('#dynkin [aria-pressed=true]').getAttribute('data-row'), String(i));
    for (const matrix of ['#gram', '#intersection']) {
      assert.equal(await page.locator(matrix + ' tr[data-selected=true]').getAttribute('data-matrix-row'), String(i));
    }
  }
  for (const [label, row] of [['Select α3', 2], ['Select S6', 5]]) {
    await page.getByRole('button', { name: label, exact: true }).click();
    assert.equal(await page.locator('#handles [aria-pressed=true]').getAttribute('data-row'), String(row));
  }
  await page.getByRole('button', { name: 'Select root 2', exact: true }).press('Enter');
  const key = '0,0,0,0,0,0,2,-2';
  await followLink(page, page.locator('#shell-link'), 'e8.html');
  await page.waitForFunction(k => document.querySelector('#rootPin')?.value === k, key);
  await followLink(page, page.locator('#plumbingLink'), 'e8-plumbing.html');
  await page.locator('#handles [aria-pressed=true]').waitFor();
  assert.equal(await read(page, '#coordinates'), '[' + key.split(',').join(', ') + ']');
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  await open(page, 'hard-disks.html');
  await page.locator('#cells button').first().waitFor();
  const sum = async selector => (await page.locator(selector).allTextContents()).reduce((s, n) => s + Number(n), 0);
  assert.equal(await sum('#cells button'), 24);
  assert.equal(await sum('#histogram button span:last-child'), 24);
  assert.equal(await read(page, '#contributors'), 'Particle IDs · 8, 9');
  await page.locator('#resolution').selectOption('6');
  assert.equal(await page.locator('#cells button').count(), 36);
  assert.equal(await read(page, '#bin-name'), 'Select a bin');
  await page.locator('#cells button').filter({ hasText: /^0$/ }).first().click();
  assert.match(await read(page, '#contributors'), /0 contributors/);
  assert.match(await read(page, '#bin-values'), /ρ = 0/);
  const bin = page.locator('#histogram button[data-index="5"]');
  await bin.click();
  const contributors = await read(page, '#contributors');
  assert.equal(contributors, 'Particle IDs · 2, 8, 11, 12, 24');
  await page.locator('#resolution').selectOption('3');
  assert.equal(await read(page, '#contributors'), contributors);
  assert.equal(await sum('#cells button'), 24);
  assert.match(await read(page, '#clock'), /^Frame 0 ·/);
  await page.locator('#step').click();
  assert.match(await read(page, '#clock'), /^Frame 1 ·/);
  await page.locator('#play').click();
  await page.waitForFunction(() => !document.querySelector('#clock').textContent.startsWith('Frame 1 ·'));
  await page.locator('#play').click();
  assert.equal(await bin.getAttribute('aria-pressed'), 'true');
  await page.locator('#reset').click();
  assert.match(await read(page, '#clock'), /^Frame 0 ·/);
  assert.equal(await read(page, '#contributors'), contributors);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}

let browser;
try {
  const executablePath = process.env.HOLOTOPE_CHROMIUM_PATH;
  browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  const page = await browser.newPage({ viewport: { width: 1100, height: 1400 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await checkBridge(browser, base);
  await checkMaps(page);
  await checkLatch(page);
  await checkHandoff(page, true);
  await checkSectionStudies(page, base);
  await checkRootSelection(page);
  await checkE8States(page, base);
  await page.setViewportSize({ width: 1280, height: 880 });
  await checkConvexDuality(page, base);
  await checkMeasurementLab(page, base);
  await checkResearchExhibits(page);
  await checkWalk(page, base);
  await checkParallelSections(page, base);
  assert.deepEqual(errors, []);
  const fallback = await browser.newPage({ viewport: { width: 390, height: 900 }, reducedMotion: 'reduce' });
  fallback.on('pageerror', error => errors.push(error.message));
  await fallback.addInitScript(() => {
    const context = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      return type.startsWith('webgl') || type === 'experimental-webgl' ? null : context.call(this, type, ...args);
    };
  });
  await open(fallback, 'complex-maps.html');
  assert.equal(await fallback.locator('#graph-error').isVisible(), true);
  await fallback.locator('#trace').click();
  assert.match(await read(fallback, '#loop-result'), /Winding \+2/);
  await checkHandoff(fallback, false);
  assert.deepEqual(errors, []);
  console.log('Built showcase passed Dimension Bridge, sections, Spectre walks, E8 picking, framed handles and disk binning.');
  console.log('Built showcase passed winding, source picking, gestures, latch replay and reciprocal↔Hopf navigation with and without WebGL.');
} finally {
  await browser?.close();
  server.close();
}
