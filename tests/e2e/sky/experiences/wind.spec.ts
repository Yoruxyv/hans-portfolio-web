// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import AxeBuilder from '@axe-core/playwright';
import { test, expect, type Page } from '@playwright/test';

const opener = '[aria-controls="wind-dialog"]';
const titles = [
  'Spring Thief',
  'Rain with Cappuccino',
  'Fireworks Beneath My Shoes',
  'Eat the Wind',
  'Snow Country',
  'Ghost In A Flower',
];
const cues = [
  'Sw1Flgub9s8&t=224s',
  'PWbRleMGagU&t=20s',
  'BCt9lS_Uv_Y&t=89s',
  'GVrRXhS0mLs&t=192s',
  '5bpHW3ToFlQ&t=217s',
  '9lVPAWLWtWc&t=181s',
];
const entry = (page: Page) => page.locator(opener).press('Enter');
test.use({ hasTouch: true, reducedMotion: 'reduce' });

test('bell navigation wraps in both directions and supports Home and End', async ({
  page,
}) => {
  await page.goto('./');
  await entry(page);
  const bells = page.locator('.wind-field').getByRole('button');
  await expect(bells).toHaveCount(5);
  await bells.first().focus();
  for (const [key, target] of [
    ['ArrowLeft', 4],
    ['ArrowRight', 0],
    ['ArrowUp', 4],
    ['ArrowDown', 0],
    ['End', 4],
    ['Home', 0],
    ['Control+ArrowRight', 0],
  ] as const) {
    await page.keyboard.press(key);
    await expect(bells.nth(target)).toBeFocused();
  }
});

for (const [path, title, listen] of [
  ['./', 'What the Wind Kept', 'Listen to Yorushika'],
  ['./id/', 'Yang Disimpan Angin', 'Dengarkan Yorushika'],
  ['./zh/', '风留下的事', '聆听 Yorushika'],
] as const) {
  test('wind bells, six invitations and focus at ' + path, async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (r) => {
      if (/wind-audio|\.mp3|youtube|spotify|apple\.com|yorushika\.com/.test(r.url()))
        requests.push(r.url());
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await entry(page);
    const stage = page.locator('.wind-field'),
      bells = stage.getByRole('button');
    await expect(bells).toHaveCount(5);
    await expect(page.locator('#wind-dialog h2')).toHaveText(title);
    await expect(page.locator('.wind-motion')).toBeDisabled();
    await page.locator('.wind-sound').tap();
    await expect(page.locator('.wind-sound')).toHaveAttribute('aria-pressed', 'false');
    const song = page.locator('.wind-song'),
      card = page.locator('.wind-card');
    await bells.first().press('ArrowRight');
    await expect(bells.nth(1)).toBeFocused();
    for (const [i, name] of titles.entries()) {
      if (i === 5) await bells.first().press('w');
      else if (i === 0) await bells.first().tap();
      else await bells.nth(i).press('Space');
      await expect(song).toContainText(name);
      await expect(song).toContainText(listen);
      const first = await page.locator('.wind-story em').textContent();
      if (i !== 5) {
        await bells.nth(i).press('Enter');
        await expect(page.locator('.wind-story em')).not.toHaveText(first ?? '');
      }
      await song.tap();
      await expect(card).toBeVisible();
      await expect(card.locator('h3')).toHaveText(name);
      await expect(card.locator('a').first()).toHaveAttribute(
        'href',
        'https://www.youtube.com/watch?v=' + String(cues[i]),
      );
      const destinations = await card
        .locator('a')
        .evaluateAll((links) => links.map((a) => a.getAttribute('href')));
      expect(destinations[1]).toMatch(
        /^https:\/\/yorushika\.com\/lyrics\/detail\/\d+\/$/,
      );
      expect(destinations[2]).toMatch(/^https:\/\/open\.spotify\.com\/track\/\w{22}$/);
      expect(destinations[3]).toMatch(/^https:\/\/music\.apple\.com\/id\/song\/\d+$/);
      expect(destinations[4]).toBe(destinations[0]?.split('&')[0]);
      await expect(card.locator('.wind-links a')).toHaveText([
        'Spotify',
        'Apple Music',
        'YouTube',
      ]);
      await expect(card.locator('a[rel~="noopener"][target="_blank"]')).toHaveCount(5);
      await expect(card.locator('blockquote,audio,iframe,video')).toHaveCount(0);
      if (i % 2) await page.keyboard.press('Escape');
      else await card.getByRole('button').tap();
      await expect(song).toBeFocused();
    }
    if (path === './')
      expect(
        (await new AxeBuilder({ page }).include('#wind-dialog').analyze()).violations,
      ).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.locator(opener)).toBeFocused();
    await entry(page);
    await expect(song).toBeHidden();
    await expect(bells).toHaveCount(5);
    await expect(page.locator('.wind-sound')).toHaveAttribute('aria-pressed', 'false');
    expect(requests).toEqual([]);
  });
}

