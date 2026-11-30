const fs = require('fs');
const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('**/rest/v1/**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );
  await page.addInitScript(() => {
    try { localStorage.setItem('borfu-tutorial', '1') } catch (e) {}
  });
  await page.goto('/');
});

async function endRun(page, streak = 12) {
  await page.evaluate(n => {
    S.streak = n;
    S.best = 14;
    S.name = 'Angel';
    S.ms = n * 300;
    over();
  }, streak);
}

test('share screen renders a generated result card', async ({ page }) => {
  await endRun(page);
  await page.getByRole('button', { name: 'Share streak' }).click();

  await expect(page.locator('.card h2')).toHaveText('Share your streak');
  const img = page.locator('#cardimg');
  await expect(img).toBeVisible();
  await expect(img).toHaveAttribute('src', /^data:image\/jpeg;base64,/);
  await expect.poll(() => img.evaluate(el => el.complete && el.naturalWidth)).toBe(1080);
  expect(await img.evaluate(el => el.naturalHeight)).toBe(1080);

  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.locator('.card h2')).toHaveText('A touch am!');
});

test('save image downloads a card named for the streak', async ({ page }) => {
  await endRun(page, 21);
  await page.getByRole('button', { name: 'Share streak' }).click();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save image' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('borfu-streak-21.jpg');
  expect(fs.statSync(await file.path()).size).toBeGreaterThan(5000);
  await expect(page.locator('#toast')).toContainText(/card saved/i);
});

test('share sends the card file when the browser supports it', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'canShare', { configurable: true, value: () => true });
    Object.defineProperty(Navigator.prototype, 'share', {
      configurable: true,
      value: async data => {
        const file = (data.files || [])[0];
        window.__share = {
          name: file && file.name,
          type: file && file.type,
          size: file && file.size,
          text: data.text,
          url: data.url,
        };
      },
    });
  });
  await page.reload();
  await endRun(page, 7);
  await page.getByRole('button', { name: 'Share streak' }).click();
  await page.getByRole('button', { name: 'Share' }).click();

  await expect.poll(() => page.evaluate(() => window.__share), { timeout: 15000 }).toBeTruthy();
  const shared = await page.evaluate(() => window.__share);
  expect(shared.name).toBe('borfu-streak-7.jpg');
  expect(shared.type).toBe('image/jpeg');
  expect(shared.size).toBeGreaterThan(5000);
  expect(shared.text).toContain('streak of 7');
  expect(shared.url).toContain('?beat=7');
});
