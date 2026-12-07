import { expect, test } from '@playwright/test';

test('the built site supports narrow layouts, filtering, and Escape focus restoration', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 450 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hans Valerie.');
  await expect
    .poll(async () => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(320);
  await page
    .getByRole('group', { name: 'Filter contributions by category' })
    .getByRole('button', { name: /^Documentation/ })
    .click();
  await expect(page.locator('#results-status')).toContainText('merged PRs in');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  const inspect = page.getByRole('button', { name: 'Inspect screenshot: PanganKita' });
  await inspect.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const image = page.getByRole('dialog').locator('img');
  await expect
    .poll(async () => (await image.boundingBox())?.height ?? 1000)
    .toBeLessThan(450);
  await page.keyboard.press('Escape');
  await expect(inspect).toBeFocused();
});
