// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { clickVillageWindow, expectVillageFocus } from '../village/village-window';

const key = 'hans-valerie:atlas:v1';
const tower = '.belfry';
const state = (page: Page) => page.evaluate((k) => localStorage.getItem(k), key);
async function enter(page: Page, name = 'atlas') {
  await page.locator('[aria-controls="' + name + '-dialog"]').press('Enter');
  await expect(page.locator('#' + name + '-dialog [data-loading]')).toBeHidden();
  await expect(page.locator('#' + name + '-dialog')).toBeVisible();
}
const exit = async (page: Page) => {
  await page.keyboard.press('Escape');
  await expect(page.locator('.desk-dialog[open]')).toHaveCount(0);
};
test.use({ reducedMotion: 'reduce', hasTouch: true });

test('the centered folio fits the cover and spread and restores the village', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('./');
  await page.evaluate(() => {
    window.scrollTo({ top: 48, behavior: 'instant' });
  });
  const offset = await page.evaluate(() => scrollY);
  await enter(page);
  const modal = page.getByRole('dialog', { name: 'Celestial Atlas' });
  await expect(modal).toBeVisible();
  await expect(page.locator('.fa-open')).toBeFocused();
  for (const open of [false, true]) {
    if (open) await page.keyboard.press('Enter');
    for (const [width, height] of [
      [1440, 900],
      [1280, 720],
      [820, 1180],
      [390, 844],
      [320, 568],
    ] as const) {
      await page.setViewportSize({ width, height });
      await expect(modal.locator('.fa-leaf')).toHaveCount(open && width >= 800 ? 2 : 1);
      const fits = await modal.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const centered =
          Math.abs(r.left - (innerWidth - r.right)) < 2 &&
          Math.abs(r.top - (innerHeight - r.bottom)) < 2;
        const margins = innerWidth < 800 || (r.left >= 30 && r.top >= 24);
        return (
          centered &&
          margins &&
          el.scrollHeight <= el.clientHeight + 1 &&
          el.scrollWidth <= el.clientWidth + 1
        );
      });
      expect(fits, [width, height, open].join(' / ')).toBe(true);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  await exit(page);
  await expect(page.locator(tower)).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(offset);
});

