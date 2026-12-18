// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { localizedPages, localizedUrls } from '#portfolio-site';

export const productionUrl = 'https://yoruxyv.dev/';
export const releaseDirectory = '.quality/production-release';
export const vercelOutput = '.vercel/output';
const maxUploadBytes = 100_000_000;
const freshWindow = 26 * 60 * 60 * 1_000;
const snapshotKeys = [
  'contributionsObservedAt',
  'profileObservedAt',
  'activityObservedAt',
] as const;

const config = (allowIndexing: boolean) => ({
  version: 3,
  routes: [
    {
      src: '^/.*$',
      ...(allowIndexing
        ? { missing: [{ type: 'host', value: '^yoruxyv\\.dev$' }] }
        : {}),
      headers: { 'X-Robots-Tag': 'noindex' },
      continue: true,
    },
    {
      src: '^/(?:_astro/[^/]+|profile/[a-f0-9]{64}\\.webp)$',
      headers: { 'Cache-Control': 'public, max-age=31536000, immutable' },
      continue: true,
    },
    {
      src: '^/(?:(?:(?:id|zh)/)?index\\.html|(?:id|zh)/|robots\\.txt|sitemap\\.xml|social-card(?:-id|-zh)?\\.jpg)?$',
      headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' },
      continue: true,
    },
    ...localizedPages.map(({ path, file }) => ({
      src: `^/${path}$`,
      dest: `/${file}`,
    })),
    { handle: 'filesystem' },
  ],
});

export const sha256 = (bytes: Uint8Array) =>
  createHash('sha256').update(bytes).digest('hex');

/** Reject arrays and null before copying an untrusted JSON object's own entries. */
export function object(value: unknown): Record<string, unknown> {
  assert(
    value && typeof value === 'object' && !Array.isArray(value),
    'Expected a JSON object.',
  );
  return Object.fromEntries(Object.entries(value));
}

/** Reject stale release observations using an epoch-millisecond reference clock. */
export function assertFresh(observations: string[], now = Date.now()) {
  for (const timestamp of observations) {
    const age = now - Date.parse(timestamp);
    assert(
      age >= -300_000 && age <= freshWindow,
      'The release observations are missing, stale or future-dated.',
    );
  }
}

function inventory(directory: string, relative = '') {
  const entries: { path: string; bytes: number; sha256: string }[] = [];
  for (const entry of readdirSync(join(directory, relative), { withFileTypes: true })) {
    assert(/^[a-z0-9_][a-z0-9_.-]*$/i.test(entry.name), 'Unexpected release path.');
    const path = relative ? relative + '/' + entry.name : entry.name;
    if (entry.isDirectory()) entries.push(...inventory(directory, path));
    else {
      assert(entry.isFile(), 'Release files must be regular files.');
      const bytes = readFileSync(join(directory, path));
      entries.push({ path, bytes: bytes.length, sha256: sha256(bytes) });
    }
  }
  return entries.sort((left, right) => (left.path > right.path ? 1 : -1));
}

function manifest(
  directory: string,
  revision: string,
  evidence: Record<string, unknown>,
  allowIndexing: boolean,
) {
  assert(
    /^[a-f0-9]{40}$/.test(revision),
    'The release requires a full source revision.',
  );
  const observations = snapshotKeys.map((key) => {
    const value = evidence[key];
    assert(typeof value === 'string', 'A synchronized observation is missing.');
    return value;
  });
  assertFresh(observations);
  assert.equal(
    readFileSync(join(directory, vercelOutput, 'config.json'), 'utf8'),
    JSON.stringify(config(allowIndexing)) + '\n',
    'Release routing configuration differs.',
  );
  const files = inventory(join(directory, vercelOutput));
  assert(
    files.every(({ path }) => path === 'config.json' || path.startsWith('static/')),
    'The Vercel output must contain only routing configuration and static files.',
  );
  assert(
    files.reduce((size, file) => size + file.bytes, 0) <= maxUploadBytes,
    'The static release exceeds the Vercel Hobby upload limit.',
  );
  for (const name of [
    ...localizedPages.flatMap(({ file, image }) => [file, image]),
    'robots.txt',
    'sitemap.xml',
  ]) {
    assert(
      files.some(({ path, bytes }) => path === 'static/' + name && bytes > 0),
      'A required static release file is missing.',
    );
  }
  const avatarSha256 = evidence['avatarSha256'];
  assert(typeof avatarSha256 === 'string' && /^[a-f0-9]{64}$/.test(avatarSha256));
  assert(
    files.some(
      ({ path, sha256: digest }) =>
        path === `static/profile/${avatarSha256}.webp` && digest === avatarSha256,
    ),
    'The release must contain the verified synchronized avatar.',
  );
  const pageSha256 = object(evidence['pageSha256']);
  const pages = localizedUrls(new URL(productionUrl));
  const repository = 'https://github.com/Yoruxyv/yoruxyv-portfolio-web';
  assert.equal(
    Object.keys(pageSha256).length,
    pages.length,
    'Unexpected localized verification evidence.',
  );
  for (const { file, locale, url, image } of pages) {
    const digest = pageSha256[file];
    assert(
      typeof digest === 'string' &&
        files.find(({ path }) => path === 'static/' + file)?.sha256 === digest,
      `The packaged HTML differs from the verified build: ${file}.`,
    );
    const html = readFileSync(join(directory, vercelOutput, 'static', file), 'utf8');
    assert(
      html.includes(`<html lang="${locale}">`) &&
        html.includes(`<link rel="canonical" href="${url}">`) &&
        html.includes(`property="og:image" content="${productionUrl}${image}?`),
      `The packaged build must use the production canonical, locale and social image: ${file}.`,
    );
    for (const alternate of [...pages, { locale: 'x-default', url: productionUrl }]) {
      assert(
        html.includes(
          `<link rel="alternate" hreflang="${alternate.locale}" href="${alternate.url}">`,
        ),
        `Missing reciprocal hreflang in ${file}.`,
      );
    }
    assert(
      html.includes(`href="${repository}/tree/${revision}"`) &&
        html.includes(`href="${repository}/blob/${revision}/docs/licensing.md"`),
      'The packaged build must link to source and licensing at the verified revision.',
    );
  }
  const sitemap = readFileSync(
    join(directory, vercelOutput, 'static/sitemap.xml'),
    'utf8',
  );
  assert.deepEqual(
    sitemap.match(/<loc>[^<]+<\/loc>/g),
    pages.map(({ url }) => `<loc>${url}</loc>`),
    'The release sitemap must list every locale.',
  );
  const robots = readFileSync(
    join(directory, vercelOutput, 'static/robots.txt'),
    'utf8',
  );
  assert.equal(
    robots.match(/^Sitemap: .*$/gm)?.join('\n') ?? '',
    allowIndexing ? `Sitemap: ${productionUrl}sitemap.xml` : '',
    'The sitemap advertisement must agree with the indexing policy.',
  );
  return { revision, observations, avatarSha256, pageSha256, allowIndexing, files };
}

