import assert from 'node:assert/strict';

export async function checkConvexDuality(page, base) {
  await page.goto(base + 'index.html');
  const card = page.locator('a.card[href="./convex-duality.html"]');
  await card.scrollIntoViewIfNeeded();
  await card.locator('img').evaluate((img) => img.decode());
  await card.click();
  await page.waitForSelector('#primal g.selected');
  const text = (id) => page.locator('#' + id).textContent();
  const selected = async (id) => {
    assert.equal(await page.locator('#facet').inputValue(), String(id));
    for (const view of ['primal', 'polar'])
      assert.equal(
        await page.locator('#' + view + ' g.selected').getAttribute('data-pick'),
        String(id)
      );
    assert.match(await text('witness'), new RegExp('^Facet ' + (id + 1) + ' lies '));
  };
  const values = () =>
    Promise.all(['vK', 'vP', 'product', 'lk', 'lp', 'ck', 'cp', 'covK', 'covP'].map(text));
  await selected(0);
  await page.locator('#primal [data-pick="2"]').click();
  await selected(2);
  await page.locator('#polar [data-pick="4"]').click();
  await selected(4);
  await page.click('#next');
  await selected(5);
  const before = await values();
  assert.deepEqual(before.slice(0, 3), ['16.00000', '0.66667', '10.66667']);
  await page.locator('#stretch').press('End');
  const stretched = await values();
  assert.deepEqual(stretched.slice(0, 3), ['32.00000', '0.33333', '10.66667']);
  await page.locator('#shear').press('Home');
  await selected(5);
  const sheared = await values();
  assert.deepEqual(sheared.slice(0, 5), stretched.slice(0, 5));
  assert.deepEqual(sheared.slice(2, 5), before.slice(2, 5));
  assert.notEqual(sheared[5], stretched[5]);
  assert.notEqual(sheared[7], stretched[7]);
  const path = () => page.locator('#primal .active').getAttribute('d');
  const fixed = await path();
  await page.locator('#turn').press('End');
  assert.notEqual(await path(), fixed);
  assert.deepEqual(await values(), sheared);
  await page.reload();
  await page.waitForSelector('#primal g.selected');
  await selected(5);
  assert.deepEqual(await values(), sheared);
  assert.equal(await page.locator('#turn').inputValue(), '180');
  await page.click('#reset');
  assert.deepEqual(await values(), before);
  for (const [name, count, product] of [
    ['cube', 8, '10.66667'],
    ['cross', 16, '10.66667'],
    ['simplex', 5, '5.42535'],
    ['cell24', 24, '16.00000']
  ]) {
    await page.click('[data-shape="' + name + '"]');
    assert.equal(await page.locator('#primal g').count(), count);
    assert.equal(await page.locator('#polar g').count(), count);
    await page.click('#prev');
    await selected(count - 1);
    assert.equal(await text('product'), product);
    await page.locator('#stretch').press('Home');
    await page.locator('#shear').press('End');
    assert.equal(await text('product'), product);
    assert.ok(await page.locator('#error').isHidden());
    await page.click('#reset');
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('summary');
  await page.selectOption('#facet', '11');
  await selected(11);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.setViewportSize({ width: 1280, height: 880 });
  console.log(
    'Duality passed linked facet and polar picks, affine controls, measurements, reload and mobile layout.'
  );
}
