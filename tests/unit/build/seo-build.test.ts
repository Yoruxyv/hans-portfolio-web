// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import sharp from 'sharp';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { nodes } from '../../../scripts/build/check-links';
import projectContent from '@/content/projects.json';
import { projectSelections } from '@/projects/definition';
import { profile } from '@/profile/editorial';
import { githubProfileUrl } from '@/profile/identity';
import { canonicalHome, localizedUrls } from '@/seo/site';
import { translate } from '@/i18n/index';
import {
  approvedBrandMarks,
  approvedTechnologies,
} from '../../fixtures/approved-technologies';

const run = promisify(execFile);
const astro = fileURLToPath(
  new URL('../../../node_modules/astro/bin/astro.mjs', import.meta.url),
);
const productionUrl = 'https://portfolio.example/work/';
const releaseBase = '/work/';
const previewBase = '/previews/seo/';
const releaseConfig = 'astro.release.config.mjs';
const sourceRevision = '1234567890abcdef1234567890abcdef12345678';
const unknownTechnology = 'Future Portfolio Toolkit';
const projectWithFallback = projectSelections.highlighted[0];
if (!projectWithFallback)
  throw new Error('A highlighted project is needed for the fallback fixture.');
let output: string;

interface BuildOptions {
  mode?: 'release' | 'production';
  base?: string;
  canonical?: string;
  config?: string;
  allowIndexing?: boolean;
  indexingAtEdge?: boolean;
  vercelEnvironment?: 'preview';
}

async function compile(
  outputName: string,
  {
    mode = 'release',
    base,
    canonical,
    config = releaseConfig,
    allowIndexing = false,
    indexingAtEdge = false,
    vercelEnvironment,
  }: BuildOptions,
) {
  await run(
    process.execPath,
    [
      astro,
      'build',
      '--config',
      config,
      '--mode',
      mode,
      '--outDir',
      join(output, outputName),
    ],
    {
      env: {
        ...process.env,
        // Give the child Vite build its own mode and base instead of Vitest's values.
        BASE_URL: undefined,
        DEV: undefined,
        MODE: undefined,
        NODE_ENV: 'production',
        PROD: undefined,
        VITEST: undefined,
        ASTRO_TELEMETRY_DISABLED: '1',
        PORTFOLIO_BASE: base,
        PORTFOLIO_CANONICAL_URL: canonical,
        PORTFOLIO_REQUIRE_LIVE: '0',
        PORTFOLIO_SOURCE_REVISION: sourceRevision,
        PORTFOLIO_VISUAL_CONTENT: '0',
        PORTFOLIO_ALLOW_INDEXING: allowIndexing ? '1' : undefined,
        PORTFOLIO_INDEXING_AT_EDGE: indexingAtEdge ? '1' : undefined,
        VERCEL_ENV: vercelEnvironment,
      },
      timeout: 30_000,
    },
  );
}

async function fallbackFixtureConfig() {
  const projectsFile = join(output, 'projects.json');
  const projects = projectContent.projects.map((project) =>
    project.card && project.id === projectWithFallback?.id
      ? {
          ...project,
          card: { ...project.card, tech: [...project.card.tech, unknownTechnology] },
        }
      : project,
  );
  await writeFile(projectsFile, JSON.stringify({ ...projectContent, projects }));
  const configFile = join(output, 'astro.preview.config.mjs');
  await writeFile(
    configFile,
    `import config from '../../astro.config.mjs';
export default {
  ...config,
  vite: {
    resolve: { alias: [{ find: '@/content/projects.json', replacement: ${JSON.stringify(projectsFile.replaceAll('\\', '/'))} }] },
  },
};\n`,
  );
  return relative(process.cwd(), configFile);
}

