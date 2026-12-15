// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const opener = '[aria-controls="moonkeeper-dialog"]';
const stage = '.moonkeeper-field';
const live = '[data-moonkeeper] [role=status]';

for (const [path, title, wake, follow, blue, gold] of [
  [
    './',
    'The Moonkeeper',
    'golden koi',
    'follows',
    'silver and blue',
    'gold and vermilion',
  ],
  [
    './id/',
    'Penjaga Bulan',
    'koi emas',
    'mengikuti',
    'biru keperakan',
    'merah keemasan',
  ],
  ['./zh/', '守月人', '金色锦鲤', '追着', '银蓝色', '朱红'],
] as const) {
  test('still alignment, passage and focus at ' + path, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const requests: string[] = [];
    page.on('request', (r) => {
      if (/\/(?:visitor|nursery|moonkeeper|experience)\./.test(r.url()))
        requests.push(r.url());
    });
    await page.goto(path, { waitUntil: 'networkidle' });
    const trigger = page.locator(opener);
    for (const width of [320, 390, 580, 768, 801, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await trigger.hover();
      expect(
        await trigger.evaluate((button) => {
          const r = button.getBoundingClientRect();
          return [
            ...document.querySelectorAll(
              '.sky-discovery,.motion-toggle,.painting-credit,.hero-actions a',
            ),
          ].every((other) => {
            const b = other.getBoundingClientRect();
            return (
              other === button ||
              !b.width ||
              r.right <= b.left ||
              r.left >= b.right ||
              r.bottom <= b.top ||
              r.top >= b.bottom
            );
          });
        }),
      ).toBe(true);
    }
    expect(requests).toEqual([]);
    await trigger.press('Enter');
    const dialog = page.getByRole('dialog', { name: title });
    const field = dialog.getByRole('application');
    const status = page.locator(live);
    await expect(field).toBeVisible();
    await expect(dialog.getByRole('heading')).toHaveText(title);
    await expect(dialog.locator('.moonkeeper-motion')).toBeHidden();
    await expect(dialog.locator('.desk-close')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(field).toBeFocused();
    // A single synchronous task. A queued animation callback cannot satisfy it.
    const labels = await field.evaluate((node) =>
      ['Space', 'ArrowRight', 'Enter', 'Enter'].map((key) => {
        node.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: key === 'Space' ? ' ' : key,
            bubbles: true,
          }),
        );
        return node.parentElement?.parentElement?.querySelector('[role=status]')
          ?.textContent;
      }),
    );
    expect(labels).toEqual(
      [wake, follow, blue, gold].map((text) => expect.stringContaining(text)),
    );
    await expect(status).toContainText(gold);
    if (path === './')
      expect(
        (await new AxeBuilder({ page }).include('#moonkeeper-dialog').analyze())
          .violations,
      ).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await expect(field).toHaveCount(0);
    await trigger.press('Enter');
    await expect(field).toBeVisible();
    await expect(status).not.toContainText(gold);
    expect(requests.map((u) => u.split('.').at(-1)).sort()).toEqual([
      'css',
      'js',
      'js',
      'txt',
      'webp',
    ]);
  });
}

test('tampered textures and partial canvas setup recover on the same page', async ({
  page,
}) => {
  await page.route(
    '**/moonkeeper.*.webp',
    (r) => r.fulfill({ contentType: 'image/webp', body: 'damaged' }),
    { times: 1 },
  );
  await page.goto('./');
  await page.evaluate(() => {
    const prototype = CanvasRenderingContext2D.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'setTransform');
    const setup: unknown = descriptor?.value;
    if (!descriptor || typeof setup !== 'function') throw new Error('No canvas');
    prototype.setTransform = function (...args: unknown[]) {
      if (this.canvas.matches('.moonkeeper-field')) {
        Object.defineProperty(prototype, 'setTransform', descriptor);
        throw new Error('Unavailable canvas');
      }
      Reflect.apply(setup, this, args);
    };
  });
  await page.locator(opener).press('Enter');
  const retry = page.locator('#moonkeeper-dialog [data-retry]');
  for (let i = 0; i < 2; i++) {
    await expect(retry).toBeFocused();
    await expect(page.locator(stage)).toHaveCount(0);
    await retry.press('Enter');
  }
  await expect(page.locator(stage)).toBeVisible();
  await expect(page.locator('.moonkeeper-close')).toBeFocused();
});

