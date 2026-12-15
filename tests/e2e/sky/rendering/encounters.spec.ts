// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test, type Page } from '@playwright/test';

const canvas = '#portfolio-night-canvas';
const star = '.sky-whisper';
const planet = /Turn the wandering planet/;
const rings = /Three gold orbits/;

async function visit(page: Page) {
  await page.goto('./');
  await page.evaluate(() => {
    document.addEventListener('portfolio:sky-discovery', (e) => {
      if (!(e instanceof CustomEvent) || !Object.isFrozen(e.detail)) return;
      const detail: unknown = e.detail;
      if (detail && typeof detail === 'object' && 'discovery' in detail) {
        const root = document.documentElement;
        root.dataset.found = [root.dataset.found, detail.discovery]
          .filter(Boolean)
          .join(',');
      }
    });
  });
}
async function projects(page: Page) {
  await page.locator('#projects').evaluate((el) => {
    scrollBy({ top: el.getBoundingClientRect().top - 160, behavior: 'instant' });
  });
}
async function center(page: Page) {
  const box = await page.locator(star).boundingBox();
  if (!box) throw new Error('Missing sky target');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

test('a natural visitor keeps its transformation through scrolling and leaves with the renderer', async ({
  page,
}) => {
  const modules: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/encounters.')) modules.push(r.url());
  });
  await page.setViewportSize({ width: 1366, height: 680 });
  await visit(page);
  expect(modules).toHaveLength(0);
  const cue = page.locator(star);
  await projects(page);
  await expect(cue).toHaveAccessibleName(planet, { timeout: 12000 });
  await expect(cue).toHaveText('');
  await expect(page.locator('html')).not.toHaveAttribute('data-found');
  const first = await center(page);
  await page.mouse.click(first.x, first.y);
  await expect(cue).toHaveAccessibleName(rings);
  await page.evaluate(() => {
    scrollBy({ top: 35, behavior: 'instant' });
  });
  await expect.poll(async () => (await center(page)).y).toBeLessThan(first.y - 10);
  await expect(cue).toHaveAccessibleName(rings);
  await page.evaluate(() => {
    scrollTo({ top: 0, behavior: 'instant' });
  });
  await expect(cue).toBeHidden();
  await expect(page.locator(canvas)).toHaveAttribute('data-running', 'false');
  await projects(page);
  await expect(cue).toBeVisible();
  await expect(cue).toHaveAccessibleName(rings);
  await expect(page.locator('html')).toHaveAttribute('data-found', 'wandering-planet');
  expect(modules).toHaveLength(1);
  await page.evaluate(() => {
    window.dispatchEvent(new PageTransitionEvent('pagehide'));
  });
  await expect(cue).toHaveCount(0);
  await expect(page.locator(canvas)).toHaveAttribute('data-pause-reason', 'disposed');
  await expect(page.locator('body')).not.toHaveClass(/sky-art-hover/);
  await page.keyboard.press('Alt+Shift+v');
  await expect(cue).toHaveCount(0);
});

test('the keyboard star reaches all six visitors and both two-step discoveries with motion off', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit(page);
  await page.locator('.nav a[href="#contributions"]').click();
  const cue = page.locator(star);
  await expect(cue).toHaveAccessibleName('Invite a celestial visitor');
  await page.keyboard.press('Tab');
  await expect(cue).toBeFocused();
  await expect(cue).toHaveCSS('outline-style', 'solid');
  const discovered: string[] = [];
  for (const [name, id] of [
    [planet, 'wandering-planet'],
    [/Unfold a letter/, 'letter-to-the-stars'],
    [/Catch the golden comet/, 'golden-comet'],
    [/sky ray/, 'sky-ray'],
    [/kite string/, 'wind-kite'],
    [/lantern jelly/, 'lantern-jelly'],
  ] as const) {
    await page.keyboard.press(discovered.length ? 'ArrowRight' : 'Enter');
    await expect(cue).toHaveAccessibleName(name);
    await expect(cue).toBeFocused();
    await page.keyboard.press('Space');
    if (id === 'letter-to-the-stars') {
      expect(
        await page.evaluate(() => localStorage.getItem('hans-valerie:atlas:v1')?.[9]),
      ).toBe('0');
      await page.keyboard.press('Space');
    }
    discovered.push(id);
    await expect(page.locator('html')).toHaveAttribute(
      'data-found',
      discovered.join(','),
    );
  }
  await page.keyboard.press('Escape');
  await expect(cue).toHaveAccessibleName('Invite the next celestial visitor');
  await page.keyboard.press('Alt+Shift+s');
  await expect(page.locator(':focus')).toHaveAccessibleName(/Launch a shooting star/);
  await page.keyboard.press('Enter');
  await expect(page.locator(':focus')).toHaveAccessibleName(
    /Return the golden feather/,
  );
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator(':focus')).toHaveAccessibleName('Wake the blue star');
  await page.keyboard.press('Enter');
  await expect(page.locator(':focus')).toHaveAccessibleName('Answer the golden star');
  await page.keyboard.press('Space');
  await expect(page.locator('html')).toHaveAttribute(
    'data-found',
    [...discovered, 'last-swallow', 'answering-star'].join(','),
  );
  expect(
    await page.evaluate(() =>
      localStorage.getItem('hans-valerie:atlas:v1')?.slice(6, 14),
    ),
  ).toBe('11111111');
  await expect(page.locator(canvas)).toHaveAttribute('data-running', 'false');
});

