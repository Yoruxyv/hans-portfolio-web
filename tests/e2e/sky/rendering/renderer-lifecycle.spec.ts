// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test, type Page } from '@playwright/test';
import { clickVillageWindow } from '../village/village-window';

// A visible visitor has priority over the ambient sky. Dismiss it before
// checking the background paths, keeping the original clock deadlines.
async function ambientSky(page: Page, until: number) {
  await page.clock.runFor(100);
  await expect(page.locator('#portfolio-night-canvas')).toHaveAttribute(
    'data-encounters',
    'ready',
  );
  await page.clock.runFor(3400);
  await page.keyboard.press('Escape');
  await page.clock.runFor(until - 3500);
}

test('the lower sky coalesces resize and visibility redraws', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window);
    let timestamp: number | undefined;
    window.requestAnimationFrame = (callback) =>
      request((time) => {
        timestamp = time;
        try {
          callback(time);
        } finally {
          timestamp = undefined;
        }
      });
    const prototype = CanvasRenderingContext2D.prototype;
    const clearRect: unknown = Object.getOwnPropertyDescriptor(
      prototype,
      'clearRect',
    )?.value;
    if (typeof clearRect !== 'function') throw new Error('Canvas clearRect missing');
    new MutationObserver((records) => {
      for (const { target } of records) {
        if (
          target instanceof HTMLCanvasElement &&
          target.id === 'portfolio-night-canvas'
        )
          target.dataset.widthWrites = String(
            Number(target.dataset.widthWrites ?? 0) + 1,
          );
      }
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['width'],
    });
    let previous: number | undefined;
    prototype.clearRect = function (this: CanvasRenderingContext2D, x, y, w, h) {
      if (this.canvas.id === 'portfolio-night-canvas' && timestamp !== undefined) {
        if (timestamp === previous) this.canvas.dataset.duplicatePaint = 'true';
        previous = timestamp;
        this.canvas.dataset.paintFrame = String(timestamp);
      }
      Reflect.apply(clearRect, this, [x, y, w, h]);
    };
  });
  await page.goto('./');
  await page.evaluate(() => {
    scrollTo({ top: 1440, behavior: 'instant' });
  });
  const canvas = page.locator('#portfolio-night-canvas');
  await expect(canvas).toHaveAttribute('data-running', 'true');
  await expect(canvas).toHaveAttribute('data-paint-frame', /\d/);
  await expect(canvas).toHaveAttribute('data-width-writes', /\d/);
  const initialWidthWrites = await canvas.getAttribute('data-width-writes');
  const paint = await canvas.evaluate(async (element) => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('resize'));
    const frame = element.getAttribute('data-paint-frame');
    await new Promise(requestAnimationFrame);
    const hidden = element.getAttribute('data-paint-frame');
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    await new Promise(requestAnimationFrame);
    return { frame, hidden, restored: element.getAttribute('data-paint-frame') };
  });
  expect(paint.hidden).toBe(paint.frame);
  expect(paint.restored).not.toBe(paint.hidden);
  await expect(canvas).not.toHaveAttribute('data-duplicate-paint', 'true');
  expect(await canvas.getAttribute('data-width-writes')).toBe(initialWidthWrites);

  await page.setViewportSize({ width: 1280, height: 960 });
  await expect(canvas).toHaveAttribute('width', '1280');
});

