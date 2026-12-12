import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { releaseBase } from '@/seo/site';
import { siteBase } from '../build/site-base';
import {
  graphPath,
  performanceAccounting,
  type Ownership,
} from './performance-accounting';
import { performanceReport } from './performance-report';

const manifest = z.object({
  files: z.array(z.tuple([z.string(), z.hash('sha256')])),
  graph: z.array(
    z.object({
      file: z.string(),
      imports: z.array(z.string()),
      dynamic: z.array(z.string()),
      modules: z.array(z.object({ id: z.string(), bytes: z.number().nonnegative() })),
    }),
  ),
});

const pageModules = [
  '\0vite/preload-helper.js',
  'src/browser/dialogs.ts',
  'src/browser/navigation.ts',
  'src/browser/start.ts',
  'src/contributions/archive.browser.ts',
  'src/evidence/studio.browser.ts',
  'src/profile/contact.browser.ts',
  'src/projects/screenshot.browser.ts',
  'src/shared/by-id.ts',
  'src/shared/observe-size.ts',
  'src/shared/painting-depth.ts',
  'src/shared/media.ts',
  'src/sky/celestial-shape.ts',
  'src/sky/discovery.ts',
  'src/sky/night.ts',
  'src/sky/nursery-loader.ts',
  'src/sky/painting.ts',
  'src/sky/preference.ts',
  'src/sky/starlight.ts',
  'src/sky/village.ts',
];
const nurseryModules = ['nursery-formation', 'nursery-light', 'nursery', 'passage'].map(
  (name) => 'src/sky/' + name + '.ts',
);
const modules = new Map([
  ...pageModules.map((id) => [id, 'page'] as const),
  ...nurseryModules.map((id) => [id, 'nursery'] as const),
]);

// Only authored evidence and the ordinary meteor may use inert templates.
// Review serialized content for each locale before updating these locks.
const templates = {
  authored: {
    'index.html': '190bccadbceb99273e15b3a3425c65460bb16dcb640ccff2e2af8ba6daf6a6c9',
    'id/index.html': 'ef3be2a3ca24d17baa3c127fa2ee8dd442f83e015521c988c3310a6f897bc3e4',
    'zh/index.html': '3fd4f5891f4e91be98fad7dab1a1f105b965164566db2b2bfc9f98255748e685',
  },
  fixture: {
    'index.html': '3fffc4a5358ea7b434114a8f8e642e987d8496d8cb36dc7296e6a18727cc7f97',
    'id/index.html': '6c967d9544a9c935fc9fa81cebcb4541b3b36770a7cecfd5a0d337858760273d',
    'zh/index.html': '0f6242ddffc29e141cee02bfdd76c42fb08b511045f361d266194b3bacc9b253',
  },
};

const publicFiles = [
  'apple-touch-icon.png',
  'favicon-32.png',
  'favicon.svg',
  'robots.txt',
  'sitemap.xml',
  'social-card.jpg',
  'social-card-id.jpg',
  'social-card-zh.jpg',
  ...[
    'hans-github-avatar.png',
    'manrope-OFL.txt',
    'noto-sans-sc-OFL.txt',
    'painting-depth.png',
    'painting-shader.glsl',
    'pangankita.webp',
    'repoditor.png',
    'semantix.png',
    'starry-night.jpg',
    'tachyron.png',
    ...[768, 1080, 1440, 1879].map((w) => `starry-night-${w}.avif`),
  ].map((file) => 'media/' + file),
];

const pageAssets = [
  /^_astro\/Portfolio\.[\w-]{8}\.css$/,
  /^_astro\/Portfolio\.astro_astro_type_script_index_0_lang\.[\w-]{8}\.js$/,
  /^_astro\/manrope-variable\.[\w-]{8}\.woff2$/,
  /^_astro\/noto-sans-sc-portfolio\.[\w-]{8}\.woff2$/,
  /^_astro\/noto-sans-sc-details\.[\w-]{8}\.woff2$/,
  /^_astro\/night-currents\.[\w-]{8}\.webp$/,
];

type Report = ReturnType<typeof performanceReport>;
type Route = Report['routes'][number];
type Distribution = ReturnType<typeof performanceAccounting>['distribution'][number];

export function budgetIssues(routes: Route[], owner: Distribution) {
  const issues: string[] = [];
  const check = (label: string, value: number, limit: number) => {
    if (!Number.isSafeInteger(value) || value < 0 || value > limit)
      issues.push(`${label} ${value} / ${limit} bytes`);
  };
  for (const r of routes) {
    check(r.file + ' initial text', r.text.brotli, 55296);
    check(r.file + ' HTML', r.html.brotli, 26624);
    check(r.file + ' JS', r.javascript.brotli, 12288);
    check(r.file + ' CSS', r.stylesheets.brotli, 16384);
    check(r.file + ' decoded JS', r.javascript.raw, 34816);
    check(r.file + ' decoded CSS', r.stylesheets.raw, 81920);
  }
  for (const r of owner.routes) {
    check(r.file + ' activation JS', r.js, 5120);
    check(r.file + ' decoded activation JS', r.decodedJs, 16384);
    check(r.file + ' activation CSS', r.css, 3072);
    check(r.file + ' localized data', r.data, 8192);
    check(r.file + ' activation text', r.text, 16384);
    check(r.file + ' activation total', r.brotli, 81920);
  }
  check(owner.owner + ' distribution text', owner.total.text, 32768);
  return issues;
}

function one(paths: string[], rule: RegExp) {
  const matches = paths.filter((path) => rule.test(path));
  if (matches.length !== 1 || !matches[0])
    throw new Error('Expected one asset matching ' + String(rule));
  return matches[0];
}

