// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { existsSync } from 'node:fs';
import { chromium, expect, test, type Page } from '@playwright/test';

const trigger = '[aria-controls="nursery-dialog"]';
const field = '.nursery-field';
const progress = '#nursery-progress';
const retry = '#nursery-dialog [data-retry]';
const style = 'link[rel=stylesheet][href*="/nursery."]';

async function open(page: Page) {
  await page.locator(trigger).press('Enter');
  await expect(page.locator(field)).toBeEnabled();
  await expect(page.locator('.nursery-close')).toBeFocused();
}

async function create(page: Page) {
  await page.locator(field).press('Space');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect(page.locator('[data-nursery]')).toHaveAttribute(
    'data-creation',
    'comet',
  );
  await expect(page.locator('.nursery-release')).toBeFocused();
}

for (const [route, title, loading] of [
  ['./', 'The Star Nursery', 'Loading stardust…'],
  ['./id/', 'Persemaian Bintang', 'Memuat debu bintang…'],
  ['./zh/', '星之苗圃', '正在加载星尘…'],
] as const) {
  test('only the selected locale loads on demand at ' + route, async ({ page }) => {
    const requests: string[] = [];
    const held = Promise.withResolvers<undefined>();
    await page.route('**/nursery.*', async (r) => {
      requests.push(r.request().url());
      if (r.request().url().endsWith('.txt')) await held.promise;
      await r.continue();
    });
    await page.goto(route, { waitUntil: 'networkidle' });
    const button = page.locator(trigger);
    // The village moves continuously, so hover its current center.
    const hit = await button.boundingBox();
    if (!hit) throw Error('Missing Nursery window');
    await page.mouse.move(hit.x + hit.width / 2, hit.y + hit.height / 2);
    await expect(page.locator(trigger + ':hover')).toBeVisible();
    await button.focus();
    await expect(page.locator('#creation-meteor')).toHaveCount(1);
    await expect(
      page.locator('#creation-gold, [data-passages], [data-nursery]'),
    ).toHaveCount(0);
    expect(requests).toEqual([]);
    await button.press('Enter');
    const dialog = page.getByRole('dialog', { name: title });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('status')).toHaveText(loading);
    await expect(page.locator('.nursery-close')).toBeFocused();
    held.resolve(undefined);
    await expect(page.locator(field)).toBeEnabled();
    await expect(dialog.getByRole('heading')).toHaveText(title);
    await expect(page.locator(progress)).toBeEmpty();
    await page.keyboard.press('Tab');
    await expect(page.locator(field)).toBeFocused();
    await create(page);
    await page.keyboard.press('Enter');
    await expect(button).toBeFocused();
    await expect(page.locator('[data-nursery-sky]')).toHaveText(/\S/);
    await expect(page.locator(field)).toHaveCount(0);
    await open(page);
    await expect(page.locator(style)).toHaveCount(1);
    await expect(page.locator('#creation-comet')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    await expect(page.locator('[data-passages]')).toHaveCount(0);
    expect(requests.map((url) => url.split('.').at(-1)).sort()).toEqual([
      'css',
      'js',
      'txt',
    ]);
  });
}

for (const extension of ['js', 'css', 'txt']) {
  test(
    'a failed ' + extension + ' can be retried without navigation',
    async ({ page }) => {
      let attempts = 0;
      await page.route('**/nursery.*.' + extension, async (route) => {
        attempts++;
        if (attempts === 1) await route.abort();
        else if (attempts === 2 && extension === 'txt')
          await route.fulfill({
            contentType: 'text/plain',
            body: '<img src="/unexpected" id="untrusted">',
          });
        else if (attempts === 2) await route.fulfill({ status: 503 });
        else await route.continue();
      });
      await page.goto('./');
      await page.locator(trigger).press('Enter');
      for (let i = 1; i <= 2; i++) {
        await expect(page.locator(progress)).toHaveText('The stardust couldn’t load.');
        await expect(page.locator(retry)).toBeFocused();
        await expect(
          page.locator('[data-passages], #untrusted, [data-nursery]'),
        ).toHaveCount(0);
        expect(attempts).toBe(i);
        await page.keyboard.press('Enter');
      }
      await expect(page.locator(field)).toBeEnabled();
      await expect(page.locator('.nursery-close')).toBeFocused();
      expect(attempts).toBe(3);
      await expect(page.locator(style)).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(page.locator(trigger)).toBeFocused();
    },
  );
}

