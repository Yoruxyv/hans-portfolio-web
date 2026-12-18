// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { expectVillageFocus } from '../village/village-window';

// Mark both responsive variants of the desk and the new belfry.
// The production depth texture, shader, animation and DOM controls stay intact.
const openings = {
  nursery: [917, 1262],
  visitor: [1369, 1212],
  wind: [1427, 1283],
  train: [1083, 1251],
  moonkeeper: [1137, 1360],
  desk: [1278, 1260],
  compact: [1647, 1343],
  atlas: [1069, 1175],
} as const;

async function projectedWindows(points: typeof openings) {
  const canvas = document.querySelector<HTMLCanvasElement>('#living-painting');
  const gl = canvas?.getContext('webgl');
  if (!canvas || !gl) throw new Error('Missing WebGL painting');
  // Read the village before the browser discards this frame's drawing buffer.
  // A resize observer may have resized it since the previous draw.
  const draw = gl.drawArrays.bind(gl);
  const pixels = await new Promise<Uint8Array>((resolve) => {
    gl.drawArrays = (...args) => {
      draw(...args);
      Reflect.deleteProperty(gl, 'drawArrays');
      const width = gl.drawingBufferWidth;
      const rows = Math.ceil(gl.drawingBufferHeight * 0.26);
      const strip = new Uint8Array(width * rows * 4);
      gl.readPixels(0, 0, width, rows, gl.RGBA, gl.UNSIGNED_BYTE, strip);
      resolve(strip);
    };
  });
  const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
  const rect = canvas.getBoundingClientRect();
  function centre(u: number, v: number) {
    let x = 0,
      y = 0,
      weight = 0;
    const column = Math.round(u * width);
    const row = Math.round((1 - v) * height);
    for (let j = row - 10; j < row + 10; j++) {
      for (let i = column - 10; i < column + 10; i++) {
        const blue = pixels[(j * width + i) * 4 + 2] ?? 0;
        if (blue < 5) continue;
        weight += blue;
        x += (i + 0.5) * blue;
        y += (j + 0.5) * blue;
      }
    }
    if (!weight) throw new Error('Missing projected reference');
    return { x: x / weight / width, y: 1 - y / weight / height };
  }
  const measurements = [];
  for (const [name, normal] of Object.entries(points)) {
    if (name === 'compact') continue;
    const [x, y] = name === 'desk' && innerWidth <= 800 ? points.compact : normal;
    const u = x / 1879,
      v = y / 1500;
    const mark = centre(u, v);
    const button = document.querySelector('[aria-controls="' + name + '-dialog"]');
    if (!button) throw new Error('Missing ' + name);
    const hit = button.getBoundingClientRect();
    const light = getComputedStyle(button, '::before');
    const px = rect.left + mark.x * rect.width,
      py = rect.top + mark.y * rect.height;
    const error = Math.max(
      Math.abs(hit.left + (parseFloat(light.left) * hit.width) / 44 - px),
      Math.abs(hit.top + (parseFloat(light.top) * hit.height) / 44 - py),
    );
    measurements.push({
      name,
      error,
      dx: mark.x - u,
      dy: mark.y - v,
      clickable:
        hit.width >= 44 &&
        hit.height >= 44 &&
        button.contains(document.elementFromPoint(px, py)),
    });
  }
  return measurements;
}

