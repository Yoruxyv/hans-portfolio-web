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
