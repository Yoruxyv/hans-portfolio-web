// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test } from '@playwright/test';
import { clickVillageWindow } from './village-window';

for (const name of ['train', 'wind', 'moonkeeper']) {
  test(name + ' starts independent resources only on activation', async ({ page }) => {
    const gate = Promise.withResolvers<undefined>();
    const requests: string[] = [];
    page.on('request', (r) => {
      const file = r.url().split('/').at(-1) ?? '';
      if (
        /^(?:train|wind|moonkeeper|sound|environment)[.-]/.test(file) ||
        file.endsWith('.mp3')
      ) {
        requests.push(file.replace(/\.[^.]+\./, '.'));
      }
    });
    await page.route('**/' + name + '.*.js', async (route) => {
      await gate.promise;
      await route.continue();
    });
    await page.goto('./', { waitUntil: 'networkidle' });
    const button = page.locator('[aria-controls="' + name + '-dialog"]');
    await button.focus();
    const box = await button.boundingBox();
    if (!box) throw Error('Missing village window');
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await expect(
      page.locator('[aria-controls="' + name + '-dialog"]:hover'),
    ).toBeVisible();
    expect(requests).toEqual([]);
    const expected = [name + '.js', name + '.css', name + '.txt'];
    if (name !== 'train') expected.push(name + '.webp');
    if (name !== 'moonkeeper') expected.push('sound.js');
    try {
      await button.press('Enter');
      await expect.poll(() => [...requests].sort()).toEqual(expected.sort());
      await expect(page.locator('#' + name + '-progress')).toHaveText(/\S/);
    } finally {
      gate.resolve(undefined);
    }
    const field = page.locator('.' + name + '-field');
    await expect(field).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(field).toHaveCount(0);
    await button.press('Enter');
    await expect(field).toBeVisible();
    expect(requests.sort()).toEqual(expected);
  });
}

test('still scenes paint once on mount and redraw after a real resize', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.evaluate(() => {
    const proto = CanvasRenderingContext2D.prototype;
    // Count the start of a frame without depending on the number of
    // particles, bells or water reflections in the approved artwork.
    for (const method of ['setTransform', 'clearRect'] as const) {
      const original: unknown = Object.getOwnPropertyDescriptor(proto, method)?.value;
      if (typeof original !== 'function') throw Error('Canvas method missing');
      Object.defineProperty(proto, method, {
        configurable: true,
        value(this: CanvasRenderingContext2D, ...args: unknown[]) {
          const selector =
            method === 'clearRect'
              ? '.nursery-field canvas'
              : '[data-wind] > canvas, canvas.moonkeeper-field';
          const canvas = this.canvas;
          if (canvas.matches(selector))
            canvas.dataset.paints = String(Number(canvas.dataset.paints ?? 0) + 1);
          Reflect.apply(original, this, args);
        },
      });
    }
  });
  for (const name of ['wind', 'moonkeeper', 'nursery']) {
    await page.setViewportSize({ width: 1120, height: 860 });
    await page.locator('[aria-controls="' + name + '-dialog"]').press('Enter');
    const canvas = page.locator('#' + name + '-dialog canvas').first();
    await expect(canvas).toBeVisible();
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
    await expect(canvas).toHaveAttribute('data-paints', '1');
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(canvas).toHaveAttribute('data-paints', '2');
    await page.keyboard.press('Escape');
    await expect(canvas).toHaveCount(0);
  }
});