test('lower sky draws temporary constellations with different paths', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60_000));
  await page.addInitScript(() => {
    Math.random = () => 0.98;
    const context = CanvasRenderingContext2D.prototype;
    const stroke: unknown = Object.getOwnPropertyDescriptor(context, 'stroke')?.value;
    if (typeof stroke !== 'function') throw new Error('Missing Canvas stroke');
    Object.defineProperty(context, 'stroke', {
      value(this: CanvasRenderingContext2D, ...args: unknown[]) {
        const [visible, length] = this.getLineDash();
        if (this.canvas.id === 'portfolio-night-canvas' && visible && length) {
          const { dataset } = this.canvas;
          dataset.traced = String(Number(dataset.traced ?? 0) + 1);
          dataset.pathLength = String(length);
          if (visible < length) dataset.drawing = 'true';
        }
        Reflect.apply(stroke, this, args);
      },
    });
  });
  await page.goto('./');
  await page.evaluate(() => {
    scrollTo({ top: 1044, behavior: 'instant' });
  });
  const sky = page.locator('#portfolio-night-canvas');

  await ambientSky(page, 5_500);
  await expect(sky).toHaveAttribute('data-drawing', 'true');
  const first = Number(await sky.getAttribute('data-path-length'));
  expect(first).toBeGreaterThan(0);

  await page.clock.runFor(4_500);
  const finished = await sky.getAttribute('data-traced');
  await page.clock.runFor(2_000);
  await expect(sky).toHaveAttribute('data-traced', finished ?? '');

  await page.clock.runFor(6_500);
  const second = Number(await sky.getAttribute('data-path-length'));
  expect(Number(await sky.getAttribute('data-traced'))).toBeGreaterThan(
    Number(finished),
  );
  expect(Math.abs(first - second)).toBeGreaterThan(12);
});

test('automatic and footer shooting stars use varied lower-sky origins', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60_000));
  await page.addInitScript(() => {
    let seed = 43;
    Math.random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const context = CanvasRenderingContext2D.prototype;
    const move: unknown = Object.getOwnPropertyDescriptor(context, 'moveTo')?.value;
    if (typeof move !== 'function') throw new Error('Missing Canvas moveTo');
    Object.defineProperty(context, 'moveTo', {
      value(this: CanvasRenderingContext2D, x: number, y: number) {
        if (this.canvas.id === 'portfolio-night-canvas' && this.lineWidth === 0.75) {
          const { dataset } = this.canvas;
          if (dataset.originLaunch !== dataset.launchCount) {
            dataset.origin = `${x},${y}`;
            dataset.originLaunch = dataset.launchCount;
          }
        }
        Reflect.apply(move, this, [x, y]);
      },
    });
  });
  await page.goto('./');
  const sky = page.locator('#portfolio-night-canvas');
  const send = page.getByRole('button', { name: 'Send a shooting star' });
  await send.evaluate((button) => {
    button.scrollIntoView({ behavior: 'instant' });
  });
  await ambientSky(page, 6_500);
  await expect(sky).toHaveAttribute('data-launch-count', '0');
  await page.clock.runFor(6_000);
  await expect(sky).toHaveAttribute('data-launch-count', '1');
  const ambient = await sky.getAttribute('data-origin');
  expect(ambient).toBeTruthy();

  await send.focus();
  await page.keyboard.press('Enter');
  await page.clock.runFor(100);
  await expect(sky).toHaveAttribute('data-launch-count', '2');
  const first = await sky.getAttribute('data-origin');
  expect(first).not.toBe(ambient);

  await page.clock.runFor(2_100);
  await page.keyboard.press('Enter');
  await page.clock.runFor(100);
  await expect(sky).toHaveAttribute('data-launch-count', '3');
  expect(await sky.getAttribute('data-origin')).not.toBe(first);
});

for (const fault of ['program', 'buffer', 'texture', 'binding', 'upload'] as const) {
  test(`painting falls back when WebGL ${fault} setup fails`, async ({ page }) => {
    await page.addInitScript((failure) => {
      const gl = WebGLRenderingContext.prototype;
      if (failure === 'program')
        Object.defineProperty(gl, 'createProgram', { value: () => null });
      if (failure === 'buffer')
        Object.defineProperty(gl, 'createBuffer', { value: () => null });
      if (failure === 'texture')
        Object.defineProperty(gl, 'createTexture', { value: () => null });
      if (failure === 'binding') gl.getUniformLocation = () => null;
      if (failure === 'upload') {
        gl.texImage2D = function () {
          this.enable(-1);
        };
      }
    }, fault);
    await page.goto('./');
    await expect(page.locator('.painted-scene')).toHaveAttribute(
      'data-painting-renderer',
      'canvas2d',
    );
    await expect(page.locator('#living-painting')).toHaveCount(1);
    await expect(page.locator('#living-painting')).toHaveAttribute(
      'data-motion',
      'running',
    );
  });
}

