// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    soundtrack: {
      players: HTMLMediaElement[];
      gains: GainNode[];
      meters: AnalyserNode[];
    };
  }
}

// Tap real browser media nodes. Seek past the long middle of each composition,
// leaving the preload decisions, decoders, audio clock and fades untouched.
async function observe(page: Page) {
  const requests: string[] = [];
  page.on('request', (request) => {
    const name = new URL(request.url()).pathname.split('/').at(-1);
    if (name && /^(music\.|.*\.ogg$)/.test(name))
      requests.push(name.split('.')[0] ?? '');
  });
  await page.addInitScript(() => {
    const log = (window.soundtrack = {
      players: [] as HTMLMediaElement[],
      gains: [] as GainNode[],
      meters: [] as AnalyserNode[],
    });
    window.AudioContext = class extends AudioContext {
      override createMediaElementSource(media: HTMLMediaElement) {
        const source = super.createMediaElementSource(media);
        log.players.push(media);
        const meter = this.createAnalyser();
        source.connect(meter);
        log.meters.push(meter);
        return source;
      }
    };
    window.GainNode = class extends GainNode {
      constructor(ctx: BaseAudioContext, options?: GainOptions) {
        super(ctx, options);
        if (options?.gain === 0) log.gains.push(this);
      }
    };
  });
  await page.goto('./');
  return requests;
}
async function waitForSound(page: Page, index: number) {
  await page.waitForFunction((i) => {
    const meter = window.soundtrack.meters[i];
    if (!meter) return false;
    const samples = new Float32Array(1024);
    meter.getFloatTimeDomainData(samples);
    return samples.some((x) => Math.abs(x) > 0.002);
  }, index);
}
async function seek(page: Page, index: number, left: number) {
  await page.evaluate(
    ([i, s]) => {
      const media = window.soundtrack.players[i];
      if (!media) throw Error('Missing music');
      media.currentTime = media.duration - s;
    },
    [index, left] as const,
  );
}

test('only the upcoming recording loads and every pair crossfades in order', async ({
  page,
}) => {
  const requests = await observe(page);
  expect(requests).toEqual([]);
  await page.locator('#listen').click();
  await waitForSound(page, 0);
  expect(requests).toEqual(['music', 'river']);
  for (const i of [0, 1, 2]) {
    await seek(page, i, 19);
    await page.waitForFunction(
      (n) => window.soundtrack.players[n]?.readyState === 4,
      i + 1,
    );
    expect(requests).toEqual(
      ['music', 'river', 'windows', 'blue', 'river'].slice(0, i + 3),
    );
    expect(
      await page.evaluate((n) => window.soundtrack.players[n]?.paused, i + 1),
    ).toBe(true);
    await seek(page, i, 6.3);
    await waitForSound(page, i + 1);
    await page.waitForFunction((n) => {
      const { gains, players } = window.soundtrack;
      const a = gains[n + 1]?.gain.value ?? 0,
        b = gains[n + 2]?.gain.value ?? 0;
      return (
        a > 0.55 &&
        b > 0.55 &&
        Math.abs(a * a + b * b - 1) < 0.05 &&
        players.filter((m) => !m.paused).length === 2
      );
    }, i);
    await page.waitForFunction(
      (n) => !window.soundtrack.players[n]?.hasAttribute('src'),
      i,
    );
    expect(
      await page.evaluate(
        () => window.soundtrack.players.filter((m) => !m.paused).length,
      ),
    ).toBe(1);
  }
});

