import { expect, test } from '@playwright/test';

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

test('painting falls back when the depth mask cannot be loaded', async ({ page }) => {
  await page.route('**/*painting-depth*.png', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.goto('./');

  await expect(page.locator('.painted-scene')).toHaveAttribute(
    'data-painting-renderer',
    'canvas2d',
  );
  await expect(page.locator('#living-painting')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Pause animation' })).toBeEnabled();
});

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

  test('uses Canvas 2D without loading the WebGL depth mask', async ({ page }) => {
    await page.addInitScript(reportSoftwareWebGL);
    const maskRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().endsWith('/painting-depth.png'))
        maskRequests.push(request.url());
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
    expect(maskRequests).toEqual([]);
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
  await page.locator('#window-discovery').click();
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
