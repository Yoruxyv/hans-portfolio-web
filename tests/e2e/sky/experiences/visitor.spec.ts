// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const opener = '[aria-controls="visitor-dialog"]';
const field = '.visitor-field';
const motion = '.visitor-motion';
const face = '#mv-head';

for (const [path, title, pet] of [
  ['./', 'The Midnight Visitor', 'The kitten leans'],
  ['./id/', 'Tamu Tengah Malam', 'Anak kucing memejamkan'],
  ['./zh/', '午夜访客', '小猫闭上眼睛'],
] as const) {
  test(
    'a still, keyboard accessible visitor loads alone at ' + path,
    async ({ page }) => {
      const requests: string[] = [];
      page.on('request', (r) => {
        if (/\/(?:visitor|experience|nursery)\./.test(r.url())) requests.push(r.url());
      });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path, { waitUntil: 'networkidle' });
      const window = page.locator(opener);
      for (const width of [320, 390, 430, 768, 801, 1280]) {
        await page.setViewportSize({ width, height: 860 });
        await window.hover();
        await expect(page.locator('.painting-credit')).toBeVisible();
      }
      await window.focus();
      expect(requests).toEqual([]);
      await window.press('Enter');
      const dialog = page.getByRole('dialog', { name: title });
      await expect(dialog.getByRole('heading', { name: title })).toBeVisible();
      await expect(dialog.locator('.visitor-tale span:first-child')).toBeVisible();
      await expect(dialog.locator(face)).toHaveAttribute('transform', /translate/);
      await expect(dialog.locator(motion)).toBeHidden();
      await expect(dialog.locator('.desk-close')).toBeFocused();
      const hints = dialog.locator('.visitor-hint span');
      await expect(hints.first()).toBeVisible();
      await expect(hints.last()).toBeHidden();
      await page.keyboard.press('Tab');
      await expect(dialog.getByRole('application')).toBeFocused();
      await expect(hints.first()).toBeHidden();
      await expect(dialog.locator('.visitor-hint span:last-child')).toBeVisible();
      const before = await page.locator('#mv-moth').getAttribute('transform');
      await page.keyboard.press('ArrowLeft');
      await expect(page.locator('#mv-moth')).not.toHaveAttribute(
        'transform',
        before ?? '',
      );
      await expect(page.locator('#mv-pad1')).toHaveAttribute('opacity', '1');
      await page.keyboard.press('Enter');
      await expect(dialog.locator('[data-pet]')).toContainText(pet);
      await expect(page.locator('#mv-blink')).toHaveAttribute('opacity', '1');
      await expect(dialog.locator('.visitor-tale .pet')).toBeVisible();
      expect(
        await dialog.evaluate((el) => el.getAnimations({ subtree: true }).length),
      ).toBe(0);
      if (path === './')
        expect(
          (await new AxeBuilder({ page }).include('#visitor-dialog').analyze())
            .violations,
        ).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(window).toBeFocused();
      await expect(page.locator(field)).toHaveCount(0);
      await window.press('Enter');
      await expect(page.locator(field)).toBeVisible();
      await expect(page.locator('#mv-blink')).toHaveAttribute('opacity', '0');
      expect(requests.filter((url) => url.includes('/nursery.'))).toEqual([]);
      expect(requests.map((url) => url.split('.').at(-1)).sort()).toEqual([
        'css',
        'js',
        'js',
        'txt',
      ]);
    },
  );
}

test('the window tracks its own bounds and dismisses on the backdrop', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('./');
  await page.locator(opener).press('Enter');
  const dialog = page.locator('#visitor-dialog');
  const stage = dialog.locator(field);
  await expect(stage).toBeVisible();
  const box = await dialog.boundingBox();
  if (!box) throw new Error('Window unavailable');
  expect(box.width).toBeLessThan(1200);
  expect(box.height).toBeLessThan(850);

  // Only the dialog changes width. A viewport resize listener would miss this.
  await dialog.evaluate((el) => {
    el.style.width = '490px';
  });
  await expect
    .poll(() =>
      stage.evaluate((el) => {
        const art = el.querySelector('svg')?.viewBox.baseVal;
        return art
          ? Math.abs(art.width / art.height - el.clientWidth / el.clientHeight)
          : 1;
      }),
    )
    .toBeLessThan(0.001);
  await expect(dialog.locator('.visitor-room')).toHaveAttribute('data-compact', '');
  const area = await stage.boundingBox();
  if (!area) throw new Error('Missing scene');
  const x = area.x + area.width * 0.3,
    y = area.y + area.height * 0.27;
  await page.mouse.click(x, y);
  await expect
    .poll(() =>
      page.locator('#mv-moth').evaluate(
        (moth, point) => {
          const matrix = moth instanceof SVGGraphicsElement && moth.getScreenCTM();
          return matrix ? Math.hypot(matrix.e - point.x, matrix.f - point.y) : Infinity;
        },
        { x, y },
      ),
    )
    .toBeLessThan(5);
  await page.mouse.click(4, 450);
  await expect(page.locator(opener)).toBeFocused();
  await expect(stage).toHaveCount(0);
});

