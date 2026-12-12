import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const opener = '[aria-controls="visitor-dialog"]';
const field = '.visitor-field';
const motion = '.visitor-motion';
const face = '#mv-head';

for (const [path, title, pet] of [
  ['./', 'The Midnight Visitor', 'The kitten leans'],
  ['./id/', 'Tamu Tengah Malam', 'Anak kucing memejamkan'],
  ['./zh/', '午夜访客', '小猫闭上眼睛'],
] as const) {
  test(
    'a still, keyboard accessible visitor loads alone at ' + path,
    async ({ page }) => {
      const requests: string[] = [];
      page.on('request', (r) => {
        if (/\/(?:visitor|experience|nursery)\./.test(r.url())) requests.push(r.url());
      });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(path, { waitUntil: 'networkidle' });
      const window = page.locator(opener);
      for (const width of [320, 390, 430, 768, 801, 1280]) {
        await page.setViewportSize({ width, height: 860 });
        await window.hover();
        await expect(page.locator('.painting-credit')).toBeVisible();
      }
      await window.focus();
      expect(requests).toEqual([]);
      await window.press('Enter');
      const dialog = page.getByRole('dialog', { name: title });
      await expect(dialog.locator(face)).toHaveAttribute('transform', /translate/);
      await expect(dialog.locator(motion)).toBeHidden();
      await expect(dialog.locator('.desk-close')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(dialog.getByRole('application')).toBeFocused();
      const before = await page.locator('#mv-moth').getAttribute('transform');
      await page.keyboard.press('ArrowLeft');
      await expect(page.locator('#mv-moth')).not.toHaveAttribute(
        'transform',
        before ?? '',
      );
      await expect(page.locator('#mv-pad1')).toHaveAttribute('opacity', '1');
      await page.keyboard.press('Enter');
      await expect(dialog.locator('[data-pet]')).toContainText(pet);
      await expect(page.locator('#mv-blink')).toHaveAttribute('opacity', '1');
      expect(
        await dialog.evaluate((el) => el.getAnimations({ subtree: true }).length),
      ).toBe(0);
      if (path === './')
        expect(
          (await new AxeBuilder({ page }).include('#visitor-dialog').analyze())
            .violations,
        ).toEqual([]);
      await page.keyboard.press('Escape');
      await expect(window).toBeFocused();
      await expect(page.locator(field)).toHaveCount(0);
      await window.press('Enter');
      await expect(page.locator(field)).toBeVisible();
      await expect(page.locator('#mv-blink')).toHaveAttribute('opacity', '0');
      expect(requests.filter((url) => url.includes('/nursery.'))).toEqual([]);
      expect(requests.map((url) => url.split('.').at(-1)).sort()).toEqual([
        'css',
        'js',
        'js',
        'txt',
      ]);
    },
  );
}

test('a failed common import and a tampered window are recoverable', async ({
  page,
}) => {
  await page.route('**/experience.*.js', (r) => r.abort(), { times: 1 });

  await page.goto('./');
  await page.locator(opener).press('Enter');
  const retry = page.locator('#visitor-dialog [data-retry]');
  for (let i = 0; i < 2; i++) {
    await expect(retry).toBeFocused();
    await expect(page.locator('#tampered, [data-visitor]')).toHaveCount(0);
    if (i === 0)
      await page.route(
        '**/visitor.*.txt',
        (r) =>
          r.fulfill({ contentType: 'text/plain', body: '<div id="tampered"></div>' }),
        { times: 1 },
      );
    await retry.press('Enter');
  }
  await expect(page.locator(face)).toHaveAttribute('transform', /translate/);
  await page.keyboard.press('Escape');
  await expect(page.locator(opener)).toBeFocused();
});

test('a cancelled visitor cannot take focus or mount over the Nursery', async ({
  page,
}) => {
  const pending = Promise.withResolvers<undefined>();
  await page.route(
    '**/visitor.*.txt',
    async (r) => {
      await pending.promise;
      await r.continue();
    },
    { times: 1 },
  );
  await page.goto('./');
  const sent = page.waitForRequest('**/visitor.*.txt');
  await page.locator(opener).press('Enter');
  await sent;
  await page.keyboard.press('Escape');
  await page.locator('[aria-controls="nursery-dialog"]').press('Enter');
  await expect(page.locator('.nursery-field')).toBeVisible();
  pending.resolve(undefined);
  await page.waitForLoadState('networkidle');
  await expect(page.locator('.nursery-close')).toBeFocused();
  await expect(page.locator(field)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.locator(opener).press('Enter');
  await expect(page.locator(field)).toBeVisible();
});

test.describe('touch and lifecycle', () => {
  test.use({ hasTouch: true, viewport: { width: 360, height: 786 } });
  test('the kitten responds to touch and rests while paused', async ({ page }) => {
    await page.goto('./');
    await page.locator(opener).tap();
    const status = page.locator('[data-pet]');
    await expect(status).toContainText('moth hovers');
    await page.locator(field).tap({ position: { x: 270, y: 181 } });
    await expect(status).toContainText('stretches');
    await page.locator(motion).tap();
    await expect(page.locator(motion)).toHaveAccessibleName('Resume animation');
    await page.locator(field).tap({ position: { x: 310, y: 522 } });
    await expect(status).toContainText('white paw');
    await page.locator(motion).tap();
    const head = page.locator(face);
    const previous = await head.getAttribute('transform');
    await expect(head).not.toHaveAttribute('transform', previous ?? '');
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })),
    );
    await expect(page.locator('#visitor-dialog')).toHaveAttribute('data-paused', '');
    const pose = await head.getAttribute('transform');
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
    expect(await head.getAttribute('transform')).toBe(pose);
    await page.evaluate(() =>
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })),
    );
    await expect(head).not.toHaveAttribute('transform', pose ?? '');
    await page.locator('.visitor-close').tap();
    await expect(page.locator(field)).toHaveCount(0);
    await expect(page.locator(opener)).toBeFocused();
  });
});
