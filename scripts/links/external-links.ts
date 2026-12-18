// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { execFileSync, spawnSync } from 'node:child_process';
import {
  appendFileSync,
  globSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { productionUrl } from '../release/vercel-release.ts';
import { localizedPages, socialImage } from '#portfolio-site';

const dailyInventoryAge = 26 * 60 * 60 * 1_000;
const observationClockSkew = 5 * 60 * 1_000;

// shortcut: the two current Pages metadata URLs, removed when the portfolio launches.
const prelaunchFiles = new Map([
  ['https://yoruxyv.github.io/hans-portfolio-web/', 'index.html'],
  ['https://yoruxyv.github.io/hans-portfolio-web/social-card.jpg', 'social-card.jpg'],
]);
const prReleaseFiles = new Map(
  localizedPages
    .filter(({ locale }) => locale !== 'en')
    .flatMap(({ path, file, image }) => [
      [new URL(path, productionUrl).href, file] as const,
      [
        new URL(`${image}?v=${socialImage.version}`, productionUrl).href,
        image,
      ] as const,
    ]),
);
const artifactNames = new Set([...prelaunchFiles.values(), ...prReleaseFiles.values()]);
type RenderedInventory = { urls: string[]; localFiles: string[] | null };

/** Return only recognized nonempty release targets under the supplied directory. */
export function checkedArtifactFiles(directory: string) {
  const files = new Set(
    globSync('**/*', { cwd: directory }).map((path) => path.replaceAll('\\', '/')),
  );
  return [...artifactNames].filter((name) => {
    if (!files.has(name)) return false;
    const entry = statSync(join(directory, name));
    return entry.isFile() && entry.size > 0;
  });
}

/**
 * Separate network targets from URLs checked against the local artifact.
 * pagesDisabled selects the legacy Pages targets. pullRequest adds localized
 * preview targets. Missing inventory evidence yields unavailable, distinct
 * from a verified inventory that lacks a required file.
 */
export function planPrelaunchScan(
  urls: string[],
  inventory: RenderedInventory | undefined,
  pagesDisabled: boolean,
  pullRequest = false,
) {
  const localTargets = new Map([
    ...(pagesDisabled ? prelaunchFiles : []),
    ...(pullRequest ? prReleaseFiles : []),
  ]);
  const relevant = new Set([...urls, ...(inventory?.urls ?? [])]);
  const local = [...localTargets]
    .filter(([url]) => relevant.has(url))
    .map(([url, file]) => ({
      url,
      file,
      status:
        inventory?.localFiles == null
          ? 'unavailable'
          : inventory.localFiles.includes(file)
            ? 'verified'
            : 'missing',
    }));
  return { urls: urls.filter((url) => !localTargets.has(url)), local };
}

function recentObservation(value: unknown, now: number) {
  if (typeof value !== 'string') return false;
  const age = now - Date.parse(value);
  return age >= -observationClockSkew && age <= dailyInventoryAge;
}

/**
 * Strip fragments from credential-free HTTPS links. Return undefined for rejected input.
 */
export function normalizeUrl(value: string) {
  if (!/^https:\/\//i.test(value)) return;
  const url = URL.parse(value);
  if (!url || url.username || url.password) return;
  url.hash = '';
  return url.href;
}

/** Deduplicate and sort head URLs absent from the comparison inventory. */
export function introducedUrls(base: string[], head: string[]) {
  const previouslyChecked = new Set(base);
  return [...new Set(head)].filter((url) => !previouslyChecked.has(url)).sort();
}

/** Combine source changes with rendered candidates when rendering changed. */
export function planPrScan(
  before: string[],
  after: string[],
  inventory: string[],
  renderingChanged: boolean,
) {
  const authored = new Set(introducedUrls(before, after));
  const rendered = introducedUrls(before, inventory).filter(
    (url) => renderingChanged || authored.has(url),
  );
  return {
    urls: introducedUrls([], [...rendered, ...authored]),
    rendered: rendered.length,
  };
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function canonicalUrls(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every(
      (entry: unknown) => typeof entry === 'string' && normalizeUrl(entry) === entry,
    )
  );
}

/**
 * Validate rendered URLs and optional artifact filenames for this revision.
 * Production requires all three synchronization timestamps to pass the
 * inventory age check against now in epoch milliseconds.
 * @throws On mismatched mode or revision, stale evidence or malformed entries.
 */
export function renderedInventory(
  document: unknown,
  revision: string,
  production: boolean,
  now = Date.now(),
): RenderedInventory {
  if (!document || typeof document !== 'object')
    throw new Error('Missing rendered inventory.');
  if (!('revision' in document) || document.revision !== revision)
    throw new Error('Rendered inventory revision does not match the checkout.');
  if (!('production' in document) || document.production !== production)
    throw new Error('Rendered inventory was built in the wrong mode.');
  if (
    production &&
    (!('observations' in document) ||
      !Array.isArray(document.observations) ||
      document.observations.length !== 3 ||
      !document.observations.every((value: unknown) => recentObservation(value, now)))
  )
    throw new Error(
      'Rendered inventory has missing or stale synchronized observations.',
    );
  if (!('urls' in document) || !canonicalUrls(document.urls))
    throw new Error('Malformed rendered URL inventory.');
  const localFiles = 'localFiles' in document ? document.localFiles : null;
  if (localFiles !== null && !validArtifactFiles(localFiles))
    throw new Error('Rendered inventory contains invalid artifact filenames.');
  return { urls: document.urls, localFiles };
}

function validArtifactFiles(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.every(
      (entry: unknown) => typeof entry === 'string' && artifactNames.has(entry),
    )
  );
}

type Finding = { url: string; status: { code?: number; text: string } };
/** Separate definitive missing pages from transient or inconclusive checks. */
export function classifyLink(status: Finding['status'], timedOut = false) {
  const { code, text } = status;
  if (code === 404 || code === 410) return 'broken';
  if (
    timedOut ||
    code === 429 ||
    (code !== undefined && code >= 500 && code <= 599) ||
    /(?:timed out|connection reset|temporary failure)/i.test(text)
  )
    return 'transient';
  return 'inconclusive';
}

function git(...args: string[]) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
}

