import { expect, test, type Page } from '@playwright/test';

const art = /\/starry-night-\d+\.avif$/;
const painting = '.painting-surface';
const home = '#hero-title';

for (const state of ['reduced', 'returning', 'unavailable storage', 'instant']) {
  test(state + ' skips the camera from the first frame', async ({ page }) => {
    if (state === 'reduced') await page.emulateMedia({ reducedMotion: 'reduce' });
    if (state === 'returning')
      await page.addInitScript(() => {
        localStorage.setItem('hans-valerie:village', '1');
      });
    if (state === 'unavailable storage')
      await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new Error('Unavailable');
          },
        });
      });
    // Make the preloaded poster finish before the entry script, or keep
    // it pending long enough that a cold introduction would be visible.
    if (state === 'instant') {
      await page.route(/Portfolio\..*\.js$/, async (route) => {
        await page.waitForFunction(
          () =>
            document.querySelector<HTMLImageElement>('.night-painting')?.naturalWidth,
        );
        await route.continue();
      });
    } else {
      await page.route(art, async (route) => {
        await page.waitForSelector('#living-painting', { state: 'attached' });
        await route.continue();
      });
    }
    await page.goto('./');
    await expect(page.locator('#living-painting')).toBeAttached();
    await settled(page);
  });
}

test('a blocked shader falls back without waiting out the score', async ({ page }) => {
  await page.route('**/*.glsl', (route) => route.abort());
  const release = await pending(page);
  release();
  await expect(page.locator('.painted-scene')).toHaveAttribute(
    'data-painting-renderer',
    'canvas2d',
  );
  expect(await page.locator('#lamps').count()).toBe(0);
  await settled(page);
});

test('a stalled request finishes the camera once, then ignores late readiness', async ({
  page,
}) => {
  const release = await pending(page);
  await page.locator('#lamps').evaluate((node) => {
    for (const track of node.parentElement?.getAnimations({ subtree: true }) ?? [])
      track.finish();
  });
  await settled(page);
  release();
  await expect(page.locator('#living-painting')).toHaveAttribute(
    'data-motion',
    'running',
  );
  await settled(page);
});

test('without scripts the hero keeps its responsive painting and links', async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error('Missing preview URL');
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL });
  try {
    await page.goto('./');
    await expect(page.locator('#lamps')).toBeHidden();
    await expect(page.locator('.night-painting')).toBeVisible();
    await expect(page.locator('.hero-actions a[href="#projects"]')).toBeVisible();
  } finally {
    await page.close();
  }
});

for (const fail of [false, true]) {
  test(
    'evidence controls load only on selection' + (fail ? ' and fail open' : ''),
    async ({ page }) => {
      let requests = 0;
      await page.route(/viewer\.browser\..*\.js$/, async (route) => {
        requests++;
        if (fail) await route.abort();
        else await route.continue();
      });
      await page.goto('./');
      expect(requests).toBe(0);
      const opener = page.locator('[data-open-project]').first();
      await opener.click();
      const dialog = page.locator('#work-dialog');
      await expect(dialog).toBeVisible();
      if (!fail) {
        const tab = dialog.getByRole('tab').first();
        await expect(tab).toBeEnabled();
        await tab.press('End');
        await expect(dialog.getByRole('tab').last()).toBeFocused();
      }
      await expect(dialog.locator('[data-studio-panel="sources"]')).toBeVisible();
      expect(requests).toBe(1);
      await page.keyboard.press('Escape');
      await expect(opener).toBeFocused();
    },
  );
}

