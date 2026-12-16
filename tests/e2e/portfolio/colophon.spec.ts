// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const resource = /\/colophon\.[\w-]{8}\.js$/;
for (const [route, title, heading, close] of [
  ['./', 'Colophon', 'The painting', 'Close'],
  ['id/', 'Kolofon', 'Lukisan', 'Tutup'],
  ['zh/', '创作手记', '画作', '关闭'],
] as const) {
  test(`${title} fits a short desktop and stays readable at phone width`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 680 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const requests: string[] = [];
    page.on('request', (request) => {
      if (resource.test(request.url())) requests.push(request.url());
    });
    await page.goto(route);
    const trigger = page.locator('footer').getByRole('button', { name: title });
    await trigger.focus();
    await trigger.hover();
    expect(requests).toEqual([]);
    const dialog = page.getByRole('dialog', { name: title });
    await page.keyboard.press('Enter');
    const dismiss = dialog.getByRole('button', { name: close });
    await expect(dismiss).toBeFocused();
    await expect(
      dialog.getByRole('heading', { name: heading, level: 3 }),
    ).toBeVisible();
    await expect(dialog.locator('h3')).toHaveCount(4);
    await expect(dialog.locator('article')).toContainText('n-buna');
    await expect(dialog.locator('article')).toContainText('AI');
    await expect(dialog.locator('canvas')).toHaveCount(0);
    await expect(dialog).toHaveCSS('animation-name', 'none');
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    expect(await dialog.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
    await page.setViewportSize({ width: 320, height: 480 });
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    const links = dialog.getByRole('link');
    await expect(links).toHaveCount(3);
    const source = await page.locator('.github-link').getAttribute('href');
    const license = await page.locator('.footer-legal a').getAttribute('href');
    if (!source || !license) throw new Error('Missing source or licensing link');
    expect(license).toMatch(/\/docs\/licensing\.md$/);
    await expect(links.first()).toHaveAttribute('href', source + '#readme');
    await expect(links.nth(1)).toHaveAttribute(
      'href',
      new URL('architecture/overview.md', license).href,
    );
    await expect(links.last()).toHaveText('Yorushika');
    await expect(links.last()).toHaveAttribute('href', 'https://yorushika.com/');
    for (const link of await links.all()) {
      await page.keyboard.press('Tab');
      await expect(link).toBeFocused();
      await expect(link).toBeInViewport();
    }
    await page.keyboard.press('Tab');
    expect(
      await page.evaluate(
        () =>
          document.activeElement === document.body ||
          !!document.activeElement?.closest('dialog'),
      ),
    ).toBe(true);
    // Chromium can tab through browser chrome and the scrollable dialog itself.
    if (await page.evaluate(() => document.activeElement === document.body))
      await page.keyboard.press('Tab');
    if (await dialog.evaluate((el) => el === document.activeElement))
      await page.keyboard.press('Tab');
    await expect(dismiss).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await trigger.press('Space');
    await expect(dismiss).toBeFocused();
    expect(await dialog.evaluate((el) => el.scrollTop)).toBe(0);
    const report = await new AxeBuilder({ page })
      .include('#colophon')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(report.violations).toEqual([]);
    await dismiss.click();
    await expect(trigger).toBeFocused();
    expect(requests).toHaveLength(1);
  });
}

test('closing during import cannot reopen the notes or take focus from another dialog', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const gate = Promise.withResolvers<undefined>();
  await page.route(resource, async (route) => {
    await gate.promise;
    await route.continue();
  });
  await page.goto('./');
  const trigger = page.locator('#credits');
  const request = page.waitForRequest(resource);
  await trigger.click();
  await request;
  await page.mouse.click(2, 2);
  await expect(trigger).toBeFocused();
  await page.locator('[data-open-project]').first().click();
  gate.resolve(undefined);
  await expect(page.locator('#colophon article')).toHaveCount(1);
  await expect(page.locator('#colophon')).not.toBeVisible();
  await expect(page.locator('#work-close')).toBeFocused();
  await page.keyboard.press('Escape');
  await trigger.click();
  await expect(page.locator('#colophon article')).toBeVisible();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => {
    for (const type of ['pagehide', 'pageshow'])
      window.dispatchEvent(new PageTransitionEvent(type, { persisted: true }));
  });
  await expect(page.locator('#colophon article')).toHaveCount(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('a failed import leaves the close control and footer links usable', async ({
  page,
}) => {
  await page.route(resource, (route) => route.abort());
  await page.goto('./');
  const trigger = page.locator('#credits');
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Colophon' });
  await expect(dialog.getByRole('status')).toHaveText(
    'The notes couldn’t load. Please reload the page.',
  );
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(trigger).toBeFocused();
  await expect(page.locator('.footer-legal a')).toBeVisible();
  await expect(page.locator('body')).not.toHaveClass(/studio-open/);
});
