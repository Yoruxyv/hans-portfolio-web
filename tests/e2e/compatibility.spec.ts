import { expect, test } from '@playwright/test';
import profile from '@/content/profile.json' with { type: 'json' };

test('the built site supports narrow layouts, filtering, and Escape focus restoration', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 450 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    profile.name.given + ' ' + profile.name.family + '.',
  );
  await expect
    .poll(async () => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(320);
  await page
    .getByRole('group', { name: 'Filter contributions by category' })
    .getByRole('button', { name: /^Documentation/ })
    .click();
  await expect(page.locator('#results-status')).toContainText('merged PRs in');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  const inspect = page
    .locator('.project-mobile [data-inspect]')
    .or(page.locator('[data-inspect]').first())
    .last();
  await inspect.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const image = page.getByRole('dialog').locator('img');
  await expect
    .poll(async () => (await image.boundingBox())?.height ?? 1000)
    .toBeLessThan(450);
  await page.keyboard.press('Escape');
  await expect(inspect).toBeFocused();
});

test('denied clipboard access shows selectable text and returns keyboard focus', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('Clipboard denied')) },
    });
    Object.defineProperty(document, 'execCommand', {
      value: () => {
        const selection = document.activeElement;
        document.body.dataset.copyFallback = String(
          selection instanceof HTMLTextAreaElement &&
            selection.selectionStart === 0 &&
            selection.selectionEnd === selection.value.length,
        );
        return false;
      },
    });
  });
  await page.goto('./');
  const copy = page.locator('button[data-copy-email]');
  await copy.focus();
  await page.keyboard.press('Enter');
  const status = page.locator('#contact-status');
  await expect(page.locator('body')).toHaveAttribute('data-copy-fallback', 'true');
  await expect(status).toHaveText(/^Email: .+@.+$/);
  await expect(status).toHaveCSS('user-select', 'text');
  await expect(copy).toBeFocused();
  await expect(page.locator('.copy-selection')).toHaveCount(0);
});

test('responds to reduced-motion preference changes during a visit', async ({
  page,
}) => {
  await page.addInitScript(() => {
    // Drive the browser's change event explicitly so emulation timing cannot hide it.
    const matchMedia = window.matchMedia.bind(window);
    const query = '(prefers-reduced-motion: reduce)';
    const media = matchMedia(query);
    let reduced = false;
    Object.defineProperty(media, 'matches', { get: () => reduced });
    window.matchMedia = (input) => (input === query ? media : matchMedia(input));
    window.addEventListener('test:reduce-motion', () => {
      reduced = true;
      media.dispatchEvent(new Event('change'));
    });
    window.addEventListener('test:resume-motion', () => {
      reduced = false;
      media.dispatchEvent(new Event('change'));
    });
  });
  await page.goto('./');
  const toggle = page.locator('#motion-toggle');
  await expect(toggle).toHaveAttribute('data-sky-playing', 'true');
  await page.evaluate(() => window.dispatchEvent(new Event('test:reduce-motion')));
  await expect(toggle).toBeDisabled();
  await expect(toggle).toHaveAttribute('data-sky-playing', 'false');
  await expect(page.locator('body')).toHaveClass(/motion-off/);
  await page.evaluate(() => window.dispatchEvent(new Event('test:resume-motion')));
  await expect(toggle).toBeEnabled();
  await expect(toggle).toHaveAttribute('data-sky-playing', 'true');
});
