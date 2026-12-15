// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test, type Page } from '@playwright/test';
import { checkPerformance } from '../../../scripts/performance/performance-contract';
import {
  requestIssues,
  serves,
  type Ownership,
  type SessionEvent,
} from '../../../scripts/performance/performance-accounting';

const windowButton = '[aria-controls="nursery-dialog"]';
const scene = '.nursery-field';

// Observe successful context acquisition before startup. Probing a canvas ourselves
// could select its rendering mode and change the fallback under test.
async function watchGraphics(page: Page) {
  await page.addInitScript(() => {
    const contexts = new Set<HTMLCanvasElement>();
    const get: unknown = Object.getOwnPropertyDescriptor(
      HTMLCanvasElement.prototype,
      'getContext',
    )?.value;
    if (typeof get !== 'function') throw new Error('Missing canvas API');
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value(this: HTMLCanvasElement, kind: string, options: unknown): unknown {
        const result: unknown = Reflect.apply(get, this, [kind, options]);
        if (result && /^webgl2?$/.test(kind)) {
          contexts.add(this);
          document.documentElement.dataset.contexts = String(contexts.size);
        }
        return result;
      },
    });
  });
}

async function allocation(page: Page) {
  return page
    .locator('canvas')
    .evaluateAll((nodes) =>
      nodes.reduce(
        (n, node) =>
          node instanceof HTMLCanvasElement ? n + node.width * node.height : n,
        0,
      ),
    );
}

// The release is immutable for this worker. Only the read-only asset inventory
// is reused. Each permutation still observes a fresh page and request history.
let inventory: Ownership | undefined;
const orders = [
  ['wind', 'train', 'visitor', 'moonkeeper', 'nursery'],
  ['nursery', 'visitor', 'moonkeeper', 'wind', 'train'],
  ['train', 'moonkeeper', 'wind', 'nursery', 'visitor'],
  ['visitor', 'nursery', 'moonkeeper'],
  ['visitor', 'moonkeeper', 'nursery'],
  ['moonkeeper', 'visitor', 'nursery'],
  ['moonkeeper', 'nursery', 'visitor'],
  ['nursery', 'visitor', 'moonkeeper'],
  ['nursery', 'moonkeeper', 'visitor'],
];
for (const order of orders)
  test(
    'automatic traffic, selected resources and same-document reuse for ' +
      order.join(' → '),
    async ({ page, baseURL }) => {
      if (!baseURL) throw new Error('Missing preview URL');
      const base = new URL(baseURL);
      const review = (inventory ??= checkPerformance('dist', base.pathname).review);
      const events: SessionEvent[] = [];
      let generation = 0;
      const screenshots: string[] = [];
      page.on('request', (request) => {
        const url = new URL(request.url());
        if (url.protocol === 'data:') return;
        const path =
          url.origin === base.origin && url.pathname.startsWith(base.pathname)
            ? url.pathname.slice(base.pathname.length) + url.search
            : url.href;
        if (/\/(?:semantix|tachyron|repoditor|pangankita)\./.test(path))
          screenshots.push(path);
        events.push({ kind: 'request', path: path || 'index.html', generation });
      });
      await page.setViewportSize({ width: 412, height: 823 });
      await page.goto('./');
      // Observe delayed startup work once, then check all cold permutations.
      if (order === orders[0])
        await page.waitForFunction(() => performance.now() >= 10000);
      expect(screenshots).toEqual([]);
      // The lower sky is its own selection, independent of a village visit.
      generation++;
      events.push({ kind: 'select', owner: 'encounters', generation });
      await page.locator('[data-inspect]').first().scrollIntoViewIfNeeded();
      await expect.poll(() => screenshots.length).toBeGreaterThan(0);
      await page.evaluate(() => {
        scrollTo({ top: 0, behavior: 'instant' });
      });
      await page.waitForLoadState('networkidle');
      events.push({ kind: 'close', generation });
      const cached = new Set<string>();
      for (const owner of [...order, ...order]) {
        const opener = page.locator(`[aria-controls="${owner}-dialog"]`);
        const control = page.locator(`.${owner}-field`);
        await opener.hover();
        await opener.focus();
        await page.waitForLoadState('networkidle');
        generation++;
        events.push({ kind: 'select', owner, generation });
        const offset = events.length;
        await opener.press('Enter');
        await expect(control).toBeEnabled();
        // An inert canvas is already enabled during Train's paint batches.
        // Complete the visit before checking reuse on the next selection.
        if (owner === 'train')
          await expect(page.locator('#train-progress')).toBeEmpty();
        await expect(page.locator('dialog[open]')).toHaveCount(1);
        await expect(control).toHaveCSS('touch-action', 'none');
        await page.keyboard.press('Escape');
        events.push({ kind: 'close', generation });
        await expect(control).toHaveCount(0);
        await expect(opener).toBeFocused();
        const requests = events
          .slice(offset)
          .flatMap((event) => (event.kind === 'request' ? [event.path] : []));
        const selected = [...review.files]
          .filter(
            ([, file]) =>
              serves(file, owner) && (!file.route || file.route === 'index.html'),
          )
          .map(([path]) => path);
        expect(requests.sort()).toEqual(
          selected.filter((path) => !cached.has(path)).sort(),
        );
        for (const path of selected) cached.add(path);
      }
      expect(requestIssues(review, 'index.html', events)).toEqual([]);
    },
  );

