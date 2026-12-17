// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { clickVillageWindow, expectVillageFocus } from './village-window';

const opener = '[aria-controls="nursery-dialog"]';
const scene = '[data-nursery]';
const field = '.nursery-field';
const release = '.nursery-release';

async function visitVillage(page: Page) {
  await page.goto('./');
  await expect(page.locator('#motion-toggle')).toHaveAttribute(
    'data-sky-playing',
    /^(true|false)$/,
  );
}

async function expectCreation(svg: Locator, kind: string) {
  await expect(svg.locator('.disc use')).toHaveAttribute('href', `#creation-${kind}`);
  await expect(svg.locator('.core')).toHaveAttribute('href', `#creation-${kind}-core`);
}

async function gesture(page: Page, path: [number, number][]) {
  const box = await page.locator(field).boundingBox();
  if (!box) throw new Error('The nursery field is missing');
  const move = ([x, y]: [number, number]) =>
    page.mouse.move(box.x + box.width * x, box.y + box.height * y);
  await move(path[0] ?? [0.5, 0.5]);
  await page.mouse.down();
  for (const point of path.slice(1)) await move(point);
  await page.mouse.up();
}

test('the nursery creates distinct silhouettes and releases the same shapes into the painting', async ({
  page,
}) => {
  await visitVillage(page);
  await expect(page.locator(field)).toHaveCount(0);
  await expect(page.locator('[data-passages]')).toHaveCount(0);
  const loop: [number, number][] = Array.from({ length: 21 }, (_, i) => {
    const angle = (i * Math.PI) / 10;
    return [0.5 + 0.09 * Math.cos(angle), 0.53 + 0.19 * Math.sin(angle)];
  });
  const paths: Record<string, [number, number][][]> = {
    gold: [[[0.33, 0.6]], [[0.34, 0.59]]],
    blue: [[[0.66, 0.45]], [[0.67, 0.46]]],
    comet: [
      [
        [0.3, 0.6],
        [0.45, 0.57],
        [0.62, 0.54],
        [0.73, 0.5],
      ],
    ],
    twin: [[[0.33, 0.89]], [[0.66, 0.89]]],
    ring: [loop],
    nebula: [loop.slice(0, 15)],
  };
  const dialog = page.getByRole('dialog', { name: 'The Star Nursery' });
  for (const [kind, gestures] of Object.entries(paths)) {
    await clickVillageWindow(page.locator(opener));
    await expect(dialog).toHaveCSS('animation-name', 'night-open');
    await expect(dialog).toHaveCSS('opacity', '1');
    await expect(page.locator(field)).toBeEnabled();
    const mounted = await page.locator(field + ' canvas').elementHandle();
    for (const path of gestures) await gesture(page, path);
    await expect(page.locator(scene)).toHaveAttribute('data-creation', kind);
    await expectCreation(page.locator('.nursery-shape'), kind);
    const layers = await page.locator('.nursery-shape').evaluate((shape) => {
      const birth = shape.getAnimations()[0];
      const material = shape.querySelector('.disc use');
      const core = shape.querySelector('.core');
      if (!birth || !core || !material) throw new Error('Missing formation layers');
      const snapshot = (time: number) => {
        for (const animation of shape.getAnimations({ subtree: true })) {
          animation.pause();
          animation.currentTime = time;
        }
        const style = getComputedStyle(material);
        return {
          material: [style.rotate, style.scale, style.transform],
          core: getComputedStyle(core).opacity,
        };
      };
      const settled = snapshot(3400);
      const later = snapshot(5650);
      return { duration: Number(birth.effect?.getTiming().duration), settled, later };
    });
    expect(layers.duration).toBeGreaterThanOrEqual(2500);
    expect(layers.duration).toBeLessThanOrEqual(3500);
    expect(layers.settled.core).not.toBe(layers.later.core);
    expect(layers.settled.material).not.toEqual(layers.later.material);
    if (kind === 'twin') {
      const uncut = await page.locator('.nursery-shape .disc use').evaluate((use) => {
        const orbit = use.getAnimations()[0];
        const canvas = use.closest('svg')?.getBoundingClientRect();
        const modal = use.closest('dialog')?.getBoundingClientRect();
        if (!orbit || !canvas || !modal) return false;
        orbit.pause();
        return [300, 900, 1500, 2500, 3400].every((time) => {
          orbit.currentTime = time;
          const bounds = use.getBoundingClientRect();
          return [canvas, modal].every(
            (frame) =>
              bounds.left >= frame.left &&
              bounds.right <= frame.right &&
              bounds.top >= frame.top &&
              bounds.bottom <= frame.bottom,
          );
        });
      });
      expect(uncut).toBe(true);
    }
    await page.locator(release).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator(opener)).toBeFocused();
    const flight = page.locator(`.painted-creation[data-creation="${kind}"]`);
    await expectCreation(flight, kind);
    const passage = await flight.evaluate((node) => {
      const path = node.getAnimations()[0];
      const frame = node.closest('svg');
      const trigger = document.querySelector('[aria-controls="nursery-dialog"]');
      if (!path || !frame || !trigger) throw new Error('Missing release path');
      const duration = Number(path.effect?.getTiming().duration);
      const position = (fraction: number) => {
        path.pause();
        path.currentTime = duration * fraction;
        const box = node.getBoundingClientRect();
        return [box.x + box.width / 2, box.y + box.height / 2] as const;
      };
      const [x, y] = position(0.21);
      const window = trigger.getBoundingClientRect();
      const [, sky] = position(0.74);
      const thread = frame.querySelector('.filigree use');
      return {
        gap: Math.hypot(
          x - window.x - window.width / 2,
          y - window.y - window.height / 2,
        ),
        climb: y - sky,
        route: getComputedStyle(node).offsetPath,
        wake: thread?.getAttribute('href'),
      };
    });
    expect(passage.gap).toBeLessThan(1);
    expect(passage.climb).toBeGreaterThan(70);
    expect(passage.route).toContain('#ascent-' + kind);
    expect(passage.wake).toBe('#ascent-' + kind);
    await flight.evaluate((node) => {
      node.getAnimations()[0]?.finish();
    });
    await expect(flight).toHaveCount(0);
    const memories = await page.evaluate(() =>
      localStorage.getItem('hans-valerie:atlas:v1'),
    );
    expect(memories?.[0]).toBe('1');
    expect(memories?.[5]).toBe(kind === 'nebula' ? '1' : '0');
    await expect(page.locator(field)).toHaveCount(0);
    expect(
      await mounted.evaluate(
        (c) => c instanceof HTMLCanvasElement && [c.width, c.height],
      ),
    ).toEqual([1, 1]);
    await mounted.dispose();
  }
});

