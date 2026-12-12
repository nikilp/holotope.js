import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { verifyRoute } from './check-route.mjs';

export async function checkWalk(page, base, exportDir) {
  const url = base + 'poincare-walk.html';
  const read = (selector) => page.locator(selector).textContent();
  const word = () => read('#steps');
  const preset = (s) => page.locator('.presets [data-word="' + s + '"]').click();
  const save = async () => {
    await page.locator('summary').click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('#export').click()
    ]);
    const record = JSON.parse(await readFile(await download.path(), 'utf8'));
    if (exportDir) await download.saveAs(join(exportDir, download.suggestedFilename()));
    await page.locator('summary').click();
    return record;
  };
  await page.setViewportSize({ width: 1220, height: 900 });
  await page.goto(url);
  await page.locator('#markers circle').first().waitFor();
  assert.equal(await word(), 'ABab');
  assert.equal(await page.locator('#dots circle').count(), 120);
  const open = await save();
  assert.match(verifyRoute(open), /endpoint 36/);
  open.crossings[0].vertices[0] = -1;
  assert.throws(() => verifyRoute(open), /incorrect seam/);
  await page.locator('#steps button').first().click();
  assert.match(await read('#seam-title'), /out A, in a/);
  assert.equal(await page.locator('#gluing circle').count(), 10);
  await page.locator('#shorter').click();
  assert.equal(await word(), 'D');
  await page.locator('#clear').click();
  assert.equal(await page.locator('#gluing').isVisible(), false);
  const face = page.locator('#room [data-face="0"]');
  await face.press('Enter');
  await page.locator('#flip').click();
  await page.locator('#room [data-face="6"]').click();
  assert.equal(await word(), 'Aa');
  assert.match(await read('#verdict'), /returns/);
  await page.locator('#undo').click();
  assert.equal(await word(), 'A');
  await page.locator('#destination').selectOption('1');
  assert.equal((await word()).length, 5);
  await page.locator('#dots [data-cell="36"]').click();
  assert.equal(await word(), 'D');

  await preset('ABba');
  assert.match(verifyRoute(await save()), /2 checked moves/);
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value) => {
          window.copied = value;
        }
      }
    })
  );
  await page.locator('#share').click();
  const saved = await page.evaluate(() => window.copied);
  assert.equal(saved, url + '#v1.ABba');
  const turns = 'A'.repeat(10);
  await preset(turns);
  const circuit = await save();
  assert.match(verifyRoute(circuit), /checked moves/);
  circuit.moves.pop();
  assert.throws(() => verifyRoute(circuit), /incomplete/);
  await page.locator('#shorter').click();
  await page.locator('#next').click();
  assert.match(await read('#move'), /^1 \//);
  await page.locator('#frame').press('End');
  assert.match(await read('#move'), /0 edges left/);
  await page.locator('#leave').click();
  assert.equal(await word(), turns);
  await page.goto(saved);
  await page.waitForFunction(() => document.querySelector('#steps').textContent === 'ABba');
  await page.goto(url + '#v1.invalid');
  await page.waitForFunction(() =>
    document.querySelector('#notice').textContent.includes('Unrecognised')
  );
  assert.equal(await word(), 'ABab');

  const key = new URL(await page.locator('#root-link').getAttribute('href'), url).searchParams.get(
    'root'
  );
  await page.locator('#root-link').click();
  await page.locator('#coverLink').waitFor();
  assert.equal(await page.locator('#rootPin').inputValue(), key);
  await page.locator('#rootPin').selectOption({ index: 240 });
  assert.equal(await page.locator('#coverLink').isVisible(), false);
  await page.locator('#rootPin').selectOption(key);
  await page.locator('#coverLink').click();
  await page.locator('#steps button').first().waitFor();
  assert.equal(await word(), 'D');
  assert.equal(await page.locator('#destination').inputValue(), '36');

  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(url + '#v1.' + 'A'.repeat(32));
  await page.waitForFunction(() => document.querySelectorAll('#steps button').length === 32);
  assert.ok(await page.locator('#keys button').first().isDisabled());
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('#undo').click();
  await page.locator('#keys button').last().click();
  assert.equal(await word(), 'A'.repeat(31) + 'f');
  console.log(
    'Poincaré walk: picking, paired faces, presets, replay, JSON verification, E8 return and narrow layout passed.'
  );
}