test('closing a partially painted train discards it before reopening', async ({
  page,
}) => {
  await page.goto('./');
  const sheets = await page.evaluateHandle(() => {
    const canvases: HTMLCanvasElement[] = [];
    const prototype = HTMLCanvasElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(prototype, 'getContext');
    const context: unknown = descriptor?.value;
    if (!descriptor || typeof context !== 'function') throw Error('Missing canvas API');
    Object.defineProperty(prototype, 'getContext', {
      value(this: HTMLCanvasElement, ...args: unknown[]): unknown {
        if (!this.isConnected && document.querySelector('[data-train][inert]'))
          canvases.push(this);
        return Reflect.apply(context, this, args);
      },
    });
    const schedule = window.setTimeout.bind(window);
    window.setTimeout = new Proxy(schedule, {
      apply(target, receiver, args: Parameters<typeof schedule>) {
        // Wait past the layout yield and the temporary grain texture.
        if (args[1] === 0 && canvases.some((canvas) => canvas.width > 1)) {
          window.setTimeout = schedule;
          Object.defineProperty(prototype, 'getContext', descriptor);
          window.addEventListener(
            'resume-paint',
            () => Reflect.apply(target, receiver, args),
            { once: true },
          );
          document.documentElement.dataset.yielded = 'true';
          return 0;
        }
        return Reflect.apply(target, receiver, args);
      },
    });
    return canvases;
  });
  const button = page.locator('[aria-controls="train-dialog"]');
  await clickVillageWindow(button);
  await expect(page.locator('html')).toHaveAttribute('data-yielded', 'true');
  // Hold a real paint batch while sampling the original pointer flight.
  const half = await page.locator('#train-dialog').evaluate((dialog) => {
    const star = dialog
      .getAnimations({ subtree: true })
      .find(
        (animation) =>
          animation instanceof CSSAnimation &&
          animation.animationName === 'desk-star-flight',
      );
    if (!star) throw Error('Missing Train flight');
    star.pause();
    star.currentTime = 230;
    const style = getComputedStyle(dialog, '::backdrop');
    return [style.animationDuration, Number(style.getPropertyValue('--desk-flight'))];
  });
  expect(half).toEqual(['0.46s, 0.54s', 0.5]);
  await expect(page.locator('.train-field')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-train]')).toHaveCount(0);
  expect(
    await sheets.evaluate((items) => items.every((canvas) => canvas.width === 1)),
  ).toBe(true);
  await sheets.dispose();
  await button.press('Enter');
  await expect(page.locator('.train-field')).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('resume-paint')));
  await page.locator('.train-field').press('ArrowUp');
  await page.keyboard.press('Space');
  await expect(page.locator('.train-ticket')).toContainText('Sunny');
  await expect(page.locator('#train-progress')).toBeEmpty();
  await expect(page.locator('[data-train]')).toHaveCount(1);
});

test('Train restores only matching sheets and releases a late decode on dismissal', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const probe = await page.evaluateHandle(() => {
    const gate = Promise.withResolvers<undefined>();
    const encode = Reflect.get(HTMLCanvasElement.prototype, 'toBlob');
    const decode = window.createImageBitmap.bind(window);
    let encoded = 0;
    const images: ImageBitmap[] = [];
    HTMLCanvasElement.prototype.toBlob = function (callback, ...options) {
      encode.call(
        this,
        (blob) => {
          callback(blob);
          if (blob?.type === 'image/png') encoded++;
        },
        ...options,
      );
    };
    window.createImageBitmap = new Proxy(decode, {
      async apply(target, receiver, args: Parameters<typeof decode>) {
        const image: ImageBitmap = await Reflect.apply(target, receiver, args);
        if (args[0] instanceof Blob && args[0].type === 'image/png') {
          images.push(image);
          if (images.length === 1) await gate.promise;
        }
        return image;
      },
    });
    return {
      encoded: () => encoded,
      widths: () => images.map((image) => image.width),
      release: () => {
        gate.resolve(undefined);
      },
    };
  });
  const button = page.locator('[aria-controls="train-dialog"]');
  const glass = page.locator('.train-field');
  const close = async () => {
    await page.keyboard.press('Escape');
    await expect(glass).toHaveCount(0);
  };
  try {
    await button.press('Enter');
    await expect(glass).toBeVisible();
    await close();
    await expect.poll(() => probe.evaluate((p) => p.encoded())).toBe(3);
    await button.press('Enter');
    await expect.poll(() => probe.evaluate((p) => p.widths()[0])).toBeGreaterThan(0);
    await expect(glass).toBeHidden();
    await close();
    await button.press('Enter');
    await expect(glass).toBeVisible();
    await probe.evaluate((p) => {
      p.release();
    });
    await expect.poll(() => probe.evaluate((p) => p.widths())).toEqual([0, 0, 0, 0]);
    await expect(page.locator('#train-progress')).toBeEmpty();
    await close();
    await page.setViewportSize({ width: 390, height: 844 });
    await button.press('Enter');
    await expect(glass).toBeVisible();
    expect(await probe.evaluate((p) => p.widths())).toHaveLength(4);
    await glass.press('ArrowUp');
    await glass.press('Space');
    await expect(page.locator('.train-ticket')).toContainText('Sunny');
  } finally {
    await probe.evaluate((p) => {
      p.release();
    });
    await probe.dispose();
  }
});

test('Train repaints a missing or undecodable snapshot and stays interactive', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await page.evaluate(() => {
    const encode = Reflect.get(HTMLCanvasElement.prototype, 'toBlob');
    let calls = 0;
    HTMLCanvasElement.prototype.toBlob = function (callback, ...options) {
      if (++calls === 1) throw Error('Snapshot unavailable');
      if (calls === 2) {
        callback(null);
        return;
      }
      encode.call(
        this,
        (blob) => {
          callback(blob);
          document.documentElement.dataset.encoded = String(!!blob);
        },
        ...options,
      );
    };
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = new Proxy(decode, {
      apply(target, receiver, args: Parameters<typeof decode>) {
        if (args[0] instanceof Blob && args[0].type === 'image/png') {
          document.documentElement.dataset.failedDecode = 'true';
          return Promise.reject(new Error('Decode unavailable'));
        }
        return Reflect.apply(target, receiver, args);
      },
    });
  });
  const button = page.locator('[aria-controls="train-dialog"]');
  const glass = page.locator('.train-field');
  await button.press('Enter');
  await expect(glass).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(glass).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-encoded', 'true');
  await button.press('Enter');
  await expect(glass).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-failed-decode', 'true');
  await expect(page.locator('#train-progress')).toBeEmpty();
  await glass.press('Enter');
  await expect(page.locator('.train-ticket')).toContainText('The First Night');
});

