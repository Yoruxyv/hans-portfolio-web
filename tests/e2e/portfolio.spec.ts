import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('contribution filters and counts reconcile, including a reset', async ({
  page,
}) => {
  await page.goto('./');
  const buttons = page.locator('[data-category]');
  const allCount = await page.locator('.pr-row').count();
  for (const button of await buttons.all()) {
    const count = Number(await button.locator('.filter-count').textContent());
    await button.click();
    await expect(page.locator('.pr-row:visible')).toHaveCount(count);
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  }
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.locator('.pr-row:visible')).toHaveCount(allCount);
  await expect(buttons.first()).toBeFocused();
});

test('benchmark evidence, story comparison, and modal keyboard control', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const opener = page.getByRole('button', { name: /View benchmark results/ }).first();
  await opener.click();
  const dialog = page.getByRole('dialog');
  const tabs = dialog.getByRole('tab');
  await expect(tabs.filter({ hasText: 'Run explorer' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await dialog.getByRole('button', { name: 'Device C' }).click();
  await dialog.getByRole('button', { name: /8 workers:/ }).click();
  const device = dialog.locator('[data-device-panel="Device C"]:visible');
  await expect(device.getByText(/8 workers · mean time/)).toBeVisible();
  await device.getByText('Inspect the five measurements').click();
  await expect(
    device.getByText('Batch 5', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await tabs.filter({ hasText: 'Run explorer' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.filter({ hasText: 'Sources' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  const story = page.getByRole('button', { name: /Keep the original date/ });
  await story.click();
  await dialog.getByRole('button', { name: 'Before', exact: true }).click();
  await expect(dialog.locator('[data-version="before"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(story).toBeFocused();
});

test('benchmark remembers the device and workers while switching devices and reopening', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const opener = page.getByRole('button', { name: /View benchmark results/ }).first();
  await opener.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Device B', exact: true }).click();
  await dialog.getByRole('button', { name: /8 workers:/ }).click();
  await dialog
    .getByText('Inspect the five measurements', { exact: true })
    .filter({ visible: true })
    .click();
  await dialog.getByRole('button', { name: 'Device C', exact: true }).click();
  const activePanel = dialog.locator('[data-device-panel="Device C"]');
  const workers = activePanel.getByRole('button', { name: /8 workers:/ });
  await expect(workers).toHaveAttribute('aria-pressed', 'true');
  await expect(activePanel.locator('details')).toHaveAttribute('open');
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(activePanel).toBeVisible();
  await expect(workers).toHaveAttribute('aria-pressed', 'true');
  await expect(activePanel.locator('details')).not.toHaveAttribute('open');
});

test('responsive anchors, copy feedback, and axe checks', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const aboutLink = page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'About' });
  await aboutLink.click();
  await expect(page).toHaveURL(/#about$/);
  await page.mouse.move(0, 0);
  await expect(aboutLink).toHaveAttribute('aria-current', 'location');
  await expect
    .poll(() =>
      aboutLink.evaluate((link) => getComputedStyle(link, '::after').transform),
    )
    .toBe('matrix(1, 0, 0, 1, 0, 0)');
  const copy = page.getByRole('button', { name: 'Copy email' });
  await copy.scrollIntoViewIfNeeded();
  const before = await copy.boundingBox();
  await copy.click();
  await expect(page.locator('#contact-status')).toHaveText('Email copied.');
  const address = await copy.getAttribute('data-copy-email');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(address);
  expect(await copy.boundingBox()).toEqual(before);
  await expect(page.locator('.closing-quote')).toContainText('He who has a');
  await page.getByRole('link', { name: /Back to top/ }).click();
  await expect(page).toHaveURL(/#top$/);
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    result.violations.map((problem) => ({
      id: problem.id,
      nodes: problem.nodes.map((node) => node.target),
    })),
  ).toEqual([]);
});

test('painted sky exposes pointer and shooting-star interactions and suspends offscreen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('./');
  const art = page.locator('#living-painting');
  await expect(art).toHaveAttribute('data-motion', 'running');
  const scene = await page.locator('.painting-surface').boundingBox();
  if (!scene) throw new Error('Painting layout is unavailable');
  const x = scene.x + scene.width * 0.76;
  const y = Math.max(100, scene.y + scene.height * 0.37);
  await page.mouse.move(x, y);
  await expect(art).toHaveAttribute('data-pointer-active', 'true');
  await page.mouse.click(x, y);
  await expect(art).toHaveAttribute('data-last-interaction', 'shooting-star');
  await page.getByRole('button', { name: 'Pause animation' }).click();
  await expect(art).toHaveAttribute('data-motion', 'paused');
  await page.getByRole('button', { name: 'Resume animation' }).click();
  await expect(art).toHaveAttribute('data-motion', 'running');
  await page.evaluate(() => {
    scrollTo(0, 1600);
  });
  await expect(art).toHaveAttribute('data-motion', 'paused');
  await expect(page.locator('#portfolio-night')).toHaveAttribute(
    'data-running',
    'true',
  );
  await page.getByRole('button', { name: 'Send a shooting star' }).click();
  await expect(page.locator('#portfolio-night')).toHaveAttribute(
    'data-last-interaction',
    'shooting-star',
  );
});

for (const mode of ['canvas2d', 'static'] as const) {
  test(`hero falls back to ${mode}`, async ({ page }) => {
    await page.addInitScript((staticOnly) => {
      const original: unknown = Object.getOwnPropertyDescriptor(
        HTMLCanvasElement.prototype,
        'getContext',
      )?.value;
      if (typeof original !== 'function') throw new Error('Canvas API is unavailable.');
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
        value(this: HTMLCanvasElement, type: string, options: unknown): unknown {
          return staticOnly || type.startsWith('webgl')
            ? null
            : Reflect.apply(original, this, [type, options]);
        },
      });
    }, mode === 'static');
    await page.goto('./');
    await expect(page.locator('.painted-scene')).toHaveAttribute(
      'data-painting-renderer',
      mode,
    );
    await expect(page.locator('.night-painting')).toBeVisible();
  });
}

test('the moon and window discoveries preserve keyboard access', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('./');
  const moon = page.getByRole('button', { name: 'Stir the moonlight' });
  await moon.focus();
  await page.keyboard.press('Enter');
  await expect(moon).toHaveAttribute('data-found', 'true');
  const windowButton = page.getByRole('button', {
    name: 'Open a window into Hans’s work',
  });
  await windowButton.focus();
  await page.keyboard.press('Enter');
  const desk = page.getByRole('dialog');
  await expect(desk.getByRole('heading', { name: /Small details/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(windowButton).toBeFocused();
  await page.keyboard.press('Enter');
  await desk.getByRole('link', { name: 'Explore Tachyron' }).click();
  await expect(page.locator('#title-tachyron')).toBeFocused();
});

test('capture representative layouts with deterministic reduced motion', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [name, width, height] of [
    ['desktop', 1440, 960],
    ['tablet', 768, 1024],
    ['mobile', 320, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await expect(page.locator('#motion-toggle')).toBeDisabled();
    await expect(page.locator('#living-painting')).toHaveAttribute(
      'data-motion',
      'paused',
    );
    await expect
      .poll(async () => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width);
    await expect(page.locator('#hero-title')).toBeVisible();
    await expect
      .poll(() =>
        page.locator('.night-painting').evaluate((image) => {
          if (!(image instanceof HTMLImageElement))
            throw new Error('Painting image missing');
          return [image.naturalWidth, image.naturalHeight];
        }),
      )
      .toEqual([1879, 1500]);
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await page.screenshot({
      path: testInfo.outputPath(`${name}.png`),
      animations: 'disabled',
    });
  }
});
