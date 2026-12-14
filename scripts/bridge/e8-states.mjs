import assert from 'node:assert/strict';

export async function checkE8States(page, base) {
  const pin = page.locator('#pin');
  const partner = page.locator('#partner');
  const mode = (view) => page.locator('[data-mode="' + view + '"]').click();
  const pair = async () => [await pin.inputValue(), await partner.inputValue()];
  const key = () => new URL(page.url()).searchParams.get('root');
  const counts = () => page.locator('#legend em').allTextContents();
  await page.goto(base + 'e8-states.html?root=invalid');
  await page.waitForSelector('#legend button');
  assert.deepEqual(await counts(), ['1', '56', '126', '56', '1']);
  assert.equal(await pin.inputValue(), '1');
  const initial = key();
  await page.click('#opposite');
  const opposite = key();
  assert.notEqual(initial, opposite);
  await page.click('#opposite');
  // Pick the coral antipode on each canvas. Locate its centre using the
  // rendered dots so that this works across viewport and device scales.
  for (const name of ['parallel', 'perpendicular']) {
    const canvas = page.locator('#' + name);
    const position = await canvas.evaluate((c) => {
      const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let x = 0,
        y = 0,
        n = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] === 255 && pixels[i + 1] === 128 && pixels[i + 2] === 107) {
          x += (i / 4) % c.width;
          y += Math.floor(i / 4 / c.width);
          n++;
        }
      }
      return {
        x: ((x / n + 0.5) * c.clientWidth) / c.width,
        y: ((y / n + 0.5) * c.clientHeight) / c.height
      };
    });
    await canvas.click({ position });
    assert.equal(key(), opposite);
    await page.click('#opposite');
    assert.equal(key(), initial);
  }
  const picture = () => page.locator('#perpendicular').evaluate((c) => c.toDataURL());
  const before = await picture();
  const box = await page.locator('#parallel').boundingBox();
  await page.mouse.move(box.x + 120, box.y + 115);
  await page.mouse.down();
  await page.mouse.move(box.x + 165, box.y + 85, { steps: 4 });
  await page.mouse.up();
  assert.equal(key(), initial);
  assert.ok(before !== (await picture()));
  await page.click('#reset');
  assert.ok(before === (await picture()));
  for (let i = 0; i < 5; i++) {
    await page.locator('#legend button').nth(i).click();
    assert.equal(await page.locator('#distance').textContent(), 'd² = ' + (8 - 2 * i));
  }
  await mode('matrix');
  const gram = page.locator('#gram');
  await gram.click({ position: { x: 241, y: 61 } });
  assert.deepEqual(await pair(), ['31', '121']);
  await gram.press('ArrowDown');
  await gram.press('ArrowLeft');
  assert.deepEqual(await pair(), ['32', '120']);
  const state = await page.locator('#pair').textContent();
  await mode('packed');
  assert.deepEqual(await pair(), ['32', '120']);
  const selected = page.locator('#byteGrid button[aria-pressed="true"]');
  const code = parseInt(await selected.textContent(), 16);
  const v = Number(state.split(' = ')[1].replace('−', '-'));
  assert.equal(Math.floor(code / 25) - 2, v);
  assert.equal(await page.locator('#byteGrid button').count(), 80);
  await page.locator('#byteGrid button').last().click();
  await page.locator('#lanes button').first().click();
  assert.deepEqual(await pair(), ['32', '238']);
  await page.click('#swap');
  await page.reload();
  await selected.waitFor();
  assert.deepEqual(await pair(), ['238', '32']);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const view of ['packed', 'matrix', 'space']) {
    await mode(view);
    assert.deepEqual(await pair(), ['238', '32']);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
  console.log('Five E8 states passed both projected picks, 4D drag, matrix, packing and phone layout.');
}
