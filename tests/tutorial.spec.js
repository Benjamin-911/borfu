const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('**/rest/v1/**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );
  await page.goto('/');
});

test('first run shows the tutorial and skip starts the game', async ({ page }) => {
  await page.getByRole('button', { name: 'Play solo' }).click();
  await expect(page.locator('#tut')).toBeVisible();
  await expect(page.locator('#tutcap')).toContainText(/tap a teammate/i);
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.locator('#tut')).toBeHidden();
  await expect(page.locator('#pb')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('borfu-tutorial'))).toBe('1');

  await page.reload();
  await page.getByRole('button', { name: 'Play solo' }).click();
  await expect(page.locator('#tut')).toBeHidden();
});

test('tutorial demo hands over and walks through the steps', async ({ page }) => {
  test.setTimeout(60000);
  await page.getByRole('button', { name: 'Play solo' }).click();
  await expect(page.locator('#tutcap')).toContainText(/watch/i);
  await expect(page.locator('#tutcap')).toContainText(/your turn/i, { timeout: 15000 });

  // Pass from whichever teammate currently holds the ball.
  for (const key of ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft']) {
    await page.keyboard.press(key);
  }
  await expect(page.locator('#tutcap')).toContainText(/in a row/i, { timeout: 10000 });

  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('#tutcap')).toContainText(/defender/i);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.locator('#tutcap')).toContainText(/arrow keys/i);
  await page.getByRole('button', { name: "Let's play" }).click();

  await expect(page.locator('#tut')).toBeHidden();
  await expect(page.locator('#pb')).toBeVisible();
  await expect(page.locator('#sc')).toHaveText('0');
});

test('tutorial can be replayed from How to play', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('borfu-tutorial', '1'));
  await page.reload();
  await page.getByRole('button', { name: 'How to play' }).click();
  await page.getByRole('button', { name: 'Tutorial' }).click();
  await expect(page.locator('#tut')).toBeVisible();
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.locator('#pb')).toBeVisible();
});
