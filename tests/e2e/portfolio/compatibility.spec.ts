// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test } from '@playwright/test';
import profile from '@/content/profile.json' with { type: 'json' };
import { expectVillageFocus } from '../sky/village/village-window';

for (const [trigger, id] of [
  ['[data-inspect]', 'project-lightbox'],
  ['.studio-trigger[data-open-project]', 'work-dialog'],
] as const) {
  test(
    id + ' ignores a queued close after reopening and cleans up on Escape',
    async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto('./');
      const buttons = page.locator(trigger);
      const dialog = page.locator('#' + id);
      await buttons.first().press('Enter');
      await expect(dialog).toBeVisible();
      // Keep close and reopen in one task. Wait for the original native event.
      await buttons.last().evaluate(async (button, id) => {
        const viewer = document.getElementById(id);
        if (!(viewer instanceof HTMLDialogElement) || !(button instanceof HTMLElement))
          throw Error('Missing viewer or trigger');
        const closed = new Promise<Event>((done) => {
          viewer.addEventListener('close', done, { once: true });
        });
        viewer.close();
        button.click();
        const body = viewer.querySelector('#work-content')?.firstElementChild;
        if (!(await closed).isTrusted) throw Error('Expected native close');
        if (body && !viewer.contains(body)) throw Error('Reopened content replaced');
      }, id);
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('button').first()).toBeFocused();
      const image = page.locator('#lightbox-image');
      const content = page.locator('#work-content');
      if (id === 'project-lightbox') {
        const src = await buttons.last().locator('img').getAttribute('src');
        if (!src) throw Error('Missing screenshot');
        await expect(image).toHaveAttribute('src', new URL(src, page.url()).href);
        await image.evaluate(async (element) => {
          if (!(element instanceof HTMLImageElement)) throw Error('Missing image');
          await element.decode();
        });
      } else {
        await expect(content.locator('[data-studio-panel]:visible')).toHaveCount(1);
      }
      await page.keyboard.press('Escape');
      await expect(buttons.last()).toBeFocused();
      if (id === 'project-lightbox') await expect(image).not.toHaveAttribute('src');
      else await expect(content).toBeEmpty();
    },
  );
}

test('a queued desk jump cannot scroll or refocus a reopened dialog', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const button = page.locator('#window-discovery');
  await button.press('Enter');
  const heading = page.locator('#projects h2').first();
  const before = await heading.getAttribute('tabindex');
  const y = await page.evaluate(() => scrollY);
  await page.locator('#desk-dialog').evaluate(async (desk) => {
    const closed = new Promise<Event>((done) => {
      desk.addEventListener('close', done, { once: true });
    });
    desk.querySelector<HTMLElement>('[data-desk-jump]')?.click();
    document.getElementById('window-discovery')?.click();
    await closed;
  });
  await expect(page.locator('#desk-close')).toBeFocused();
  expect(await heading.getAttribute('tabindex')).toBe(before);
  expect(await page.evaluate(() => scrollY)).toBe(y);
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
});

test('mixed pointer and keyboard input keeps native modal focus and restores the opener', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  for (const [trigger, close] of [
    ['[aria-controls="moonkeeper-dialog"]', '.moonkeeper-close'],
    ['[aria-controls="nursery-dialog"]', '.nursery-close'],
    ['[data-inspect]', '#lightbox-close'],
    ['[data-open-project]', '#work-close'],
  ] as const) {
    const opener = page.locator(trigger).first();
    const dismiss = page.locator(close);
    await opener.click();
    const village = trigger.startsWith('[aria-controls');
    if (village) {
      await expect(page.locator('dialog[open] > [data-loading]')).toBeEmpty();
      await page.keyboard.press('Tab');
      await expect(page.locator('dialog[open] :focus-visible')).toHaveCount(1);
    }
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
    if (village) await expectVillageFocus(opener);
    await opener.click();
    await expect(dismiss).toBeFocused();
    // Native focus-visible heuristics can carry keyboard modality across Escape.
    const visible = await dismiss.evaluate((el) => el.matches(':focus-visible'));
    await expect(dismiss).toHaveCSS('outline-style', visible ? 'solid' : 'none');
    await opener.evaluate((el) => {
      if (el instanceof HTMLElement) el.focus();
    });
    await expect(dismiss).toBeFocused();
    await dismiss.click();
    await expect(opener).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dismiss).toBeFocused();
    await expect(dismiss).toHaveCSS('outline-style', 'solid');
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
  }
});

test('Tab follows all seven painted windows without moving their tap targets', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const windows = page.locator('.sky-discovery-village');
  await expect(windows).toHaveCount(7);
  for (const width of [1440, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 960 });
    await page.locator('#moon-discovery').focus();
    for (const button of await windows.all()) {
      const before = await button.boundingBox();
      await page.keyboard.press('Tab');
      await expectVillageFocus(button);
      expect(await button.boundingBox()).toEqual(before);
      expect(before?.width).toBeGreaterThanOrEqual(44);
      expect(before?.height).toBeGreaterThanOrEqual(44);
    }
  }
});

for (const viewport of [
  { width: 1440, height: 960 },
  { width: 393, height: 852 },
]) {
  test(`modals preserve background geometry and scroll at ${viewport.width}px`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('./');
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    const background = () =>
      page.evaluate(() => ({
        scrollX,
        scrollY,
        boxes: [...document.querySelectorAll('.site, main, #site-header')].map(
          (node) => {
            const { x, y, width, height } = node.getBoundingClientRect();
            return { x, y, width, height };
          },
        ),
      }));
    const openers = [
      '#window-discovery',
      '[data-inspect]',
      '[data-open-project]',
      '#credits',
    ];
    for (const selector of openers) {
      const opener = page.locator(selector).first();
      await opener.evaluate((button) => {
        button.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
      await opener.focus();
      const before = await background();
      await page.keyboard.press('Enter');
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(page.locator('body')).toHaveCSS('overflow-y', 'hidden');
      expect(await background()).toEqual(before);
      await page.mouse.move(2, viewport.height - 2);
      await page.mouse.wheel(0, 350);
      await page.evaluate(async () => {
        await new Promise(requestAnimationFrame);
        await new Promise(requestAnimationFrame);
      });
      expect(await background()).toEqual(before);
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await expect(opener).toBeFocused();
      expect(await background()).toEqual(before);
    }
  });
}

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
