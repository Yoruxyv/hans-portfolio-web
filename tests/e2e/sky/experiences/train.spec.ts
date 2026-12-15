// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import en from '@/i18n/locales/en/home.json' with { type: 'json' };
import id from '@/i18n/locales/id/home.json' with { type: 'json' };
import zh from '@/i18n/locales/zh/home.json' with { type: 'json' };

const opener = '[aria-controls="train-dialog"]';
const stops = [
  ['Sunny', '晴る', 'CkvWJNt77mU&t=144s', 'ArrowUp', 0.22],
  ['Setting Sun', '斜陽', 'bqigIHMComE&t=61s', 'ArrowRight', 0.5],
  ['Nautilus', 'ノーチラス', 'j83OVgv6woA&t=43s', 'ArrowDown', 0.79],
  ['The First Night', '第一夜', '-R8UiY_44Y0&t=9s', 'Enter', 0],
] as const;
test.use({ hasTouch: true, reducedMotion: 'reduce' });

async function board(page: Page) {
  await page.locator(opener).press('Enter');
  const glass = page.locator('.train-field');
  await expect(glass).toBeVisible();
  return glass;
}

for (const [path, copy] of [
  ['./', en],
  ['./id/', id],
  ['./zh/', zh],
] as const) {
  test(
    'touch, keys and four localized ticket invitations at ' + path,
    async ({ page }) => {
      const traffic: string[] = [];
      page.on('request', (r) => {
        if (
          /wind\.|-audio\.|environment\.|\.mp3|youtube|spotify|apple\.com|yorushika\.com/.test(
            r.url(),
          )
        )
          traffic.push(r.url());
      });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(path);
      const glass = await board(page),
        card = page.locator('#train-card'),
        ticket = page.locator('.train-ticket'),
        story = page.locator('.train-story em');
      await expect(page.locator('#train-dialog h2')).toHaveText(copy.trainTitle);
      await expect(glass).toHaveAccessibleDescription(copy.trainGuide);
      const heading = await page.locator('.train-heading h2').boundingBox();
      const sound = await page.locator('.train-sound').boundingBox();
      if (!heading || !sound) throw Error('Missing heading or sound control');
      expect(heading.y).toBeGreaterThanOrEqual(sound.y + sound.height);
      await expect(page.locator('.train-motion')).toBeDisabled();
      await expect(ticket).toBeDisabled();
      await page.locator('.train-sound').tap();
      for (const [title, jp, cue, key, y] of stops) {
        if (y) {
          const size = await glass.boundingBox();
          if (!size) throw Error('Missing glass');
          await glass.tap({ position: { x: 80, y: Math.floor(size.height * y) } });
        } else await glass.press('Enter');
        await expect(ticket).toContainText(copy.windListen);
        await expect(ticket).toContainText(title);
        const first = await story.innerText();
        await glass.press(key);
        if (y) await glass.press('Space');
        await expect(ticket).toContainText(title);
        await expect(story).not.toHaveText(first);
        await ticket.tap();
        await expect(card).toHaveAccessibleName(title);
        await expect(card.locator('div[lang=ja]')).toHaveText(jp);
        await expect(card).toContainText('n-buna');
        const moment = card.locator('a').first();
        await expect(moment).toHaveAttribute('title', copy.trainMoment);
        await expect(moment).toHaveAttribute(
          'href',
          'https://www.youtube.com/watch?v=' + cue,
        );
        await expect(
          card.locator('a[rel~="noopener"][rel~="noreferrer"][target="_blank"]'),
        ).toHaveCount(5);
        const urls = await card
          .locator('a')
          .evaluateAll((nodes) => nodes.map((a) => a.getAttribute('href')));
        expect(urls[1]).toMatch(/^https:\/\/yorushika\.com\/lyrics\/detail\/\d+\/$/);
        expect(urls[2]).toMatch(/^https:\/\/open\.spotify\.com\/track\/\w{22}$/);
        expect(urls[3]).toMatch(/^https:\/\/music\.apple\.com\/id\/song\/\d+$/);
        expect(urls[4]).toBe(urls[0]?.split('&')[0]);
        await expect(card.locator('blockquote,audio,iframe,video')).toHaveCount(0);
        await page.keyboard.press('Escape');
        await expect(ticket).toBeFocused();
      }
      if (path === './')
        expect(
          (await new AxeBuilder({ page }).include('#train-dialog').analyze())
            .violations,
        ).toEqual([]);
      await glass.press('Escape');
      await expect(ticket).toBeDisabled();
      await expect(story).toHaveText(copy.trainIntro);
      await glass.press('Escape');
      await expect(page.locator(opener)).toBeFocused();
      await board(page);
      await expect(ticket).toBeDisabled();
      await expect(page.locator('.train-sound')).toHaveAttribute(
        'aria-pressed',
        'false',
      );
      expect(traffic).toEqual([]);
    },
  );
}

