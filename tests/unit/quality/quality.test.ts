// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { siteBase } from '../../../scripts/build/site-base';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import {
  canonicalSpecifier,
  importsIn,
  normalize,
} from '../../../scripts/architecture/imports';
import { evaluateAudits } from '../../../scripts/performance/lighthouse-budget';
import { brokenLinks } from '../../../scripts/build/check-links';
import { startServer } from '../../../scripts/build/static-server';
import ts from 'typescript';
import { labelChanges } from '../../../.github/labels';
import manifest from '../../../package.json';
import lockfile from '../../../package-lock.json';

const localUrl = 'http://127.0.0.1:4173/';
const time = Date.parse('2026-01-01T00:00:00Z');

it('keeps the configured runtime, supported engine and Node typings on the same major', async () => {
  const configured = await readFile(
    new URL('../../../.nvmrc', import.meta.url),
    'utf8',
  );
  const runtime = configured.trim();
  expect(runtime).toMatch(/^\d+\.\d+\.\d+$/);
  const major = runtime.split('.')[0];
  const locked = lockfile.packages[''];
  expect(process.versions.node.split('.')[0]).toBe(major);
  if (process.env.GITHUB_ACTIONS === 'true')
    expect(process.versions.node).toBe(runtime);
  expect(manifest.engines.node).toBe(`^${major}.0.0`);
  expect(locked.engines.node).toBe(manifest.engines.node);
  expect(manifest.devDependencies['@types/node'].split('.')[0]).toBe(`^${major}`);
  expect(locked.devDependencies['@types/node']).toBe(
    manifest.devDependencies['@types/node'],
  );
  expect(lockfile.packages['node_modules/@types/node'].version.split('.')[0]).toBe(
    major,
  );
});

it('labels a grouped Dependabot PR and retains existing ecosystem labels', () => {
  const changes = labelChanges(
    'chore(deps): Bump the "routine-dependencies" group with 2 updates across multiple ecosystems',
    [{ filename: 'package-lock.json' }, { filename: '.github/workflows/quality.yml' }],
    new Set(['dependencies', 'javascript', 'github_actions']),
  );
  expect(changes).toEqual({ add: ['maintenance', 'area:ci'], remove: [] });
});

it('preserves area labels for the relocated sync entrypoints', () => {
  expect(
    labelChanges(
      'refactor: move sync',
      [{ filename: 'scripts/github/contributions/sync.ts' }],
      new Set(),
    ).add,
  ).toEqual(['refactor', 'area:data-sync', 'area:ci']);
  expect(
    labelChanges(
      'refactor: move sync',
      [{ filename: 'scripts/github/profile/sync.ts' }],
      new Set(),
    ).add,
  ).toEqual(['refactor', 'area:ci']);
});

function audits(scores: number[] = [95, 95, 95, 95, 95]) {
  return scores.map((score, index) => ({
    lighthouseVersion: '13.0.0',
    userAgent: 'Chrome test fixture',
    requestedUrl: localUrl,
    fetchTime: new Date(time + index * 1000).toISOString(),
    configSettings: {
      formFactor: 'mobile',
      screenEmulation: { mobile: true },
      throttlingMethod: 'simulate',
    },
    categories: {
      performance: { score: score / 100 },
      accessibility: { score: 1 },
      'best-practices': { score: 1 },
      seo: { score: 1 },
    },
  }));
}

it('enforces Lighthouse means, individual measurements and each secondary category', () => {
  expect(
    evaluateAudits(audits([90, 95, 95, 95, 100]), 'mobile', localUrl, time).passed,
  ).toBe(true);
  expect(
    evaluateAudits(audits([94, 95, 95, 95, 95]), 'mobile', localUrl, time).passed,
  ).toBe(false);
  expect(
    evaluateAudits(audits([89, 98, 98, 98, 98]), 'mobile', localUrl, time).passed,
  ).toBe(false);
  const low = audits();
  const first = low[0];
  if (!first) throw new Error('Missing audit fixture');
  first.categories.seo.score = 0.89;
  expect(evaluateAudits(low, 'mobile', localUrl, time).passed).toBe(false);
});

it('rejects stale, incomplete, malformed, duplicate and cross-profile audits', () => {
  const good = audits();
  expect(() => evaluateAudits(good.slice(1), 'mobile', localUrl, time)).toThrow(
    /distinct/,
  );
  expect(() => evaluateAudits(good, 'mobile', localUrl, time + 1)).toThrow(/stale/);
  expect(() => evaluateAudits(good, 'desktop', localUrl, time)).toThrow(/mismatched/);
  expect(() => evaluateAudits(good, 'mobile', localUrl + 'other', time)).toThrow(
    /mismatched/,
  );
  expect(() =>
    evaluateAudits(audits([95, Infinity, 95, 95, 95]), 'mobile', localUrl, time),
  ).toThrow();
  const first = good[0];
  if (!first) throw new Error('Missing audit fixture');
  expect(() =>
    evaluateAudits([first, first, ...good.slice(2)], 'mobile', localUrl, time),
  ).toThrow(/duplicated/);
});