// Hold the real preload, never inject a production delay or test interface.
async function pending(page: Page, fail = false) {
  const gate = Promise.withResolvers<undefined>();
  await page.route(art, async (route) => {
    await gate.promise;
    if (fail) await route.abort();
    else await route.continue();
  });
  await page.goto('./', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#lamps')).toBeVisible();
  await expect(page.locator(home)).toBeVisible();
  return () => {
    gate.resolve(undefined);
  };
}

async function settled(page: Page) {
  await expect(page.locator('#lamps')).toHaveCount(0);
  await expect(page.locator(home)).toBeVisible();
  await expect(page.locator('.painting-map')).toHaveCSS('opacity', '1');
  await expect
    .poll(() =>
      page
        .locator(painting)
        .evaluate((node) => node.getAnimations({ subtree: true }).length),
    )
    .toBe(0);
}

for (const fast of [true, false]) {
  test(
    fast
      ? 'first light dissolves into the ready painting'
      : 'awakened windows ascend without moving the layout',
    async ({ page }) => {
      if (fast) await page.setViewportSize({ width: 390, height: 844 });
      const release = await pending(page);
      const before = await page.locator(home).boundingBox();
      // Seek the browser animations to a known cue, independent of CI speed.
      const lit = await page.locator('#lamps').evaluate(
        (node, elapsed) => {
          if (!node.parentElement) throw new Error('Missing poster');
          for (const track of node.parentElement.getAnimations({ subtree: true })) {
            track.pause();
            track.currentTime = elapsed;
          }
          return [...node.children].filter(
            (el) => Number(getComputedStyle(el).opacity) > 0,
          ).length;
        },
        fast ? 350 : 3100,
      );
      expect(lit).toBe(fast ? 1 : 6);
      release();
      const canvas = page.locator('#living-painting');
      await expect(canvas).toHaveAttribute('data-motion', 'running');
      const transition = await canvas.evaluate((node) =>
        node.getAnimations().map((a) => a.effect?.getTiming().duration),
      );
      expect(transition).toEqual([fast ? 1050 : 1840]);
      await settled(page);
      expect(await page.locator(home).boundingBox()).toEqual(before);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
        page.viewportSize()?.width,
      );
      await page.reload();
      await settled(page);
    },
  );
}

test('scrolling with a pending poster preserves the pose and crossfades the lamps once', async ({
  page,
}) => {
  const release = await pending(page);
  const frames = await page.locator('#lamps').evaluate((lamps) => {
    const roofs = lamps.parentElement;
    if (!roofs) throw new Error('Missing poster');
    for (const track of roofs.getAnimations({ subtree: true })) {
      track.pause();
      track.currentTime = 2400;
    }
    const pose = () => getComputedStyle(roofs).transform;
    const before = pose();
    window.dispatchEvent(new Event('scroll'));
    const first = pose();
    window.dispatchEvent(new Event('scroll'));
    const moving = roofs
      .getAnimations({ subtree: true })
      .filter((a) => a.playState === 'running');
    for (const track of moving) track.currentTime = 125 * track.playbackRate;
    return {
      before,
      first,
      middle: pose(),
      light: getComputedStyle(lamps).opacity,
      durations: moving.map(
        (a) => Number(a.effect?.getTiming().duration) / a.playbackRate,
      ),
    };
  });
  expect(frames.first).toBe(frames.before);
  expect(frames.durations).toEqual([250, 250]);
  expect(frames.middle).not.toBe(frames.before);
  expect(Number(frames.light)).toBeCloseTo(0.5);
  release();
  await settled(page);
});

for (const cue of [350, 3100]) {
  test(
    'scroll preserves the active painting handoff at ' + cue + ' ms',
    async ({ page }) => {
      const release = await pending(page);
      await page.locator('#lamps').evaluate((lamps, time) => {
        for (const track of lamps.parentElement?.getAnimations({ subtree: true }) ??
          []) {
          track.pause();
          track.currentTime = time;
        }
      }, cue);
      release();
      const canvas = page.locator('#living-painting');
      await expect(canvas).toHaveAttribute('data-motion', 'running');
      const frame = await canvas.evaluate((node) => {
        const track = node.getAnimations()[0];
        if (!track) throw new Error('Missing handoff');
        const duration = Number(track.effect?.getTiming().duration);
        track.currentTime = duration / 2;
        const pose = () => getComputedStyle(node).transform;
        const before = pose();
        window.dispatchEvent(new Event('scroll'));
        const style = getComputedStyle(node);
        return {
          before,
          after: pose(),
          mask: style.maskPosition,
          remaining: (duration - Number(track.currentTime)) / track.playbackRate,
        };
      });
      expect(frame.after).toBe(frame.before);
      if (cue === 350) expect(frame.mask).toBe('0px 50%');
      expect(frame.remaining).toBeCloseTo(250);
      await settled(page);
    },
  );
}