test('all seven lights and targets follow the rendered openings through steering and resize', async ({
  page,
}) => {
  const dots = Object.values(openings)
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="url(#dot)"/>`)
    .join('');
  const body = await sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1879" height="1500">
    <radialGradient id="dot"><stop stop-color="blue"/><stop offset="1"/></radialGradient>
    <rect width="100%" height="100%"/>${dots}</svg>`),
  )
    .png()
    .toBuffer();
  await page.route(/starry-night-\d+\.avif$/, (route) =>
    route.fulfill({ contentType: 'image/png', body }),
  );
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('./');
  await expect(page.locator('.painted-scene')).toHaveAttribute(
    'data-painting-renderer',
    'webgl',
  );
  const check = async () => {
    const measurements = await page.evaluate(projectedWindows, openings);
    expect(measurements).toHaveLength(7);
    for (const point of measurements) {
      expect(point.error, point.name).toBeLessThan(1);
      expect(point.clickable, point.name).toBe(true);
    }
    return measurements;
  };
  await check();
  await page.keyboard.press('Tab');
  const train = page.locator('[aria-controls="train-dialog"]');
  await train.focus();
  for (const [x, y] of [
    [1, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
  ] as const) {
    await page.locator('#top').evaluate(
      (hero, [x, y]) => {
        const box = hero.querySelector('.painting-surface')?.getBoundingClientRect();
        if (!box) throw new Error('Missing painting');
        hero.dispatchEvent(
          new PointerEvent('pointermove', {
            pointerType: 'mouse',
            clientX: box.x + box.width * (0.5 + x * 0.45),
            clientY: box.y + box.height * (0.36 + y * 0.32),
          }),
        );
      },
      [x, y] as const,
    );
    await expect
      .poll(async () =>
        (await check()).every(
          (point) => point.dx * x < -0.001 && point.dy * y < -0.0008,
        ),
      )
      .toBe(true);
  }
  await expectVillageFocus(train);
  for (const width of [1024, 768, 700, 699, 390, 320, 1440]) {
    await page.setViewportSize({ width, height: 960 });
    await check();
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('#living-painting')).toHaveAttribute(
    'data-motion',
    'paused',
  );
  const surface = await page.locator('.painting-surface').boundingBox();
  expect(surface).toBeTruthy();
  expect(await page.locator('#village').boundingBox()).toEqual(surface);
});

async function delayMotionNotification(page: Page) {
  await page.addInitScript(() => {
    const match = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      const media = match(query);
      if (query === '(prefers-reduced-motion: reduce)') {
        media.addEventListener('change', (event) => {
          if (event.matches) event.stopImmediatePropagation();
        });
      }
      return media;
    };
  });
}

async function firstPosterFrame(page: Page) {
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60_000));
  await page.goto('./');
  await expect(page.locator('#living-painting')).toHaveAttribute(
    'data-motion',
    'waiting',
  );
  await page.locator('.night-painting').evaluate(async (image) => {
    if (!(image instanceof HTMLImageElement)) throw Error('Missing poster');
    await image.decode();
  });
  await page.clock.runFor(16);
}

for (const stage of [
  'between poster frames',
  'during shader loading',
  'during animation',
] as const) {
  test('reconcile reduced motion before notification ' + stage, async ({ page }) => {
    await delayMotionNotification(page);
    const painting = page.locator('#living-painting');
    const toggle = page.locator('#motion-toggle');
    const release = Promise.withResolvers<undefined>();
    if (stage === 'between poster frames') await firstPosterFrame(page);
    else if (stage === 'during shader loading') {
      const requested = Promise.withResolvers<undefined>();
      await page.route('**/painting-shader.glsl', async (route) => {
        requested.resolve(undefined);
        await release.promise;
        await route.continue();
      });
      await page.goto('./');
      await requested.promise;
    } else {
      await page.goto('./');
      await expect(painting).toHaveAttribute('data-motion', 'running');
    }
    await expect(toggle).toBeEnabled();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    release.resolve(undefined);
    if (stage === 'between poster frames') {
      await page.clock.runFor(16);
      await page.clock.resume();
      await expect(page.locator('.painted-scene')).not.toHaveAttribute(
        'data-painting-renderer',
        'webgl',
      );
    }
    if (stage === 'during shader loading')
      await expect(page.locator('.painted-scene')).toHaveAttribute(
        'data-painting-renderer',
        'webgl',
      );
    await expect(painting).toHaveAttribute('data-motion', 'paused');
    await expect(page.locator('#top')).toHaveAttribute('data-art-motion', 'paused');
    await expect(toggle).toBeDisabled();
    await expect(toggle).toHaveAttribute('data-sky-playing', 'false');
    await expect(page.locator('#send-star')).toBeDisabled();
    const surface = await page.locator('.painting-surface').boundingBox();
    expect(surface).toBeTruthy();
    expect(await page.locator('#village').boundingBox()).toEqual(surface);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(painting).toHaveAttribute('data-motion', 'running');
    await expect(toggle).toBeEnabled();
    await expect(page.locator('#send-star')).toBeEnabled();
  });
}

test('a late poster frame cannot restart or update a disposed page', async ({
  page,
}) => {
  await delayMotionNotification(page);
  await firstPosterFrame(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  await page.clock.runFor(16);
  await expect(page.locator('#living-painting')).toHaveCount(0);
  await expect(page.locator('.painted-scene')).toHaveAttribute(
    'data-painting-renderer',
    'static',
  );
  await expect(page.locator('#motion-toggle')).toBeEnabled();
});
