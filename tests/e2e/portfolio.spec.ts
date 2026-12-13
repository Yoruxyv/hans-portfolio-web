import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import projectContent from '@/content/projects.json' with { type: 'json' };
import {
  approvedBrandMarks,
  approvedTechnologies,
} from '../fixtures/approved-technologies';

for (const { id, card } of projectContent.projects.filter(
  ({ highlighted }) => highlighted,
)) {
  test(`${id} technologies stay in a single plain icon-and-label row`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const origins = new Set<string>();
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.protocol === 'https:' || url.protocol === 'http:')
        origins.add(url.origin);
    });
    await page.goto('./');
    const row = page.locator(`#project-${id} .project-tech`);
    const labels = row.locator(':scope > span');
    await expect(labels).toHaveText(
      card.tech.map((name) => approvedBrandMarks.get(name)?.label ?? name),
    );
    await row.scrollIntoViewIfNeeded();
    const approvedRow = card.tech.every((label) => approvedTechnologies.has(label));

    for (const width of [1440, 393, 320]) {
      await page.setViewportSize({ width, height: 900 });
      const marks = await labels.evaluateAll((elements) =>
        elements.map((label) => {
          const icon = label.querySelector('svg, .project-tech-brand-mark');
          const bounds = icon?.getBoundingClientRect();
          const style = getComputedStyle(label);
          return {
            top: label.getBoundingClientRect().top,
            color: style.color,
            background: style.backgroundColor,
            border: style.borderWidth,
            icon: icon && {
              width: bounds?.width,
              height: bounds?.height,
              fill: getComputedStyle(icon).fill,
              ariaHidden: icon.getAttribute('aria-hidden'),
              brandImage: getComputedStyle(icon).backgroundImage,
              margin: getComputedStyle(icon).margin,
            },
          };
        }),
      );
      const rowTop = marks[0]?.top;
      expect(rowTop).toBeDefined();
      for (const [index, mark] of marks.entries()) {
        expect(mark).toMatchObject({
          background: 'rgba(0, 0, 0, 0)',
          border: '0px',
        });
        if (approvedRow) expect(mark.top).toBe(rowTop);
        const name = card.tech[index] ?? '';
        if (approvedTechnologies.has(name)) expect(mark.icon).not.toBeNull();
        if (!mark.icon) continue;
        const paint = approvedBrandMarks.has(name)
          ? {
              brandImage: expect.stringMatching(/^url\("data:image\/svg\+xml;base64,/),
              margin: '13px',
            }
          : { fill: mark.color };
        expect(mark.icon).toMatchObject({
          width: 13,
          height: 13,
          ariaHidden: 'true',
          ...paint,
        });
      }
    }
    expect([...origins]).toEqual([new URL(page.url()).origin]);
  });
}

test('contribution filters and counts reconcile, including a reset', async ({
  page,
}) => {
  await page.goto('./');
  const buttons = page.locator('[data-category]');
  const allCount = await page.locator('.pr-row').count();
  for (const button of await buttons.all()) {
    const count = Number(await button.locator('.filter-count').textContent());
    await button.click();
    await expect(page.locator('.pr-row:visible')).toHaveCount(count);
    await expect(button).toHaveAttribute('aria-pressed', 'true');
  }
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.locator('.pr-row:visible')).toHaveCount(allCount);
  await expect(buttons.first()).toBeFocused();
});

