const { test, expect } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

test.beforeEach(async ({ page }) => {
  await page.route('**/rest/v1/**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );
  await page.addInitScript(() => {
    try { localStorage.setItem('borfu-tutorial', '1') } catch (e) {}
  });
  await page.goto('/');
});

test('menu starts a solo run and pause works', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'Borfu', level: 1 })).toBeVisible();
  await expect(page.locator('#turn')).toBeHidden();
  await page.getByRole('button', { name: 'Play solo' }).click();
  await expect(page.locator('#pb')).toBeVisible();
  await expect(page.locator('#sc')).toHaveText('0');
  await page.keyboard.press('p');
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  await page.getByRole('button', { name: 'Resume' }).click();
  await expect(page.locator('#pb')).toBeVisible();
});

test('guide and settings return to the menu', async ({ page }) => {
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(page.getByRole('heading', { name: 'How to play' })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.getByRole('button', { name: 'Arrow pad' }).click();
  await expect(page.getByRole('button', { name: 'Joystick' })).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByRole('heading', { name: 'Borfu', level: 1 })).toBeVisible();
});

test('scoreboard renders an empty state', async ({ page }) => {
  await page.getByRole('button', { name: 'Scoreboard' }).click();
  await expect(page.getByRole('heading', { name: 'Scoreboard' })).toBeVisible();
  await expect(page.getByText('No scores yet. Be the first!')).toBeVisible();
});

test('PWA shortcuts open the right screen', async ({ page }) => {
  await page.goto('/?play=1');
  await expect(page.locator('#pb')).toBeVisible();
  await page.goto('/?board=1');
  await expect(page.getByRole('heading', { name: 'Scoreboard' })).toBeVisible();
});

test('main navigation has no page errors', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.getByRole('button', { name: 'How to play' }).click();
  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.keyboard.press('p');
  expect(errors).toEqual([]);
});

test('layout fits multiple viewports', async ({ page }) => {
  const sizes = [
    { width: 667, height: 375 },
    { width: 390, height: 844 },
    { width: 1440, height: 900 },
  ];
  const shots = path.resolve(__dirname, '..', 'test-results', 'screenshots');
  fs.mkdirSync(shots, { recursive: true });
  for (const size of sizes) {
    await page.setViewportSize(size);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Borfu', level: 1 })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.screenshot({ path: path.join(shots, `menu-${size.width}x${size.height}.png`), animations: 'disabled' });
  }
});