for (const [asset, url] of [
  ['depth mask', '**/*painting-depth*.png'],
  ['fragment shader', '**/*.glsl'],
] as const) {
  test(`painting falls back when the ${asset} cannot be loaded`, async ({ page }) => {
    await page.route(url, (route) => route.fulfill({ status: 404 }));
    await page.goto('./');

    await expect(page.locator('.painted-scene')).toHaveAttribute(
      'data-painting-renderer',
      'canvas2d',
    );
    await expect(page.locator('#living-painting')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Pause animation' })).toBeEnabled();
  });
}

function reportSoftwareWebGL() {
  const gl = WebGLRenderingContext.prototype;
  const getParameter: unknown = Object.getOwnPropertyDescriptor(
    gl,
    'getParameter',
  )?.value;
  if (typeof getParameter !== 'function') throw new Error('Missing WebGL API');
  gl.getParameter = function (parameter: number): unknown {
    const info = this.getExtension('WEBGL_debug_renderer_info');
    return info?.UNMASKED_RENDERER_WEBGL === parameter
      ? 'SwiftShader'
      : Reflect.apply(getParameter, this, [parameter]);
  };
}

test('software WebGL keeps the animated hero within a smaller render budget', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.addInitScript(reportSoftwareWebGL);
  await page.goto('./');

  await expect(page.locator('.painted-scene')).toHaveAttribute(
    'data-painting-renderer',
    'webgl',
  );
  const canvas = page.locator('#living-painting');
  await expect(canvas).toHaveAttribute('width', '640');
  await expect(canvas).toHaveAttribute('data-motion', 'running');
});

test.describe('touch with software graphics', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('uses Canvas 2D without loading WebGL assets', async ({ page }) => {
    await page.addInitScript(reportSoftwareWebGL);
    const webglRequests: string[] = [];
    page.on('request', (request) => {
      if (/\/(?:painting-depth\.png|painting-shader\.glsl)$/.test(request.url()))
        webglRequests.push(request.url());
    });
    await page.goto('./');

    await expect(page.locator('.painted-scene')).toHaveAttribute(
      'data-painting-renderer',
      'canvas2d',
    );
    await expect(page.locator('#living-painting')).toHaveCount(1);
    await expect(page.locator('#living-painting')).toHaveAttribute(
      'data-motion',
      'running',
    );
    expect(webglRequests).toEqual([]);
  });
});

test('context loss switches to one canvas and releases it on teardown', async ({
  page,
}) => {
  await page.goto('./');
  const scene = page.locator('.painted-scene');
  const canvas = page.locator('#living-painting');
  await expect(scene).toHaveAttribute('data-painting-renderer', 'webgl');
  await canvas.evaluate((element) => {
    if (!(element instanceof HTMLCanvasElement))
      throw new Error('Missing painting canvas');
    const extension = element.getContext('webgl')?.getExtension('WEBGL_lose_context');
    if (!extension) throw new Error('Missing WebGL context loss support');
    extension.loseContext();
  });
  await expect(scene).toHaveAttribute('data-painting-renderer', 'canvas2d');
  await expect(page.locator('#village')).toHaveCSS('translate', 'none');
  await expect(canvas).toHaveCount(1);
  await expect(canvas).toHaveAttribute('data-motion', 'running');
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  await expect(canvas).toHaveCount(0);
  await expect(scene).toHaveAttribute('data-painting-renderer', 'static');
  await expect(scene.locator('.night-painting')).toHaveCSS('opacity', '1');
  await expect(page.locator('#portfolio-night')).toHaveAttribute(
    'data-pause-reason',
    'disposed',
  );
});

for (const selector of ['.site', '.painting-surface']) {
  test(`${selector} renderer failure preserves essential controls`, async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.addInitScript((target) => {
      window.ResizeObserver = class extends ResizeObserver {
        override observe(element: Element, options?: ResizeObserverOptions) {
          if (element.matches(target))
            throw new Error('Simulated renderer setup failure');
          super.observe(element, options);
        }
      };
    }, selector);
    await page.goto('./');
    if (selector === '.site') {
      await expect(page.locator('#portfolio-night')).toHaveAttribute(
        'data-pause-reason',
        'disposed',
      );
    } else {
      await expect(page.locator('#living-painting')).toHaveCount(0);
    }
    const category = page.locator('button[data-category="code"]');
    await category.click();
    await expect(category).toHaveAttribute('aria-pressed', 'true');
    await page.locator('button[data-copy-email]').click();
    await expect(page.locator('#contact-status')).toHaveText('Email copied.');
    await page
      .getByRole('button', { name: /^Inspect screenshot:/ })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.locator('[data-open-project]').first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });
}

