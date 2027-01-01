const { test, expect } = require('@playwright/test');

const WEEK = '2026-W49';
const RUN = '11111111-1111-1111-1111-111111111111';

async function mockApi(page, rows = [], opts = {}) {
  await page.route('**/rest/v1/**', route => {
    const url = route.request().url();
    const json = body => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.includes('start_cup_run')) {
      if (opts.startMissing) {
        return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Could not find the function' }) });
      }
      return json({ id: RUN, token: 'a'.repeat(32), week: WEEK, min_ms_pass: 550 });
    }
    if (url.includes('submit_cup_score')) {
      if (opts.onSubmit) opts.onSubmit(route.request().postDataJSON());
      if (opts.submitStatus === 426) {
        return route.fulfill({ status: 426, contentType: 'application/json', body: JSON.stringify({ message: 'update required' }) });
      }
      return json({ week: WEEK, best: 1, improved: true });
    }
    if (url.includes('cup_leaderboard')) return json(rows);
    if (url.includes('cup_last_winner')) return json([]);
    return json([]);
  });
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    try { localStorage.setItem('borfu-tutorial', '1') } catch (e) {}
  });
});

test('menu shows the weekly cup and opens the rules', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');

  const cup = page.locator('.cup').first();
  await expect(cup).toContainText(/weekly cup/i);
  await expect(cup).toContainText(/7-day internet bundle/i);

  await cup.getByRole('button', { name: 'Rules' }).click();
  await expect(page.getByRole('heading', { name: 'Weekly cup rules' })).toBeVisible();
  await expect(page.locator('.card')).toContainText(/free to enter\. no purchase necessary/i);
  await expect(page.locator('.card')).toContainText(/7-day internet bundle/i);
  await expect(page.locator('.card')).toContainText(/one entry per phone number per week/i);
});

test('rules deep link opens the cup rules', async ({ page }) => {
  await mockApi(page);
  await page.goto('/?rules=1');

  await expect(page.getByRole('heading', { name: 'Weekly cup rules' })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Borfu', level: 1 })).toBeVisible();
});

test('scoreboard weekly tab shows the prize and empty state', async ({ page }) => {
  await mockApi(page);
  await page.goto('/?board=1');

  await expect(page.getByRole('heading', { name: 'Scoreboard' })).toBeVisible();
  await expect(page.locator('.card')).toContainText(/top this week and win a 7-day internet bundle/i);
  await expect(page.getByText('No scores yet. Be the first!')).toBeVisible();
});

test('a run can enter the cup and lands on the weekly board', async ({ page }) => {
  await mockApi(page, [{ rank: 1, nickname: 'Angel', streak: 1 }]);
  await page.goto('/?play=1');

  await expect(page.locator('#pb')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#sc')).toHaveText('1', { timeout: 5000 });

  await expect(page.getByRole('heading', { name: 'A touch am!' })).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.cup')).toContainText(/win a 7-day internet bundle/i);

  await page.locator('.cup').getByRole('button', { name: 'Enter' }).click();
  await expect(page.getByRole('heading', { name: 'Enter the weekly cup' })).toBeVisible();

  await page.getByLabel('Nickname').fill('Angel');
  await page.getByLabel('Phone number').fill('076123456');
  await page.getByLabel(/accept the rules/i).check();
  await page.getByRole('button', { name: 'Enter', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Scoreboard' })).toBeVisible();
  await expect(page.locator('.lb')).toContainText('Angel');
});

test('cup entry sends a run ticket, device, and app version', async ({ page }) => {
  let submitted = null;
  await mockApi(page, [{ rank: 1, nickname: 'Angel', streak: 1, tag: 'a3f1' }], { onSubmit: body => { submitted = body; } });
  await page.goto('/?play=1');

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('heading', { name: 'A touch am!' })).toBeVisible({ timeout: 20000 });
  await page.locator('.cup').getByRole('button', { name: 'Enter' }).click();

  await page.getByLabel('Nickname').fill('Angel');
  await page.getByLabel('Phone number').fill('076123456');
  await page.getByLabel(/accept the rules/i).check();
  await page.getByRole('button', { name: 'Enter', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Scoreboard' })).toBeVisible();
  expect(submitted).not.toBeNull();
  expect(submitted.p_run).toBe(RUN);
  expect(submitted.p_device).toBeTruthy();
  expect(submitted.p_ver).toBe(3);
  expect(submitted.p_token).toBe('a'.repeat(32));
  expect(Array.isArray(submitted.p_passes)).toBe(true);
  expect(submitted.p_agree).toBe(true);
  await expect(page.locator('.lb')).toContainText('#a3f1');
});

test('a missing run endpoint falls back to the legacy cup payload', async ({ page }) => {
  let submitted = null;
  await mockApi(page, [{ rank: 1, nickname: 'Angel', streak: 1, tag: 'a3f1' }], {
    startMissing: true,
    onSubmit: body => { submitted = body; },
  });
  await page.goto('/?play=1');

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('heading', { name: 'A touch am!' })).toBeVisible({ timeout: 20000 });
  await page.locator('.cup').getByRole('button', { name: 'Enter' }).click();

  await page.getByLabel('Nickname').fill('Angel');
  await page.getByLabel('Phone number').fill('076123456');
  await page.getByLabel(/accept the rules/i).check();
  await page.getByRole('button', { name: 'Enter', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Scoreboard' })).toBeVisible();
  expect(submitted).not.toBeNull();
  expect(submitted.p_run).toBeUndefined();
  expect(submitted.p_device).toBeUndefined();
  expect(submitted.p_streak).toBe(1);
});

test('a stale cup entry asks the player to refresh', async ({ page }) => {
  await mockApi(page, [], { submitStatus: 426 });
  await page.goto('/?play=1');

  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('heading', { name: 'A touch am!' })).toBeVisible({ timeout: 20000 });
  await page.locator('.cup').getByRole('button', { name: 'Enter' }).click();

  await page.getByLabel('Nickname').fill('Angel');
  await page.getByLabel('Phone number').fill('076123456');
  await page.getByLabel(/accept the rules/i).check();
  await page.getByRole('button', { name: 'Enter', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Enter the weekly cup' })).toBeVisible();
  await expect(page.locator('.card')).toContainText(/refresh the app/i);
});

test('cup entry rejects a bad phone number', async ({ page }) => {
  await mockApi(page);
  await page.goto('/?play=1');
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('heading', { name: 'A touch am!' })).toBeVisible({ timeout: 20000 });

  await page.locator('.cup').getByRole('button', { name: 'Enter' }).click();
  await page.getByLabel('Nickname').fill('Angel');
  await page.getByLabel('Phone number').fill('123');
  await page.getByLabel(/accept the rules/i).check();
  await page.getByRole('button', { name: 'Enter', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Enter the weekly cup' })).toBeVisible();
  await expect(page.locator('#toast')).toContainText(/valid phone/i);
});