test('only pending transfers continue the original arc and reveal at the cap', async ({
  page,
}) => {
  const gate = Promise.withResolvers<undefined>();
  await page.route('**/wind.*.webp', async (route) => {
    await gate.promise;
    await route.continue();
  });
  await page.goto('./');
  const button = page.locator('[aria-controls="wind-dialog"]');
  const dialog = page.locator('#wind-dialog');
  await page.addStyleTag({
    content:
      '#wind-dialog, #wind-dialog::backdrop {animation-play-state: paused !important}',
  });
  await clickVillageWindow(button);
  try {
    await expect(dialog).toHaveCSS('animation-duration', '0.93s');
    const sample = (time: number) =>
      dialog.evaluate((el, t) => {
        for (const a of el.getAnimations({ subtree: true }))
          if (a instanceof CSSAnimation) a.currentTime = t;
        const star = getComputedStyle(el, '::backdrop');
        return {
          phase: Number(star.getPropertyValue('--desk-flight')),
          size: parseFloat(star.backgroundSize),
          opacity: getComputedStyle(el).opacity,
          duration: star.animationDuration,
          position: star.backgroundPosition,
        };
      }, time);
    const fork = await sample(368);
    expect(fork.phase).toBeCloseTo(0.8, 4);
    expect(fork.size).toBeCloseTo((16 * 0.2) / 0.42, 2);
    const arc = await sample(643);
    expect(arc.opacity).toBe('0');
    expect(arc.size).toBeCloseTo(15, 2);
    expect((await sample(913)).position).not.toBe(arc.position);
    expect((await sample(1199)).opacity).toBe('0');
    expect(await sample(1200)).toMatchObject({ opacity: '1', size: 0, phase: 1 });
    await sample(710);
    gate.resolve(undefined);
    await expect(page.locator('#wind-progress')).toBeEmpty();
    await expect(dialog).toHaveCSS('opacity', '1');
    await expect(dialog).toHaveCSS('animation-duration', '0.33s');
    await page.keyboard.press('Escape');
    await expect(page.locator('.wind-field')).toHaveCount(0);
    await clickVillageWindow(button);
    await expect(page.locator('.wind-field')).toBeVisible();
    expect(await sample(368)).toMatchObject({ duration: '0.46s, 0.54s', phase: 0.8 });
    expect((await sample(460)).size).toBe(0);
  } finally {
    gate.resolve(undefined);
  }
});

test('a decoded bitmap belongs only to the visit that requested it', async ({
  page,
}) => {
  await page.goto('./');
  const button = page.locator('[aria-controls="moonkeeper-dialog"]');
  const pending = await page.evaluateHandle(() => {
    const gate = Promise.withResolvers<undefined>();
    const decode = window.createImageBitmap.bind(window);
    let held: ImageBitmap | undefined;
    window.createImageBitmap = new Proxy(decode, {
      async apply(target, receiver, args: Parameters<typeof decode>) {
        const bitmap: ImageBitmap = await Reflect.apply(target, receiver, args);
        if (
          args[0] instanceof Blob &&
          args[0].type === 'image/webp' &&
          document.querySelector('#moonkeeper-dialog[open]')
        ) {
          window.createImageBitmap = decode;
          held = bitmap;
          await gate.promise;
        }
        return bitmap;
      },
    });
    return {
      width: () => held?.width,
      release: () => {
        gate.resolve(undefined);
      },
    };
  });
  try {
    await button.press('Enter');
    await expect.poll(() => pending.evaluate((p) => p.width())).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    await button.press('Enter');
    const field = page.locator('.moonkeeper-field');
    await expect(field).toBeVisible();
    await pending.evaluate((p) => {
      p.release();
    });
    await expect.poll(() => pending.evaluate((p) => p.width())).toBe(0);
    await expect(field).toHaveCount(1);
    await expect(page.locator('#moonkeeper-progress')).toBeEmpty();
    await expect(page.locator('.moonkeeper-close')).toBeFocused();
  } finally {
    await pending.evaluate((p) => {
      p.release();
    });
    await pending.dispose();
  }
});