test('closing during texture delivery leaves the next visit alone', async ({
  page,
}) => {
  const pending = Promise.withResolvers<boolean>();
  await page.route(
    '**/moonkeeper.*.webp',
    async (route) => {
      await pending.promise;
      await route.continue();
    },
    { times: 1 },
  );
  await page.goto('./');
  const sent = page.waitForRequest('**/moonkeeper.*.webp');
  await page.locator(opener).press('Enter');
  await sent;
  await page.keyboard.press('Escape');
  await page.locator('[aria-controls="visitor-dialog"]').press('Enter');
  pending.resolve(true);
  await expect(page.locator('.visitor-field')).toBeVisible();
  await expect(page.locator('.visitor-close')).toBeFocused();
  await expect(page.locator(stage)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.locator(opener).press('Enter');
  await expect(page.locator(stage)).toBeVisible();
});

test('a queued Visitor close preserves focus moved to the next window', async ({
  page,
}) => {
  await page.goto('./');
  await page.locator('[aria-controls="visitor-dialog"]').press('Enter');
  await expect(page.locator('.visitor-field')).toBeVisible();
  const next = page.locator(opener);
  await next.evaluate(async (button) => {
    const visitor = document.querySelector('#visitor-dialog');
    if (
      !(visitor instanceof HTMLDialogElement) ||
      !(button instanceof HTMLButtonElement)
    )
      throw new Error('Missing village controls');
    const closed = new Promise<void>((resolve) => {
      visitor.addEventListener(
        'close',
        () => {
          resolve();
        },
        { once: true },
      );
    });
    visitor.close();
    button.focus();
    await closed;
  });
  await expect(next).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator(stage)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(next).toBeFocused();
});

test('sustained slow frames reduce only the animated buffer', async ({ page }) => {
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60_000));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('./');
  await page.locator(opener).press('Enter');
  const field = page.locator(stage);
  await expect(field).toBeVisible();
  const pixels = () =>
    field.evaluate((el) => {
      if (!(el instanceof HTMLCanvasElement)) throw new Error('Missing canvas');
      return el.width * el.height;
    });
  // Deliver one frame per jump, independent of the host's rendering speed.
  for (let i = 0; i < 9; i++) await page.clock.fastForward(64);
  expect(await pixels()).toBeGreaterThan(640_000);
  await page.clock.fastForward(64);
  await expect.poll(pixels).toBeLessThan(341_000);
  expect(await pixels()).toBeGreaterThan(339_000);
  const bounds = await field.boundingBox();
  const pause = page.locator('.moonkeeper-motion');
  await pause.click();
  expect(await pixels()).toBeGreaterThan(640_000);
  expect(await field.boundingBox()).toEqual(bounds);
  await pause.click();
  await expect.poll(pixels).toBeLessThan(341_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(pixels).toBeGreaterThan(640_000);
});

test('a drag uses the observed stage and cancels capture on suspension', async ({
  page,
}) => {
  await page.goto('./');
  await page.locator(opener).press('Enter');
  const field = page.locator(stage);
  const dialog = page.locator('#moonkeeper-dialog');
  const status = page.locator(live);
  const toggle = page.locator('.moonkeeper-motion');
  await expect(field).toBeVisible();
  await toggle.click();
  await expect(toggle).toHaveAccessibleName('Resume animation');
  const initial = await field.evaluate(
    (el) => el instanceof HTMLCanvasElement && el.width,
  );
  await dialog.evaluate((el) => {
    el.style.width = '500px';
  });
  await expect
    .poll(() => field.evaluate((el) => el instanceof HTMLCanvasElement && el.width))
    .not.toBe(initial);
  const box = await field.boundingBox();
  if (!box) throw new Error('Missing stage');
  await field.press('Home');
  await expect(status).toContainText('golden koi');
  const x = box.x + box.width / 2,
    y = box.y + (box.height * 318) / 900;
  await page.mouse.move(x, y);
  await field.evaluate((el) => {
    el.addEventListener('gotpointercapture', (e) => {
      if (e instanceof PointerEvent)
        el.setAttribute('data-pointer', String(e.pointerId));
    });
  });
  await page.mouse.down();
  await page.mouse.move(x + box.width * 0.29, y);
  await expect(status).toContainText('beneath the water');
  await expect(field).toHaveAttribute('data-pointer', /\d/);
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
  );
  await expect(dialog).toHaveAttribute('data-paused', '');
  expect(
    await field.evaluate((el) =>
      el.hasPointerCapture(Number(el.getAttribute('data-pointer'))),
    ),
  ).toBe(false);
  await page.mouse.up();
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  );
  await expect(dialog).not.toHaveAttribute('data-paused');
  await expect(toggle).toHaveAccessibleName('Resume animation');
  await field.press('Home');
  await toggle.click();
  await field.press('Space');
  await expect(status).toContainText('turns toward the water');
  await field.press('Home');
  await expect(status).toContainText('turns back');
  const canvas = await field.elementHandle();
  await page.mouse.click(4, 200);
  await expect(page.locator(opener)).toBeFocused();
  await expect(field).toHaveCount(0);
  expect(
    await canvas.evaluate((c) => c instanceof HTMLCanvasElement && [c.width, c.height]),
  ).toEqual([1, 1]);
  await canvas.dispose();
});

test.describe('landscape', () => {
  test.use({
    hasTouch: true,
    viewport: { width: 740, height: 360 },
    reducedMotion: 'reduce',
  });
  test('touching the lake calls the koi through its reflection', async ({ page }) => {
    await page.goto('./zh/');
    await page.locator(opener).tap();
    const field = page.locator(stage);
    await expect(field).toBeVisible();
    const box = await field.boundingBox();
    if (!box) throw new Error('No stage');
    expect(box.height).toBeGreaterThan(300);
    await field.tap();
    await expect(page.locator(live)).toContainText('金色锦鲤');
    await field.tap({ position: { x: box.width / 2, y: (box.height * 802) / 900 } });
    await expect(page.locator(live)).toContainText('从月亮里游了出来');
    await page.locator('.moonkeeper-close').tap();
    await expect(page.locator(opener)).toBeFocused();
  });
});
