// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test, type Page } from '@playwright/test';
import { clickVillageWindow } from '../village/village-window';

const preference = 'midnight-frequencies.environment.v1';
const speaker = '#listen';
const open = async (page: Page, name: string) => {
  await page.locator('[aria-controls="' + name + '-dialog"]').press('Enter');
  await expect(page.locator('#' + name + '-progress')).toBeEmpty();
};

async function arm(page: Page) {
  await page.locator(speaker).press('Space');
  await expect(page.locator(speaker)).toHaveAttribute('aria-pressed', 'true');
}

// Observe native audio nodes without replacing the renderer or its clock.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const data = () => document.documentElement.dataset;
    const native = window.AudioContext;
    window.AudioContext = class extends native {
      constructor(options?: AudioContextOptions) {
        super(options);
        data().devices = String(Number(data().devices ?? 0) + 1);
        this.addEventListener('statechange', () => {
          data().device = this.state;
        });
      }
    };
    const gain = window.GainNode;
    window.GainNode = class extends gain {
      constructor(c: BaseAudioContext, options?: GainOptions) {
        super(c, options);
        if ((options?.gain ?? 0) > 1) {
          data().plays = String(Number(data().plays ?? 0) + 1);
        }
      }
      override disconnect() {
        data().stops = String(Number(data().stops ?? 0) + 1);
        super.disconnect();
      }
    };
    const pan = window.StereoPannerNode;
    window.StereoPannerNode = class extends pan {
      constructor(c: BaseAudioContext, options?: StereoPannerOptions) {
        super(c, options);
        if (Math.abs(this.pan.value) > 0.4)
          data().pan = String(Math.sign(this.pan.value));
      }
    };
    const buffer = window.AudioBufferSourceNode;
    window.AudioBufferSourceNode = class extends buffer {
      constructor(c: BaseAudioContext, options?: AudioBufferSourceOptions) {
        super(c, options);
        if ((this.buffer?.duration ?? 0) > 2.8) data().cat = 'true';
      }
    };
  });
});

test('the seven bars follow playback, motion settings and keyboard focus', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./');
  const button = page.locator(speaker);
  const motion = page.locator('#motion-toggle');
  await motion.focus();
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  await expect(button).toHaveCSS('outline-style', 'solid');
  await expect(button).toHaveCSS('width', '44px');
  await expect(button).toHaveCSS('height', '44px');
  const bars = button.locator('svg > path');
  const slash = button.locator('g path').last();
  const moving = () =>
    bars.evaluateAll((nodes) => nodes.filter((n) => n.getAnimations().length).length);
  const centers = () =>
    bars.evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        return rect.top + rect.height / 2;
      }),
    );
  await expect(bars).toHaveCount(7);
  await expect(slash).toBeVisible();
  await expect(bars.first()).toHaveCSS('transform', 'matrix(1, 0, 0, 0.65, 0, 0)');
  expect(await moving()).toBe(0);
  await page.keyboard.press('Space');
  await expect(slash).toBeHidden();
  await expect.poll(moving).toBe(7);
  await expect(button).not.toHaveAttribute('data-playing', '');
  const idle = await centers();
  const spread = (y: number[]) => Math.max(...y) - Math.min(...y);
  expect(spread(idle)).toBeGreaterThan(1);
  expect(spread(idle)).toBeLessThan(2.1);
  await expect.poll(centers).not.toEqual(idle);
  await page.keyboard.press('Tab');
  await expect(page.locator('#moon-discovery')).toBeFocused();
  await open(page, 'atlas');
  await page.locator('.fa-open').press('Enter');
  await expect(button).toHaveAttribute('data-playing', '');
  await expect(slash).toBeHidden();
  await expect(button).not.toHaveAttribute('data-playing', '');
  await expect.poll(moving).toBe(7);
  await expect(slash).toBeHidden();
  await page.keyboard.press('Escape');
  await open(page, 'wind');
  await page.locator('.wind-field button').first().press('Enter');
  await expect(button).toHaveAttribute('data-playing', '');
  // An animation can be running while all seven bars still share a baseline.
  const wave = await centers();
  expect(spread(wave)).toBeGreaterThan(spread(idle) + 0.6);
  await expect
    .poll(async () => {
      const next = await centers();
      return next.some((y, i) => Math.abs(y - (wave[i] ?? y)) > 1);
    })
    .toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(moving).toBe(0);
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(slash).toBeHidden();
  await expect(bars.first()).toHaveCSS('transform', 'none');
  await page.keyboard.press('Escape');
  await expect(button).not.toHaveAttribute('data-playing', '');
  await button.press('Enter');
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(slash).toBeVisible();
});