function validateRoute(
  route: Route,
  base: string,
  stylesheet: string,
  scene: string,
  hash: Buffer,
) {
  if (
    route.shell?.['data-stylesheet'] !== base + stylesheet ||
    route.shell['data-integrity'] !== 'sha256-' + hash.toString('base64') ||
    scene !== '_astro/nursery.' + hash.toString('base64url').slice(0, 8) + '.txt'
  )
    throw new Error('Scene fingerprint mismatch for ' + route.file);
  const font =
    route.file === 'zh/index.html' ? 'noto-sans-sc-portfolio' : 'manrope-variable';
  if (
    route.entry.length !== 3 ||
    !route.javascript.raw ||
    !route.stylesheets.raw ||
    route.preloads.length !== 2 ||
    route.preloads.some((p) => p.rel.join(' ') !== 'preload') ||
    route.hintedPaths.length !== 5 ||
    !route.hintedPaths.some((path) => path.startsWith('_astro/' + font + '.')) ||
    route.hintedPaths.filter((path) => path.startsWith('media/starry-night-'))
      .length !== 4
  )
    throw new Error('Unexpected entry or preload for ' + route.file);
}

function ownership(
  report: Report,
  digests: Map<string, string>,
  base: string,
  fixture: boolean,
): Ownership {
  const paths = [...digests.keys()];
  const files = new Map<string, { owner: string; sha256: string; route?: string }>();
  const assign = (path: string, owner = 'page', route?: string) => {
    const sha256 = digests.get(path);
    if (!sha256 || files.has(path))
      throw new Error('Missing or repeated asset assignment ' + path);
    files.set(path, { owner, sha256, ...(route ? { route } : {}) });
  };
  for (const path of publicFiles) assign(path);
  for (const pattern of pageAssets) assign(one(paths, pattern));
  const avatar = /^profile\/[a-f0-9]{64}\.webp$/;
  if (paths.some((path) => avatar.test(path))) assign(one(paths, avatar));

  const stylesheet = one(paths, /^_astro\/nursery\.[\w-]{8}\.css$/);
  const script = one(paths, /^_astro\/nursery\.[\w-]{8}\.js$/);
  assign(stylesheet, 'nursery');
  assign(script, 'nursery');
  const edges = report.modules.flatMap((m) =>
    m.dynamic.map((to) => [m.path, to] as const),
  );
  if (
    edges.length !== 1 ||
    edges[0]?.[1] !== script ||
    !report.routes.every((r) => r.entry.includes(edges[0]?.[0] ?? ''))
  )
    throw new Error('Unexpected dynamic import graph');
  for (const route of report.routes) {
    assign(route.file, 'page', route.file);
    const scene = paths.find((p) => base + p === route.shell?.['data-scene']);
    if (!scene) throw new Error('Missing localized scene for ' + route.file);
    assign(scene, 'nursery', route.file);
    validateRoute(
      route,
      base,
      stylesheet,
      scene,
      Buffer.from(digests.get(scene) ?? '', 'hex'),
    );
  }
  return {
    files,
    modules,
    templates: new Map(
      Object.entries(fixture ? templates.fixture : templates.authored),
    ),
  };
}

function checkCss(
  body: string,
  base: string,
  path: string,
  review: Ownership,
  owner: string,
) {
  for (const match of body.matchAll(/url\(\s*['"]?([^'")\s]+)/gi)) {
    const url = match[1] ?? '';
    if (
      !url.startsWith(base) ||
      review.files.get(url.slice(base.length))?.owner !== owner
    )
      throw new Error('Unexpected CSS dependency in ' + path);
  }
}

function checkSources(
  directory: string,
  report: Report,
  review: Ownership,
  base: string,
) {
  for (const { path } of report.files) {
    const asset = review.files.get(path);
    if (!asset || !/\.(?:css|js|html|txt)$/.test(path)) continue;
    const body = readFileSync(join(directory, path), 'utf8');
    if (
      asset.owner === 'page' &&
      /data-nursery(?:[=>\s]|$)|nursery-(?:scene|guide|field|depth|shape|release)|id="(?:ascent|thread|creation)-(?!meteor)|painted-creation|@keyframes drift/.test(
        body,
      )
    )
      throw new Error('Experience content leaked into ' + path);
    if (path.endsWith('.css')) checkCss(body, base, path, review, asset.owner);
    if (
      asset.owner === 'nursery' &&
      path.endsWith('.txt') &&
      (!body.includes('data-nursery') ||
        !body.includes('data-passages') ||
        /\son\w+=|<(?:script|iframe|object|img|style|link|embed)\b|\s(?:src|srcset)=|\shref="(?!#)/i.test(
          body,
        ))
    )
      throw new Error('Invalid localized fragment ' + path);
  }
}

export function checkPerformance(
  directory = 'dist',
  prefix = releaseBase(),
  fixture = process.env.PORTFOLIO_VISUAL_CONTENT === '1',
) {
  const base = siteBase(prefix);
  const built = manifest.parse(JSON.parse(readFileSync(graphPath(directory), 'utf8')));
  const report = performanceReport(directory, base);
  const review = ownership(report, new Map(built.files), base, fixture);
  const { issues, distribution } = performanceAccounting(report, built.graph, review);
  const nursery = distribution.find((item) => item.owner === 'nursery');
  if (!nursery) throw new Error('Missing experience distribution');
  issues.push(...budgetIssues(report.routes, nursery));
  if (issues.length) throw new Error(issues.join('\n'));
  checkSources(directory, report, review, base);
  return { report, nursery, review };
}