test('the twin carries its position and orbital phase into the painting', async ({
  page,
}) => {
  await visitVillage(page);
  await page.locator(opener).press('Enter');
  await gesture(page, [[0.2, 0.15]]);
  await gesture(page, [[0.62, 0.38]]);
  const preview = page.locator('.nursery-shape');
  const from = await preview.evaluate((node) => {
    const birth = node.getAnimations()[0];
    const orbit = node.querySelector('use')?.getAnimations()[0];
    if (!birth || !orbit) throw new Error('Expected separate condensation and orbit');
    birth.finish();
    orbit.pause();
    orbit.currentTime = 1760;
    const { x, y, width, height } = node.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
  });
  await page.locator(release).press('Enter');
  const stamp = page.locator('.painted-creation');
  const first = await stamp.evaluate((node) => {
    const flight = node.getAnimations()[0];
    const orbit = node.querySelector('use')?.getAnimations()[0];
    if (!flight || !orbit) throw new Error('Missing trajectory or orbit');
    flight.pause();
    flight.currentTime = 0;
    const { x, y, width, height } = node.getBoundingClientRect();
    return {
      x: x + width / 2,
      y: y + height / 2,
      phase: orbit.effect?.getTiming().delay,
    };
  });
  expect(first.x).toBeCloseTo(from.x, 0);
  expect(first.y).toBeCloseTo(from.y, 0);
  expect(first.phase).toBeCloseTo(-1760, 0);
  await stamp.evaluate((node) => node.getAnimations()[0]?.finish());
  await expect(stamp).toHaveCount(0);
});