/**
 * Copy dist into a new release directory and write Vercel configuration and manifest.
 * @param directory - Must not exist. A failure can leave partial output here.
 * @param revision - Full commit SHA required in the HTML source and licensing links.
 * @param evidence - Live observation and digest records for the exact static build.
 * @param allowIndexing - Opt in to indexing at the edge. Defaults to noindex.
 * @returns The release manifest after validation. Never deploy a partial directory.
 */
export function packageRelease(
  dist: string,
  directory: string,
  revision: string,
  evidence: unknown,
  allowIndexing = false,
) {
  const source = inventory(dist);
  mkdirSync(directory, { recursive: false });
  const output = join(directory, vercelOutput);
  mkdirSync(output, { recursive: true });
  cpSync(dist, join(output, 'static'), {
    recursive: true,
    errorOnExist: true,
    force: false,
  });
  writeFileSync(
    join(output, 'config.json'),
    JSON.stringify(config(allowIndexing)) + '\n',
  );
  const release = manifest(directory, revision, object(evidence), allowIndexing);
  assert.deepEqual(
    release.files.filter(({ path }) => path.startsWith('static/')),
    source.map((file) => ({ ...file, path: 'static/' + file.path })),
    'The packaged static inventory differs from the source.',
  );
  writeFileSync(
    join(directory, 'manifest.json'),
    JSON.stringify(release, null, 2) + '\n',
  );
  return release;
}

/**
 * Reconstruct the release from disk for the expected revision. Any manifest
 * mismatch rejects the artifact before deployment.
 */
export function verifyRelease(directory: string, revision: string) {
  const stored = readFileSync(join(directory, 'manifest.json'), 'utf8');
  const metadata = object(JSON.parse(stored));
  const allowIndexing = metadata['allowIndexing'];
  assert(typeof allowIndexing === 'boolean', 'The release indexing policy is missing.');
  const observations = metadata['observations'];
  assert(
    Array.isArray(observations) &&
      observations.length === snapshotKeys.length &&
      observations.every(
        (value: unknown): value is string => typeof value === 'string',
      ),
    'Invalid release observations.',
  );
  const reconstructed = manifest(
    directory,
    revision,
    {
      ...Object.fromEntries(
        snapshotKeys.map((key, index) => [key, observations[index]]),
      ),
      avatarSha256: metadata['avatarSha256'],
      pageSha256: metadata['pageSha256'],
    },
    allowIndexing,
  );
  assert(
    stored === JSON.stringify(reconstructed, null, 2) + '\n',
    'Release manifest or payload changed.',
  );
  return { ...reconstructed, manifestSha256: sha256(Buffer.from(stored)) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const revision = process.env.RELEASE_SHA ?? process.env.GITHUB_SHA ?? '';
  const directory = process.argv[3] ?? releaseDirectory;
  if (process.argv[2] === 'package') {
    packageRelease(
      'dist',
      directory,
      revision,
      JSON.parse(readFileSync('.quality/live-build.json', 'utf8')),
      process.env.PORTFOLIO_ALLOW_INDEXING === '1',
    );
  } else {
    assert.equal(process.argv[2], 'verify');
    const release = verifyRelease(directory, revision);
    console.log(
      `Verified ${release.files.length} files at ${release.revision}, manifest ${release.manifestSha256}.`,
    );
  }
}
