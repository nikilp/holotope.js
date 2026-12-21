import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const game = new URL('../dist/ecology-offline.html', import.meta.url);
const browser = await chromium.launch({
  executablePath: process.env.HOLOTOPE_CHROMIUM_PATH,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});

try {
  for (const width of [1040, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(game.href);
    if (await page.locator('#make').isVisible()) await page.locator('#make').click();
    await page.locator('#cut').waitFor({ state: 'visible' });

    // Hold the first crossing for a frame, even on a slow renderer. Skipping
    // straight to growth would miss the marker drawn when Luma reaches the pin.
    await page.evaluate(() => {
      for (let i = 0; i < 5; i++) document.querySelector('#step').click();
    });
    await page.locator('#run').click();
    await page.waitForFunction(() => Number(document.querySelector('#fed').textContent) > 0);
    assert.deepEqual(errors, []);
    console.log('Passed: playback through the reef cut and first delivery at width', width);
    await page.close();
  }
} finally {
  await browser.close();
}
