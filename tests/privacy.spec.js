const { test, expect } = require('@playwright/test');

test.beforeEach(async ({ page }) => {
  await page.route('**/rest/v1/**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  );
  await page.addInitScript(() => {
    try { localStorage.setItem('borfu-tutorial', '1') } catch (e) {}
  });
});

async function expectPrivacy(page) {
  await expect(page.getByRole('heading', { name: 'Privacy' })).toBeVisible();
  await expect(page.locator('.privacy')).toContainText(/phone numbers are used only to contact and pay the winner/i);
  await expect(page.locator('.privacy')).toContainText(/never published and never sold/i);
  await expect(page.locator('.privacy')).toContainText(/no ads and no third-party trackers/i);
  await expect(page.locator('.privacy')).toContainText(/phone numbers and other contact data are deleted automatically after each cup/i);
  await expect(page.locator('.privacy')).toContainText(/30 days after the cup week ends/i);
  await expect(page.locator('.privacy')).toContainText(/90 days after payout/i);
  await expect(page.locator('.privacy')).toContainText(/deleted after 2 days/i);
  await expect(page.locator('.privacy')).toContainText(/last updated: 1 january 2027/i);
  await expect(page.locator('.privacy')).toContainText(/18 or older/i);
  await expect(page.locator('.card')).not.toContainText(/guardian/i);
  await expect(page.locator('.card')).not.toContainText(/TODO: contact/i);
  await expect(page.locator('.card')).not.toContainText(/how to ask for deletion/i);
  await expect(page.locator('.privacy-contact')).toHaveCount(0);
}

test('privacy is reachable from the main menu', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Privacy' }).click();
  await expectPrivacy(page);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Borfu', level: 1 })).toBeVisible();
});

test('privacy deep links open the notice', async ({ page }) => {
  await page.goto('/?privacy=1');
  await expectPrivacy(page);

  await page.goto('/privacy');
  await expectPrivacy(page);
});

test('cup entry and rules link to privacy and use 18+ wording', async ({ page }) => {
  await page.goto('/');
  await page.locator('.cup').getByRole('button', { name: 'Rules' }).click();
  await expect(page.getByRole('heading', { name: 'Weekly cup rules' })).toBeVisible();
  await expect(page.locator('.card')).toContainText(/sierra leone residents aged 18 or older only/i);
  await expect(page.locator('.card')).not.toContainText(/guardian/i);

  await page.locator('.rules').getByRole('button', { name: 'privacy notice' }).click();
  await expectPrivacy(page);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Weekly cup rules' })).toBeVisible();

  await page.getByRole('button', { name: 'Privacy', exact: true }).click();
  await expectPrivacy(page);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Weekly cup rules' })).toBeVisible();

  await page.evaluate(() => {
    S.streak = 2;
    S.ms = 2000;
    S.passes = [800, 1600];
    show('cup');
  });
  await expect(page.getByRole('heading', { name: 'Enter the weekly cup' })).toBeVisible();
  await expect(page.locator('.consent')).toContainText(/18 or older/i);
  await expect(page.locator('.consent')).not.toContainText(/guardian/i);
  await page.locator('.hint').getByRole('button', { name: 'Privacy', exact: true }).click();
  await expectPrivacy(page);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Enter the weekly cup' })).toBeVisible();
});
