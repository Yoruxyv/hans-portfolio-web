import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const workshopChunk = '**/_astro/workshop.*.js';
const opener = '[aria-controls="workshop-dialog"]';

test('the Workshop reuses the window flight for a pointer but opens immediately with the keyboard', async ({
  page,
}) => {
  await page.goto('./');
  const windowButton = page.locator(opener);
  const dialog = page.getByRole('dialog', { name: 'The Workshop' });
  await windowButton.click();
  await expect(dialog).toHaveCSS('animation-name', 'night-open');
  expect(
    await dialog.evaluate(
      (element) => getComputedStyle(element, '::backdrop').animationName,
    ),
  ).toContain('desk-star-flight');
  await page.keyboard.press('Escape');
  await expect(windowButton).toBeFocused();
  await windowButton.press('Enter');
  await expect(dialog).toHaveCSS('animation-name', 'none');
});

test('the Workshop loads on discovery and runs only simulated commands', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));
  await page.goto('./', { waitUntil: 'networkidle' });
  expect(requests.some((url) => /\/_astro\/workshop\..+\.js$/.test(url))).toBe(false);

  const windowButton = page.locator(opener);
  const dialog = page.getByRole('dialog', { name: 'The Workshop' });
  const input = dialog.getByRole('textbox', { name: 'Command' });
  const log = dialog.getByRole('log');
  await windowButton.focus();
  const loaded = page.waitForRequest(workshopChunk);
  await windowButton.press('Enter');
  await loaded;
  await expect(
    dialog.getByRole('button', { name: 'Close the workshop' }),
  ).toBeFocused();
  await expect(log).toContainText('Terminal ready.');
  await expect(dialog).toHaveCSS('animation-name', 'none');
  expect(
    (await new AxeBuilder({ page }).include('#workshop-dialog').analyze()).violations,
  ).toEqual([]);

  for (const [command, response] of [
    ['help', 'Meet the maker'],
    ['whoami', 'Hans Valerie · Software developer'],
    ['ls', 'secret.txt'],
    ['coffee', 'Coffee brewed.'],
    ['cat secret.txt', 'moonlight and small commits'],
  ] as const) {
    await dialog.getByRole('button', { name: command, exact: true }).click();
    await expect(log.locator('div').last()).toContainText(response);
  }

  await input.fill('  CAT    SECRET.TXT  ');
  await input.press('Enter');
  await expect(log.locator('div').last()).toContainText('moonlight and small commits');
  await input.fill('<strong>unknown</strong>');
  await input.press('Enter');
  await expect(log.locator('div').last()).toContainText('<strong>unknown</strong>');
  await expect(log.locator('div').last()).toContainText('Unknown command.');
  await expect(log.locator('strong')).toHaveCount(0);

  await dialog.getByRole('button', { name: 'clear', exact: true }).click();
  await expect(log).toBeEmpty();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(windowButton).toBeFocused();
  await page.locator('#window-discovery').click();
  await expect(page.getByRole('heading', { name: 'Oh, you found me.' })).toBeVisible();
});

test('a failed terminal download leaves its dialog dismissible', async ({ page }) => {
  await page.route(workshopChunk, (route) => route.abort());
  await page.goto('./');
  const windowButton = page.locator(opener);
  await windowButton.click();
  const dialog = page.getByRole('dialog', { name: 'The Workshop' });
  await expect(dialog.getByRole('log')).toContainText('The terminal couldn’t start.');
  await expect(dialog.getByRole('textbox', { name: 'Command' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Close the workshop' }).click();
  await expect(dialog).toBeHidden();
  await expect(windowButton).toBeFocused();
});

test('the Workshop stays anchored to the artwork across crop changes', async ({
  page,
}) => {
  await page.goto('./');
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 960 });
    await expect
      .poll(async () => {
        const hit = await page.locator(opener).boundingBox();
        const painting = await page.locator('.painting-surface').boundingBox();
        if (!hit || !painting) return Infinity;
        return Math.max(
          Math.abs(
            hit.x + hit.width / 2 - (painting.x + (painting.width * 917) / 1879),
          ),
          Math.abs(
            hit.y + hit.height / 2 - (painting.y + (painting.height * 1262) / 1500),
          ),
        );
      })
      .toBeLessThan(1);
  }
});

test.describe('touch discoveries', () => {
  test.use({ viewport: { width: 320, height: 740 }, hasTouch: true, isMobile: true });

  for (const [path, name, response] of [
    ['id/', 'Bengkel', 'Kopi sudah diseduh.'],
    ['zh/', '工作室', '咖啡煮好了'],
  ] as const) {
    test(`${name} fits a narrow touch screen and offers tap commands`, async ({
      page,
    }) => {
      await page.goto(`./${path}`);
      await page.locator(opener).tap();
      const dialog = page.getByRole('dialog', { name });
      await dialog.getByRole('button', { name: 'coffee', exact: true }).tap();
      await expect(dialog.getByRole('log')).toContainText(response);
      expect(
        await dialog.evaluate((element) => element.scrollWidth),
      ).toBeLessThanOrEqual(320);
      await dialog.locator('[data-village-close]').tap();
      await expect(page.locator(opener)).toBeFocused();
    });
  }
});
