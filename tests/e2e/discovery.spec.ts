import { expect, test, type Locator, type Page } from '@playwright/test';
import en from '@/i18n/locales/en/home.json' with { type: 'json' };
import id from '@/i18n/locales/id/home.json' with { type: 'json' };
import zh from '@/i18n/locales/zh/home.json' with { type: 'json' };
import profile from '@/content/profile.json' with { type: 'json' };

test.use({ hasTouch: true, reducedMotion: 'reduce' });

async function tap(page: Page, target: Locator) {
  const { x, y, width, height, clear } = await target.evaluate((button) => {
    // In landscape the village may require ordinary vertical scrolling.
    const header =
      document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
    const rect = button.getBoundingClientRect();
    if (
      button.closest('.painting-map') &&
      (rect.top < header || rect.bottom > innerHeight)
    )
      scrollBy({
        top: rect.y - (innerHeight + header - rect.height) / 2,
        behavior: 'instant',
      });
    const { left, top, width, height } = button.getBoundingClientRect();
    const x = left + width / 2,
      y = top + height / 2;
    const offsets = [-20, 0, 20];
    const pigment = getComputedStyle(button, '::before');
    const registered =
      !button.matches('.sky-discovery-village') ||
      button.contains(
        document.elementFromPoint(
          left + parseFloat(pigment.left),
          top + parseFloat(pigment.top),
        ),
      );
    const clear =
      registered &&
      offsets.every((dx) =>
        offsets.every((dy) =>
          button.contains(document.elementFromPoint(x + dx, y + dy)),
        ),
      );
    return { x, y, width, height, clear };
  });
  expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
  expect(clear, String(target)).toBe(true);
  await page.touchscreen.tap(x, y);
}

async function visitWindows(page: Page) {
  for (const name of ['desk', 'nursery', 'visitor', 'moonkeeper', 'wind', 'train']) {
    const opener = page.locator(`[aria-controls="${name}-dialog"]`);
    const dialog = page.locator(`#${name}-dialog`);
    await tap(page, opener);
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-loading]')).toBeHidden();
    await dialog.locator('.desk-close').tap();
    await expect(dialog).toBeHidden();
    await expect(opener).toBeFocused();
  }
}