test('discovery sounds and Atlas turns keep the same music playing at a steady level', async ({
  page,
}) => {
  const requests = await observe(page);
  const toggle = page.locator('#listen');
  await toggle.click();
  await waitForSound(page, 0);
  const gain = () => page.evaluate(() => window.soundtrack.gains[0]?.gain.value);
  await expect.poll(gain).toBeCloseTo(0.36, 2);
  const initial = await page.evaluate(() => {
    const { players, gains } = window.soundtrack;
    const music = players[0],
      bus = gains[0];
    if (!music || !bus) throw Error('Missing soundtrack');
    for (const event of ['pause', 'play', 'seeking', 'emptied', 'loadstart']) {
      music.addEventListener(event, () => {
        music.dataset.interruption = event;
      });
    }
    const meter = bus.context.createAnalyser();
    bus.connect(meter);
    window.soundtrack.meters.push(meter);
    return music.currentTime;
  });
  for (const discovery of ['golden-comet', 'answering-star']) {
    await page.evaluate((name) => {
      document.dispatchEvent(
        new CustomEvent('portfolio:sky-discovery', { detail: { discovery: name } }),
      );
    }, discovery);
    await expect(toggle).toHaveAttribute('data-playing', '');
    await waitForSound(page, 1);
    await expect(toggle).not.toHaveAttribute('data-playing', '');
    expect(await gain()).toBeCloseTo(0.36, 2);
  }
  await page.locator('[aria-controls="atlas-dialog"]').press('Enter');
  await expect.poll(gain).toBeCloseTo(0.18, 2);
  await page.locator('.fa-open').press('Enter');
  await expect(toggle).toHaveAttribute('data-playing', '');
  await waitForSound(page, 1);
  await expect(toggle).not.toHaveAttribute('data-playing', '');
  // The cover sound can end before the opening animation releases keyboard input.
  await expect(page.locator('.fa-index')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(toggle).toHaveAttribute('data-playing', '');
  await waitForSound(page, 1);
  await expect(page.locator('.fa-list [data-icon]').nth(1)).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(await gain()).toBeCloseTo(0.18, 2);
  const end = await page.evaluate(() => {
    const audio = window.soundtrack.players[0];
    return {
      time: audio?.currentTime ?? 0,
      event: audio?.dataset.interruption,
      count: window.soundtrack.players.length,
    };
  });
  expect(end.event).toBeUndefined();
  expect(end.count).toBe(1);
  expect(end.time).toBeGreaterThan(initial + 1);
  expect(requests).toEqual(['music', 'river']);
});

test('scene mix restores and both mute and visibility preserve position', async ({
  page,
}) => {
  const requests = await observe(page);
  const toggle = page.locator('#listen');
  const gain = () => page.evaluate(() => window.soundtrack.gains[0]?.gain.value ?? 0);
  await toggle.click();
  await waitForSound(page, 0);
  await expect.poll(gain).toBeGreaterThan(0.33);
  await page.locator('[aria-controls="atlas-dialog"]').press('Enter');
  await expect.poll(gain).toBeCloseTo(0.18, 2);
  await page.keyboard.press('Escape');
  await expect.poll(gain).toBeGreaterThan(0.33);
  await seek(page, 0, 100);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await waitForSound(page, 1);
  expect(
    await page.evaluate(() => window.soundtrack.players[1]?.currentTime),
  ).toBeGreaterThan(67);
  await seek(page, 1, 50);
  for (const hidden of [true, false]) {
    await page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
    if (hidden)
      expect(
        await page.evaluate(() =>
          window.soundtrack.players.every((m) => m.paused && !m.hasAttribute('src')),
        ),
      ).toBe(true);
  }
  await waitForSound(page, 2);
  expect(
    await page.evaluate(() => window.soundtrack.players[2]?.currentTime),
  ).toBeGreaterThan(117);
  expect(requests).toEqual(['music', 'river']);
});

test('reload and a language change restore the music after a gesture, including a crossfade', async ({
  page,
}) => {
  const requests = await observe(page);
  const toggle = page.locator('#listen');
  await toggle.click();
  await waitForSound(page, 0);
  await seek(page, 0, 5.8);
  await page.waitForFunction(
    () => (window.soundtrack.players[1]?.currentTime ?? 0) > 1,
  );
  await page.reload();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.soundtrack.players.length)).toBe(0);
  await page.locator('.brand').click();
  await waitForSound(page, 1);
  const times = await page.evaluate(() =>
    window.soundtrack.players.map((p) => p.currentTime),
  );
  expect(times[0]).toBeGreaterThan(163);
  expect(times[1]).toBeGreaterThan(1);
  await page.waitForFunction(() => !window.soundtrack.players[0]?.hasAttribute('src'));
  await seek(page, 1, 80);
  await page.locator('#language-selector summary').click();
  await page
    .locator('#language-selector')
    .getByRole('link', { name: 'Bahasa Indonesia', exact: true })
    .click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.soundtrack.players.length)).toBe(0);
  await page.locator('.brand').click();
  await waitForSound(page, 0);
  const resumed = await page.evaluate(() => window.soundtrack.players[0]?.currentTime);
  expect(resumed).toBeGreaterThanOrEqual(76);
  expect(resumed).toBeLessThan(80);
  expect(requests.filter((r) => r === 'windows')).toHaveLength(3);
  expect(requests.at(-1)).toBe('windows');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await page.locator('.brand').click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect(await page.evaluate(() => window.soundtrack.players.length)).toBe(0);
  await toggle.click();
  await waitForSound(page, 0);
  expect(
    await page.evaluate(() => window.soundtrack.players[0]?.currentTime),
  ).toBeGreaterThanOrEqual(76);
});