test('the unmarked belfry retains its touch target and keyboard focus', async ({
  page,
}) => {
  await page.goto('./');
  const button = page.locator(tower);
  await expect(button).toHaveAccessibleName('Celestial Atlas');
  await expect(button.locator(':scope > *')).toHaveCount(0);
  for (const width of [1440, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const position = await button.evaluate((el) => {
      const hit = el.getBoundingClientRect();
      const village = el.closest('#village')?.getBoundingClientRect();
      if (!village) throw Error('Missing village');
      const pane = getComputedStyle(el, '::before');
      const x = hit.left + parseFloat(pane.left);
      const y = hit.top + parseFloat(pane.top);
      return {
        error: Math.max(
          Math.abs(x - village.left - (village.width * 1069) / 1879),
          Math.abs(y - village.top - (village.height * 1175) / 1500),
        ),
        dark: pane.opacity === '0' && pane.boxShadow === 'none',
        clickable:
          document.elementFromPoint(x, y) === el && hit.width >= 44 && hit.height >= 44,
      };
    });
    expect(position.error).toBeLessThan(1);
    expect(position.dark && position.clickable).toBe(true);
  }
  await button.tap();
  await expect(page.locator('.fa-open')).toBeFocused();
  await exit(page);
  await expectVillageFocus(button);
});

test('the belfry glints after three seconds and follows the Atlas discovery state', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./');
  const button = page.locator(tower);
  const reflection = () =>
    button.evaluate((el) => {
      const css = getComputedStyle(el, '::before');
      return {
        name: css.animationName,
        delay: css.animationDelay,
        duration: css.animationDuration,
        state: css.animationPlayState,
        opacity: css.opacity,
        visibility: css.visibility,
        pointerEvents: css.pointerEvents,
      };
    });
  // Seek the actual pseudo-element animation to inspect the dark gaps without waiting.
  const sample = (times: number[]) =>
    button.evaluate((el, times) => {
      const pulse = el
        .getAnimations({ subtree: true })
        .find(
          (a) => a instanceof CSSAnimation && a.animationName.startsWith('belfry-'),
        );
      if (!pulse) throw Error('Missing belfry sparkle');
      return times.map((time) => {
        pulse.currentTime = time;
        return Number(getComputedStyle(el, '::before').opacity);
      });
    }, times);
  await button.hover();
  expect(await reflection()).toMatchObject({
    name: 'belfry-catch',
    delay: '3s',
    duration: '6s',
    opacity: '0',
    pointerEvents: 'none',
  });
  expect(await sample([3000, 3480, 4080, 7000, 9480, 10080])).toEqual([
    0, 0.82, 0, 0, 0.82, 0,
  ]);
  await page.evaluate(() => {
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' });
  });
  await expect
    .poll(reflection)
    .toMatchObject({ state: 'paused', visibility: 'hidden' });
  await page.evaluate(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  await expect
    .poll(reflection)
    .toMatchObject({ state: 'running', visibility: 'visible' });
  await enter(page);
  await exit(page);
  await expect
    .poll(reflection)
    .toMatchObject({ name: 'belfry-rest', duration: '18s', delay: '3s' });
  await enter(page, 'wind');
  await page.locator('.wind-field button').first().press('w');
  await expect(button).toHaveAttribute('data-unread', '');
  expect(await reflection()).toMatchObject({
    name: 'belfry-glint',
    duration: '5s',
    state: 'paused',
    visibility: 'hidden',
  });
  await exit(page);
  await expect
    .poll(reflection)
    .toMatchObject({ state: 'running', delay: '3s', visibility: 'visible' });
  await expect
    .poll(async () => Number((await reflection()).opacity), { intervals: [100] })
    .toBeGreaterThan(0);
  await expect.poll(reflection).toMatchObject({ opacity: '0' });
  await enter(page);
  await exit(page);
  await expect(button).toHaveAttribute('data-unread', '');
  await expect.poll(reflection).toMatchObject({ state: 'running', duration: '5s' });
  const samples = await sample([0, 3000, 3480, 3960, 6000, 8480, 8960]);
  expect(samples).toEqual([0, 0, 1, 0, 0, 1, 0]);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect
    .poll(() =>
      page.evaluate(() => ({
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
        paused: document.querySelector('#top')?.getAttribute('data-art-motion'),
      })),
    )
    .toMatchObject({ reduced: true, paused: 'paused' });
  await expect
    .poll(reflection)
    .toMatchObject({ state: 'paused', visibility: 'hidden' });
  await enter(page);
  await page.locator('.fa-open').click();
  await page.locator('.fa-next').click();
  await page.locator('.fa-next').click();
  await expect(button).not.toHaveAttribute('data-unread');
  await exit(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await expect.poll(reflection).toMatchObject({
    name: 'belfry-rest',
    duration: '18s',
    opacity: '0',
    visibility: 'visible',
  });
  expect(await sample([3000, 3480, 4080, 12480, 21480, 22080])).toEqual([
    0, 0.82, 0, 0, 0.82, 0,
  ]);
});

for (const route of ['./', './id/', './zh/']) {
  test(`tower stays clear of the windows and fixed actions at ${route}`, async ({
    page,
  }) => {
    const collisions: string[] = [];
    await page.goto(route);
    await page.evaluate(() => document.fonts.ready);
    for (const width of [
      320, 360, 390, 430, 568, 700, 768, 800, 801, 844, 920, 1024, 1100, 1101, 1280,
      1440,
    ]) {
      await page.setViewportSize({ width, height: 860 });
      const errors = await page.evaluate(() => {
        const panes = [
          ...document.querySelectorAll(
            '.sky-discovery-village,.hero-actions a,.painting-credit,.painting-tools',
          ),
        ];
        const surface = document
          .querySelector('.painting-map')
          ?.getBoundingClientRect();
        const village = document.querySelector('#village')?.getBoundingClientRect();
        if (!surface || !village) throw Error('missing map or village');
        // Reserve the entire parallax range from rest, independent of the current frame.
        const dx = village.left - surface.left;
        const dy = village.top - surface.top;
        const travelX = surface.width * 0.0064;
        const travelY = surface.height * 0.00263;
        if (Math.abs(dx) > travelX || Math.abs(dy) > travelY)
          throw Error('Village moved outside its parallax range');
        return panes.flatMap((node, i) => {
          const r = node.getBoundingClientRect();
          if (!node.matches('.sky-discovery-village')) return [];
          return panes.slice(i + 1).flatMap((other) => {
            const b = other.getBoundingClientRect();
            const fixed = !other.matches('.sky-discovery-village');
            const x = fixed ? travelX : 0;
            const y = fixed ? travelY : 0;
            const left = fixed ? r.left - dx : r.left;
            const top = fixed ? r.top - dy : r.top;
            return left - x < b.right &&
              left + r.width + x > b.left &&
              top - y < b.bottom &&
              top + r.height + y > b.top
              ? [
                  (node.getAttribute('aria-controls') ?? '') +
                    ' / ' +
                    (other.getAttribute('aria-controls') || other.className),
                ]
              : [];
          });
        });
      });
      if (errors.length)
        collisions.push(route + String(width) + ' ' + errors.join(','));
    }
    expect(collisions).toEqual([]);
  });
}

test('deferred, accessible book, hidden folio, keyboard, touch and confirmed reset', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (r) => {
    if (/\/atlas\./.test(r.url())) requests.push(r.url());
  });
  await page.goto('./');
  await expect(page.locator(tower)).toBeVisible();
  expect(requests).toEqual([]);
  await enter(page);
  await expect(page.locator('.fa-open')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.fa-status')).toHaveText('Undiscovered');
  await expect(page.locator('.fa-text')).toContainText('little dust');
  await expect(page.locator('.fa-etch')).toBeVisible();
  expect(
    await page
      .locator('.fa-icon use')
      .evaluate((e) => (e instanceof SVGUseElement ? e.getBBox().width : 0)),
  ).toBeGreaterThan(80);
  expect(
    (await new AxeBuilder({ page }).include('#atlas-dialog').analyze()).violations.map(
      (v) => v.id,
    ),
  ).toEqual([]);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.fa-title')).toContainText('Below');
  await page.locator('.fa-index').click();
  await expect(page.locator('.fa-list [data-icon]:visible')).toHaveCount(13);
  await page.keyboard.press('Escape');
  await exit(page);
  await expect(page.locator(tower)).toBeFocused();
  expect(await state(page)).toBeNull();
  await page.evaluate((k) => {
    localStorage.setItem(k, '1100000000000027');
    localStorage.setItem('unrelated', 'yes');
  }, key);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('./id/');
  await expect(page.locator(tower)).toHaveAttribute('data-unread', '');
  await page.locator(tower).tap();
  await page.locator('.fa-open').tap();
  await expect(page.locator('.fa-status')).toHaveText('Baru diingat');
  await expect(page.locator(tower)).toHaveAttribute('data-unread', '');
  await page.locator('.fa-next').tap();
  await expect(page.locator(tower)).not.toHaveAttribute('data-unread');
  await page.locator('.fa-index').tap();
  await expect(page.locator('.fa-list [data-icon]:visible')).toHaveCount(14);
  await page.locator('.fa-reset').tap();
  await page.locator('.fa-cancel').tap();
  expect(await state(page)).toBe('2200000000000027');
  await page.locator('.fa-reset').tap();
  await page.locator('.fa-erase').tap();
  expect(await state(page)).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem('unrelated'))).toBe('yes');
  await page.locator('.fa-back').tap();
  await expect(page.locator('.fa-open')).toBeFocused();
});