test('offscreen painting discards even a paused scroll handoff', async ({ page }) => {
  const release = await pending(page);
  await page.evaluate(() => {
    window.addEventListener(
      'scroll',
      () => {
        for (const track of document
          .querySelector('.painting-surface')
          ?.getAnimations({ subtree: true }) ?? [])
          track.pause();
        for (const track of document.querySelector('.painting-map')?.getAnimations() ??
          [])
          track.pause();
      },
      { once: true },
    );
    window.scrollTo({ top: 1600, behavior: 'instant' });
  });
  await expect(page.locator('.painted-scene')).not.toBeInViewport();
  await settled(page);
  release();
});

test('hiding the document cancels a scroll handoff synchronously', async ({ page }) => {
  const release = await pending(page);
  const states = await page.evaluate(() => {
    const active = () => Boolean(document.getElementById('lamps'));
    window.dispatchEvent(new Event('scroll'));
    const moving = active();
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    return [moving, active()];
  });
  expect(states).toEqual([true, false]);
  release();
});

test('one wheel scroll settles and never replays on resize or return to top', async ({
  page,
}) => {
  const release = await pending(page);
  await page.mouse.wheel(0, 420);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await settled(page);
  release();
  await page.setViewportSize({ width: 412, height: 823 });
  await expect(page.locator('.painted-scene')).toHaveCSS('width', '412px');
  await page.evaluate(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator('.painted-scene')).toBeInViewport();
  await expect(page.locator('#living-painting')).toHaveAttribute(
    'data-motion',
    'running',
  );
  await settled(page);
});

test('the first window click opens the intended dialog', async ({ page }) => {
  const release = await pending(page);
  await page.locator('#window-discovery').click();
  await expect(page.locator('#desk-dialog')).toBeVisible();
  await settled(page);
  release();
  await page.keyboard.press('Escape');
  await expect(page.locator('#window-discovery')).toBeFocused();
  await settled(page);
});

test('Tab keeps its normal focus destination', async ({ page }) => {
  const release = await pending(page);
  await page.keyboard.press('Tab');
  await expect(page.locator('.skip-link')).toBeFocused();
  await settled(page);
  release();
});

test('motion preference changes cancel the active entrance permanently', async ({
  page,
}) => {
  const release = await pending(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await settled(page);
  release();
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('#living-painting')).toHaveAttribute(
    'data-motion',
    'running',
  );
  await settled(page);
});

test('a frame observing reduced motion before the change event also settles the controls', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const match = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      const result = match(query);
      if (query.includes('prefers-reduced-motion')) {
        Object.defineProperty(result, 'matches', {
          get: () => document.documentElement.hasAttribute('data-still'),
        });
      }
      return result;
    };
  });
  await page.goto('./');
  const canvas = page.locator('#living-painting');
  await expect(canvas).toHaveAttribute('data-motion', 'running');
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-still', '');
  });
  await expect(canvas).toHaveAttribute('data-motion', 'paused');
  await expect(page.locator('#motion-toggle')).toBeDisabled();
  await settled(page);
});

test('a failed poster releases the scene and leaves links usable', async ({ page }) => {
  const release = await pending(page, true);
  release();
  await settled(page);
  await page.locator('.hero-actions a[href="#projects"]').click();
  await expect(page).toHaveURL(/#projects$/);
});

test('touch immediately yields to a single tap', async ({ browser, baseURL }) => {
  if (!baseURL) throw new Error('Missing preview URL');
  const page = await browser.newPage({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
    baseURL,
  });
  try {
    const release = await pending(page);
    await page.locator('#moon-discovery').tap();
    await expect(page.locator('#moon-discovery')).toHaveAttribute('data-found', 'true');
    await settled(page);
    release();
  } finally {
    await page.close();
  }
});

test('the first touch swipe scrolls the document during the ascent', async ({
  page,
  context,
}) => {
  const session = await context.newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await page.setViewportSize({ width: 390, height: 844 });
  const ready = await pending(page);
  await page.locator('#lamps').evaluate((node) => {
    for (const track of node.parentElement?.getAnimations({ subtree: true }) ?? []) {
      track.pause();
      track.currentTime = 3400;
    }
  });
  ready();
  const canvas = page.locator('#living-painting');
  await expect(canvas).toHaveAttribute('data-motion', 'running');
  expect(await canvas.evaluate((node) => node.getAnimations().length)).toBe(1);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 190, y: 600 }],
  });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: 190, y: 320 }],
  });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await settled(page);
});