const auditSource = /^(?:README\.md|docs\/.*\.md|src\/content\/provenance\.json)$/;
const dailySource = /^src\/content\/(?:profile|projects|stories)\.json$/;
const renderedInput =
  /^(?:src\/|public\/|scripts\/build\/|astro[^/]*\.mjs$|package(?:-lock)?\.json$)/;

function collectSource(
  binary: string,
  directory: string,
  revision: string,
  paths?: Set<string>,
  daily = false,
) {
  const files = git('ls-tree', '-rz', revision)
    .split('\0')
    .flatMap((entry) => {
      const match = /^100(?:644|755) blob ([a-f\d]{40})\t([^\0]+)$/.exec(entry);
      const blob = match?.[1];
      const path = match?.[2];
      if (!blob || !path || (paths && !paths.has(path))) return [];
      if (
        !auditSource.test(path) &&
        !(daily && dailySource.test(path)) &&
        !(
          paths &&
          renderedInput.test(path) &&
          /\.(?:astro|html|json|ts|mjs|css|svg)$/.test(path)
        )
      )
        return [];
      return [{ path, blob }];
    });
  return extractUrls(
    binary,
    directory,
    files.map(({ path, blob }) => ({
      name: path,
      content: git('cat-file', 'blob', blob),
    })),
  );
}