test('unsupported Opus skips the recordings and leaves foreground effects enabled', async ({
  page,
}) => {
  await page.addInitScript(() => {
    HTMLMediaElement.prototype.canPlayType = function (type) {
      document.body.dataset.checkedMusic = type;
      return '';
    };
  });
  const requests = await observe(page);
  const toggle = page.locator('#listen');
  await toggle.click();
  await expect(page.locator('body')).toHaveAttribute('data-checked-music', /ogg.*opus/);
  await page.locator('[aria-controls="atlas-dialog"]').press('Enter');
  await page.locator('.fa-open').press('Enter');
  await expect(toggle).toHaveAttribute('data-playing', '');
  expect(requests).toEqual(['music']);
  expect(await page.evaluate(() => window.soundtrack.players.length)).toBe(0);
});

test('a failed crossfade restore plays the verified loop without a duplicate request', async ({
  page,
}) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('midnight-frequencies.music.v1', '0:164:2');
  });
  await page.route('**/windows.*.ogg', (r) => r.fulfill({ status: 503 }));
  const requests = await observe(page);
  await page.locator('#listen').click();
  await waitForSound(page, 0);
  await page.waitForFunction(
    () => (window.soundtrack.players[0]?.currentTime ?? 0) > 164.5,
  );
  expect(
    await page.evaluate(() => window.soundtrack.players.map((m) => [m.loop, m.paused])),
  ).toEqual([[true, false]]);
  expect(requests).toEqual(['music', 'river', 'windows']);
});

test('an invalid music position cannot select an unknown recording', async ({
  page,
}) => {
  await page.addInitScript(() => {
    sessionStorage.setItem('midnight-frequencies.music.v1', '99:200:0');
  });
  const requests = await observe(page);
  await page.locator('#listen').click();
  await waitForSound(page, 0);
  expect(requests).toEqual(['music', 'river']);
  expect(
    await page.evaluate(() => window.soundtrack.players[0]?.currentTime),
  ).toBeLessThan(3);
});

test('denied session storage still allows mute and resume in memory', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new DOMException('Storage unavailable', 'SecurityError');
      },
    });
  });
  const requests = await observe(page);
  const toggle = page.locator('#listen');
  await toggle.click();
  await waitForSound(page, 0);
  await seek(page, 0, 68);
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await waitForSound(page, 1);
  expect(
    await page.evaluate(() => window.soundtrack.players[1]?.currentTime),
  ).toBeGreaterThanOrEqual(100);
  expect(requests).toEqual(['music', 'river']);
});

test('restoring the switch waits for a gesture and muting cancels a pending song', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('midnight-frequencies.environment.v1', 'on');
  });
  const held = Promise.withResolvers<undefined>();
  await page.route('**/river.*.ogg', async (route) => {
    await held.promise;
    await route.continue();
  });
  const requests = await observe(page);
  const toggle = page.locator('#listen');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  expect(requests).toEqual([]);
  const started = page.waitForRequest('**/river.*.ogg');
  const cancelled = page.waitForEvent('requestfailed', (r) => r.url().endsWith('.ogg'));
  try {
    await page.locator('#motion-toggle').click();
    await started;
    await toggle.click();
    await cancelled;
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  } finally {
    held.resolve(undefined);
  }
  expect(await page.evaluate(() => window.soundtrack.players.length)).toBe(0);
});

test('a corrupt next recording leaves the current loop and effects available', async ({
  page,
}) => {
  await page.route('**/windows.*.ogg', (r) =>
    r.fulfill({ body: 'broken', contentType: 'audio/ogg' }),
  );
  const requests = await observe(page);
  await page.locator('#listen').click();
  await waitForSound(page, 0);
  // The response succeeds at HTTP level. The browser rejects the fetch at SRI.
  await page.evaluate(() => {
    const fetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      try {
        return await fetch(input, init);
      } catch (error) {
        if (
          typeof input === 'string' &&
          input.includes('/windows.') &&
          init?.integrity &&
          !init.signal?.aborted
        )
          document.body.dataset.rejected = init.integrity;
        throw error;
      }
    };
  });
  await seek(page, 0, 19);
  await expect(page.locator('body')).toHaveAttribute('data-rejected', /^sha256-/);
  await page.locator('[aria-controls="atlas-dialog"]').press('Enter');
  await page.locator('.fa-open').press('Enter');
  await expect(page.locator('#listen')).toHaveAttribute('data-playing', '');
  expect(
    await page.evaluate(() => window.soundtrack.players.map((m) => [m.paused, m.loop])),
  ).toEqual([[false, true]]);
  expect(requests).toEqual(['music', 'river', 'windows']);
});