test('three separate pets, sixth bell and deliberate crossing unlock silently', async ({
  page,
}) => {
  await page.goto('./');
  await enter(page, 'visitor');
  const cat = page.locator('.visitor-field');
  await cat.press('ArrowLeft');
  expect(await state(page)).toBeNull();
  await cat.focus();
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect((await state(page))?.[14]).toBe('1');
  await exit(page);
  await page.reload();
  await enter(page, 'visitor');
  const face = await page.locator('#mv-head').boundingBox();
  if (!face) throw Error('missing face');
  await page.touchscreen.tap(face.x + face.width / 2, face.y + face.height / 2);
  expect((await state(page))?.[14]).toBe('2');
  expect((await state(page))?.[3]).toBe('0');
  await expect(page.locator(tower)).not.toHaveAttribute('data-unread');
  await cat.press('Enter');
  await expect(page.locator('#visitor-dialog')).toBeVisible();
  await expect(page.locator('#atlas-dialog')).toBeHidden();
  expect((await state(page))?.[3]).toBe('1');
  await expect(page.locator(tower)).toHaveClass(/\bfirst\b/);
  await exit(page);
  await enter(page, 'wind');
  const bell = page.locator('.wind-field button').first();
  await bell.press('Space');
  expect((await state(page))?.[2]).toBe('0');
  await bell.press('w');
  expect((await state(page))?.[2]).toBe('1');
  await exit(page);
  await enter(page, 'moonkeeper');
  const lake = page.locator('.moonkeeper-field');
  await lake.press('Space');
  expect((await state(page))?.[1]).toBe('0');
  await lake.press('Enter');
  expect((await state(page))?.[1]).toBe('1');
});