test('a tilted ring and a turning spiral stay inside a narrow dialog', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await visitVillage(page);
  for (const kind of ['ring', 'nebula']) {
    await page.locator(opener).press('Enter');
    const box = await page.locator(field).boundingBox();
    if (!box) throw new Error('Missing field');
    const path = Array.from(
      { length: kind === 'ring' ? 25 : 18 },
      (_, i): [number, number] => [
        0.23 + 0.14 * Math.cos((-i * Math.PI) / 12),
        0.22 + (0.14 * Math.sin((-i * Math.PI) / 12) * box.width) / box.height,
      ],
    );
    await gesture(page, path);
    await expect(page.locator(scene)).toHaveAttribute('data-creation', kind);
    const clearance = await page.locator('.nursery-shape').evaluate((node) => {
      const frame = node.closest('dialog')?.getBoundingClientRect();
      if (!frame) throw new Error('Missing frame');
      const animations = node.getAnimations({ subtree: true });
      const layers = Array.from(node.querySelectorAll('use'));
      return Math.min(
        ...[1050, 2100, 3000, 5350, 11100, 14800, 24800].flatMap((t) => {
          for (const animation of animations) {
            animation.pause();
            animation.currentTime = t;
          }
          return layers.map((layer) => {
            const rect = layer.getBoundingClientRect();
            return Math.min(
              rect.left - frame.left,
              frame.right - rect.right,
              rect.top - frame.top,
              frame.bottom - rect.bottom,
            );
          });
        }),
      );
    });
    expect(clearance).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
  }
});

test('an interrupted flight leaves the manual meteor independent', async ({ page }) => {
  await visitVillage(page);
  await page.locator(opener).press('Enter');
  await gesture(page, [
    [0.8, 0.5],
    [0.3, 0.5],
  ]);
  await page.locator(release).press('Enter');
  await expect(page.locator('.passage')).toBeVisible();
  await page.locator(opener).press('Enter');
  await expect(page.locator('.sky-flight')).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem('hans-valerie:atlas:v1')),
  ).toBeNull();
  await page.keyboard.press('Escape');
  await expect(page.locator('#nursery-dialog')).toBeHidden();
  await page.locator('#top').evaluate((hero) => {
    const box = hero.querySelector('.painting-map')?.getBoundingClientRect();
    if (!box) throw new Error('Missing painted sky');
    hero.dispatchEvent(
      new MouseEvent('click', {
        clientX: box.x + box.width * 0.64,
        clientY: box.y + box.height * 0.4,
      }),
    );
  });
  const meteor = page.locator('.painted-meteor');
  await expect(meteor.locator('use').first()).toHaveAttribute(
    'href',
    '#creation-meteor',
  );
  await expect(page.locator('.passage')).toHaveCount(0);
  await meteor.evaluate((node) => node.getAnimations()[0]?.finish());
  await expect(meteor).toHaveCount(0);
});

test('keyboard steering makes a comet, and Escape restores focus and clears a visit', async ({
  page,
}) => {
  await page.goto('./');
  const windowButton = page.locator(opener);
  await windowButton.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'The Star Nursery' });
  await expect(dialog).toHaveCSS('animation-name', 'none');
  await expect(page.locator(field)).toBeEnabled();
  expect(
    (await new AxeBuilder({ page }).include('#nursery-dialog').analyze()).violations,
  ).toEqual([]);
  await page.locator(field).press('Space');
  await expect(page.locator(scene)).toHaveAttribute('data-gathering', '');
  await page.keyboard.press('Escape');
  await expect(windowButton).toBeFocused();
  await windowButton.press('Enter');
  await expect(page.locator(scene)).not.toHaveAttribute('data-gathering');
  await page.locator(field).press('Space');
  for (let step = 0; step < 4; step++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect(page.locator(scene)).toHaveAttribute('data-creation', 'comet');
  await expect(page.locator(release)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-nursery-sky]')).toBeEmpty();
  await clickVillageWindow(page.locator('#window-discovery'));
  await expect(page.getByRole('heading', { name: 'Oh, you found me.' })).toBeVisible();
});

