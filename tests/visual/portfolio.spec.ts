// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test, type Page } from '@playwright/test';

async function openFixture(page: Page) {
  // The original image is a stable reference for the animated renderer.
  await page.addInitScript(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: () => null,
    });
  });
  await page.goto('./');
  expect(
    await page.evaluate(async () => {
      const faces = await document.fonts.load('400 16px Manrope');
      await document.fonts.ready;
      return faces.some((face) => face.status === 'loaded');
    }),
  ).toBe(true);
  await expect(page.locator('.pr-row')).toHaveCount(37);
  await expect(page.locator('#motion-toggle')).toBeDisabled();
  await expect(page.locator('#living-painting')).toHaveAttribute(
    'data-motion',
    'fallback',
  );
}

for (const [name, width, height] of [
  ['desktop', 1440, 960],
  ['tablet', 768, 1024],
  ['mobile', 320, 800],
] as const) {
  test(`${name} layout with the static painting`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openFixture(page);
    const poster = page.locator('.night-painting');
    await poster.evaluate(async (image) => {
      if (!(image instanceof HTMLImageElement))
        throw new Error('Missing painting poster');
      await image.decode();
    });
    await expect(poster).toHaveCSS('opacity', '1');
    if (name === 'desktop') {
      await page.keyboard.press('Tab');
      await expect(page.locator('.skip-link')).toBeFocused();
    }
    await expect(page).toHaveScreenshot(`${name}.png`);
  });
}

test('archive controls and rows in unfiltered and filtered states', async ({
  page,
}) => {
  await openFixture(page);
  const controls = page.locator('.archive-controls');
  await controls.evaluate((element) => {
    element.scrollIntoView({ block: 'start' });
  });
  await expect(page.locator('.nav a[href="#contributions"]')).toHaveAttribute(
    'aria-current',
    'location',
  );
  await expect(page.locator('.pr-row:visible')).toHaveCount(37);
  await expect(page).toHaveScreenshot('archive-all.png');
  await controls.getByRole('button', { name: /^Documentation/ }).click();
  await expect(page.locator('#reset-filter')).toBeVisible();
  await page.mouse.move(0, 0);
  await expect(page).toHaveScreenshot('archive-filtered.png');
});

test('project details and benchmark explorer', async ({ page }) => {
  await openFixture(page);
  const details = page.locator('[data-open-project="semantix"]').first();
  const dialog = page.locator('#work-dialog');
  await details.click();
  await expect(dialog.getByRole('tab', { name: 'Overview' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.mouse.move(0, 0);
  await expect(dialog).toHaveScreenshot('project-details.png');
  await page.keyboard.press('Escape');
  await expect(details).toBeFocused();

  await page
    .getByRole('button', { name: /View benchmark results/ })
    .first()
    .click();
  await dialog.getByRole('button', { name: 'Device C' }).click();
  await dialog.getByRole('button', { name: /8 workers:/ }).click();
  await page.mouse.move(0, 0);
  await expect(dialog).toHaveScreenshot('benchmark-explorer.png');
});

test('About layout with the entire section in view', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1200 });
  await openFixture(page);
  const about = page.locator('#about');
  await about.evaluate((section) => {
    section.scrollIntoView({ block: 'center', behavior: 'instant' });
  });
  await about.locator('img').evaluate(async (image) => {
    if (!(image instanceof HTMLImageElement)) throw new Error('Missing avatar');
    await image.decode();
  });
  await expect(about).toHaveScreenshot('about-desktop.png');
});

test('closing quotation', async ({ page }) => {
  await openFixture(page);
  await expect(page.locator('.closing-inner')).toHaveScreenshot(
    'closing-quotation.png',
  );
});

test('project screenshot dialog and trigger focus', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openFixture(page);
  const opener = page.getByRole('button', { name: 'Inspect screenshot: PanganKita' });
  await opener.click();
  const dialog = page.locator('#project-lightbox');
  await dialog.locator('img').evaluate(async (image) => {
    if (!(image instanceof HTMLImageElement))
      throw new Error('Missing project screenshot');
    await image.decode();
  });
  await page.mouse.move(0, 0);
  await expect(dialog).toHaveScreenshot('screenshot-dialog.png');
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
});
