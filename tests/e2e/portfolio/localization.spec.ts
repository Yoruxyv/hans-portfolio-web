// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' });

test('switches languages and restores focus when closing the selector', async ({
  page,
}) => {
  await page.goto('./');
  const selector = page.locator('#language-selector');
  const summary = selector.locator('summary');
  await expect(page.locator('.github-link + #language-selector')).toBeVisible();
  await expect(page.locator('#site-header :is(#motion-toggle,#listen)')).toHaveCount(0);
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(selector).toHaveAttribute('open', '');
  await page.keyboard.press('Tab');
  await expect(selector.getByRole('link', { name: 'English' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(summary).toBeFocused();
  await expect(selector).not.toHaveAttribute('open', '');

  await page.keyboard.press('Space');
  await selector.getByRole('link', { name: 'Bahasa Indonesia' }).press('Enter');
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(selector.locator('summary span')).toHaveText('ID');
  await expect(page.locator('#projects-title')).toContainText('buatan saya');
  await page.locator('button[data-category="code"]').click();
  await expect(page.locator('#results-status')).toContainText('repositori');
  await expect(page.locator('#results-status')).not.toContainText('merged PRs');
});

for (const [locale, path, label] of [
  ['en', './', 'Source'],
  ['id', 'id/', 'Kode sumber'],
  ['zh-Hans', 'zh/', '源代码'],
] as const) {
  test(`${locale} navigation and content fit a 320px viewport`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await page.evaluate(async () => document.fonts.ready.then(() => undefined));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    const source = page.locator('#site-header .github-link');
    await expect(source).toHaveAccessibleName(label);
    const repository = 'https://github.com/Yoruxyv/yoruxyv-portfolio-web';
    const revision =
      process.env.PORTFOLIO_SOURCE_REVISION ?? process.env.VERCEL_GIT_COMMIT_SHA;
    const pinned = revision && /^[a-f0-9]{40}$/.test(revision);
    await expect(source).toHaveAttribute(
      'href',
      pinned ? repository + '/tree/' + revision : repository,
    );
    await expect(page.locator('.footer-legal a')).toHaveAttribute(
      'href',
      repository + '/blob/' + (pinned ? revision : 'main') + '/docs/licensing.md',
    );
    await expect(source.locator('svg[aria-hidden="true"]')).toBeVisible();
    await expect(
      page.locator('#about').getByRole('link', { name: 'GitHub', exact: true }),
    ).toHaveAttribute('href', 'https://github.com/Yoruxyv');
    const initialFonts = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .filter(
          (entry): entry is PerformanceResourceTiming =>
            entry instanceof PerformanceResourceTiming && entry.name.endsWith('.woff2'),
        )
        .map(({ name, encodedBodySize }) => ({ name, encodedBodySize })),
    );
    expect(initialFonts).toHaveLength(1);
    expect(initialFonts[0]?.name).toContain(
      locale === 'zh-Hans' ? 'noto-sans-sc-portfolio.' : 'manrope-variable.',
    );
    expect(initialFonts[0]?.encodedBodySize).toBeGreaterThan(0);
    expect(initialFonts[0]?.encodedBodySize).toBeLessThanOrEqual(74 * 1024);
    const selector = page.locator('#language-selector');
    expect(
      await selector.locator('summary span').evaluate((label) => {
        const range = document.createRange();
        range.selectNodeContents(label);
        return range.getClientRects().length;
      }),
    ).toBe(1);
    await selector.locator('summary').click();
    await expect(selector.locator('[aria-current="page"]')).toBeVisible();
    const box = await selector.locator('ul').boundingBox();
    expect(box).not.toBeNull();
    if (!box) throw new Error('The language selector did not open.');
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    const report = await new AxeBuilder({ page })
      .include('#site-header')
      .include('.painting-tools')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(report.violations).toEqual([]);
  });
}