test('a late response and a queued close cannot replace the next visit', async ({
  page,
}) => {
  const held = Promise.withResolvers<undefined>();
  const intercepted = Promise.withResolvers<undefined>();
  await page.route(
    '**/nursery.*.txt',
    async (route) => {
      intercepted.resolve(undefined);
      await held.promise;
      await route.continue();
    },
    { times: 1 },
  );
  await page.goto('./');
  await page.locator(trigger).press('Enter');
  await intercepted.promise;
  await page.evaluate(() => {
    const dialog = document.querySelector('dialog#nursery-dialog');
    if (!(dialog instanceof HTMLDialogElement)) throw new Error('Missing dialog');
    dialog.close();
    document.querySelector<HTMLElement>('[aria-controls="nursery-dialog"]')?.click();
  });
  held.resolve(undefined);
  await expect(page.locator(field)).toBeEnabled();
  await expect(page.locator('.nursery-close')).toBeFocused();
  await create(page);
  await expect(page.locator(style)).toHaveCount(1);
  await expect(page.locator('#ascent-comet')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(page.locator(trigger)).toBeFocused();
  await expect(page.locator('[data-passages]')).toHaveCount(0);
});

test('a timed out scene finishing after retry cannot replace the new creation', async ({
  page,
}) => {
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60_000));
  await page.goto('./');
  // Hold already verified bytes past cancellation, without relying on a slow network.
  const first = await page.evaluateHandle(() => {
    const gate = Promise.withResolvers<undefined>();
    const fetch = window.fetch.bind(window);
    let held = false;
    window.fetch = async (...args) => {
      const response = await fetch(...args);
      if (response.url.endsWith('.txt') && response.url.includes('/nursery.')) {
        window.fetch = fetch;
        const read = response.text.bind(response);
        response.text = async () => {
          const text = await read();
          held = true;
          await gate.promise;
          return text;
        };
      }
      return response;
    };
    return { held: () => held, release: gate.resolve };
  });
  try {
    await page.locator(trigger).press('Enter');
    await expect.poll(() => first.evaluate((p) => p.held())).toBe(true);
    await page.clock.fastForward(8000);
    await expect(page.locator(retry)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator(field)).toBeEnabled();
    await create(page);
    await first.evaluate((p) => {
      p.release(undefined);
    });
    await page.clock.runFor(200);
    await expect(page.locator('[data-nursery]')).toHaveAttribute(
      'data-creation',
      'comet',
    );
    await expect(page.locator('.nursery-release')).toBeFocused();
    await expect(page.locator(progress)).toBeEmpty();
    await expect(page.locator(style)).toHaveCount(1);
  } finally {
    await first.evaluate((p) => {
      p.release(undefined);
    });
    await first.dispose();
  }
});

test('reopening during the exit fade retires only the old scene', async ({ page }) => {
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60_000));
  await page.goto('./');
  await open(page);
  await page.locator('#nursery-dialog').evaluate(async (dialog) => {
    if (!(dialog instanceof HTMLDialogElement)) throw Error('Missing dialog');
    const closed = new Promise<Event>((done) => {
      dialog.addEventListener('close', done, { once: true });
    });
    dialog.close();
    await closed;
  });
  await expect(page.locator(field)).toHaveCount(1);
  await open(page);
  await page.clock.runFor(200);
  await expect(page.locator('#nursery-dialog')).toHaveClass(/\bnursery-dialog\b/);
  await expect(page.locator(field)).toHaveCount(1);
  await create(page);
});

test('a timed out visit cannot reclaim a closed dialog', async ({ page }) => {
  const held = Promise.withResolvers<undefined>();
  await page.route(
    '**/nursery.*.css',
    async (route) => {
      await held.promise;
      await route.continue();
    },
    { times: 1 },
  );
  await page.goto('./');
  await page.locator(trigger).press('Enter');
  await expect(page.locator(progress)).toHaveText('Loading stardust…');
  await expect(page.locator(retry)).toBeFocused({ timeout: 12000 });
  await page.keyboard.press('Escape');
  await expect(page.locator(trigger)).toBeFocused();
  held.resolve(undefined);
  await open(page);
  await expect(page.locator(style)).toHaveCount(1);
});

