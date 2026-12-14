import assert from 'node:assert/strict';

export async function checkParallelSections(page, base) {
  const response = await page.goto(base + 'parallel-sections.html');
  assert.equal(response?.status(), 200);
  const grid = page.locator('#grid');
  const count = (n) => page.locator('[data-count="' + n + '"]').click();
  const canvas = page.locator('.tile canvas');
  const stats = () => grid.evaluate((g) => [Number(g.dataset.transforms), Number(g.dataset.marches)]);
  const pin = () => page.locator('#owner').inputValue();
  await page.waitForSelector('.tile canvas');
  assert.equal(await canvas.count(), 8);
  assert.deepEqual(await stats(), [1, 8]);
  assert.equal(await grid.getAttribute('data-shared-passes'), '1');
  const first = await pin();
  // A real hit in a section outside the original pin's height range.
  await canvas.first().click();
  const id = await pin();
  assert.notEqual(id, first);
  assert.match(await page.locator('#hits').innerText(), /^[1-8] \/ 8/);
  const box = await canvas.first().boundingBox();
  const image = () => canvas.first().evaluate((c) => c.toDataURL());
  const before = await image();
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.72, box.y + box.height * 0.6, { steps: 3 });
  await page.mouse.up();
  assert.ok(before !== (await image()));
  assert.deepEqual(await stats(), [1, 8]);
  assert.equal(await pin(), id);
  await count(1);
  assert.equal(await grid.getAttribute('data-shared-passes'), '1');
  await page.locator('#center').fill('1.05');
  assert.equal(await page.locator('.tile.empty').count(), 1);
  assert.equal(await pin(), id);
  await page.click('#focus');
  assert.equal(await page.locator('#hits').innerText(), '1 / 1 cuts');
  assert.equal((await stats())[0], 1);
  await count(4);
  await page.locator('#turn').fill('-57');
  assert.equal((await stats())[0], 2);
  assert.ok(Number(await grid.getAttribute('data-shared-passes')) > 1);
  await count(8);
  assert.equal(await pin(), id);
  await page.click('#play');
  await page.waitForFunction(
    (v) => document.querySelector('#center').value !== v,
    await page.locator('#center').inputValue()
  );
  await page.click('#play');
  assert.equal(await page.locator('#play').getAttribute('aria-pressed'), 'false');
  for (const body of ['16', '120']) {
    await page.selectOption('#body', body);
    assert.ok((await page.locator('.tile:not(.empty)').count()) > 0);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#reset');
  assert.equal(await pin(), first);
  assert.equal(await canvas.count(), 8);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  console.log(
    'Parallel sections passed picking, orbit reuse, hidden cuts, pin recovery, sweep and mobile layout.'
  );
}