function extractUrls(
  binary: string,
  directory: string,
  files: { name: string; content: string }[],
) {
  if (files.length === 0) return [];
  const paths = files.map(({ name, content }, index) => {
    const file = join(directory, `input-${index}${extname(name)}`);
    writeFileSync(file, content);
    return file;
  });
  const output = execFileSync(
    binary,
    ['--dump', '--scheme', 'https', '--no-progress', ...paths],
    {
      cwd: directory,
      encoding: 'utf8',
      timeout: 30_000,
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  return output.split(/\r?\n/).flatMap((line) => normalizeUrl(line) ?? []);
}

function findings(value: unknown): Finding[] {
  if (!record(value)) throw new Error('Malformed Lychee results.');
  return Object.values(value).flatMap((group: unknown) => {
    if (!Array.isArray(group)) throw new Error('Malformed Lychee response group.');
    return group.map((entry: unknown) => {
      if (
        !record(entry) ||
        typeof entry['url'] !== 'string' ||
        !record(entry['status']) ||
        typeof entry['status']['text'] !== 'string'
      )
        throw new Error('Malformed Lychee response.');
      const { text, code } = entry['status'];
      if (code !== undefined && typeof code !== 'number')
        throw new Error('Malformed Lychee HTTP status.');
      return {
        url: entry['url'],
        status: code === undefined ? { text } : { text, code },
      };
    });
  });
}

function scan(binary: string, urls: string[]) {
  const result = spawnSync(
    'sudo',
    [
      '-u',
      'nobody',
      '--',
      '/usr/bin/env',
      '-i',
      'LANG=C.UTF-8',
      binary,
      '--config',
      '/dev/null',
      '--no-progress',
      '--format',
      'json',
      '--scheme',
      'https',
      '--exclude-all-private',
      '--host-concurrency',
      '3',
      '--max-retries',
      '0',
      '--timeout',
      '10',
      '--default-extension',
      'txt',
      '-',
    ],
    {
      cwd: '/tmp',
      input: urls.join('\n') + '\n',
      encoding: 'utf8',
      timeout: 135_000,
      maxBuffer: 8 * 1024 * 1024,
    },
  );
  if (result.error || (result.status !== 0 && result.status !== 2))
    throw new Error(`Lychee scanner failed (exit ${result.status ?? 'unavailable'}).`);
  const report: unknown = JSON.parse(result.stdout);
  return classifyReport(report, urls.length, result.status);
}

/** Reconcile Lychee output against the expected URL count and scanner exit code. */
export function classifyReport(report: unknown, expected: number, exitCode: number) {
  if (exitCode !== 0 && exitCode !== 2) throw new Error('Lychee scanner failed.');
  if (!record(report)) throw new Error('Malformed Lychee report.');
  const errors = findings(report['error_map']);
  const timeouts = findings(report['timeout_map']);
  const excluded = findings(report['excluded_map']);
  if (
    report['total'] !== expected ||
    errors.length !== report['errors'] ||
    timeouts.length !== report['timeouts'] ||
    excluded.length !== report['excludes'] ||
    report['successful'] !==
      expected - errors.length - timeouts.length - excluded.length ||
    report['unknown'] !== 0 ||
    report['unsupported'] !== 0 ||
    errors.length + timeouts.length > 0 !== (exitCode === 2)
  )
    throw new Error('Lychee results do not account for the supplied links.');
  return {
    excluded,
    failed: [
      ...errors.map(({ url, status }) => ({ url, status, kind: classifyLink(status) })),
      ...timeouts.map(({ url, status }) => ({
        url,
        status,
        kind: classifyLink(status, true),
      })),
    ],
  };
}

function summary(message: string) {
  console.log(message);
  const file = process.env.GITHUB_STEP_SUMMARY;
  if (file) appendFileSync(file, message + '\n\n');
}

type Mode = 'pr' | 'daily' | 'full';

function loadInventory(revision: string, production: boolean, required = false) {
  try {
    const document: unknown = JSON.parse(
      readFileSync(process.env.LINK_INVENTORY ?? '', 'utf8'),
    );
    const links = renderedInventory(document, revision, production);
    summary(`Verified rendered inventory with ${links.urls.length} URLs.`);
    return links;
  } catch (error) {
    const reason =
      error instanceof Error && error.message.startsWith('Rendered inventory')
        ? error.message
        : 'Rendered inventory is missing or unreadable.';
    if (required) {
      summary(`Rendered coverage unavailable. ${reason}`);
      throw new Error('Comprehensive audit requires the local rendered inventory.', {
        cause: error,
      });
    }
    summary(`Rendered coverage unavailable. ${reason} Checking authored URLs.`);
    return undefined;
  }
}

function collectCandidates(binary: string, directory: string, mode: Mode) {
  const revision = git('rev-parse', 'HEAD').trim();
  if (mode === 'pr') {
    const baseSha = process.env.LINK_BASE_SHA ?? '';
    if (!/^[a-f\d]{40}$/.test(baseSha))
      throw new Error('PR base revision is unavailable.');
    const base = git('merge-base', baseSha, revision).trim();
    const paths = new Set(
      git('diff', '--name-only', '--no-renames', '-z', base, revision).split('\0'),
    );
    const before = collectSource(binary, directory, base, paths);
    const after = collectSource(binary, directory, revision, paths);
    const inventory = loadInventory(revision, false);
    const plan = planPrScan(
      before,
      after,
      inventory?.urls ?? [],
      [...paths].some((path) => renderedInput.test(path)),
    );
    summary(
      `Rendered inventory contributes ${plan.rendered} of ${plan.urls.length} PR candidates.`,
    );
    return { urls: plan.urls, inventory };
  }
  const source = collectSource(
    binary,
    directory,
    revision,
    undefined,
    mode === 'daily',
  );
  const reuse = mode === 'daily' || process.env.LINK_REUSED_PRODUCTION === 'true';
  const inventory = loadInventory(revision, reuse, mode === 'full');
  const candidates = [
    ...source,
    ...(inventory?.urls ?? []),
    productionUrl,
    ...localizedPages.flatMap(({ path, image }) => [
      new URL(path, productionUrl).href,
      new URL(image, productionUrl).href,
    ]),
  ];
  if (reuse) return { urls: introducedUrls([], candidates), inventory };
  const pages = extractUrls(
    binary,
    directory,
    globSync('dist/**/*.html').map((name) => ({
      name,
      content: readFileSync(name, 'utf8'),
    })),
  );
  if (pages.length === 0)
    throw new Error('Comprehensive audit did not find rendered URLs.');
  return { urls: introducedUrls([], [...candidates, ...pages]), inventory };
}

function reportPrelaunch(plan: ReturnType<typeof planPrelaunchScan>) {
  for (const { url, file, status } of plan.local) {
    summary(`Pre-launch target ${url}. Local artifact ${file}: ${status}.`);
    if (status === 'missing') process.exitCode = 1;
  }
}

async function run() {
  const started = Date.now();
  const mode = process.env.LINK_MODE;
  const binary = process.env.LYCHEE_BIN;
  if (!binary || (mode !== 'pr' && mode !== 'daily' && mode !== 'full'))
    throw new Error('Missing scanner configuration.');
  const directory = mkdtempSync(join(tmpdir(), 'portfolio-urls-'));
  try {
    const candidates = collectCandidates(binary, directory, mode);
    const plan = planPrelaunchScan(
      candidates.urls,
      candidates.inventory,
      process.env.LINK_PAGES_DISABLED === 'true',
      mode === 'pr',
    );
    reportPrelaunch(plan);
    const { urls } = plan;
    summary(`External links (${mode}): ${urls.length} candidate URLs.`);
    if (urls.length === 0) {
      if (mode !== 'pr' && candidates.urls.length === 0)
        throw new Error('Scheduled or manual audit found no external URLs.');
      return;
    }
    const first = scan(binary, urls);
    const retry = first.failed.filter(({ kind }) => kind === 'transient');
    let remaining = first.failed;
    if (retry.length > 0) {
      summary(`Retrying ${retry.length} transient link responses once.`);
      await new Promise((resolve) => setTimeout(resolve, 3_000));
      const second = scan(binary, [...new Set(retry.map(({ url }) => url))]);
      remaining = [
        ...first.failed.filter(({ kind }) => kind !== 'transient'),
        ...second.failed,
      ];
    }
    const broken = remaining.filter(({ kind }) => kind === 'broken');
    const inconclusive = remaining.filter(({ kind }) => kind !== 'broken');
    summary(
      `Confirmed broken: ${broken.length}. Inconclusive: ${inconclusive.length}. Excluded by scanner policy: ${first.excluded.length}. Time: ${Math.round((Date.now() - started) / 1_000)}s.`,
    );
    for (const { url, status, kind } of remaining) {
      const target = new URL(url);
      console.log(
        '%s %s %s',
        kind,
        status.code ?? 'transport',
        target.origin + target.pathname,
      );
    }
    if (broken.length > 0 || (mode === 'full' && inconclusive.length > 0))
      process.exitCode = 1;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await run();
  } catch {
    summary(
      'Scanner failure. Verify the binary, URL inputs, egress setup, and report completeness.',
    );
    process.exitCode = 1;
  }
}