it('parses frontmatter and module scripts without touching strings or comments', () => {
  const source = [
    '---',
    "import type { Snapshot } from '@/contributions/model';",
    '---',
    '<p>é ✓</p>',
    '<script>',
    'const preserved = "import ignored";',
    "// import 'ignored';",
    "const pending = import('./header.ts?raw#part');",
    '</script>',
  ].join('\n');
  const edits = importsIn(source, 'entry.astro');
  expect(edits.map((edit) => source.slice(edit.start, edit.end))).toEqual([
    '@/contributions/model',
    './header.ts?raw#part',
  ]);
});

it('preserves actual import resolution, case and suffixes, and blocks unresolved imports', () => {
  const dir = process.cwd();
  const options: ts.CompilerOptions = {
    baseUrl: dir,
    paths: { '@/*': ['src/*'] },
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    module: ts.ModuleKind.ESNext,
  };
  const file = resolve('src/components/Hero.astro');
  expect(canonicalSpecifier('../shared/media.ts?raw#example', file, options)).toBe(
    '@/shared/media.ts?raw#example',
  );
  expect(canonicalSpecifier('./Spark.astro', file, options)).toBe('./Spark.astro');
  expect(canonicalSpecifier('../profile/contact.browser', file, options)).toBe(
    '@/profile/contact.browser',
  );
  expect(canonicalSpecifier('../profile/contact.browser.js', file, options)).toBe(
    '@/profile/contact.browser.js',
  );
  expect(() => canonicalSpecifier('../Shared/Media.ts', file, options)).toThrow(
    /incorrectly cased/,
  );
  expect(() => canonicalSpecifier('../shared/nonexistent', file, options)).toThrow(
    /Unresolved/,
  );
});

it('previews without edits, rejects noncanonical imports and writes idempotently', async () => {
  const file = resolve('src/components/.import-quality-fixture.astro');
  const text =
    "---\nimport { media } from '../shared/media';\n---\n<p>{media('sample')}</p>\n";
  try {
    await writeFile(file, text, { flag: 'wx' });
    expect(await normalize('--preview', [file])).toBe(1);
    expect(await readFile(file, 'utf8')).toBe(text);
    await expect(normalize('--check', [file])).rejects.toThrow(/noncanonical/);
    expect(await normalize('--fix', [file])).toBe(1);
    expect(await normalize('--fix', [file])).toBe(0);
    expect(await readFile(file, 'utf8')).toContain("@/shared/media';");
  } finally {
    await rm(file, { force: true });
  }
});

it('rejects broken anchors, unsafe URLs, mismatched asset case and wrong hosting base', async () => {
  const place = await mkdtemp(join(tmpdir(), 'portfolio-link-test-'));
  try {
    await writeFile(join(place, 'Hero.png'), 'asset');
    const page =
      '<main id="work"><a href="#work">work</a><a href="#missing">missing</a><a href="javascript:void(0)">unsafe</a><img src="/portfolio/Hero.png"><template><img src="/portfolio/hero.png"><a href="/unexpected/">outside</a></template></main>';
    expect(await brokenLinks(page, place, '/portfolio/')).toEqual([
      'Missing anchor: #missing',
      'Unsafe link scheme: javascript:void(0)',
      'Missing asset or incorrect path case: /portfolio/hero.png',
      'Link points outside the hosting base: /unexpected/',
    ]);
  } finally {
    await rm(place, { recursive: true, force: true });
  }
});

it('serves static files and directory indexes under the hosting base', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'portfolio-server-test-'));
  try {
    await mkdir(join(directory, 'work'));
    await writeFile(join(directory, 'work', 'index.html'), '<main>Work</main>');
    await writeFile(join(directory, 'index.html'), '<main>Home</main>');
    const server = await startServer(directory, 0, '/portfolio/');
    try {
      for (const [path, label] of [
        ['', 'Home'],
        ['work', 'Work'],
        ['work/', 'Work'],
        ['work/index.html', 'Work'],
      ] as const) {
        const response = await fetch(new URL(path, server.url));
        expect(response.status).toBe(200);
        await expect(response.text()).resolves.toBe(`<main>${label}</main>`);
      }
      for (const path of ['missing', '/work/']) {
        const response = await fetch(new URL(path, server.url));
        expect(response.status).toBe(404);
      }
    } finally {
      await server.close();
    }
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it('uses a single trailing slash for root and project hosting paths', () => {
  expect(siteBase()).toBe('/');
  expect(siteBase('/')).toBe('/');
  expect(siteBase('/portfolio')).toBe('/portfolio/');
  expect(siteBase('/portfolio/')).toBe('/portfolio/');
});
