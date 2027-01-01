const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('**/rest/v1/**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );
  await page.addInitScript(() => {
    try { localStorage.setItem('borfu-tutorial', '1') } catch (e) {}
  });
});

test('saved best score ignores corrupt localStorage values', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('borfu-best', '-5'));
  await page.reload();
  expect(await page.evaluate(() => S.best)).toBe(0);

  await page.evaluate(() => localStorage.setItem('borfu-best', '1e999'));
  await page.reload();
  expect(await page.evaluate(() => S.best)).toBe(1);

  await page.evaluate(() => localStorage.setItem('borfu-best', '3.7'));
  await page.reload();
  expect(await page.evaluate(() => S.best)).toBe(3);

  await page.evaluate(() => localStorage.setItem('borfu-best', 'Infinity'));
  await page.reload();
  expect(await page.evaluate(() => S.best)).toBe(0);
});

test('daily and weekly labels use Freetown time', async ({ page }) => {
  await page.goto('/');
  const keys = await page.evaluate(() => {
    const d = new Date('2027-01-04T02:00:00Z');
    return { day: dayKey(d), week: isoWeek(d) };
  });
  expect(keys.day).toBe('2027-01-04');
  expect(keys.week).toEqual({ year: 2027, week: 1 });
});

test('leaderboard streak values are escaped', async ({ page }) => {
  await page.route('**/rest/v1/**', route => {
    const url = route.request().url();
    const json = body => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.includes('cup_leaderboard')) return json([{ rank: 1, nickname: 'Angel', streak: '<img src=x>', tag: 'a3f1' }]);
    if (url.includes('cup_last_winner')) return json([{ nickname: 'Winner', streak: '<svg>', tag: 'bbbb' }]);
    return json([]);
  });
  await page.goto('/?board=1');
  await expect(page.locator('.lb')).toBeVisible();
  await expect(page.locator('.lb img')).toHaveCount(0);
  await expect(page.locator('.cup-win svg')).toHaveCount(0);
  await expect(page.locator('.lb')).toContainText('0');
});

test('a slow weekly scoreboard response does not replace the all-time tab', async ({ page }) => {
  await page.route('**/rest/v1/**', async route => {
    const url = route.request().url();
    const json = body => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.includes('cup_leaderboard')) {
      await new Promise(resolve => setTimeout(resolve, 1200));
      return json([{ rank: 1, nickname: 'Weekly', streak: 9, tag: '1111' }]);
    }
    if (url.includes('cup_last_winner')) return json([]);
    if (url.includes('/scores')) return json([{ nickname: 'Alltime', streak: 4 }]);
    return json([]);
  });
  await page.goto('/?board=1');
  await page.getByRole('button', { name: 'All time' }).click();
  await expect(page.locator('.lb')).toContainText('Alltime', { timeout: 5000 });
  await page.waitForTimeout(1400);
  await expect(page.locator('.lb')).toContainText('Alltime');
  await expect(page.locator('.lb')).not.toContainText('Weekly');
  await expect(page.getByRole('button', { name: 'All time' })).toHaveClass(/on/);
});

test('cup consent wording is 18+ only', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    S.streak = 2;
    S.ms = 2000;
    S.passes = [800, 1600];
    show('cup');
  });
  await expect(page.locator('.consent')).toContainText(/18 or older/i);
  await expect(page.locator('.consent')).toContainText(/sierra leone/i);
  await expect(page.locator('.consent')).toContainText(/accept the rules/i);
  await expect(page.locator('.consent')).not.toContainText(/guardian/i);
});

test('a failed run ticket is retried before cup submit', async ({ page }) => {
  let starts = 0;
  let submitted = null;
  await page.route('**/rest/v1/**', route => {
    const url = route.request().url();
    const json = body => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.includes('start_cup_run')) {
      starts += 1;
      if (starts === 1) return route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
      return json({ id: '11111111-1111-1111-1111-111111111111', token: 'b'.repeat(32), week: '2026-W53' });
    }
    if (url.includes('cup_note_attempt') || url.includes('cup_checkpoint') || url.includes('start_score_run')) return json({ ok: true });
    if (url.includes('submit_cup_score')) {
      submitted = route.request().postDataJSON();
      return json({ week: '2026-W53', best: 1, improved: true });
    }
    if (url.includes('cup_leaderboard') || url.includes('cup_last_winner')) return json([]);
    return json([]);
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
  expect(starts).toBeGreaterThan(1);
  expect(submitted).not.toBeNull();
  expect(submitted.p_token).toBe('b'.repeat(32));
});

test('online messages from an unknown sender are ignored', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(() => {
    const peer = 'a'.repeat(32);
    N = {
      code: 'ABCDE', host: true, idx: 0, peer: 'Friend', peerTok: peer, tok: 'b'.repeat(32),
      names: ['Host', 'Friend'], rounds: 1, round: 0, tot: [0, 0], done: -1, lastS: 0, lastP: 0,
      rx: Date.now(), pt: 0, goAt: 0, t0: Date.now(),
    };
    S.mode = 'net';
    S.state = 'lobby';
    netRecv({ t: 'hi', n: 'Intruder', h: 0, k: 'c'.repeat(32) });
    const afterHi = N.peer;
    S.state = 'play';
    S.auth = false;
    S.streak = 2;
    netRecv({ t: 'end', r: 0, s: 999, k: 'c'.repeat(32) });
    const afterEnd = { done: N.done, tot: N.tot.slice() };
    netRecv({ t: 'bye', k: 'c'.repeat(32) });
    return { afterHi, afterEnd, state: S.state, code: genCode() };
  });
  expect(result.afterHi).toBe('Friend');
  expect(result.afterEnd.done).toBe(-1);
  expect(result.afterEnd.tot).toEqual([0, 0]);
  expect(result.state).toBe('play');
  expect(result.code).toMatch(/^[A-HJ-NP-Z2-9]{5}$/);
});

test('the dev server refuses dotfiles', async ({ request }) => {
  const res = await request.get('/.git/config');
  expect(res.status()).toBe(403);
  const app = await request.get('/app.js');
  expect(app.ok()).toBe(true);
});

test('the service worker does not cache errors or replace scripts with HTML', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
    return !!reg;
  });
  const missing = await page.evaluate(async () => {
    const res = await fetch('/definitely-missing-borfu.js');
    return { status: res.status, type: res.headers.get('content-type') || '' };
  });
  expect(missing.status).toBe(404);
  expect(missing.type).not.toMatch(/text\/html/);
});