test('train requires four distinct reveals across visits in any order', async ({
  page,
}) => {
  await page.goto('./');
  await enter(page, 'train');
  const glass = page.locator('.train-field');
  await glass.press('Enter');
  await glass.press('ArrowDown');
  await glass.press('Space');
  await page.locator('#train-dialog .desk-close').click();
  await page.goto('./zh/');
  await enter(page, 'train');
  for (const direction of ['ArrowUp', 'ArrowUp', 'ArrowDown']) {
    await glass.press(direction);
    await glass.press('Space');
  }
  expect((await state(page))?.[4]).toBe('0');
  await expect(page.locator(tower)).not.toHaveAttribute('data-unread');
  await glass.press('ArrowRight');
  await glass.press('Space');
  expect((await state(page))?.[4]).toBe('1');
  await expect(page.locator(tower)).toHaveClass(/\bfirst\b/);
  await page.locator('#train-dialog .desk-close').click();
  await enter(page);
  await page.locator('.fa-begin').click();
  await page.locator('.fa-index').click();
  await page.locator('[data-icon="train"]').click();
  await expect(page.locator('.fa-status')).toHaveText('新记忆');
});

test('blocked storage keeps a still Nursery release for the current page', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('blocked');
      },
    }),
  );
  await page.goto('./');
  await enter(page, 'nursery');
  const field = page.locator('.nursery-field');
  const box = await field.boundingBox();
  if (!box) throw Error('missing field');
  for (let i = 0; i < 15; i++) {
    const a = (i * Math.PI) / 10;
    await page.mouse.move(
      box.x + box.width * (0.5 + 0.09 * Math.cos(a)),
      box.y + box.height * (0.53 + 0.19 * Math.sin(a)),
    );
    if (!i) await page.mouse.down();
  }
  await page.mouse.up();
  await expect(page.locator('[data-creation]')).toHaveAttribute(
    'data-creation',
    'nebula',
  );
  await expect(page.locator(tower)).not.toHaveAttribute('data-unread');
  await page.locator('.nursery-release').click();
  await expect(page.locator(tower)).toHaveAttribute('data-unread', '');
  await enter(page);
  await page.locator('.fa-open').click();
  await expect(page.locator('.fa-status')).toHaveText('Newly remembered');
  await page.locator('.fa-index').click();
  await expect(page.locator('.fa-note')).toContainText('unavailable');
  await page.locator('[data-icon="nebula"]').click();
  await expect(page.locator('.fa-status')).toHaveText('Newly remembered');
});

test('closing mid-turn does not read the destination', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('./');
  await page.evaluate((k) => {
    localStorage.setItem(k, '0100000000000000');
  }, key);
  await clickVillageWindow(page.locator(tower));
  await page.locator('.fa-open').click();
  await expect(page.locator('.fa-status')).toHaveText('Undiscovered');
  await expect(page.locator('.fa-turn')).toHaveCount(0);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.fa-turn')).toHaveCount(1);
  await exit(page);
  expect((await state(page))?.[1]).toBe('1');
});
