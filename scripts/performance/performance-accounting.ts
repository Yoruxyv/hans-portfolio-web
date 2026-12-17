// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import type { performanceReport } from './performance-report';

type Report = ReturnType<typeof performanceReport>;
export type Chunk = {
  file: string;
  imports: string[];
  dynamic: string[];
  modules: { id: string; bytes: number }[];
};
type Asset = {
  sha256: string;
  owner: string;
  route?: string;
  // Owners whose cold activation must also pay for this shared dependency.
  consumers?: readonly string[];
};
export type Ownership = {
  // Match reviewed ownership rules to the original build digests.
  files: ReadonlyMap<string, Asset>;
  modules: ReadonlyMap<string, string>;
  templates: ReadonlyMap<string, string>;
};
export type SessionEvent =
  | { kind: 'select'; owner: string; generation: number }
  | { kind: 'close'; generation: number }
  | { kind: 'request'; path: string; generation?: number };

/** Record the client graph separately from the release. */
export function graphPath(directory: string) {
  const key = createHash('sha256').update(resolve(directory)).digest('hex');
  return join('.quality', 'client-' + key + '.json');
}

/**
 * Collect the client graph during Astro build and write evidence outside the deployed tree.
 */
export function captureClientChunks(): AstroIntegration {
  let graph: Chunk[] = [];
  const root = process.cwd().replaceAll('\\', '/') + '/';
  return {
    name: 'portfolio-client-inventory',
    hooks: {
      'astro:build:done'({ dir }) {
        const output = fileURLToPath(dir);
        const files = readdirSync(output, { recursive: true, withFileTypes: true })
          .filter((item) => item.isFile())
          .map((item) => {
            const file = join(item.parentPath, item.name);
            return [
              relative(output, file).split(sep).join('/'),
              createHash('sha256').update(readFileSync(file)).digest('hex'),
            ];
          });
        mkdirSync('.quality', { recursive: true });
        writeFileSync(graphPath(output), JSON.stringify({ graph, files }, null, 2));
      },
      'astro:config:setup'({ updateConfig }) {
        updateConfig({
          vite: {
            plugins: [
              {
                name: 'native-client-imports',
                enforce: 'pre',
                apply: 'build',
                applyToEnvironment: (env) => env.name === 'client',
                // Vite wraps even dependency-free imports in a preload runtime.
                // Only omit that runtime for imports with separately owned CSS.
                load(id) {
                  if (id === '\0vite/preload-helper.js')
                    return 'export const __vitePreload = load => load()';
                  return null;
                },
              },
              {
                name: 'portfolio-client-chunks',
                enforce: 'post',
                generateBundle(_, bundle) {
                  if (this.environment.name !== 'client') return;
                  const chunks = Object.values(bundle).filter(
                    (item) => item.type === 'chunk',
                  );
                  const entries = new Set(
                    chunks
                      .filter((chunk) => chunk.isEntry)
                      .map((chunk) => chunk.fileName),
                  );
                  const inventory: Chunk[] = [];
                  for (const chunk of chunks) {
                    if (
                      chunk.isDynamicEntry &&
                      (chunk.viteMetadata?.importedCss.size ||
                        chunk.imports.some((name) => !entries.has(name)))
                    ) {
                      this.error(
                        'Unexpected static dependency on dynamic import: ' +
                          chunk.fileName,
                      );
                    }
                    inventory.push({
                      file: chunk.fileName,
                      imports: chunk.imports,
                      dynamic: chunk.dynamicImports,
                      modules: Object.entries(chunk.modules).map(([id, info]) => ({
                        id: id.replaceAll('\\', '/').replace(root, ''),
                        bytes: info.renderedLength,
                      })),
                    });
                  }
                  graph = inventory;
                },
              },
            ],
          },
        });
      },
    },
  };
}

function samePaths(a: string[], b: string[]) {
  return JSON.stringify(a.toSorted()) === JSON.stringify(b.toSorted());
}

function checkChunks(
  report: Report,
  chunks: Chunk[],
  review: Ownership,
  issues: string[],
) {
  const scripts = report.modules.filter((m) => /\.[cm]?js$/i.test(m.path));
  if (
    !samePaths(
      scripts.map((m) => m.path),
      chunks.map((c) => c.file),
    )
  )
    issues.push('Chunk inventory mismatch');
  for (const chunk of chunks) {
    const emitted = scripts.find((m) => m.path === chunk.file);
    if (
      !emitted ||
      !samePaths(emitted.eager, chunk.imports) ||
      !samePaths(emitted.dynamic, chunk.dynamic)
    )
      issues.push('Chunk edges differ: ' + chunk.file);
  }
  checkMedia(scripts, review, issues);
  checkMembership(chunks, review, issues);
}

// A literal image URL survives bundling outside the JS import graph.
function checkMedia(scripts: Report['modules'], review: Ownership, issues: string[]) {
  for (const script of scripts) {
    const owner = review.files.get(script.path)?.owner;
    for (const path of script.media) {
      if (!owner || review.files.get(path)?.owner !== owner)
        issues.push('Media owner mismatch: ' + script.path + ' → ' + path);
    }
  }
}