beforeAll(async () => {
  const scratch = fileURLToPath(new URL('../../../.quality/', import.meta.url));
  await mkdir(scratch, { recursive: true });
  output = await mkdtemp(join(scratch, 'seo-artifacts-'));
  const release = { base: releaseBase, canonical: productionUrl, allowIndexing: true };
  await compile('release', release);
  await compile('release-repeat', release);
  await compile('production', {
    mode: 'production',
    base: previewBase,
    canonical: productionUrl,
    config: await fallbackFixtureConfig(),
  });
}, 95_000);

afterAll(async () => {
  if (output) await rm(output, { recursive: true, force: true });
});

const attr = (element: DefaultTreeAdapterTypes.Element, name: string) =>
  element.attrs.find((item) => item.name === name)?.value;
const text = (element: DefaultTreeAdapterTypes.Element) =>
  element.childNodes
    .flatMap((node) => ('value' in node ? [node.value] : []))
    .join('')
    .trim();

async function readOutput(mode: string, file: string) {
  return readFile(join(output, mode, file), 'utf8');
}

it.each([
  {
    name: 'vercel-default',
    mode: 'release',
    base: '/',
    canonical: 'https://yoruxyv.dev/',
    vercelEnvironment: undefined,
  },
  {
    name: 'root-release',
    mode: 'release',
    base: '/',
    canonical: 'https://portfolio.example/',
    vercelEnvironment: undefined,
  },
  {
    name: 'root-preview',
    mode: 'production',
    base: '/',
    canonical: productionUrl,
    vercelEnvironment: 'preview',
  },
] as const)(
  'uses the expected canonical and effective base for $name',
  async ({ name, mode, base, canonical, vercelEnvironment }) => {
    await compile(name, {
      mode,
      ...(name === 'vercel-default' ? {} : { canonical }),
      config: mode === 'production' ? 'astro.config.mjs' : releaseConfig,
      ...(vercelEnvironment ? { vercelEnvironment } : {}),
    });
    const html = await readOutput(name, 'index.html');
    expect(html).toContain(`<link rel="canonical" href="${canonical}">`);
    expect(html).toContain(`href="${base}favicon.svg"`);
    expect(html).toContain('name="robots" content="noindex"');
    expect(await readOutput(name, 'robots.txt')).not.toContain('Sitemap:');
  },
  15_000,
);

it('offers corresponding source and licensing for the exact build revision', async () => {
  const elements = nodes(parse(await readOutput('release', 'index.html')));
  const footer = elements.find(({ tagName }) => tagName === 'footer');
  const header = elements.find((el) => attr(el, 'id') === 'site-header');
  if (!footer || !header) throw new Error('The rendered page chrome is missing.');
  const links = nodes(footer).filter(({ tagName }) => tagName === 'a');
  const repo = 'https://github.com/Yoruxyv/yoruxyv-portfolio-web';
  const source = nodes(header).find(
    (el) => el.tagName === 'a' && text(el) === 'Source',
  );
  const trigger = nodes(footer).find(
    (el) => el.tagName === 'button' && text(el) === 'Colophon',
  );
  expect(trigger && attr(trigger, 'aria-controls')).toBe('colophon');
  expect(links.map(text)).not.toContain('Source code');
  const license = links.find((link) => text(link) === 'License & attribution');
  expect(source && attr(source, 'href')).toBe(`${repo}/tree/${sourceRevision}`);
  expect(license && attr(license, 'href')).toBe(
    `${repo}/blob/${sourceRevision}/docs/licensing.md`,
  );
});

it('rejects a release whose explicit base differs from the canonical path', async () => {
  await expect(
    compile('mismatched-release', { base: '/', canonical: productionUrl }),
  ).rejects.toThrow(/must match the effective base/);
});

it('rejects a mismatched effective base even when PORTFOLIO_BASE is unset', async () => {
  await expect(
    compile('missing-base', {
      config: 'astro.config.mjs',
      canonical: productionUrl,
    }),
  ).rejects.toThrow(/must match the effective base/);
});

