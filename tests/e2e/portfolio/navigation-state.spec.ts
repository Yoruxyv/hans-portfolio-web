// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test } from '@playwright/test';

test.use({ reducedMotion: 'reduce', viewport: { width: 1440, height: 1200 } });

test('navigation follows hash entry, reverse scrolling and both links to the hero', async ({
  page,
}) => {
  await page.goto('./#about');
  const current = page.locator('.nav [aria-current="location"]');
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAttribute('href', '#about');
  await page.locator('.brand').click();
  await expect(page).toHaveURL(/#top$/);
  await expect(current).toHaveCount(0);

  await page.locator('.nav a[href="#about"]').click();
  await expect(current).toHaveAttribute('href', '#about');
  await page.locator('.footer-to-top').click();
  await expect(current).toHaveCount(0);

  await page.locator('.nav a[href="#contributions"]').click();
  await expect(current).toHaveAttribute('href', '#contributions');
  await page.locator('#projects').evaluate((section) => {
    section.scrollIntoView();
  });
  await expect(current).toHaveAttribute('href', '#projects');
  await page.evaluate(() => {
    scrollTo(0, 0);
  });
  await expect(current).toHaveCount(0);
});

test('the later section wins when linked sections overlap the reading line', async ({
  page,
}) => {
  await page.goto('./#projects');
  const current = page.locator('.nav [aria-current="location"]');
  await expect(current).toHaveAttribute('href', '#projects');
  await page.locator('#contributions').evaluate((section) => {
    if (!(section instanceof HTMLElement))
      throw new Error('Missing contributions section');
    const projects = document.getElementById('projects');
    if (!projects) throw new Error('Missing projects section');
    const offset =
      projects.getBoundingClientRect().top - section.getBoundingClientRect().top;
    section.style.transform = 'translateY(' + String(offset) + 'px)';
    window.dispatchEvent(new Event('resize'));
  });
  await expect(current).toHaveCount(1);
  await expect(current).toHaveAttribute('href', '#contributions');
});