function checkMembership(chunks: Chunk[], review: Ownership, issues: string[]) {
  const source = new Set<string>();
  const missing = new Set(review.modules.keys());
  for (const chunk of chunks) {
    const owner = review.files.get(chunk.file)?.owner;
    for (const { id, bytes } of chunk.modules) {
      if (bytes === 0) continue;
      const key = id.replaceAll('\\', '/').replace(/[?#].*$/, '');
      if (source.has(key)) issues.push('Duplicate module: ' + key);
      source.add(key);
      missing.delete(key);
      if (!review.modules.has(key) || review.modules.get(key) !== owner)
        issues.push('Module owner mismatch: ' + key);
    }
  }
  for (const id of missing) issues.push('Missing module: ' + id);
}

/** Test whether the asset participates in the requested owner's delivery. */
export function serves(asset: Asset, owner: string) {
  return asset.owner === owner || Boolean(asset.consumers?.includes(owner));
}

function requestIssue(
  asset: Asset | undefined,
  route: string,
  owner: string | undefined,
  requested: number | undefined,
  generation: number,
) {
  if (!asset || (asset.route && asset.route !== route)) return 'Unassigned request: ';
  if (
    asset.owner !== 'page' &&
    (!owner || !serves(asset, owner) || requested !== generation)
  )
    return 'Unselected resource: ';
  return undefined;
}

type Selection = { owner?: string; generation: number };

function nextSelection(
  previous: Selection,
  event: Exclude<SessionEvent, { kind: 'request' }>,
  issues: string[],
): Selection {
  const { generation } = event;
  // Closing an old visit must not revoke the current selection.
  if (event.kind === 'close')
    return generation === previous.generation ? { generation } : previous;
  if (!Number.isSafeInteger(generation) || generation <= previous.generation)
    issues.push('Invalid selection generation');
  return { owner: event.owner, generation };
}

// Keep automatic work observable until the last request, even after an idle window.
// Selections come from the interaction harness, never from a downloaded resource.
/**
 * Replay browser events in capture order against reviewed resource ownership.
 * The route identifies the initial page. Selection events from the harness
 * authorize deferred work, so preserve their order relative to requests.
 * @returns Violations for the session, empty when every event is allowed.
 */
export function requestIssues(
  review: Ownership,
  route: string,
  events: SessionEvent[],
) {
  const issues: string[] = [];
  let selection: Selection = { generation: 0 };
  for (const event of events) {
    if (event.kind !== 'request') {
      selection = nextSelection(selection, event, issues);
      continue;
    }
    const issue = requestIssue(
      review.files.get(event.path),
      route,
      selection.owner,
      event.generation,
      selection.generation,
    );
    if (issue) issues.push(issue + event.path);
  }
  return issues;
}

function inventoryIssues(report: Report, review: Ownership) {
  const issues: string[] = [];
  const missing = new Set(review.files.keys());
  for (const file of report.files) {
    missing.delete(file.path);
    const expected = review.files.get(file.path);
    if (!expected?.owner) issues.push('Unassigned file: ' + file.path);
    else if (expected.sha256 !== file.sha256) issues.push('Changed file: ' + file.path);
  }
  for (const path of missing) issues.push('Missing file: ' + path);
  for (const paths of report.duplicatePaths)
    issues.push('Duplicate response: ' + paths.join(', '));
  return issues;
}

function checkRoute(
  route: Report['routes'][number],
  review: Ownership,
  issues: string[],
) {
  if (review.templates.get(route.file) !== route.templateSha256)
    issues.push('Changed template content: ' + route.file);
  for (const path of [...route.entry, ...route.hintedPaths]) {
    if (review.files.get(path)?.owner !== 'page')
      issues.push('Automatic dependency: ' + path);
  }
}

/**
 * Compare the emitted inventory with the client chunks from that build and
 * the independent ownership review. Return diagnostics and costs by owner
 * so callers can check delivery budgets separately.
 */
export function performanceAccounting(
  report: Report,
  chunks: Chunk[],
  review: Ownership,
) {
  const issues = inventoryIssues(report, review);
  checkChunks(report, chunks, review, issues);
  for (const route of report.routes) checkRoute(route, review, issues);
  return { issues, distribution: distributionByOwner(report, review) };
}

function distributionByOwner(report: Report, review: Ownership) {
  const owners = new Set(
    [...review.files.values()].flatMap(({ owner, consumers }) => [
      owner,
      ...(consumers ?? []),
    ]),
  );
  return [...owners].map((owner) => {
    const assets = report.files.filter((f) => {
      const asset = review.files.get(f.path);
      return asset && serves(asset, owner);
    });
    const costs = (route?: string) => {
      const included = assets.filter((f) => {
        const locale = review.files.get(f.path)?.route;
        return !route || !locale || route === locale;
      });
      return assetCosts(included);
    };
    return {
      owner,
      total: costs(),
      routes: report.routes.map(({ file }) => ({ file, ...costs(file) })),
    };
  });
}

function assetCosts(included: Report['files']) {
  const bytes = (pattern: RegExp, key: 'raw' | 'brotli') =>
    included.reduce((total, f) => (pattern.test(f.path) ? total + f[key] : total), 0);
  const text = included.filter((f) => f.compress).reduce((n, f) => n + f.brotli, 0);
  return {
    files: included.length,
    raw: bytes(/./, 'raw'),
    brotli: bytes(/./, 'brotli'),
    text,
    binary: included.filter((f) => !f.compress).reduce((total, f) => total + f.raw, 0),
    js: bytes(/\.[cm]?js$/i, 'brotli'),
    decodedJs: bytes(/\.[cm]?js$/i, 'raw'),
    css: bytes(/\.css$/i, 'brotli'),
    data: bytes(/\.(?:txt|json|html|svg)$/i, 'brotli'),
  };
}