test('the window remains on the original painting anchor at responsive sizes with reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 960 });
    await expect
      .poll(() =>
        page.locator(opener).evaluate((button) => {
          if (!(button instanceof HTMLButtonElement)) throw Error('Missing button');
          const painting = document
            .querySelector('.painting-surface')
            ?.getBoundingClientRect();
          if (!painting) throw Error('Missing painting');
          const hit = button.getBoundingClientRect();
          const pane = getComputedStyle(button, '::before');
          const x = painting.left + (painting.width * 917) / 1879;
          const y = painting.top + (painting.height * 1262) / 1500;
          if (
            hit.width < 44 ||
            hit.height < 44 ||
            document.elementFromPoint(x, y) !== button
          )
            return Infinity;
          // Only the touch target shifts down on compact screens, never the pigment.
          const scale = hit.height / button.offsetHeight;
          const offset = innerWidth <= 800 ? 9 * scale : 0;
          return Math.max(
            Math.abs(hit.left + hit.width / 2 - x),
            Math.abs(hit.top + hit.height / 2 - y - offset),
            Math.abs(hit.left + parseFloat(pane.left) * scale - x),
            Math.abs(hit.top + parseFloat(pane.top) * scale - y),
          );
        }),
      )
      .toBeLessThan(1);
  }
});

test('without Canvas the same keyboard input gives a static creation', async ({
  page,
}) => {
  await page.goto('./');
  await page.evaluate(() => {
    const get: unknown = Object.getOwnPropertyDescriptor(
      HTMLCanvasElement.prototype,
      'getContext',
    )?.value;
    if (typeof get !== 'function') throw new Error('Missing Canvas API');
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value(this: HTMLCanvasElement, type: string, options: unknown): unknown {
        return this.closest('.nursery-field')
          ? null
          : Reflect.apply(get, this, [type, options]);
      },
    });
  });
  await page.locator(opener).press('Enter');
  await expect(page.locator(field)).toBeEnabled();
  for (let step = 0; step < 4; step++) await page.locator(field).press('Space');
  await expect(page.locator(scene)).toHaveAttribute('data-creation', 'blue');
  await expectCreation(page.locator('.nursery-shape'), 'blue');
  await page.locator(release).press('Enter');
  await expect(page.locator('[data-nursery-sky]')).toContainText('blue star');
});

test('one touch tap releases a creation immediately after dragging', async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) throw new Error('The preview server URL is required');
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 412, height: 839 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const page = await context.newPage();
    await page.goto('./');
    await page.locator(opener).tap();
    const dialog = page.locator('#nursery-dialog');
    await expect(dialog).toHaveCSS('opacity', '1');
    await expect(page.locator(field)).toBeEnabled();
    const box = await page.locator(field).boundingBox();
    if (!box) throw new Error('The touch field is missing');
    const session = await context.newCDPSession(page);
    const point = (x: number) => ({
      x: Math.floor(box.x + x * box.width),
      y: Math.floor(box.y + 0.5 * box.height),
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [point(0.2)],
    });
    for (const x of [0.3, 0.4, 0.5, 0.6, 0.7])
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [point(x)],
      });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await expect(page.locator(scene)).toHaveAttribute('data-creation', 'comet');
    await page.locator(release).tap();
    await expect(dialog).toBeHidden();
    await expect(page.locator('[data-nursery-sky]')).toContainText('comet');
  } finally {
    await context.close();
  }
});

test.describe('touch with still skies', () => {
  test.use({ viewport: { width: 320, height: 740 }, hasTouch: true, isMobile: true });

  for (const [path, name, releaseName] of [
    ['id/', 'Persemaian Bintang', 'Lepaskan ke langit'],
    ['zh/', '星之苗圃', '放飞到夜空'],
  ] as const) {
    test(`${name} supports localized touch and a still reward`, async ({ page }) => {
      if (path === 'id/') await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(`./${path}`);
      if (path === 'zh/') await page.locator('#motion-toggle').tap();
      await page.locator(opener).tap();
      const dialog = page.getByRole('dialog', { name });
      await expect(page.locator(field)).toBeEnabled();
      const box = await page.locator(field).boundingBox();
      if (!box) throw new Error('The touch field is missing');
      const point = {
        x: Math.floor(box.x + box.width * 0.3),
        y: Math.floor(box.y + box.height * 0.53),
      };
      const session = await page.context().newCDPSession(page);
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [point],
      });
      await expect(page.locator(scene)).toHaveAttribute('data-gathering', '');
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchCancel',
        touchPoints: [],
      });
      await session.detach();
      await expect(dialog.locator('[role=status][data-gold]')).toBeEmpty();
      await page.touchscreen.tap(point.x, point.y);
      await expect(page.locator(scene)).not.toHaveAttribute('data-creation');
      await page.touchscreen.tap(point.x, point.y);
      await expect(page.locator(scene)).toHaveAttribute('data-creation', 'gold');
      await dialog.getByRole('button', { name: releaseName }).tap();
      await expect(dialog).toBeHidden();
      await expect(page.locator(opener)).toHaveAttribute('data-starlight', '✦');
      const star = () =>
        page.locator(opener).evaluate((el) => getComputedStyle(el, '::after').content);
      expect(await star()).toContain('✦');
      await page.locator('#window-discovery').focus();
      await page.keyboard.press('Tab');
      await expectVillageFocus(page.locator(opener));
      expect(await star()).toContain('✦');
      await expect(page.locator('.painted-meteor')).toHaveCount(0);
    });
  }
});

