const { test, expect } = require('@playwright/test');

// These tests talk to the real Supabase project, so they are opt-in.
// Run with: ONLINE_TESTS=1 npx playwright test tests/online.spec.js
test.describe('online rooms', () => {
  test.skip(!process.env.ONLINE_TESTS, 'Set ONLINE_TESTS=1 to run online tests against Supabase.');

  test('host creates a room, guest joins, and a round starts', async ({ browser }) => {
    test.setTimeout(90000);
    const hostCtx = await browser.newContext();
    const guestCtx = await browser.newContext();
    const host = await hostCtx.newPage();
    const guest = await guestCtx.newPage();

    try {
      await host.goto('/');
      await host.getByRole('button', { name: 'Play online' }).click();
      await host.getByRole('button', { name: 'Create a room' }).click();

      const pill = host.locator('#ov .pill');
      await expect(pill).toBeVisible({ timeout: 20000 });
      const code = (await pill.textContent()).trim();
      expect(code).toMatch(/^[A-Z0-9]{5}$/);

      await guest.goto('/?room=' + code);
      await guest.getByRole('button', { name: 'Join room' }).click();

      await expect(host.getByText(/joined/i)).toBeVisible({ timeout: 20000 });
      await expect(guest.getByText(/Connected to/i)).toBeVisible({ timeout: 20000 });

      await host.getByRole('button', { name: 'One round each' }).click();
      await expect(host.getByRole('heading', { name: /Round 1 of 2/ })).toBeVisible({ timeout: 15000 });
      await expect(guest.getByRole('heading', { name: /Round 1 of 2/ })).toBeVisible({ timeout: 15000 });

      await host.getByRole('button', { name: 'Leave' }).click();
      await expect(guest.getByText(/friend left/i)).toBeVisible({ timeout: 15000 });
      await expect(guest.getByRole('button', { name: 'Try again' })).toBeVisible();
    } finally {
      await hostCtx.close();
      await guestCtx.close();
    }
  });
});
