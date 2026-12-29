// Run from any directory after building the showcase.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = process.env.STUDY_DIST
  ? resolve(process.env.STUDY_DIST)
  : fileURLToPath(new URL('../../examples/showcase/dist/', import.meta.url));
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname === '/favicon.ico') {
      res.writeHead(204).end();
      return;
    }
    const path = resolve(root, '.' + pathname);
    if (!path.startsWith(resolve(root) + sep)) {
      res.writeHead(404).end();
      return;
    }
    const data = await readFile(path);
    res
      .writeHead(200, {
        'Content-Type':
          { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' }[extname(path)] ??
          'application/octet-stream',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
      })
      .end(data);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
let browser;
try {
  const sw = process.argv.includes('--swiftshader');
  const executablePath = process.env.CHROMIUM || process.env.HOLOTOPE_CHROMIUM_PATH;
  browser = await chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: !process.argv.includes('--headed'),
    args: sw ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-unsafe-webgpu'] : [],
  });
  const url = 'http://127.0.0.1:' + server.address().port + '/slicer-study.html';
  const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
  page.on('pageerror', (e) => console.error('page:', e.message));
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) console.error(m.type(), m.text().slice(0, 2800));
  });
  if (process.argv.includes('--smoke')) {
    const out = [];
    const canvas = process.argv.includes('--canvas');
    for (const cpu of [false, true]) {
      const ui = await browser.newPage();
      const errors = [];
      ui.on('pageerror', (e) => errors.push(e.message));
      await ui.addInitScript((cpu) => {
        if (cpu) Object.defineProperty(navigator, 'gpu', { value: undefined });
        window.presentCounts = { mapped: 0, indirect: 0, fixed: 0, webgl: 0 };
        for (const [o, k, c] of [
          [globalThis.GPUBuffer?.prototype, 'mapAsync', 'mapped'],
          [globalThis.GPURenderPassEncoder?.prototype, 'drawIndirect', 'indirect'],
          [globalThis.GPURenderPassEncoder?.prototype, 'draw', 'fixed'],
          [globalThis.WebGL2RenderingContext?.prototype, 'drawArrays', 'webgl'],
          [globalThis.WebGL2RenderingContext?.prototype, 'drawElements', 'webgl'],
        ]) {
          if (!o) continue;
          const old = o[k];
          o[k] = function (...args) {
            window.presentCounts[c]++;
            return old.apply(this, args);
          };
        }
      }, cpu);
      await ui.goto(url + (canvas ? '' : '?offscreen=1'));
      await ui.waitForFunction(() => window.sliceStudy && document.querySelector('#offset').oninput);
      if (!cpu) {
        await ui.selectOption('#mode', 'indirect');
        await ui.waitForFunction(() => window.presentCounts.indirect >= 2);
      }
      await ui.locator('#offset').fill('1.58');
      if (!cpu) {
        await ui.selectOption('#mode', 'fixed');
        await ui.waitForFunction(() => window.presentCounts.fixed >= 2);
      }
      const result = await ui.evaluate(() => ({
        mode: document.querySelector('#mode').value,
        disabled: document.querySelector('#measure').disabled,
        offset: document.querySelector('#offset').value,
        status: document.querySelector('#status').textContent,
        counts: window.presentCounts,
      }));
      if (
        result.counts.mapped !== 0 ||
        (cpu && result.counts.webgl === 0) ||
        result.mode !== (cpu ? 'cpu' : 'fixed') ||
        result.offset !== '1.58' ||
        result.disabled !== cpu ||
        errors.length
      )
        throw Error('Smoke: ' + JSON.stringify({ result, errors }));
      if (!cpu && process.argv.includes('--verify')) {
        await ui.getByRole('button', { name: 'Verify geometry' }).click();
        const download = ui.getByRole('link', { name: 'Download measurements' });
        await download.waitFor({ state: 'visible', timeout: 90_000 });
        result.verifiedCuts = await ui.evaluate(() => window.lastSliceStudy.verification.cases.length);
        result.projectionImages = await ui.evaluate(() => window.lastSliceStudy.verification.projections.length);
        if (result.verifiedCuts === 0 || result.projectionImages !== 16 || errors.length)
          throw Error('UI verification failed');
      }
      out.push(result);
      await ui.close();
    }
    await writeFile(process.env.RESULT || 'slice-smoke.json', JSON.stringify(out, null, 2) + '\n');
    console.log('UI switch/scrub and no-WebGPU CPU fallback passed', out);
  } else {
    await page.goto(url + '?audit');
    await page.waitForFunction(() => window.sliceStudy !== undefined);
    const opts = JSON.parse(process.env.STUDY_OPTIONS || '{}');
    if (process.argv.includes('--verify')) opts.verifyOnly = true;
    if (process.argv.includes('--reverse')) opts.reverse = true;
    const result = await page.evaluate((opts) => window.sliceStudy.run(opts), opts);
    if (process.argv.includes('--require-timestamps')) {
      const m = result.measurement;
      if (!m?.facts.timestampQuery || !m.method.profile) throw Error('GPU profiling unavailable or disabled');
      for (const row of [...m.runs, ...m.projectionRuns]) {
        const expected = row.mode === 'fixed' || row.mode === 'indirect' ? m.method.profile : 0;
        if (
          row.render.length !== m.method.profile || row.compute.length !== expected ||
          ![...row.compute, ...row.render].every(ms => Number.isFinite(ms) && ms >= 0)
        ) throw Error('Incomplete GPU profile for ' + [row.name, row.regime, row.mode].join('/'));
      }
    }
    let revision = null;
    try {
      const cwd = fileURLToPath(new URL('../../', import.meta.url));
      const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      revision = { head: git('rev-parse', 'HEAD'), dirty: !!git('status', '--porcelain') };
    } catch { /* A standalone build has no checkout metadata. */ }
    result.runner = { browser: browser.version(), softwareRequested: sw, options: opts, revision };
    await writeFile(process.env.RESULT || 'slice-results.json', JSON.stringify(result, null, 2) + '\n');
    console.log(
      'Verified',
      result.verification.cases.length,
      'cuts;',
      (result.measurement?.runs.length ?? 0) + (result.measurement?.projectionRuns.length ?? 0),
      'timing blocks;',
      result.verification.facts.adapter,
    );
    if (result.measurement) console.table(result.measurement.summary.map(r => ({
      fixture: r.name, work: r.regime, mode: r.mode,
      'CPU ms': r.cpu.median.toFixed(3), 'GPU ms': r.gpu.median.toFixed(3),
      'CPU p95': r.cpu.p95.toFixed(3), 'GPU p95': r.gpu.p95.toFixed(3),
      wins: r.wins + '/' + r.blocks, timing: r.misses.join(', ') || 'pass on this device',
    })));
  }
} finally {
  await browser?.close();
  server.close();
}
