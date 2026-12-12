import assert from 'node:assert/strict';

// The editor owns the slice; an event can change it between frames. Exercise
// the actual pointer path, with no public testing hooks on the page.
export async function checkBridge(browser, base) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 800 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype;
    const original = proto.bufferSubData;
    window.uploads = 0;
    proto.bufferSubData = function (target, ...rest) {
      if (target === this.ARRAY_BUFFER) window.uploads++;
      return original.call(this, target, ...rest);
    };
  });
  const settle = () => page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
  });
  const reset = () => page.evaluate(() => {
    document.getElementById('reset').click();
    document.getElementById('pause').click();
  });
  const value = id => page.locator('#' + id).textContent();
  try {
    await page.goto(base + 'dimension-bridge.html');
    await page.waitForFunction(() => window.uploads > 0);
    await reset();
    await settle();
    await page.evaluate(() => document.getElementById('guidedTrace').click());
    await settle();
    const edge = await value('traceSource');
    assert.match(edge, /source edge/);
    const before = await page.evaluate(() => window.uploads);
    await settle();
    assert.equal(await page.evaluate(() => window.uploads), before);
    await page.locator('#edgeParameter').evaluate(input => {
      input.value = '0.735';
      input.dispatchEvent(new Event('input'));
    });
    await settle();
    assert.match(await value('traceSource'), /t 0\.7350/);
    assert.ok(await page.evaluate(() => window.uploads) > before);

    await reset();
    assert.equal(await value('traceTitle'), 'Select any representation');
    await settle();
    // Aim near the middle of the right-hand solid at the reset pose.
    const changeOnClick = async offset => {
      await page.evaluate(offset => {
        document.querySelector('#app canvas').addEventListener('pointerup', () => {
          const input = document.getElementById('sliceOffset');
          input.value = String(offset);
          input.dispatchEvent(new Event('input'));
        }, { once: true, capture: true });
      }, offset);
      assert.ok(await page.evaluate(() => document.elementFromPoint(977, 403)?.matches('#app canvas')));
      await page.mouse.click(977, 403);
    };
    await changeOnClick(2.4);
    assert.equal(await value('traceTitle'), 'Select any representation');
    await settle();
    await changeOnClick(0.12); // empty -> full, pick in the same event
    assert.match(await value('traceTitle'), /Exact section/);
    const cell = await value('traceSource');
    assert.match(cell, /3-cell/);
    await reset();
    await changeOnClick(0.12);
    assert.equal(await value('traceSource'), cell);
    await settle();
    const idle = await page.evaluate(() => window.uploads);
    await page.mouse.move(505, 329);
    await page.mouse.down();
    await page.mouse.move(551, 312, { steps: 4 });
    await page.mouse.up();
    await settle();
    assert.equal(await page.evaluate(() => window.uploads), idle);
    assert.equal(await value('traceSource'), cell);
    assert.deepEqual(errors, []);
  } finally {
    await page.close();
  }
}
