// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test } from '@playwright/test';

test('an empty category explains the available filters and supports reset', async ({
  page,
}) => {
  await page.route('**/', async (route) => {
    if (!route.request().isNavigationRequest()) {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    const html = (await response.text()).replaceAll(
      /data-categories="([^"]*)"/g,
      (_, categories: string) =>
        `data-categories="${categories
          .split(' ')
          .filter((category) => category !== 'code')
          .join(' ')}"`,
    );
    await route.fulfill({ response, body: html });
  });
  await page.goto('./');
  const rows = page.locator('.pr-row:visible');
  const all = page.locator('button[data-category="all"]');
  const count = await rows.count();
  expect(count).toBeGreaterThan(0);
  await page.locator('button[data-category="code"]').click();
  await expect(rows).toHaveCount(0);
  const empty = page.locator('#empty-results');
  await expect(empty).toContainText('Choose another category or clear the filters.');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(empty).toBeHidden();
  await expect(rows).toHaveCount(count);
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await expect(all).toBeFocused();
});