test('failed setup releases the partial scene before retry', async ({ page }) => {
  await page.goto('./');
  await page.evaluate(() => {
    const prototype = CanvasRenderingContext2D.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'setTransform');
    const setup: unknown = descriptor?.value;
    if (!descriptor || typeof setup !== 'function')
      throw new Error('Missing transform API');
    prototype.setTransform = function (...args: unknown[]) {
      if (this.canvas.closest('.nursery-field')) {
        Object.defineProperty(prototype, 'setTransform', descriptor);
        throw new Error('Simulated initialization failure');
      }
      Reflect.apply(setup, this, args);
    };
  });
  await page.locator(trigger).press('Enter');
  await expect(page.locator(retry)).toBeFocused();
  await expect(page.locator('[data-nursery], [data-passages]')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await create(page);
  await expect(page.locator(style)).toHaveCount(1);
});

test('a keyboard release can precede the first painting intersection', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.IntersectionObserver = class extends IntersectionObserver {
      override observe(element: Element) {
        const start = () => {
          super.observe(element);
        };
        if (element.matches('.painted-scene'))
          window.addEventListener('observe-painting', start, { once: true });
        else start();
      }
    };
  });
  await page.goto('./');
  await open(page);
  await create(page);
  await page.keyboard.press('Enter');
  const flight = page.locator('.painted-creation[data-creation="comet"]');
  await expect(flight).toHaveCount(1);
  await expect(page.locator('#living-painting')).toHaveAttribute(
    'data-motion',
    'paused',
  );
  await page.evaluate(() => window.dispatchEvent(new Event('observe-painting')));
  await expect(page.locator('#top')).toHaveAttribute('data-art-motion', 'playing');
  await expect(flight).toHaveCount(1);
  await expect(page.locator(trigger)).toBeFocused();
});

test('release definitions expire even when the animation cannot finish', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('./');
  await open(page);
  await create(page);
  await page.keyboard.press('Enter');
  await page.locator('.painted-creation').evaluate((node) => {
    const animation = node.getAnimations()[0];
    if (!animation) throw new Error('Missing flight');
    animation.pause();
  });
  await expect(page.locator(field)).toHaveCount(0);
  await expect(page.locator('#creation-comet')).toHaveCount(1);
  await page.clock.fastForward(7600);
  await expect(page.locator('.passage, [data-passages], #creation-comet')).toHaveCount(
    0,
  );
  await expect(page.locator('#creation-meteor')).toHaveCount(1);
  await open(page);
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));
  });
  await expect(page.locator(style)).toHaveCount(0);
  await expect(page.locator('[data-passages], [data-nursery]')).toHaveCount(0);
});

test('a real back/forward restoration preserves the creation and active controls', async ({
  browserName,
  baseURL,
}) => {
  const executablePath = process.env.PORTFOLIO_CHROME ?? chromium.executablePath();
  if (!baseURL) throw new Error('Missing preview URL');
  test.skip(
    browserName !== 'chromium' || !existsSync(executablePath),
    'Requires full Chromium with BFCache enabled',
  );
  const browser = await chromium.launch({
    executablePath,
    ignoreDefaultArgs: ['--disable-back-forward-cache'],
    args: ['--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({ baseURL });
    await page.goto('./');
    const home = page.url();
    await open(page);
    await create(page);
    await page.evaluate(() => {
      window.addEventListener('pageshow', (event) => {
        if (event.persisted) document.body.dataset.restored = 'yes';
      });
    });
    await page.goto('./id/');
    await page.evaluate(() => {
      history.back();
    });
    await page.waitForURL(home, { waitUntil: 'commit' });
    await expect(page.locator('body')).toHaveAttribute('data-restored', 'yes');
    await expect(page.locator('[data-nursery]')).toHaveAttribute(
      'data-creation',
      'comet',
    );
    await page.locator('.nursery-release').press('Enter');
    await expect(page.locator('.painted-creation')).toHaveCount(1);
    await expect(page.locator(trigger)).toBeFocused();
    await open(page);
    await expect(page.locator('#creation-comet')).toHaveCount(1);
  } finally {
    await browser.close();
  }
});