test('benchmark evidence, story comparison, and modal keyboard control', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  test.skip(
    process.env.PORTFOLIO_VISUAL_CONTENT !== '1',
    'Run against the pinned benchmark fixture.',
  );
  const opener = page.getByRole('button', { name: /View benchmark results/ }).first();
  await opener.click();
  const dialog = page.getByRole('dialog');
  const tabs = dialog.getByRole('tab');
  await expect(tabs.filter({ hasText: 'Run explorer' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await dialog.getByRole('button', { name: 'Device C' }).click();
  await dialog.getByRole('button', { name: /8 workers:/ }).click();
  const device = dialog.locator('[data-device-panel="Device C"]:visible');
  await expect(device.getByText(/8 workers · mean time/)).toBeVisible();
  await device.getByText('Inspect the five measurements').click();
  await expect(
    device.getByText('Batch 5', { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await tabs.filter({ hasText: 'Run explorer' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(tabs.filter({ hasText: 'Sources' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  const story = page.getByRole('button', { name: /Keep the original date/ });
  await story.click();
  await dialog.getByRole('button', { name: 'Before', exact: true }).click();
  await expect(dialog.locator('[data-version="before"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(story).toBeFocused();
});

test('benchmark remembers the device and workers while switching devices and reopening', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  test.skip(
    process.env.PORTFOLIO_VISUAL_CONTENT !== '1',
    'Run against the pinned benchmark fixture.',
  );
  const opener = page.getByRole('button', { name: /View benchmark results/ }).first();
  await opener.click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Device B', exact: true }).click();
  await dialog.getByRole('button', { name: /8 workers:/ }).click();
  await dialog
    .getByText('Inspect the five measurements', { exact: true })
    .filter({ visible: true })
    .click();
  await dialog.getByRole('button', { name: 'Device C', exact: true }).click();
  const activePanel = dialog.locator('[data-device-panel="Device C"]');
  const workers = activePanel.getByRole('button', { name: /8 workers:/ });
  await expect(workers).toHaveAttribute('aria-pressed', 'true');
  await expect(activePanel.locator('details')).toHaveAttribute('open');
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await opener.click();
  await expect(activePanel).toBeVisible();
  await expect(workers).toHaveAttribute('aria-pressed', 'true');
  await expect(activePanel.locator('details')).not.toHaveAttribute('open');
});

test('the current project and story rows open their own accessible dialogs', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const dialog = page.getByRole('dialog');
  await expect(page.locator('#projects')).toBeVisible();
  for (const [trigger, prefix, kicker] of [
    ['data-open-project', 'project', 'Inside the project'],
    ['data-open-story', 'story', 'A contribution, up close'],
  ] as const) {
    const opener = page.locator('[' + trigger + ']').first();
    if (!(await opener.count())) continue;
    const key = await opener.getAttribute(trigger);
    if (!key) throw new Error('Every evidence trigger needs an editorial key.');
    const template = page.locator('#evidence-' + prefix + '-' + key);
    await expect(template).toHaveCount(1);
    const title = await template.getAttribute('data-title');
    if (!title) throw new Error('Every evidence template needs a title.');
    await opener.click();
    await expect(
      dialog.getByRole('heading', { name: title, exact: true }),
    ).toBeVisible();
    await expect(dialog.getByText(kicker, { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(opener).toBeFocused();
  }
});

test('the localization showcase switches the entire preview and retains its evidence', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const opener = page.getByRole('button', { name: /A familiar interface/ });
  await opener.click();

  const dialog = page.getByRole('dialog');
  const toggle = dialog.getByRole('group', { name: 'Preview language' });
  const indonesian = toggle.getByRole('button', { name: 'Bahasa Indonesia' });
  const english = toggle.getByRole('button', { name: 'English' });
  const preview = dialog.locator('.localization-preview:visible');
  await expect(indonesian).toHaveAttribute('aria-pressed', 'true');
  await expect(preview).toHaveAttribute('lang', 'id');
  await expect(dialog.getByText('Illustrative website preview')).toBeVisible();
  await expect(preview.getByRole('link', { name: 'Cakupan alat' })).toBeVisible();
  await expect(
    preview.getByRole('heading', { name: 'Siapkan alur peninjauan kode' }),
  ).toBeVisible();
  await expect(preview.getByText(/cara menghubungkan model/)).toBeVisible();
  await expect(preview.getByRole('link', { name: 'Kenali alurnya' })).toBeVisible();
  await expect(
    preview.getByRole('link', { name: 'Pilih cara pemasangan' }),
  ).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'View this source' })).toHaveAttribute(
    'href',
    /\/pages\/src\/i18n\/id\.ts#L8-L34$/,
  );

  await english.focus();
  await page.keyboard.press('Enter');
  await expect(english).toHaveAttribute('aria-pressed', 'true');
  await expect(preview).toHaveAttribute('lang', 'en');
  await expect(
    preview.getByRole('link', { name: 'What the tool covers' }),
  ).toBeVisible();
  await expect(
    preview.getByRole('heading', { name: 'Set up your review workflow' }),
  ).toBeVisible();
  await expect(preview.getByText(/connect a model/)).toBeVisible();
  await expect(preview.getByRole('link', { name: 'Get oriented' })).toBeVisible();
  await expect(
    preview.getByRole('link', { name: 'Choose an installation path' }),
  ).toBeVisible();
  await expect(dialog.getByText('297 localized strings')).toBeVisible();
  await expect(
    dialog.getByText('152 passing upstream website unit tests'),
  ).toBeVisible();
  await expect(dialog.getByText('11 changed files')).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Under the hood' })).toBeVisible();
  await expect(dialog.getByText(/supplies English article titles/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
});

test('responsive anchors, copy feedback, and axe checks', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./');
  const aboutLink = page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'About' });
  await aboutLink.click();
  await expect(page).toHaveURL(/#about$/);
  await page.mouse.move(0, 0);
  await expect(aboutLink).toHaveAttribute('aria-current', 'location');
  await expect
    .poll(() =>
      aboutLink.evaluate((link) => getComputedStyle(link, '::after').transform),
    )
    .toBe('matrix(1, 0, 0, 1, 0, 0)');
  const copy = page.getByRole('button', { name: 'Copy email' });
  await copy.scrollIntoViewIfNeeded();
  const before = await copy.boundingBox();
  await copy.click();
  await expect(page.locator('#contact-status')).toHaveText('Email copied.');
  const address = await copy.getAttribute('data-copy-email');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(address);
  expect(await copy.boundingBox()).toEqual(before);
  await expect(page.locator('.closing-quote')).toContainText('He who has a');
  await page.getByRole('link', { name: /Back to top/ }).click();
  await expect(page).toHaveURL(/#top$/);
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(
    result.violations.map((problem) => ({
      id: problem.id,
      nodes: problem.nodes.map((node) => node.target),
    })),
  ).toEqual([]);
});

test('staggered reveals re-enter after clearing the viewport and yield to focus', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1100, height: 720 });
  await page.goto('./');
  const cards = page.locator('.project-grid .project');
  const card = cards.nth(1);
  const scrollToCard = (offset: number) =>
    card.evaluate((element, top) => {
      scrollTo({
        top: scrollY + element.getBoundingClientRect().top - top,
        behavior: 'instant',
      });
    }, offset);

  await scrollToCard(500);
  await expect(card).toHaveClass(/\bin-view\b/);
  await expect(cards.first()).toHaveCSS('animation-delay', '0s');
  await expect(card).toHaveCSS('animation-delay', '0.09s');
  await expect(card).toHaveCSS('animation-duration', '0.58s');
  await expect(card).toHaveCSS('opacity', '1');

  await scrollToCard(790);
  await expect(card).toHaveClass(/\bin-view\b/);
  await scrollToCard(850);
  await expect(card).not.toHaveClass(/\bin-view\b/);
  await scrollToCard(708);
  await expect(card).not.toHaveClass(/\bin-view\b/);
  await scrollToCard(500);
  await expect(card).toHaveClass(/\bin-view\b/);

  await scrollToCard(-((await card.boundingBox())?.height ?? 0) - 160);
  await expect(card).not.toHaveClass(/\bin-view\b/);
  await scrollToCard(200);
  await expect(card).toHaveClass(/\breveal-up\b/);
  await expect(card).toHaveCSS('animation-duration', '0.37s');
  await expect(card).toHaveCSS('animation-delay', '0.11s');
  await card.evaluate((element) => {
    const animation = element.getAnimations()[0];
    if (!animation) throw new Error('Missing re-entry animation');
    animation.pause();
    animation.currentTime = 0;
  });
  await expect(card).toHaveCSS('opacity', '0.66');

  const opener = card.getByRole('button', { name: /View project:/ });
  await opener.evaluate((button) => {
    button.focus({ preventScroll: true });
  });
  await expect(opener).toBeFocused();
  await expect(card).toHaveCSS('opacity', '1');
  await expect(card).toHaveCSS('translate', 'none');
  await card.evaluate((element) => {
    const heading = element.querySelector('h3');
    if (!heading) throw new Error('Missing project heading');
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    location.hash = heading.id;
  });
  await expect(page).toHaveURL(/#title-/);
  await expect(card).toHaveCSS('opacity', '1');
  await expect(card).toHaveCSS('translate', 'none');
  await page.getByRole('button', { name: 'Pause animation' }).click();
  await expect(card).not.toHaveClass(/\bin-view\b/);
  await expect(card).toHaveCSS('opacity', '1');
  await page.getByRole('button', { name: 'Resume animation' }).click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(card).toHaveCSS('animation-name', 'none');
});

test('empty sky beside the hero launches a star while links keep their own action', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('./');
  const sky = page.locator('#portfolio-night');
  await expect(sky).toHaveAttribute('data-running', 'true');
  const hero = await page.locator('#top').boundingBox();
  if (!hero) throw new Error('Missing hero geometry');

  await page.mouse.click(24, hero.y + hero.height + 24);
  await expect(sky).toHaveAttribute('data-launch-count', '1');
  await expect(sky).toHaveAttribute('data-active-shot-count', '1');
  await page.getByRole('link', { name: 'Explore my work' }).click();
  await expect(page).toHaveURL(/#projects$/);
  await expect(sky).toHaveAttribute('data-launch-count', '1');
});

test('painted sky exposes pointer and shooting-star interactions and suspends offscreen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('./');
  const art = page.locator('#living-painting');
  await expect(art).toHaveAttribute('data-motion', 'running');
  const scene = await page.locator('.painting-surface').boundingBox();
  if (!scene) throw new Error('Painting layout is unavailable');
  const x = scene.x + scene.width * 0.76;
  const y = Math.max(100, scene.y + scene.height * 0.37);
  await page.mouse.move(x, y);
  await expect(art).toHaveAttribute('data-pointer-active', 'true');
  await page.mouse.click(x, y);
  await expect(art).toHaveAttribute('data-last-interaction', 'shooting-star');
  await page.getByRole('button', { name: 'Pause animation' }).click();
  await expect(art).toHaveAttribute('data-motion', 'paused');
  await page.getByRole('button', { name: 'Resume animation' }).click();
  await expect(art).toHaveAttribute('data-motion', 'running');
  await page.evaluate(() => {
    scrollTo(0, 1600);
  });
  await expect(art).toHaveAttribute('data-motion', 'paused');
  await expect(page.locator('#portfolio-night')).toHaveAttribute(
    'data-running',
    'true',
  );
  await page.getByRole('button', { name: 'Send a shooting star' }).click();
  await expect(page.locator('#portfolio-night')).toHaveAttribute(
    'data-last-interaction',
    'shooting-star',
  );
});

for (const mode of ['canvas2d', 'static'] as const) {
  test(`hero falls back to ${mode}`, async ({ page }) => {
    await page.addInitScript((staticOnly) => {
      const original: unknown = Object.getOwnPropertyDescriptor(
        HTMLCanvasElement.prototype,
        'getContext',
      )?.value;
      if (typeof original !== 'function') throw new Error('Canvas API is unavailable.');
      Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
        value(this: HTMLCanvasElement, type: string, options: unknown): unknown {
          return staticOnly || type.startsWith('webgl')
            ? null
            : Reflect.apply(original, this, [type, options]);
        },
      });
    }, mode === 'static');
    await page.goto('./');
    await expect(page.locator('.painted-scene')).toHaveAttribute(
      'data-painting-renderer',
      mode,
    );
    await expect(page.locator('.night-painting')).toBeVisible();
  });
}

for (const mode of ['webgl', 'canvas2d'] as const) {
  test(`responsive artwork follows the poster in ${mode}`, async ({ page }) => {
    const requests: string[] = [];
    page.on('request', (request) => {
      const path = new URL(request.url()).pathname;
      if (path.includes('/media/starry-night')) requests.push(path);
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript((renderer) => {
      const noteSource = (input: unknown) => {
        if (input instanceof HTMLImageElement && input.matches('.night-painting'))
          input.dataset.renderedSrc = input.currentSrc;
      };
      function observeCall(
        prototype: object,
        method: string,
        observe: (element: object, args: unknown[]) => boolean,
      ) {
        const original: unknown = Object.getOwnPropertyDescriptor(
          prototype,
          method,
        )?.value;
        if (typeof original !== 'function')
          throw new Error(`Missing canvas method ${method}`);
        Object.defineProperty(prototype, method, {
          value(this: object, ...args: unknown[]): unknown {
            return !observe(this, args) ? null : Reflect.apply(original, this, args);
          },
        });
      }
      if (renderer === 'webgl') {
        observeCall(WebGLRenderingContext.prototype, 'texImage2D', (_, args) => {
          noteSource(args.at(-1));
          return true;
        });
      } else {
        observeCall(
          HTMLCanvasElement.prototype,
          'getContext',
          (element, args) =>
            !(
              element instanceof HTMLCanvasElement &&
              element.id === 'living-painting' &&
              args[0] === 'webgl'
            ),
        );
        observeCall(
          CanvasRenderingContext2D.prototype,
          'drawImage',
          (context, args) => {
            if (context instanceof CanvasRenderingContext2D && !context.canvas.id)
              noteSource(args[0]);
            return true;
          },
        );
      }
    }, mode);
    await page.goto('./');
    const poster = page.locator('.night-painting');
    const scene = page.locator('.painted-scene');
    await expect(scene).toHaveAttribute('data-painting-renderer', mode);
    const initial = await poster.evaluate(
      (image: HTMLImageElement) => image.currentSrc,
    );
    await expect(poster).toHaveAttribute('data-rendered-src', initial);
    expect(initial).toMatch(/starry-night-\d+\.avif$/);
    expect(requests).toEqual([new URL(initial).pathname]);
    const initiators = await page.evaluate(
      (url) =>
        performance
          .getEntriesByName(url, 'resource')
          .map(
            (entry) =>
              entry instanceof PerformanceResourceTiming && entry.initiatorType,
          ),
      initial,
    );
    expect(initiators).toEqual(['link']);

    await page.setViewportSize({ width: 1440, height: 960 });
    await expect
      .poll(() => poster.evaluate((image: HTMLImageElement) => image.currentSrc))
      .not.toBe(initial);
    const resized = await poster.evaluate(
      (image: HTMLImageElement) => image.currentSrc,
    );
    await expect(poster).toHaveAttribute('data-rendered-src', resized);
    expect(requests).toEqual([new URL(initial).pathname, new URL(resized).pathname]);
  });
}

test('the moon and window discoveries preserve keyboard access', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('./');
  const moon = page.getByRole('button', { name: 'Stir the moonlight' });
  await moon.focus();
  await page.keyboard.press('Enter');
  await expect(moon).toHaveAttribute('data-found', 'true');
  const windowButton = page.getByRole('button', {
    name: /^There’s a light on\. Open a window into .+’s work$/,
  });
  await windowButton.focus();
  await page.keyboard.press('Enter');
  const desk = page.getByRole('dialog');
  await expect(desk.getByRole('heading', { name: 'Oh, you found me.' })).toBeVisible();
  await expect(desk).toHaveCSS('animation-name', 'none');
  await page.keyboard.press('Escape');
  await expect(windowButton).toBeFocused();
  const windowAccess = await new AxeBuilder({ page })
    .include('#window-discovery')
    .analyze();
  expect(windowAccess.violations).toEqual([]);
  await page.keyboard.press('Enter');
  const jump = desk.getByRole('link', { name: /^Explore/ });
  const target = await jump.getAttribute('href');
  if (!target?.startsWith('#'))
    throw new Error('Desk requires an in-page destination.');
  await jump.click();
  await expect(page.locator(target).getByRole('heading').first()).toBeFocused();
});

test('the window star leaves native dialog interaction available', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto('./');
  const windowButton = page.locator('#window-discovery');
  const desk = page.locator('#desk-dialog');
  const close = desk.getByRole('button', { name: 'Close work note' });

  await windowButton.click();
  const flap = desk.locator('.desk-flap');
  await expect(desk).toHaveCSS('animation-name', 'letter-open');
  await expect(desk).toHaveCSS('animation-delay', '0s');
  await expect(flap).toHaveCSS('animation-name', 'unfold');
  // No part of the message should wait for the envelope animation.
  expect(
    await desk.locator('.letter, h2, p, .desk-links').evaluateAll((elements) =>
      elements.every((element) => {
        const style = getComputedStyle(element);
        return style.animationName === 'none' && style.opacity === '1';
      }),
    ),
  ).toBe(true);
  await expect(close).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(desk.getByRole('link', { name: /^Explore/ })).toBeFocused();
  await expect(desk).toHaveCSS('animation-name', 'none');
  await expect(flap).toHaveCSS('animation-name', 'none');
  await page.keyboard.press('Escape');
  await expect(windowButton).toBeFocused();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await windowButton.click();
  await expect(desk).toHaveCSS('animation-name', 'none');
  await expect(flap).toHaveCSS('animation-name', 'none');
  await expect(desk.getByRole('heading')).toHaveCSS('opacity', '1');
  await expect(close).toBeFocused();
});

test('capture representative layouts with deterministic reduced motion', async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const [name, width, height] of [
    ['desktop', 1440, 960],
    ['tablet', 768, 1024],
    ['mobile', 320, 800],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await expect(page.locator('#motion-toggle')).toBeDisabled();
    await expect(page.locator('#living-painting')).toHaveAttribute(
      'data-motion',
      'paused',
    );
    await expect
      .poll(async () => page.evaluate(() => document.documentElement.scrollWidth))
      .toBe(width);
    await expect(page.locator('#hero-title')).toBeVisible();
    const poster = page.locator('.night-painting');
    await expect(poster).toHaveAttribute('width', '1879');
    await expect(poster).toHaveAttribute('height', '1500');
    await expect
      .poll(() =>
        poster.evaluate((image) => {
          if (!(image instanceof HTMLImageElement))
            throw new Error('Painting image missing');
          if (!image.naturalWidth) return Number.POSITIVE_INFINITY;
          return Math.abs(image.naturalHeight - (image.naturalWidth * 1500) / 1879);
        }),
      )
      .toBeLessThanOrEqual(1);
    await page.evaluate(async () => {
      await document.fonts.ready;
    });
    await page.screenshot({
      path: testInfo.outputPath(`${name}.png`),
      animations: 'disabled',
    });
  }
});