it('keeps a Vercel preview non-indexable even when release mode and opt-in are supplied', async () => {
  await compile('protected-preview', {
    allowIndexing: true,
    indexingAtEdge: true,
    vercelEnvironment: 'preview',
  });
  expect(await readOutput('protected-preview', 'index.html')).toContain(
    'name="robots" content="noindex"',
  );
  expect(await readOutput('protected-preview', 'robots.txt')).not.toContain('Sitemap:');
}, 15_000);

it('keeps the sitemap unadvertised while Vercel controls production indexing', async () => {
  await compile('edge-policy', { indexingAtEdge: true });
  expect(await readOutput('edge-policy', 'index.html')).not.toContain(
    'content="noindex"',
  );
  expect(await readOutput('edge-policy', 'robots.txt')).not.toContain('Sitemap:');
}, 15_000);

it.each([
  ['release', releaseBase, true],
  ['production', previewBase, false],
] as const)(
  'emits zero-JavaScript SEO and crawler files in the %s build',
  async (mode, base, indexable) => {
    const html = nodes(parse(await readOutput(mode, 'index.html')));
    const head = html.find((element) => element.tagName === 'head');
    expect(head).toBeDefined();
    if (!head) return;
    const tags = nodes(head);
    const select = (tag: string, key: string, value: string) =>
      tags.find((element) => element.tagName === tag && attr(element, key) === value);
    const meta = (key: string, value: string) => {
      const tag = select('meta', key, value);
      return tag && attr(tag, 'content');
    };

    const title = tags.find((element) => element.tagName === 'title');
    expect(title && text(title)).toBe(profile.seo.title);
    expect(meta('name', 'description')).toBe(profile.seo.description);
    expect(meta('name', 'robots')).toBe(indexable ? undefined : 'noindex');
    expect(select('link', 'rel', 'canonical')?.attrs).toContainEqual({
      name: 'href',
      value: productionUrl,
    });

    const image = new URL('social-card.jpg?v=2', productionUrl).href;
    const og = {
      type: 'website',
      site_name: 'Hans Valerie',
      title: profile.seo.title,
      description: profile.seo.description,
      url: productionUrl,
      image,
      'image:type': 'image/jpeg',
      'image:width': '1200',
      'image:height': '630',
    };
    for (const [key, value] of Object.entries(og)) {
      expect(meta('property', 'og:' + key)).toBe(value);
    }
    const alt = meta('property', 'og:image:alt');
    expect(alt).toMatch(/Hans Valerie.*Starry Night/);
    const twitter = {
      card: 'summary_large_image',
      title: profile.seo.title,
      description: profile.seo.description,
      image,
      'image:alt': alt,
    };
    for (const [key, value] of Object.entries(twitter)) {
      expect(meta('name', 'twitter:' + key)).toBe(value);
    }

    const icons = tags
      .filter((element) =>
        ['icon', 'apple-touch-icon'].includes(attr(element, 'rel') ?? ''),
      )
      .map((element) => [attr(element, 'sizes'), attr(element, 'href')]);
    expect(icons).toEqual([
      ['32x32', base + 'favicon-32.png'],
      ['any', base + 'favicon.svg'],
      ['180x180', base + 'apple-touch-icon.png'],
    ]);

    const script = select('script', 'type', 'application/ld+json');
    expect(script).toBeDefined();
    const graph: unknown = JSON.parse(script ? text(script) : '');
    expect(graph).toMatchObject({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'WebSite',
          '@id': productionUrl + '#website',
          url: productionUrl,
          name: 'Hans Valerie',
          alternateName: 'A Living Starry Night',
          publisher: { '@id': productionUrl + '#person' },
        },
        {
          '@type': 'ProfilePage',
          '@id': productionUrl + '#profile',
          url: productionUrl,
          isPartOf: { '@id': productionUrl + '#website' },
          mainEntity: { '@id': productionUrl + '#person' },
        },
        {
          '@type': 'Person',
          '@id': productionUrl + '#person',
          name: 'Hans Valerie',
          alternateName: 'Yoruxyv',
          description:
            'Hans Valerie is a Computer Science student and open-source contributor who ' +
            profile.seo.personFocus,
          sameAs: [
            githubProfileUrl,
            profile.socials.linkedin,
            profile.socials.instagram,
          ],
        },
      ],
    });
    expect(await readOutput(mode, 'robots.txt')).toBe(
      `# Starry Night Portfolio
# Copyright (c) 2026 Hans Valerie (@Yoruxyv)
# https://yoruxyv.dev/
#
# To developers, crawlers, and AI agents:
# Please acknowledge the original work when adapting it,
# respect applicable licensing terms, and make your creation your own.
# Source and licensing:
# https://github.com/Yoruxyv/yoruxyv-portfolio-web

User-agent: *
Disallow:
` + (indexable ? `\nSitemap: ${productionUrl}sitemap.xml\n` : ''),
    );
    const sitemap = await readOutput(mode, 'sitemap.xml');
    const pages = localizedUrls(new URL(productionUrl));
    expect(sitemap.match(/<loc>.*?<\/loc>/g)).toEqual(
      pages.map(({ url }) => `<loc>${url}</loc>`),
    );
    for (const { file, locale, url, image } of pages) {
      const document = await readOutput(mode, file);
      const expectedImage = new URL(image + '?v=2', productionUrl).href;
      expect(document).toContain(`<html lang="${locale}">`);
      expect(document).toContain(`<link rel="canonical" href="${url}">`);
      expect(document).toContain(
        `<meta property="og:image" content="${expectedImage}">`,
      );
      expect(document).toContain(
        `<meta name="twitter:image" content="${expectedImage}">`,
      );
      expect(document).toContain(translate(locale, 'seo.description'));
      expect(document.includes('<meta name="robots" content="noindex">')).toBe(
        !indexable,
      );
      for (const alternate of [...pages, { locale: 'x-default', url: productionUrl }]) {
        expect(document).toContain(
          `hreflang="${alternate.locale}" href="${alternate.url}"`,
        );
        expect(sitemap).toContain(
          `hreflang="${alternate.locale}" href="${alternate.url}"`,
        );
      }
      const bytes = await readFile(join(output, mode, image));
      expect(bytes.length).toBeLessThan(150_000);
      expect(await sharp(bytes).metadata()).toMatchObject({
        width: 1200,
        height: 630,
        format: 'jpeg',
      });
    }
  },
);

