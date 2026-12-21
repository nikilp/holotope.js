import assert from 'node:assert/strict';

export async function checkMeasurementLab(page, base) {
  const previous = page.viewportSize();
  await page.setViewportSize({ width: 1280, height: 880 });
  if (base) {
    await page.goto(base + 'index.html');
    const card = page.locator('a.card[href="./measure-4d.html"]');
    await card.scrollIntoViewIfNeeded();
    await card.locator('img').evaluate((img) => img.decode());
    await card.click();
  }
  const text = (selector) => page.locator(selector).textContent();
  const section = page.locator('#sectionView');
  const selected = async () => {
    const id = await section.getAttribute('data-facet');
    assert.equal(await text('#facetTag'), 'Facet ' + id);
    assert.equal(await text('#vertexTag'), 'Vertex ' + id);
    return id;
  };
  await page.waitForSelector('#sectionView[data-triangles]');
  await section.click();
  const id = await selected();
  assert.match(await text('#lineage'), /^Triangle \d+ → Tet \d+ → Facet \d+ ↔ Vertex \d+$/);
  assert.match(await text('#support'), /x · y/);
  const height = page.locator('#height');
  await height.press('End');
  assert.equal(await section.getAttribute('data-triangles'), '0');
  assert.equal(await selected(), id);
  assert.equal(await text('#liveVolume'), 'V₃ = 0.0000');
  await page.click('#locate');
  assert.ok(Number(await section.getAttribute('data-hits')) > 0);
  assert.equal(await selected(), id);
  await page.click('#next');
  assert.notEqual(await selected(), id);
  await page.click('#prev');
  assert.equal(await selected(), id);
  const heightBefore = await height.inputValue();
  await page.click('#graph');
  assert.notEqual(await height.inputValue(), heightBefore);
  const paused = await height.inputValue();
  await page.click('#play');
  await page.waitForFunction(
    (before) => document.querySelector('#height').value !== before,
    paused
  );
  await page.click('#play');
  assert.equal(await page.locator('#play').getAttribute('aria-pressed'), 'false');
  await page.click('#reset');
  await page.click('#align');
  assert.equal(await text('#liveVolume'), 'V₃ = 8.0000');
  await page.click('#swap');
  assert.equal(await text('#liveVolume'), 'V₃ = 1.3333');
  await page.click('#swap');
  const volumes = () => page.locator('#results tr:first-child td').allTextContents();
  assert.deepEqual(await volumes(), ['By slices', '16.000000', '0.666667']);
  await page.locator('#stretch').press('End');
  await page.locator('#shear').press('Home');
  assert.deepEqual(await volumes(), ['By slices', '32.000000', '0.333333']);
  assert.equal(await text('#product'), '10.666667');
  await page.setViewportSize({ width: 390, height: 844 });
  for (const shape of ['cross', 'simplex', 'cell24', 'cube']) {
    await page.click('[data-shape="' + shape + '"]');
    assert.equal(await text('#status'), '✓ Matched');
    assert.equal(
      await page.locator('[data-shape][aria-pressed=true]').getAttribute('data-shape'),
      shape
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      true
    );
    await selected();
  }
  if (previous) await page.setViewportSize(previous);
}
