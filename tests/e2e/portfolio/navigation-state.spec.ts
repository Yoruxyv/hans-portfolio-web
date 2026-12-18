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

test('navigation includes the top edge and excludes the bottom edge at fractional positions', async ({
  page,
}) => {
  await page.goto('./#projects');
  await expect(page.locator('.nav [aria-current="location"]')).toHaveAttribute(
    'href',
    '#projects',
  );
  const samples = await page.evaluate(async () => {
    const links = [...document.querySelectorAll<HTMLAnchorElement>('.nav a')];
    const sections = links.map((link) => {
      const node = document.getElementById(link.hash.slice(1));
      if (!node) throw Error('Missing section');
      return node;
    });
    const results = [];
    for (const [top, height, inside] of [
      [-10.25, 10, false],
      [-10, 10, false],
      [-9.75, 10, true],
      [0, 10, true],
      [0.25, 10, false],
      [0, 0, false],
    ] as const) {
      for (const selected of links) {
        sections.forEach((node, index) => {
          const offset = links[index] === selected ? top : 100;
          node.getBoundingClientRect = () =>
            new DOMRect(0, innerHeight / 4 + offset, 200, height);
        });
        window.dispatchEvent(new Event('resize'));
        await new Promise(requestAnimationFrame);
        const current = links
          .filter((link) => link.getAttribute('aria-current') === 'location')
          .map((link) => link.hash);
        results.push({ current, expected: inside ? [selected.hash] : [], top, height });
      }
    }
    return results;
  });
  expect(samples.length).toBeGreaterThan(0);
  for (const sample of samples)
    expect(sample.current, JSON.stringify(sample)).toEqual(sample.expected);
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