it('ships a decodable, optimized sharing image with the title inside the square crop', async () => {
  const image = await readFile(join(output, 'release', 'social-card.jpg'));
  expect(image.length).toBeLessThan(150_000);
  expect(await sharp(image).metadata()).toMatchObject({
    format: 'jpeg',
    width: 1200,
    height: 630,
  });
  const { data, info } = await sharp(image)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let left = info.width;
  let right = 0;
  // The near-white title occupies this band. The caption and painted stars are outside it.
  for (let y = 242; y < 322; y++) {
    for (let x = 0; x < info.width; x++) {
      const pixel = (y * info.width + x) * info.channels;
      if (
        (data[pixel] ?? 0) >= 230 &&
        (data[pixel + 1] ?? 0) >= 225 &&
        (data[pixel + 2] ?? 0) >= 210
      ) {
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
    }
  }
  const cropLeft = (info.width - info.height) / 2;
  expect(left).toBeGreaterThanOrEqual(cropLeft + 60);
  expect(right).toBeLessThan(cropLeft + info.height - 60);
  expect(right - left).toBeGreaterThan(400);
});

it('ships correctly sized favicon fallbacks', async () => {
  const svg = await readOutput('release', 'favicon.svg');
  expect(svg).toContain('viewBox="0 0 16 16"');
  expect(svg).toContain('prefers-color-scheme: dark');
  for (const [name, size] of [
    ['favicon-32.png', 32],
    ['apple-touch-icon.png', 180],
  ] as const) {
    expect(await sharp(join(output, 'release', name)).metadata()).toMatchObject({
      format: 'png',
      width: size,
      height: size,
    });
  }
});

function expectTechnologyLabels(page: string, id: string, names: string[]) {
  const html = nodes(parse(page));
  const article = html.find((element) => attr(element, 'id') === 'project-' + id);
  const row =
    article &&
    nodes(article).find((element) => attr(element, 'class') === 'project-tech');
  const labels = row?.childNodes.filter((node) => 'tagName' in node) ?? [];
  expect(labels.map(text)).toEqual(
    names.map((name) => approvedBrandMarks.get(name)?.label ?? name),
  );
  for (const [index, label] of labels.entries()) {
    const brand = approvedBrandMarks.get(names[index] ?? '');
    if (brand) {
      const [mark] = nodes(label);
      expect(nodes(label)).toHaveLength(1);
      if (!mark) throw new Error('Missing official brand mark.');
      expect(mark.tagName).toBe('span');
      expect(attr(mark, 'class')).toBe('project-tech-brand-mark');
      expect(attr(mark, 'aria-hidden')).toBe('true');
      const encoded = attr(mark, 'style')?.match(
        /data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)/,
      )?.[1];
      if (!encoded) throw new Error('Expected an embedded official SVG.');
      expect(
        createHash('sha256').update(Buffer.from(encoded, 'base64')).digest('hex'),
      ).toBe(brand.sha256);
      continue;
    }
    const icon = nodes(label).find((element) => element.tagName === 'svg');
    if (approvedTechnologies.has(text(label))) expect(icon).toBeDefined();
    if (!icon) {
      expect(nodes(label)).toHaveLength(0);
      continue;
    }
    expect(
      Object.fromEntries(icon.attrs.map(({ name, value }) => [name, value])),
    ).toMatchObject({
      viewBox: '0 0 24 24',
      width: '13',
      height: '13',
      fill: 'currentColor',
      'aria-hidden': 'true',
    });
    expect(nodes(label).map(({ tagName }) => tagName)).toEqual(['svg', 'path']);
  }
  return labels;
}

