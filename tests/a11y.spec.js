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

test('menu is a labelled dialog and receives focus', async ({ page }) => {
  await expect(page.locator('#ov')).toHaveAttribute('role', 'dialog');
  await expect(page.locator('#ov')).toHaveAttribute('aria-modal', 'true');
  await expect(page.locator('#cardtitle')).toHaveText('Borfu');
  await expect.poll(() => page.evaluate(() => document.activeElement.className)).toBe('card');

  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement.id)).toBe('cupinfo');
});

test('Escape closes sub-screens back to the menu', async ({ page }) => {
  await page.getByRole('button', { name: 'How to play' }).click();
  await expect(page.locator('#cardtitle')).toHaveText('How to play');
  await page.keyboard.press('Escape');
  await expect(page.locator('#cardtitle')).toHaveText('Borfu');

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.locator('#cardtitle')).toHaveText('Settings');
  await page.keyboard.press('Escape');
  await expect(page.locator('#cardtitle')).toHaveText('Borfu');
});

test('canvas and form inputs expose accessible names', async ({ page }) => {
  await expect(page.getByRole('img', { name: 'Borfu court' })).toBeVisible();

  await page.evaluate(() => {
    S.daily = false;
    S.target = 0;
    S.streak = 4;
    S.ms = 1200;
    over();
  });
  await expect(page.getByLabel('Nickname')).toBeVisible();

  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Play online' }).click();
  await page.getByRole('button', { name: 'Join a room' }).click();
  await expect(page.getByLabel('Room code')).toBeVisible();
});

test('the canvas stops redrawing while idle', async ({ page }) => {
  await page.evaluate(() => {
    window.__draws = 0;
    const base = draw;
    draw = () => { window.__draws++; base() };
  });
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => window.__draws)).toBeLessThanOrEqual(2);

  await page.setViewportSize({ width: 800, height: 600 });
  await expect.poll(() => page.evaluate(() => window.__draws)).toBeGreaterThan(0);
});