test('still poses and descriptions respond without an animation frame', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60_000));
  await page.goto('./');
  await page.locator(opener).press('Enter');
  const stage = page.locator(field);
  await expect(stage).toBeVisible();
  const box = await stage.boundingBox();
  if (!box) throw new Error('Missing scene');
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 4);
  const status = page.locator('#visitor-dialog [role=status][data-pet]');
  await expect(status).toContainText('A white paw');
  await stage.press('Enter');
  await expect(status).toContainText('The kitten leans');
  await expect(stage.locator('#mv-blink')).toHaveAttribute('opacity', '1');
  await expect(page.locator('.visitor-tale .pet')).toBeVisible();
});

test('the story follows play, a slow blink and sleep without moving the sill', async ({
  page,
}) => {
  // Drive the actual animation clock, including the cat's quiet interval.
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60_000));
  await page.setViewportSize({ width: 320, height: 560 });
  await page.goto('./');
  await page.locator(opener).press('Enter');
  const stage = page.locator(field);
  await expect(stage).toBeVisible();
  const before = await stage.boundingBox();
  await stage.press('Space');
  await page.clock.runFor(800);
  await expect(page.locator('.visitor-tale .bat')).toHaveCSS('opacity', '1');
  await stage.press('Enter');
  await page.clock.runFor(500);
  await expect(page.locator('.visitor-tale .pet')).toHaveCSS('opacity', '1');
  await page.clock.runFor(5500);
  await expect(page.locator('.visitor-tale .doze')).toHaveCSS('opacity', '1');
  expect(await stage.boundingBox()).toEqual(before);
  await stage.press('ArrowRight');
  await page.clock.runFor(100);
  await expect(page.locator('.visitor-tale .doze')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator(opener)).toBeFocused();
});

test('a failed common import and a tampered window are recoverable', async ({
  page,
}) => {
  await page.route('**/experience.*.js', (r) => r.abort(), { times: 1 });

  await page.goto('./');
  await page.locator(opener).press('Enter');
  const retry = page.locator('#visitor-dialog [data-retry]');
  for (let i = 0; i < 2; i++) {
    await expect(retry).toBeFocused();
    await expect(page.locator('#tampered, [data-visitor]')).toHaveCount(0);
    if (i === 0)
      await page.route(
        '**/visitor.*.txt',
        (r) =>
          r.fulfill({ contentType: 'text/plain', body: '<div id="tampered"></div>' }),
        { times: 1 },
      );
    await retry.press('Enter');
  }
  await expect(page.locator(face)).toHaveAttribute('transform', /translate/);
  await page.keyboard.press('Escape');
  await expect(page.locator(opener)).toBeFocused();
});

test('a cancelled visitor cannot take focus or mount over the Nursery', async ({
  page,
}) => {
  const pending = Promise.withResolvers<undefined>();
  await page.route(
    '**/visitor.*.txt',
    async (r) => {
      await pending.promise;
      await r.continue();
    },
    { times: 1 },
  );
  await page.goto('./');
  const sent = page.waitForRequest('**/visitor.*.txt');
  await page.locator(opener).press('Enter');
  await sent;
  await page.keyboard.press('Escape');
  await page.locator('[aria-controls="nursery-dialog"]').press('Enter');
  await expect(page.locator('.nursery-field')).toBeVisible();
  pending.resolve(undefined);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.nursery-close')).toBeFocused();
  await expect(page.locator(field)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.locator(opener).press('Enter');
  await expect(page.locator(field)).toBeVisible();
});

test.describe('touch and lifecycle', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 786 } });
  test('the kitten responds to touch and rests while paused', async ({ page }) => {
    await page.goto('./');
    await page.locator(opener).tap();
    const status = page.locator('[data-pet]');
    await expect(status).toContainText('moth hovers');
    const wings = page.locator('#mv-moth use');
    const petLine = page.locator('.visitor-tale .pet');
    await expect(wings).toHaveCount(2);
    await expect(wings.first()).toHaveCSS('animation-name', 'visitor-flutter');
    await expect(wings.last()).toHaveCSS('animation-name', 'visitor-flutter');
    const area = await page.locator(field).boundingBox();
    if (!area) throw new Error('Missing mobile scene');
    expect(area.height).toBeGreaterThan(470);
    await page
      .locator(field)
      .tap({ position: { x: area.width * 0.75, y: area.height * 0.19 } });
    await expect(status).toContainText('stretches');
    await page.locator(motion).tap();
    await expect(page.locator(motion)).toHaveAccessibleName('Resume animation');
    await expect(wings.first()).toHaveCSS('animation-name', 'none');
    await expect(wings.last()).toHaveCSS('animation-name', 'none');
    await expect(petLine).toHaveCSS('transition-property', 'none');
    await page
      .locator(field)
      .tap({ position: { x: area.width * 0.88, y: area.height * 0.75 } });
    await expect(status).toContainText('white paw');
    await page.locator(motion).tap();
    await expect(wings.first()).toHaveCSS('animation-name', 'visitor-flutter');
    await expect(petLine).toHaveCSS('transition-property', /opacity/);
    const head = page.locator(face);
    const previous = await head.getAttribute('transform');
    await expect(head).not.toHaveAttribute('transform', previous ?? '');
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
    );
    await expect(page.locator('#visitor-dialog')).toHaveAttribute('data-paused', '');
    const pose = await head.getAttribute('transform');
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              resolve();
            }),
          ),
        ),
    );
    expect(await head.getAttribute('transform')).toBe(pose);
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
    );
    await expect(head).not.toHaveAttribute('transform', pose ?? '');
    await page.locator('.visitor-close').tap();
    await expect(page.locator(field)).toHaveCount(0);
    await expect(page.locator(opener)).toBeFocused();
  });
});