test.describe('touch sky', () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
  test('the planet stays in its gap between paints when scrolling reverses', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await visit(page);
    const intro = page.locator('.contribution-intro');
    await intro.evaluate((el) => {
      scrollBy({ top: el.getBoundingClientRect().top - 400, behavior: 'instant' });
    });
    const cue = page.locator(star);
    await expect(cue).toHaveAccessibleName(planet, { timeout: 12000 });
    // Identify the surface by the painted globe, including on the fixed-canvas fallback.
    const painted = () =>
      page.evaluate(() => {
        const target = document.querySelector('.sky-whisper')?.getBoundingClientRect();
        if (!target) return false;
        for (const surface of document.querySelectorAll(
          'canvas:not(#living-painting)',
        )) {
          if (!(surface instanceof HTMLCanvasElement)) continue;
          const rect = surface.getBoundingClientRect();
          const x = ((target.left + 22 - rect.left) * surface.width) / rect.width;
          const y = ((target.top + 22 - rect.top) * surface.height) / rect.height;
          const pixels = surface.getContext('2d')?.getImageData(x - 5, y - 5, 10, 10);
          if (pixels?.data.every((v, i) => i % 4 !== 3 || v > 180)) {
            surface.dataset.globe = 'true';
            return true;
          }
        }
        return false;
      });
    await expect.poll(painted).toBe(true);
    const globe = page.locator('[data-globe]');
    const initial = await center(page);
    expect(initial.y).toBeGreaterThan(300);
    expect(initial.y).toBeLessThan(400);
    // The intro can settle away from the requested 400px before the globe appears.
    const introTop = () => intro.evaluate((el) => el.getBoundingClientRect().top);
    const initialGap = (await introTop()) - initial.y;
    for (const delta of [-88, 104, -16]) {
      // Read before requestAnimationFrame can correct a stale viewport coordinate.
      const shift = await globe.evaluate((el, top) => {
        const before = el.getBoundingClientRect().top;
        scrollBy({ top, behavior: 'instant' });
        return el.getBoundingClientRect().top - before;
      }, delta);
      expect(shift).toBeCloseTo(-delta, 0);
      await expect
        .poll(async () => {
          const gap = (await introTop()) - (await center(page)).y;
          return Math.abs(gap - initialGap);
        })
        .toBeLessThan(3);
      expect(await painted()).toBe(true);
    }
    const p = await center(page);
    await page.touchscreen.tap(p.x, p.y);
    await expect(cue).toHaveAccessibleName(rings);
    await page.evaluate(() => {
      scrollTo({ top: 0, behavior: 'instant' });
    });
    await expect(globe).toHaveCount(0);
    await projects(page);
    await expect(cue).toHaveAccessibleName(rings);
    await expect.poll(painted).toBe(true);
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pagehide')),
    );
    await expect(globe).toHaveCount(0);
  });
  test('a refused planet canvas still allows discovery on the night sky', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const prototype = HTMLCanvasElement.prototype;
      const get: unknown = Object.getOwnPropertyDescriptor(
        prototype,
        'getContext',
      )?.value;
      if (typeof get !== 'function') throw new Error('Missing canvas API');
      Object.defineProperty(prototype, 'getContext', {
        value(this: HTMLCanvasElement, ...args: unknown[]): unknown {
          if (this.classList.contains('sky-planet')) {
            document.documentElement.dataset.planetFallback = 'true';
            throw new Error('Canvas unavailable');
          }
          return Reflect.apply(get, this, args);
        },
      });
    });
    await visit(page);
    await projects(page);
    const cue = page.locator(star);
    await expect(cue).toHaveAccessibleName('Invite a celestial visitor');
    await cue.tap();
    await expect(page.locator('html')).toHaveAttribute('data-planet-fallback', 'true');
    await expect(page.locator('.sky-planet')).toHaveCount(0);
    await expect(cue).toHaveAccessibleName(planet);
    const p = await center(page);
    await page.touchscreen.tap(p.x, p.y);
    await expect(cue).toHaveAccessibleName(rings);
  });
  test('one tap on a glimmer and one on the illustration produce one discovery', async ({
    page,
  }) => {
    await visit(page);
    await projects(page);
    const cue = page.locator(star);
    await expect(cue).toHaveAccessibleName('Invite a celestial visitor');
    await cue.tap();
    await expect(cue).toHaveAccessibleName(planet);
    const p = await center(page);
    await page.touchscreen.tap(p.x, p.y);
    await expect(cue).toHaveAccessibleName(rings);
    await expect(page.locator('html')).toHaveAttribute(
      'data-found',
      'wandering-planet',
    );
    await expect(page.locator(canvas)).toHaveAttribute('data-launch-count', '0');
  });
});

test('a failed deferred download leaves the base sky and footer operational', async ({
  page,
}) => {
  await page.route('**/encounters.*.js', (route) => route.abort());
  await visit(page);
  const send = page.getByRole('button', { name: 'Send a shooting star', exact: true });
  await send.scrollIntoViewIfNeeded();
  const sky = page.locator(canvas);
  await expect(sky).toHaveAttribute('data-encounters', 'unavailable');
  await send.click();
  await expect(sky).toHaveAttribute('data-launch-count', '1');
  await expect(sky).toHaveAttribute('data-running', 'true');
  await expect(page.locator(star)).toHaveCount(0);
});
