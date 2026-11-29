const { test, expect } = require('@playwright/test');

const IOS_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 ' +
  '(KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';

async function stubBoard(page) {
  await page.route('**/rest/v1/**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );
}

test('install prompt is offered and installs the app', async ({ page }) => {
  await stubBoard(page);
  await page.goto('/');

  await page.evaluate(() => {
    const evt = new Event('beforeinstallprompt');
    evt.prompt = () => { window.__prompted = true };
    evt.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(evt);
  });

  const block = page.locator('.install');
  await expect(block).toBeVisible();
  await expect(block).toContainText(/install borfu/i);

  await block.getByRole('button', { name: 'Install' }).click();
  await expect.poll(() => page.evaluate(() => window.__prompted)).toBe(true);
  await expect(page.locator('#toast')).toContainText(/installing borfu/i);
  await expect(page.locator('.install')).toHaveCount(0);
});

test('install prompt stays hidden when unavailable', async ({ page }) => {
  await stubBoard(page);
  await page.goto('/');
  await expect(page.locator('.install')).toHaveCount(0);
});

test('iOS shows Add to Home Screen instructions', async ({ browser }) => {
  const context = await browser.newContext({
    userAgent: IOS_UA,
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await stubBoard(page);
  await page.goto('/');

  const block = page.locator('.install');
  await expect(block).toBeVisible();
  await expect(block).toContainText(/home screen/i);

  await block.getByRole('button', { name: 'How to' }).click();
  await expect(page.locator('.card h2')).toHaveText('Install Borfu');
  await expect(page.locator('.steps')).toContainText(/Add to Home Screen/i);

  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.locator('.card h1')).toHaveText('Borfu');
  await context.close();
});
