import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 320, height: 800 }, reducedMotion: 'reduce' });

test('switches languages and restores focus when closing the selector', async ({
  page,
}) => {
  await page.goto('./');
  const selector = page.locator('#language-selector');
  const summary = selector.locator('summary');
  await expect(
    page.locator('.github-link + #motion-toggle + #language-selector'),
  ).toBeVisible();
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

for (const [locale, path] of [
  ['en', './'],
  ['id', 'id/'],
  ['zh-Hans', 'zh/'],
] as const) {
  test(`${locale} navigation and content fit a 320px viewport`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await page.evaluate(async () => document.fonts.ready.then(() => undefined));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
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
    await selector.locator('summary').click();
    await expect(selector.locator('[aria-current="page"]')).toBeVisible();
    const box = await selector.locator('ul').boundingBox();
    expect(box).not.toBeNull();
    if (!box) throw new Error('The language selector did not open.');
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(320);
    const report = await new AxeBuilder({ page })
      .include('#site-header')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(report.violations).toEqual([]);
  });
}