for (const [path, copy] of [
  ['./', en],
  ['./id/', id],
  ['./zh/', zh],
] as const) {
  test(
    'the letter fits a narrow screen and reopens at the greeting at ' + path,
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 450 });
      await page.goto(path);
      const opener = page.locator('#window-discovery');
      const letter = page.locator('#desk-dialog');
      await opener.tap();
      await expect(letter).toHaveAccessibleName(copy['profile.windowNote.heading']);
      await expect(letter.locator('p')).toHaveText([
        copy['profile.windowNote.kicker'],
        copy['profile.windowNote.paragraphs.0'],
        copy['profile.windowNote.paragraphs.1'],
        copy['profile.windowNote.paragraphs.2'],
        profile.name.given + '.',
      ]);
      await expect(letter.getByRole('link')).toHaveText([
        copy.exploreWork,
        copy['profile.windowNote.contributionsLabel'],
      ]);
      const jump = letter.locator('a[href="#contributions"]');
      await jump.scrollIntoViewIfNeeded();
      await expect(jump).toBeInViewport({ ratio: 1 });
      expect(await letter.evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0);
      expect(await letter.evaluate((d) => d.scrollTop)).toBeGreaterThan(0);
      await page.keyboard.press('Escape');
      await expect(opener).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(letter.getByRole('button')).toBeFocused();
      await expect(letter).toHaveJSProperty('scrollTop', 0);
      await jump.tap();
      await expect(page.locator('#contributions h2').first()).toBeFocused();
    },
  );

  test(
    'header motion follows manual and system preferences at ' + path,
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.goto(path);
      const control = page.locator(
        '.github-link + #motion-toggle:has(+ .language-selector)',
      );
      const state = async (label: string, title: string, icon: number) => {
        await expect(control).toHaveAccessibleName(label);
        await expect(control).toHaveAttribute('title', title);
        await expect(control.locator('path:visible')).toHaveCount(1);
        await expect(control.locator('path').nth(icon)).toBeVisible();
      };
      await state(copy.pauseAnimation, copy.pauseMotionTitle, 0);
      await control.tap();
      await state(copy.resumeAnimation, copy.resumeMotionTitle, 1);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await expect(control).toBeDisabled();
      await state(copy.reducedMotionLabel, copy.reducedMotionTitle, 2);
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await expect(control).toBeEnabled();
      await state(copy.resumeAnimation, copy.resumeMotionTitle, 1);
      await page.locator('.github-link').focus();
      await page.keyboard.press('Tab');
      await expect(control).toBeFocused();
      await expect(control).toHaveCSS('outline-style', 'solid');
      await page.keyboard.press('Space');
      await state(copy.pauseAnimation, copy.pauseMotionTitle, 0);
    },
  );

  for (const [width, height] of [
    [320, 568],
    [360, 640],
    [390, 844],
    [412, 823],
    [430, 932],
    [768, 1024],
    [568, 320],
    [740, 360],
    [844, 390],
    [1024, 768],
    [1440, 960],
  ] as const) {
    test(`tap painted discoveries at ${path} ${width}×${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      const requests: string[] = [];
      page.on('request', (request) => {
        if (
          /\/(?:visitor|nursery|moonkeeper|wind|train|sound|environment|experience)\./.test(
            request.url(),
          )
        )
          requests.push(request.url());
      });
      await page.goto(path);
      await expect(page.locator('#moon-discovery')).toBeVisible();
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      const geometry = await page.evaluate(() => {
        const surface = document
          .querySelector('.painting-surface')
          ?.getBoundingClientRect();
        if (!surface) throw new Error('Missing painting');
        // All windows move together. Reserve their full range against fixed controls.
        const dx = surface.width * 0.0064;
        const dy = surface.height * 0.00263;
        const fixed = [
          ...document.querySelectorAll('.hero-actions a,.painting-credit'),
        ].map((el) => el.getBoundingClientRect());
        for (const pane of document.querySelectorAll('.sky-discovery-village')) {
          const box = pane.getBoundingClientRect();
          for (const other of fixed) {
            if (
              box.left - dx < other.right &&
              box.right + dx > other.left &&
              box.top - dy < other.bottom &&
              box.bottom + dy > other.top
            )
              throw new Error(
                'Insufficient room for ' +
                  (pane.getAttribute('aria-controls') ?? pane.className),
              );
          }
        }
        const boxes = [
          ...document.querySelectorAll(
            '.sky-discovery,.painting-credit,.header-right > *,.brand',
          ),
        ].map((el) => el.getBoundingClientRect());
        const toggle = document
          .querySelector('#motion-toggle')
          ?.getBoundingClientRect();
        return {
          size: [toggle?.width, toggle?.height],
          separated: boxes.every(
            (a, i) =>
              a.left >= 0 &&
              a.right <= innerWidth &&
              boxes
                .slice(i + 1)
                .every(
                  (b) =>
                    a.right <= b.left ||
                    a.left >= b.right ||
                    a.bottom <= b.top ||
                    a.top >= b.bottom,
                ),
          ),
        };
      });
      expect(geometry).toEqual({ size: [44, 44], separated: true });
      const moon = page.locator('#moon-discovery');
      await tap(page, moon);
      await expect(moon).toHaveClass(/awake/);
      expect(requests).toEqual([]);
      await visitWindows(page);
    });
  }
}

test('each village entrance reveals its name on hover and keyboard focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('./');
  const entries = page.locator('.sky-discovery-village');
  await expect(entries).toHaveCount(6);
  for (const entry of await entries.all()) {
    const label = entry.locator('.discovery-label');
    await entry.hover();
    await expect(label).toHaveCSS('opacity', '1');
    await page.mouse.move(0, 0);
    await page.keyboard.press('Tab');
    await entry.focus();
    await expect(entry).toHaveCSS('outline-style', 'solid');
    await expect(label).toHaveCSS('opacity', '1');
    await expect(label).not.toHaveText('');
  }
});