test('a cancelled mark, a closed loop and quick changes animate the flock and whale', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const Native = window.Path2D;
    window.Path2D = class extends Native {
      constructor(path?: string | Path2D) {
        super(path);
        if (typeof path !== 'string') return;
        const data = document.documentElement.dataset;
        if (path.startsWith('M-195 -14'))
          data.whale = String(Number(data.whale ?? 0) + 1);
        if (path.startsWith('M.13 0Q-.45')) data.wing = path;
      }
    };
  });
  await page.goto('./');
  const glass = await board(page),
    ticket = page.locator('.train-ticket');
  await page.locator('.train-sound').click();
  const rect = await glass.boundingBox();
  if (!rect) throw Error('Missing glass');
  const move = (x: number, y: number) =>
    page.mouse.move(rect.x + rect.width * x, rect.y + rect.height * y, { steps: 3 });
  await move(0.32, 0.24);
  await page.mouse.down();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await page.mouse.up();
  await expect(ticket).toBeDisabled();
  await page.mouse.down();
  await move(0.68, 0.24);
  await move(0.68, 0.7);
  await move(0.32, 0.7);
  await move(0.32, 0.24);
  await page.mouse.up();
  await expect(ticket).toContainText('The First Night');
  for (const key of ['ArrowUp', 'ArrowRight', 'ArrowDown']) {
    await glass.press(key);
    await glass.press('Space');
  }
  await expect(ticket).toContainText('Nautilus');
  const html = page.locator('html');
  // The whale is behind the expanding wipe. Observe the reveal before
  // checking that both animations continue on subsequent frames.
  await page.waitForFunction(
    () => document.documentElement.hasAttribute('data-whale'),
    undefined,
    { polling: 50 },
  );
  const revealed = Number(await html.getAttribute('data-whale'));
  const wing = await html.getAttribute('data-wing');
  expect(wing).toBeTruthy();
  await expect
    .poll(async () => Number(await html.getAttribute('data-whale')), {
      intervals: [50],
    })
    .toBeGreaterThan(revealed + 3);
  await expect(html).not.toHaveAttribute('data-wing', wing ?? '');
  await page.locator('.train-motion').click();
  await expect(page.locator('.train-motion')).toHaveAttribute('aria-pressed', 'false');
  const count = await html.getAttribute('data-whale');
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
  expect(await html.getAttribute('data-whale')).toBe(count);
  await page.keyboard.press('Escape');
  await expect(glass).toHaveCount(0);
});

test('bad scene integrity, retry and dismissal during loading do not retain a stale visit', async ({
  page,
}) => {
  const scene = '**/train.*.txt';
  await page.goto('./');
  await page.route(
    scene,
    (r) => r.fulfill({ body: '<p>corrupt scene</p>', contentType: 'text/plain' }),
    { times: 1 },
  );
  await page.locator(opener).press('Enter');
  const retry = page.locator('#train-dialog [data-retry]');
  await expect(retry).toBeFocused();
  await expect(page.locator('[data-train]')).toHaveCount(0);
  let release = () => {};
  const pending = new Promise<void>((done) => {
    release = done;
  });
  await page.route(
    scene,
    async (r) => {
      await pending;
      await r.continue();
    },
    { times: 1 },
  );
  const request = page.waitForRequest(scene);
  await retry.click();
  await request;
  await page.keyboard.press('Escape');
  await expect(page.locator(opener)).toBeFocused();
  release();
  await board(page);
  await expect(page.locator('[data-train]')).toHaveCount(1);
});

test('failed rail, changing weather, interruption and shared mute stay isolated from Wind', async ({
  page,
}) => {
  const audio: string[] = [];
  page.on('request', (r) => {
    if (/-audio\.|environment\.|\.mp3/.test(r.url()))
      audio.push(new URL(r.url()).pathname.split('/').at(-1)?.split('.')[0] ?? '');
  });
  await page.route('**/rail.*.mp3', (r) => r.abort());
  const supported = await page.evaluate(() => typeof AudioContext === 'function');
  if (supported)
    await page.addInitScript(() => {
      window.AudioContext = class extends window.AudioContext {
        constructor(options?: AudioContextOptions) {
          super(options);
          this.addEventListener('statechange', () => {
            document.documentElement.dataset.audio = this.state;
          });
        }
      };
    });
  await page.goto('./');
  const glass = await board(page),
    toggle = page.locator('.train-sound');
  expect(audio).toEqual([]);
  await page.locator('.train-hear').click();
  if (supported) {
    const html = page.locator('html');
    await expect.poll(() => audio).toContain('pane');
    await expect(html).toHaveAttribute('data-audio', 'running');
    await glass.press('ArrowDown');
    await glass.press('Space');
    await expect.poll(() => audio).toContain('tide');
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
    );
    await expect(html).toHaveAttribute('data-audio', 'closed');
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
    );
    await glass.press('Enter');
    await expect.poll(() => audio).toContain('bugs');
    await page.locator('.train-ticket').click();
    await expect(html).toHaveAttribute('data-audio', 'closed');
    await page.keyboard.press('Escape');
    await toggle.click();
    expect(new Set(audio)).toEqual(
      new Set(['train-audio', 'environment', 'rail', 'pane', 'surf', 'tide', 'bugs']),
    );
  } else {
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await glass.press('Enter');
    await expect(page.locator('.train-ticket')).toContainText('The First Night');
    return;
  }
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
  await page.locator('[aria-controls="wind-dialog"]').press('Enter');
  await expect(page.locator('.wind-sound')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('.wind-field button').first().press('Enter');
  expect(audio).not.toContain('wind-audio');
});