test('visibility and persisted page transitions pause and resume the same painting', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const request = window.requestAnimationFrame.bind(window);
    const frames = new WeakMap<FrameRequestCallback, number>();
    window.requestAnimationFrame = (callback) =>
      request((time) => {
        if (frames.get(callback) === time)
          document.documentElement.dataset.duplicateFrame = 'true';
        frames.set(callback, time);
        callback(time);
      });
  });
  await page.goto('./');
  const canvas = page.locator('#living-painting');
  await expect(canvas).toHaveAttribute('data-motion', 'running');
  await clickVillageWindow(page.locator('#window-discovery'));
  await expect(page.locator('#desk-dialog')).toBeVisible();
  await expect(canvas).toHaveAttribute('data-motion', 'paused');
  await page.keyboard.press('Escape');
  await expect(canvas).toHaveAttribute('data-motion', 'running');
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
  );
  await expect(canvas).toHaveAttribute('data-motion', 'paused');
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  );
  await expect(canvas).toHaveAttribute('data-motion', 'running');
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
  );
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  );
  await expect(canvas).toHaveAttribute('data-motion', 'paused');
  await expect(page.locator('#motion-toggle')).toBeDisabled();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(canvas).toHaveAttribute('data-motion', 'running');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(canvas).toHaveAttribute('data-motion', 'paused');
  const frames = await canvas.getAttribute('data-rendered-frames');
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
  await expect(canvas).toHaveAttribute('data-rendered-frames', frames ?? '');
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(canvas).toHaveAttribute('data-motion', 'running');
  await expect(canvas).toHaveCount(1);
  await page.evaluate(async () => {
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    await new Promise<void>((done) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          done();
        });
      });
    });
  });
  await expect(page.locator('html')).not.toHaveAttribute(
    'data-duplicate-frame',
    'true',
  );
});

test('a failed responsive texture upload releases WebGL resources and leaves one renderer', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./');
  const scene = page.locator('.painted-scene');
  const canvas = page.locator('#living-painting');
  const poster = scene.locator('.night-painting');
  await expect(scene).toHaveAttribute('data-painting-renderer', 'webgl');
  const initial = await poster.evaluate((image) => {
    if (!(image instanceof HTMLImageElement))
      throw new Error('Missing painting poster');
    return image.currentSrc;
  });
  await canvas.evaluate((element) => {
    if (!(element instanceof HTMLCanvasElement))
      throw new Error('Missing painting canvas');
    const context = element.getContext('webgl');
    if (!context) throw new Error('Missing WebGL context');
    for (const method of ['deleteBuffer', 'deleteTexture', 'deleteProgram'] as const) {
      const remove = context[method].bind(context);
      context[method] = (resource) => {
        if (resource) document.body.dataset[method] = 'released';
        remove(resource);
      };
    }
    context.texImage2D = () => {
      context.enable(-1);
    };
  });
  await page.setViewportSize({ width: 1600, height: 900 });
  await expect
    .poll(() =>
      poster.evaluate((image) => {
        if (!(image instanceof HTMLImageElement))
          throw new Error('Missing painting poster');
        return image.currentSrc;
      }),
    )
    .not.toBe(initial);
  await expect(scene).toHaveAttribute('data-painting-renderer', 'canvas2d');
  for (const resource of ['buffer', 'texture', 'program']) {
    await expect(page.locator('body')).toHaveAttribute(
      'data-delete-' + resource,
      'released',
    );
  }
  await expect(canvas).toHaveCount(1);
  await expect(canvas).toHaveAttribute('data-motion', 'running');
});