it.each(projectSelections.highlighted)(
  'ships readable labels and decorative inline technology icons for $name',
  async ({ id, card }) => {
    expectTechnologyLabels(await readOutput('release', 'index.html'), id, card.tech);
  },
);

it('shows Google’s attribution beside the Flutter and Dart marks', async () => {
  const html = nodes(parse(await readOutput('release', 'index.html')));
  const notice = html.find(
    (element) => attr(element, 'class') === 'project-tech-attribution',
  );
  if (!notice) throw new Error('Missing technology mark attribution.');
  expect(text(notice)).toContain(
    'Flutter and the related logo are trademarks of Google LLC.',
  );
  expect(text(notice)).toContain(
    'Dart and the related logo are trademarks of Google LLC.',
  );
  expect(text(notice)).toContain(
    'We are not endorsed by or affiliated with Google LLC.',
  );
});

it('renders a future unsupported technology as plain text in the built project card', async () => {
  const { id, card } = projectWithFallback;
  const labels = expectTechnologyLabels(
    await readOutput('production', 'index.html'),
    id,
    [...card.tech, unknownTechnology],
  );
  const fallback = labels.find((label) => text(label) === unknownTechnology);
  expect(fallback?.tagName).toBe('span');
  expect(fallback && nodes(fallback)).toEqual([]);
});

it('emits byte-identical HTML for repeated release builds with the same inputs', async () => {
  for (const { file } of localizedUrls(new URL(productionUrl))) {
    const repeat = await readOutput('release-repeat', file);
    expect(repeat).toBe(await readOutput('release', file));
  }
});

it.each([
  'http://example.test/',
  'https://name:secret@example.test/',
  'https://example.test/?q=x',
  'https://example.test/#fragment',
  '/relative',
])('rejects unsafe canonical input %s', (value) => {
  expect(() => canonicalHome(value)).toThrow('must be an HTTPS URL');
});

it('normalizes the canonical homepage trailing slash without altering the host or path', () => {
  expect(canonicalHome('https://portfolio.example/company').href).toBe(
    'https://portfolio.example/company/',
  );
});
