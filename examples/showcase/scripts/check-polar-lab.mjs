import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const url = new URL('../dist/polar-lab-offline.html', import.meta.url);
const browser = await chromium.launch({ executablePath: process.env.HOLOTOPE_CHROMIUM_PATH });
try {
  for (const width of [1150, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 820 }, offline: true });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('request', (req) => {
      if (req.url().startsWith('http')) errors.push(req.url());
    });
    const click = (selector) => p.locator(selector).click();
    const txt = (id) => p.locator('#' + id).textContent();
    const set = (id, val) =>
      p.locator('#' + id).evaluate((el, n) => {
        el.value = String(n);
        el.dispatchEvent(new Event('input'));
      }, val);
    await p.goto(url.href);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
    await click('#miss');
    assert.match(await txt('membership'), /Outside/);
    assert.match(await txt('feedback'), /Both dots fit/);
    assert.match(await txt('witness6'), /Polar generator .* > 1$/);
    await set('pt3', 0.5);
    assert.match(await txt('membership'), /Inside/);
    const point = await txt('source6'),
      gauge = await txt('gauge'),
      volume = await txt('volume0');
    await click('#pose [data-v="1"]');
    assert.equal(await txt('source6'), point);
    assert.equal(await txt('gauge'), gauge);
    assert.notEqual(await txt('volume0'), volume);
    const record = p.waitForEvent('download');
    await click('#save');
    const { view } = JSON.parse(await readFile(await (await record).path(), 'utf8'));
    assert.equal(view.lesson, 'space');
    assert.ok(view.generators.body.length > 36 && view.generators.polar.length > 36);
    assert.ok(Math.abs(view.gauge - 2.3 / 2.35) < 1e-10);
    const { side, index } = view.gaugeWitness;
    assert.equal(side, 'polar');
    const witness = view.generators[side].slice(index * 6, index * 6 + 6);
    assert.equal(
      witness.reduce((s, x, i) => s + x * view.point[i], 0),
      view.gauge
    );
    assert.ok((await txt('witness6')).startsWith('Polar generator ' + (index + 1) + ' ·'));
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
    for (const [i, value] of [...view.left.marker, ...view.right.marker].entries()) {
      const v = view.frame.slice(6 * i, 6 * i + 6).reduce((s, x, j) => s + x * view.point[j], 0);
      assert.ok(Math.abs(v - value) < 1e-10);
    }
    await click('#pose [data-v="0"]');
    await click('#origin');
    const c = p.locator('#link0');
    await c.scrollIntoViewIfNeeded();
    const b = await c.boundingBox();
    await p.mouse.click(b.x + b.width / 2 + 26, b.y + b.height / 2);
    assert.match(await txt('membership'), /boundary/);
    await click('#sweep');
    await p.waitForFunction(() => Number(document.querySelector('#value3').textContent) > 0.3);
    await click('#trace');
    assert.match(await txt('sweep'), /Sweep/);
    await set('progress', 60);
    const section = (await txt('slice0')).match(/section ([0-9.]+)/)[1];
    await click('#seeBody');
    assert.equal(await txt('volume0'), section);
    await click('#lesson [data-v=ellipses]');
    assert.equal(await txt('ratio'), '1.5414');
    const h = async (id) => Number(await txt(id));
    assert.ok(Math.abs(((await h('outerH')) / (await h('innerH'))) ** 2 - (await h('ratio'))) < 0.001);
    await click('#comparison [data-v=raw]');
    assert.ok((await h('innerH')) > (await h('outerH')));
    await click('#comparison [data-v=bound]');
    const box = await p.locator('#chart').boundingBox();
    await p.mouse.click(box.x + box.width / 2 + 50, box.y + box.height / 2 - 50);
    assert.equal(await txt('tipO'), '45°');
    await click('#lesson [data-v=proof]');
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width);
    const integral = await txt('liftV0');
    await set('progress', 0);
    assert.match(await txt('slice0'), /curve 0.0000/);
    assert.equal(await txt('liftV0'), integral);
    await click('#coordinate [data-v="0"]');
    assert.notEqual(await txt('liftV0'), integral);
    await click('#example [data-v=regular]');
    await set('cut', 400);
    assert.equal(await h('liftV0'), 64);
    assert.equal(await txt('checkV1'), await txt('liftV1'));
    const download = p.waitForEvent('download');
    await click('#save');
    const lifted = JSON.parse(await readFile(await (await download).path(), 'utf8'));
    assert.equal(lifted.family, 'regular');
    assert.equal(lifted.view.axis, 0);
    assert.ok(Math.abs(lifted.view.product - 256 / 45) < 1e-10);
    await click('#lesson [data-v=bodies]');
    assert.equal(await txt('tipO'), '45°');
    await click('#probe [data-v=Y]');
    await click('#body');
    assert.match(await txt('hint'), /Body facet (\d+) ↔ polar vertex \1 /);
    await click('#dual');
    assert.match(await txt('hint'), /Polar facet (\d+) ↔ body vertex \1 /);
    await click('#probe [data-v=min]');
    assert.equal(await txt('ratio'), '1.5414');
    await set('tip', 26);
    assert.notEqual(await txt('ratio'), '1.5414');
    const pending = p.waitForEvent('download');
    await click('#save');
    const data = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
    assert.ok(Math.min(...data.axisRatios) > data.ratios[0]);
    assert.equal(data.view.tip, 26);
    assert.equal(data.view.ratio.toFixed(4), await txt('ratio'));
    assert.equal(data.body.vertices.length, 4 * data.vertexSources.length);
    await click('#hold');
    const coords = await txt('coords');
    await set('shear', 65);
    await set('t', 211);
    assert.equal(await txt('coords'), coords);
    await set('shear', 0);
    await click('#hold');
    await click('#display [data-v=shadow]');
    await click('#family [data-v=regular]');
    for (const [n, label] of [
      [100, '16-cell'],
      [200, '24-cell'],
      [400, 'Tesseract']
    ]) {
      await set('t', n);
      assert.equal(await txt('name'), label);
    }
    await set('shear', 83);
    assert.equal(await txt('ratio'), '1.0000');
    await click('#reset');
    assert.equal(await txt('tO'), '2.35');
    assert.deepEqual(errors, []);
    await p.close();
    console.log('Offline polar lab passed at width', width);
  }
} finally {
  await browser.close();
}
