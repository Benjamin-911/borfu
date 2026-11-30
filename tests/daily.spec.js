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

test('daily challenge is deterministic and starts a daily run', async ({ page }) => {
  const targets = await page.evaluate(() => [dailyTarget(), dailyTarget()]);
  expect(targets[0]).toBe(targets[1]);
  expect(targets[0]).toBeGreaterThanOrEqual(8);
  expect(targets[0]).toBeLessThanOrEqual(22);

  const block = page.locator('.daily');
  await expect(block).toBeVisible();
  await expect(block).toContainText(/daily challenge/i);
  await expect(block).toContainText(new RegExp(`reach ${targets[0]} passes`, 'i'));

  await block.getByRole('button', { name: 'Play' }).click();
  await expect(page.locator('#pb')).toBeVisible();
  await expect(page.locator('#bs')).toContainText(`Daily ${targets[0]}`);
  expect(await page.evaluate(() => ({ daily: S.daily, target: S.target, state: S.state })))
    .toEqual({ daily: true, target: targets[0], state: 'play' });
});

test('completing the daily challenge records the best and marks the menu', async ({ page }) => {
  const target = await page.evaluate(() => {
    startDaily();
    return S.target;
  });

  await page.evaluate(t => {
    S.streak = t;
    S.ms = t * 300;
    over();
  }, target);

  await expect(page.locator('.card')).toContainText(/daily challenge complete/i);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('borfu-daily')));
  expect(saved.best).toBe(target);
  expect(saved.done).toBe(true);

  await page.getByRole('button', { name: 'Menu' }).click();
  const block = page.locator('.daily');
  await expect(block).toHaveClass(/done/);
  await expect(block).toContainText(/complete/i);
});

test('retrying a daily run keeps the daily mode and target', async ({ page }) => {
  const target = await page.evaluate(() => {
    startDaily();
    S.streak = 3;
    S.ms = 900;
    over();
    return S.target;
  });

  await page.getByRole('button', { name: 'Retry' }).click();
  await expect(page.locator('#pb')).toBeVisible();
  expect(await page.evaluate(() => ({ daily: S.daily, target: S.target, streak: S.streak })))
    .toEqual({ daily: true, target, streak: 0 });
});

test('weekly best and season label update after a solo run', async ({ page }) => {
  await page.evaluate(() => {
    S.daily = false;
    S.target = 0;
    S.mode = 'one';
    reset();
    S.streak = 11;
    S.ms = 3300;
    over();
  });

  const week = await page.evaluate(() => JSON.parse(localStorage.getItem('borfu-week')));
  expect(week.best).toBe(11);

  await page.getByRole('button', { name: 'Menu' }).click();
  const season = page.locator('.seasonline');
  await expect(season).toContainText(/Season \d+/);
  await expect(season).toContainText(/your best 11/);
});

test('scoreboard shows the current season and week range', async ({ page }) => {
  await page.getByRole('button', { name: 'Scoreboard' }).click();
  await expect(page.locator('.eyebrow')).toHaveText(/Season \d+/);
  await expect(page.locator('.card')).toContainText(/resets Monday/);
  await expect(page.locator('.seg')).toContainText(/this week/i);
});
