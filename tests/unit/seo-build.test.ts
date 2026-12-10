import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import sharp from 'sharp';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { nodes } from '../../scripts/build/check-links';
import projectContent from '@/content/projects.json';
import { profile } from '@/profile/editorial';
import { githubProfileUrl } from '@/profile/identity';
import { canonicalHome } from '@/seo/site';

const run = promisify(execFile);
const astro = fileURLToPath(
  new URL('../../node_modules/astro/bin/astro.mjs', import.meta.url),
);
const productionUrl = 'https://portfolio.example/work/';
const releaseBase = '/work/';
const previewBase = '/previews/seo/';
let output: string;

async function compile(mode: string, base: string, outputName = mode) {
  await run(
    process.execPath,
    [astro, 'build', '--mode', mode, '--outDir', join(output, outputName)],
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
        PORTFOLIO_CANONICAL_URL: productionUrl,
        PORTFOLIO_REQUIRE_LIVE: '0',
        PORTFOLIO_VISUAL_CONTENT: '0',
      },
      timeout: 30_000,
    },
  );
}

beforeAll(async () => {
  const scratch = fileURLToPath(new URL('../../.quality/', import.meta.url));
  await mkdir(scratch, { recursive: true });
  output = await mkdtemp(join(scratch, 'seo-artifacts-'));
  await compile('release', releaseBase);
  await compile('release', releaseBase, 'release-repeat');
  await compile('production', previewBase);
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

    const image = new URL('social-card.jpg', productionUrl).href;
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
        { '@type': 'WebSite', '@id': productionUrl + '#website', url: productionUrl },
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
          description:
            'Hans Valerie is an Informatics student and open-source contributor who ' +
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
      'User-agent: *\nDisallow:\n' +
        (indexable ? `\nSitemap: ${productionUrl}sitemap.xml\n` : ''),
    );
    const sitemap = await readOutput(mode, 'sitemap.xml');
    expect(sitemap.match(/<loc>.*?<\/loc>/g)).toEqual([`<loc>${productionUrl}</loc>`]);
  },
);

it('ships the raster sharing image and correctly sized favicon fallbacks', async () => {
  const image = await readFile(join(output, 'release', 'social-card.jpg'));
  expect(image.length).toBeLessThan(150_000);
  expect(await sharp(image).metadata()).toMatchObject({
    format: 'jpeg',
    width: 1200,
    height: 630,
  });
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

it.each(projectContent.projects.filter(({ highlighted }) => highlighted))(
  'ships monochrome inline technology icons for $name',
  async ({ id, card }) => {
    const html = nodes(parse(await readOutput('release', 'index.html')));
    const article = html.find((element) => attr(element, 'id') === 'project-' + id);
    const row =
      article &&
      nodes(article).find((element) => attr(element, 'class') === 'project-tech');
    const labels = row?.childNodes.filter((node) => 'tagName' in node) ?? [];
    expect(labels.map(text)).toEqual(card.tech);
    for (const label of labels) {
      const icon = nodes(label).find((element) => element.tagName === 'svg');
      expect(icon).toBeDefined();
      if (!icon) continue;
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
  },
);

it('emits byte-identical HTML for repeated release builds with the same inputs', async () => {
  const repeat = await readOutput('release-repeat', 'index.html');
  expect(repeat).toBe(await readOutput('release', 'index.html'));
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