test('refresh remembers sound without autoplay and allows immediate mute', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./');
  const root = page.locator('html');
  const button = page.locator(speaker);
  await arm(page);
  await page.reload();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await expect(root).not.toHaveAttribute('data-devices', /./);
  const bar = button.locator('svg > path').first();
  await expect(bar).toHaveCSS('animation-name', 'waveform');
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(root).not.toHaveAttribute('data-devices', /./);
  await page.reload();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await expect(button.locator('g path').last()).toBeVisible();
  await expect(bar).toHaveCSS('animation-name', 'none');
  await arm(page);
  await page.reload();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await open(page, 'atlas');
  await page.locator('.fa-open').press('Enter');
  await expect(root).toHaveAttribute('data-plays', '1');
  await expect(root).toHaveAttribute('data-devices', '1');
  await page.keyboard.press('Escape');
  await page.locator('#motion-toggle').click();
  await expect(bar).toHaveCSS('animation-name', 'none');
  await expect(button).toHaveAttribute('aria-pressed', 'true');
});

test('opt-in sound follows accepted book turns and shared mute', async ({ page }) => {
  const requested: string[] = [];
  page.on('request', (r) => {
    if (/soundscape\.|kitten\..*wav/.test(r.url())) requested.push(r.url());
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const root = page.locator('html');
  const button = page.getByRole('button', { name: 'Environmental sound', exact: true });
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await open(page, 'atlas');
  await page.locator('.fa-open').press('Enter');
  await page.keyboard.press('Escape');
  expect(requested).toEqual([]);
  await expect(root).not.toHaveAttribute('data-devices', /./);
  await arm(page);
  await open(page, 'atlas');
  await page.locator('.fa-open').press('Enter');
  await expect(root).toHaveAttribute('data-plays', '1');
  await page.keyboard.press('ArrowRight');
  await expect(root).toHaveAttribute('data-plays', '2');
  const forward = await root.getAttribute('data-pan');
  expect(forward).toBe('-1');
  await page.keyboard.press('ArrowLeft');
  await expect(root).toHaveAttribute('data-plays', '3');
  await expect(root).toHaveAttribute('data-pan', '1');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('.fa-open')).toBeVisible();
  await expect(root).toHaveAttribute('data-plays', '3');
  await page.keyboard.press('Escape');
  await button.click();
  await expect(root).toHaveAttribute('data-device', 'closed');
  expect(await page.evaluate((key) => localStorage.getItem(key), preference)).toBe(
    'off',
  );
  await open(page, 'wind');
  await expect(page.locator('.wind-sound')).toHaveAttribute('aria-pressed', 'false');
  expect(requested).toHaveLength(1);
});

test('kitten waits for three accepted strokes, aborts stale audio and reuses verified PCM', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const root = page.locator('html');
  let requests = 0;
  const held = Promise.withResolvers<undefined>();
  await page.route('**/kitten.*.wav', async (route) => {
    requests++;
    if (requests === 1) await held.promise;
    await route.continue();
  });
  await page.goto('./');
  await arm(page);
  for (let pass = 0; pass < 3; pass++) {
    await open(page, 'visitor');
    const field = page.locator('.visitor-field');
    await field.press('Enter');
    await field.press('Enter');
    expect(requests).toBe(Math.min(pass, 2));
    await field.press('Enter');
    if (pass === 0) {
      await expect.poll(() => requests).toBe(1);
      await expect(page.locator(speaker)).not.toHaveAttribute('data-playing', '');
      await page.keyboard.press('Escape');
      await expect(page.locator('.visitor-field')).toHaveCount(0);
      held.resolve(undefined);
      await expect(root).not.toHaveAttribute('data-cat', 'true');
    } else {
      await expect(root).toHaveAttribute('data-cat', 'true');
      await expect(page.locator(speaker)).toHaveAttribute('data-playing', '');
      await field.press('Enter');
      await expect(root).toHaveAttribute('data-plays', String(pass + 1));
      await page.keyboard.press('Escape');
      await root.evaluate((el) => {
        el.removeAttribute('data-cat');
      });
    }
  }
  expect(requests).toBe(2);
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
  );
  await expect(root).toHaveAttribute('data-device', 'closed');
});

test('one starlight sound follows the real adaptive backdrop and stops on close', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const held = Promise.withResolvers<undefined>();
  await page.route('**/moonkeeper.*.webp', async (route) => {
    await held.promise;
    await route.continue();
  });
  await page.goto('./');
  await arm(page);
  const root = page.locator('html');
  const opener = page.locator('[aria-controls="moonkeeper-dialog"]');
  await clickVillageWindow(opener);
  const dialog = page.locator('#moonkeeper-dialog');
  await expect(root).toHaveAttribute('data-plays', '1');
  await expect
    .poll(() =>
      dialog.evaluate((el) => getComputedStyle(el, '::backdrop').animationDuration),
    )
    .toContain('1.2s');
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .some(
        (a) =>
          a instanceof CSSAnimation &&
          a.animationName === 'desk-star-flight' &&
          Number(a.currentTime) > 480,
      ),
  );
  await expect(root).not.toHaveAttribute('data-stops', /./);
  held.resolve(undefined);
  await expect(dialog.locator('[data-loading]')).toBeEmpty();
  await expect(root).toHaveAttribute('data-stops', '1');
  await expect(root).toHaveAttribute('data-plays', '1');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await clickVillageWindow(opener);
  await expect(root).toHaveAttribute('data-plays', '2');
  await page.keyboard.press('Escape');
  await expect(root).toHaveAttribute('data-stops', '2');
  await opener.press('Enter');
  await expect(dialog.locator('[data-loading]')).toBeEmpty();
  await expect(root).toHaveAttribute('data-plays', '2');
});