test('page teardown cancels painting boot before the first frame', async ({ page }) => {
  await page.addInitScript(() => {
    const boot = new MutationObserver(() => {
      if (!document.getElementById('living-painting')) return;
      boot.disconnect();
      window.dispatchEvent(new PageTransitionEvent('pagehide'));
    });
    boot.observe(document, { childList: true, subtree: true });
  });
  await page.goto('./');
  await expect(page.locator('#portfolio-night')).toHaveAttribute(
    'data-pause-reason',
    'disposed',
  );
  // A teardown before the first resize must leave the lower sky unmeasured.
  await expect(page.locator('#portfolio-night-canvas')).not.toHaveAttribute(
    'data-star-count',
  );
  await expect(page.locator('#living-painting')).toHaveCount(0);
  await expect(page.locator('.painted-scene')).toHaveAttribute(
    'data-painting-renderer',
    'static',
  );
});

test('painting keeps the poster until the background shader link is complete', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const proto = WebGLRenderingContext.prototype;
    const getExtension = Object.getOwnPropertyDescriptor(proto, 'getExtension')
      ?.value as unknown;
    const getProgramParameter = Object.getOwnPropertyDescriptor(
      proto,
      'getProgramParameter',
    )?.value as unknown;
    const completionStatus = 0x91b1;
    if (typeof getExtension !== 'function' || typeof getProgramParameter !== 'function')
      throw new Error('The WebGL probe could not attach');
    Object.defineProperty(proto, 'getExtension', {
      value(this: WebGLRenderingContext, name: string) {
        return name === 'KHR_parallel_shader_compile'
          ? { COMPLETION_STATUS_KHR: completionStatus }
          : (Reflect.apply(getExtension, this, [name]) as unknown);
      },
    });
    Object.defineProperty(proto, 'getProgramParameter', {
      value(this: WebGLRenderingContext, program: WebGLProgram, parameter: number) {
        const observed = document.documentElement.dataset;
        if (parameter === completionStatus) {
          observed.shaderPolled = 'true';
          return observed.finishShader === 'true';
        }
        if (parameter === this.LINK_STATUS) observed.linkInspected = 'true';
        return Reflect.apply(getProgramParameter, this, [
          program,
          parameter,
        ]) as unknown;
      },
    });
  });

  await page.goto('./');
  const documentRoot = page.locator('html');
  const scene = page.locator('.painted-scene');
  await expect(documentRoot).toHaveAttribute('data-shader-polled', 'true');
  await expect(documentRoot).not.toHaveAttribute('data-link-inspected', 'true');
  await expect(scene).not.toHaveAttribute('data-painting-renderer', 'webgl');
  await expect(scene.locator('.night-painting')).toBeVisible();
  await documentRoot.evaluate((root) => {
    root.setAttribute('data-finish-shader', 'true');
  });

  await expect(documentRoot).toHaveAttribute('data-link-inspected', 'true');
  await expect(scene).toHaveAttribute('data-painting-renderer', 'webgl');
  await expect(page.locator('#living-painting')).toHaveAttribute(
    'data-motion',
    'running',
  );
});

test('the live mobile starfield omits only sprites hidden above the hero mask', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const prototype = CanvasRenderingContext2D.prototype;
    const drawImage = Object.getOwnPropertyDescriptor(prototype, 'drawImage')
      ?.value as unknown;
    if (typeof drawImage !== 'function')
      throw new Error('The starfield probe could not attach');
    Object.defineProperty(prototype, 'drawImage', {
      value(this: CanvasRenderingContext2D, ...args: unknown[]) {
        if (this.canvas.id === 'portfolio-night-canvas') {
          const mask = this.canvas.parentElement?.style.maskImage;
          const limit = Number(
            /transparent ([\d.]+)px,\s*(?:rgb|#)/u.exec(mask ?? '')?.[1],
          );
          const [, , top, , height] = args;
          if (limit > 0 && typeof top === 'number' && typeof height === 'number') {
            if (top + height <= limit - 1) this.canvas.dataset.hiddenSprite = 'true';
            if (top >= limit) this.canvas.dataset.visibleSprite = 'true';
          }
        }
        Reflect.apply(drawImage, this, args);
      },
    });
  });

  await page.goto('./');
  const canvas = page.locator('#portfolio-night-canvas');
  await expect(canvas).toHaveAttribute('data-running', 'true');
  await expect(canvas).toHaveAttribute('data-visible-sprite', 'true');
  await expect(canvas).not.toHaveAttribute('data-hidden-sprite', 'true');
});