test('rapid continuous sweep and interrupted texture loading', async ({ page }) => {
  await page.goto('./');
  const route = '**/wind.*.webp';
  await page.route(route, (r) => r.abort(), { times: 1 });
  await entry(page);
  const retry = page.locator('#wind-dialog [data-retry]');
  await expect(retry).toBeFocused();
  await retry.click();
  const bells = page.locator('.wind-field button');
  await expect(bells).toHaveCount(5);
  await page.locator('.wind-sound').tap();
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 768 });
    await page.evaluate(
      () =>
        new Promise<void>((done) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              done();
            }),
          ),
        ),
    );
    const coords = await bells.evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.width / 3 };
      }),
    );
    expect(coords.length).toBe(5);
    const [first] = coords;
    if (!first) throw new Error('Missing bell');
    await page.mouse.move(first.x, first.y);
    await page.mouse.down();
    for (const b of coords.slice(1)) await page.mouse.move(b.x, b.y);
    await page.mouse.up();
    await expect(page.locator('.wind-song')).toContainText('Ghost In A Flower');
    await bells.first().press('Space');
    await expect(page.locator('.wind-song')).toContainText('Spring Thief');
  }
});

test('wind audio waits for a gesture, survives failed rain, and cancels pending weather', async ({
  page,
}) => {
  if (!(await page.evaluate(() => typeof AudioContext === 'function'))) {
    await page.goto('./');
    await entry(page);
    await page.locator('.wind-field button').first().press('Enter');
    await expect(page.locator('.wind-sound')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.wind-song')).toContainText('Spring Thief');
    return;
  }
  const audio: string[] = [];
  page.on('request', (r) => {
    if (/wind-audio|\.mp3/.test(r.url())) audio.push(r.url());
  });
  await page.addInitScript(() => {
    const Native = window.AudioContext;
    window.AudioContext = class extends Native {
      constructor(options?: AudioContextOptions) {
        super(options);
        this.addEventListener('statechange', () => {
          document.documentElement.dataset.audio = this.state;
        });
      }
    };
  });
  await page.goto('./');
  await entry(page);
  const bells = page.locator('.wind-field button');
  await expect(bells).toHaveCount(5);
  expect(audio).toEqual([]);
  await page.route('**/rain.*.mp3', (r) => r.abort());
  await bells.nth(1).press('Enter');
  await expect.poll(() => audio.length).toBe(2);
  await expect(page.locator('html')).toHaveAttribute('data-audio', 'running');
  let resume = () => {};
  const pending = new Promise<void>((done) => {
    resume = done;
  });
  await page.route('**/grove.*.mp3', async (r) => {
    await pending;
    await r.continue();
  });
  const request = page.waitForRequest('**/grove.*.mp3');
  await bells.first().press('Enter');
  await request;
  await bells.last().press('Enter');
  await expect(page.locator('.wind-song')).toContainText('Snow Country');
  resume();
  await page.locator('.wind-song').click();
  await expect(page.locator('html')).toHaveAttribute('data-audio', 'closed');
  await page.keyboard.press('Escape');
  await bells.last().press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-audio', 'running');
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveAttribute('data-audio', 'closed');
  expect(audio.some((url) => url.includes('/bird.'))).toBe(false);
});

test('motion, interrupted audio startup and a blocked device', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'AudioContext', {
      get() {
        document.documentElement.dataset.attempted = 'true';
        throw new Error('Device unavailable');
      },
    });
  });
  await page.goto('./');
  await entry(page);
  const dialog = page.locator('#wind-dialog'),
    motion = dialog.locator('.wind-motion'),
    bell = dialog.locator('.wind-field button').first();
  await motion.click();
  await expect(motion).toHaveAttribute('aria-pressed', 'false');
  await motion.click();
  await expect(motion).toHaveAttribute('aria-pressed', 'true');
  await bell.evaluate((button) => {
    if (!(button instanceof HTMLButtonElement)) throw new Error('Expected a bell');
    button.click();
    window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
  });
  await expect(dialog).toHaveAttribute('data-paused', '');
  await page.evaluate(() =>
    window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
  );
  await expect(dialog).not.toHaveAttribute('data-paused');
  await expect(page.locator('html')).not.toHaveAttribute('data-attempted');
  await expect(dialog.locator('.wind-song')).toContainText('Spring Thief');
  await bell.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-attempted', 'true');
  await expect(dialog.locator('.wind-sound')).toHaveAttribute('aria-pressed', 'false');
  await dialog.locator('.wind-field button').last().press('Space');
  await expect(dialog.locator('.wind-song')).toContainText('Snow Country');
  await page.keyboard.press('Escape');
  await expect(page.locator(opener)).toBeFocused();
});