test('a second gesture cancels a pending device and storage is optional', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('Unavailable', 'SecurityError');
      },
    });
    let wait = true;
    window.AudioContext = class extends window.AudioContext {
      override resume() {
        if (!wait) return super.resume();
        wait = false;
        return new Promise<void>((resolve) => {
          window.addEventListener(
            'release-resume',
            () => {
              resolve();
            },
            { once: true },
          );
        });
      }
    };
  });
  await page.goto('./');
  const button = page.locator(speaker);
  await button.click();
  await expect(button).toHaveAttribute('aria-busy', 'true');
  await button.click();
  await expect(page.locator('html')).toHaveAttribute('data-device', 'closed');
  await page.evaluate(() => window.dispatchEvent(new Event('release-resume')));
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await arm(page);
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  await open(page, 'train');
  await expect(page.locator('.train-sound')).toHaveAttribute('aria-pressed', 'false');
});

test('the spiral, release and requested koi sound once each, with silent dust and alignment', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await arm(page);
  const root = page.locator('html');
  await open(page, 'nursery');
  const field = page.locator('.nursery-field');
  const box = await field.boundingBox();
  if (!box) throw Error('Missing nursery field');
  for (let i = 0; i < 15; i++) {
    const angle = (i * Math.PI) / 10;
    await page.mouse.move(
      box.x + box.width * (0.5 + 0.09 * Math.cos(angle)),
      box.y + box.height * (0.53 + 0.19 * Math.sin(angle)),
    );
    if (!i) await page.mouse.down();
  }
  await expect(root).not.toHaveAttribute('data-plays', /./);
  await page.mouse.up();
  await expect(page.locator('[data-creation]')).toHaveAttribute(
    'data-creation',
    'nebula',
  );
  await expect(root).toHaveAttribute('data-plays', '1');
  await page.locator('.nursery-release').press('Enter');
  await expect(root).toHaveAttribute('data-plays', '2');
  await open(page, 'moonkeeper');
  const lake = page.locator('#moonkeeper-dialog [role=application]');
  await lake.press('Space');
  await lake.press('ArrowRight');
  await expect(root).toHaveAttribute('data-plays', '2');
  await lake.press('Enter');
  await expect(root).toHaveAttribute('data-plays', '3');
  await page.keyboard.press('Escape');
  await expect(root).toHaveAttribute('data-stops', '3');
});

test('the sky responds six times across eight discoveries, only after the last fold', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  await arm(page);
  await page.locator('.nav a[href="#contributions"]').click();
  const root = page.locator('html');
  const whisper = page.locator('.sky-whisper');
  await expect(whisper).toHaveAccessibleName('Invite a celestial visitor');
  await page.keyboard.press('Tab');
  await expect(whisper).toBeFocused();
  const names = [
    /wandering planet/,
    /Unfold a letter/,
    /golden comet/,
    /sky ray/,
    /kite string/,
    /lantern jelly/,
  ];
  for (const [i, count] of [0, 1, 2, 3, 3, 4].entries()) {
    await page.keyboard.press(i ? 'ArrowRight' : 'Enter');
    await expect(whisper).toHaveAccessibleName(names[i] ?? '');
    await page.keyboard.press('Space');
    if (i === 1) {
      await expect(root).not.toHaveAttribute('data-plays', /./);
      await page.keyboard.press('Space');
    }
    expect(Number(await root.getAttribute('data-plays'))).toBe(count);
  }
  await page.keyboard.press('Escape');
  await page.keyboard.press('Alt+Shift+s');
  for (const count of [5, 6]) {
    await expect(page.locator(':focus')).toHaveAccessibleName(
      count === 5 ? /Launch a shooting star/ : /Wake the blue star/,
    );
    await page.keyboard.press('Enter');
    await expect(page.locator(':focus')).toHaveAccessibleName(
      count === 5 ? /Return the golden feather/ : /Answer the golden star/,
    );
    await page.keyboard.press('Space');
    await expect(root).toHaveAttribute('data-plays', String(count));
    if (count === 5) await page.keyboard.press('ArrowRight');
  }
});