for (const reduced of [true, false]) {
  test(
    'no WebGL initialization until ' +
      (reduced ? 'motion resumes' : 'the painting is visible'),
    async ({ page }) => {
      await watchGraphics(page);
      await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
      await page.goto(reduced ? './' : './#about', { waitUntil: 'networkidle' });
      await expect(page.locator('#living-painting')).toHaveAttribute(
        'data-motion',
        'paused',
      );
      await expect(page.locator('html')).not.toHaveAttribute('data-contexts', /\d/);
      if (reduced) await page.emulateMedia({ reducedMotion: 'no-preference' });
      else
        await page.evaluate(() => {
          scrollTo({ top: 0, behavior: 'instant' });
        });
      await expect(page.locator('#living-painting')).toHaveAttribute(
        'data-motion',
        'running',
      );
      await expect(page.locator('html')).toHaveAttribute('data-contexts', '1');
    },
  );
}

for (const [name, width, height, maximum] of [
  ['mobile', 800, 2400, 4000000],
  ['desktop', 3840, 2160, 6000000],
] as const) {
  test.describe(name + ' backing stores', () => {
    test.use({ deviceScaleFactor: 3 });
    test('bound combined allocation across resize and disposal', async ({ page }) => {
      await page.setViewportSize({ width: 412, height: 823 });
      await page.goto('./');
      await expect(page.locator('#living-painting')).toHaveAttribute(
        'data-motion',
        'running',
      );
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator(windowButton).press('Enter');
      await expect(page.locator(scene)).toBeEnabled();
      await page.setViewportSize({ width, height });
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
      expect(await allocation(page)).toBeLessThanOrEqual(maximum);
      await page.keyboard.press('Escape');
      await expect(page.locator(scene)).toHaveCount(0);
      await expect(page.locator('canvas')).toHaveCount(2);
      await page.locator('[aria-controls="moonkeeper-dialog"]').press('Enter');
      const lake = page.locator('.moonkeeper-field');
      await expect(lake).toBeVisible();
      expect(await allocation(page)).toBeLessThanOrEqual(maximum);
      await page.keyboard.press('Escape');
      await expect(lake).toHaveCount(0);
      await page.locator('[aria-controls="wind-dialog"]').press('Enter');
      await expect(page.locator('.wind-field')).toBeVisible();
      expect(await allocation(page)).toBeLessThanOrEqual(maximum);
      await page.keyboard.press('Escape');
      await expect(page.locator('.wind-field')).toHaveCount(0);
      await page.locator('[aria-controls="train-dialog"]').press('Enter');
      const glass = page.locator('.train-field');
      await expect(glass).toBeVisible();
      expect(await allocation(page)).toBeLessThanOrEqual(maximum);
      await page.setViewportSize({ width: 390, height: 844 });
      await expect
        .poll(() =>
          glass.evaluate(
            (node) => node instanceof HTMLCanvasElement && node.width <= 780,
          ),
        )
        .toBe(true);
      expect(await allocation(page)).toBeLessThanOrEqual(4000000);
      await page.setViewportSize({ width, height });
      await expect
        .poll(() =>
          glass.evaluate(
            (node) => node instanceof HTMLCanvasElement && node.width > 780,
          ),
        )
        .toBe(true);
      expect(await allocation(page)).toBeLessThanOrEqual(maximum);
      await page.keyboard.press('Escape');
      await expect(page.locator('.train-field')).toHaveCount(0);
      await expect(page.locator('canvas')).toHaveCount(2);
    });
  });
}