test('settled dust keeps a low cadence and respects visibility, motion and teardown', async ({
  page,
}) => {
  await page.clock.install({ time: new Date(0) });
  await page.clock.pauseAt(new Date(60_000));
  await page.goto('./');
  await page.locator(opener).press('Enter');
  const canvas = page.locator(field + ' canvas');
  await canvas.evaluate((node) => {
    if (!(node instanceof HTMLCanvasElement)) throw new Error('Missing dust field');
    const ctx = node.getContext('2d');
    if (!ctx) throw new Error('Missing painting context');
    const clear = ctx.clearRect.bind(ctx);
    ctx.clearRect = (...args) => {
      node.dataset.paints = String(Number(node.dataset.paints ?? 0) + 1);
      clear(...args);
    };
  });
  const mounted = await canvas.elementHandle();
  const paintCount = async () => Number(await mounted.getAttribute('data-paints'));
  await gesture(page, [
    [0.15, 0.55],
    [0.72, 0.4],
  ]);
  await expect(page.locator(scene)).toHaveAttribute('data-creation', 'comet');
  await page.clock.runFor(3400);
  const initial = await paintCount();
  await page.clock.runFor(1000);
  const settled = await paintCount();
  expect(settled - initial).toBeGreaterThanOrEqual(14);
  expect(settled - initial).toBeLessThanOrEqual(21);
  const visibility = (hidden: boolean) =>
    page.evaluate((hide) => {
      if (hide)
        Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      else Reflect.deleteProperty(document, 'hidden');
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await visibility(true);
  await page.clock.runFor(1000);
  expect(await paintCount()).toBe(settled);
  for (const part of ['.core', '.disc use']) {
    await expect(page.locator('.nursery-shape ' + part)).toHaveCSS(
      'animation-play-state',
      'paused',
    );
  }
  await visibility(false);
  await page.clock.runFor(250);
  const resumed = await paintCount();
  expect(resumed).toBeGreaterThan(settled);
  // Native media-query events run outside Playwright's paused frame clock.
  // Wait for the preference and the single still frame before measuring idle time.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('body')).toHaveClass(/\bmotion-off\b/);
  const still = await paintCount();
  expect(still).toBe(resumed + 1);
  await page.clock.runFor(500);
  expect(await paintCount()).toBe(still);
  await expect(page.locator('.nursery-shape .core')).toHaveCSS(
    'animation-name',
    'none',
  );
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect(page.locator('body')).not.toHaveClass(/\bmotion-off\b/);
  await page.clock.runFor(300);
  expect(await paintCount()).toBeGreaterThan(still);
  // Escape clears dialog.open before the native close event aborts the visit.
  // Playwright's clock controls the fade timer, not delivery of that event.
  const close = await page.locator('#nursery-dialog').evaluateHandle((dialog) => {
    const done = Promise.withResolvers<undefined>();
    dialog.addEventListener(
      'close',
      () => {
        done.resolve(undefined);
      },
      { once: true },
    );
    return done;
  });
  try {
    await page.keyboard.press('Escape');
    await close.evaluate(({ promise }) => promise);
  } finally {
    await close.dispose();
  }
  await page.clock.runFor(200);
  expect(
    await mounted.evaluate(
      (c) => c instanceof HTMLCanvasElement && [c.width, c.height],
    ),
  ).toEqual([1, 1]);
  const closed = await paintCount();
  await page.clock.runFor(500);
  await expect(canvas).toHaveCount(0);
  expect(await paintCount()).toBe(closed);
  await mounted.dispose();
});
