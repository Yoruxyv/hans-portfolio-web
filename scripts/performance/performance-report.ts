// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { parse, serializeOuter, type DefaultTreeAdapterTypes } from 'parse5';
import ts from 'typescript';
import { nodes } from '../build/check-links';
import { siteBase } from '../build/site-base';
import { localizedPages } from '@/seo/site';

type Element = DefaultTreeAdapterTypes.Element;
type Sizes = { raw: number; gzip: number; brotli: number };
type Edges = { eager: string[]; dynamic: string[]; media?: string[] };

function sizes(body: Buffer): Sizes {
  const params = { [constants.BROTLI_PARAM_QUALITY]: 11 };
  return {
    raw: body.length,
    gzip: gzipSync(body).length,
    brotli: brotliCompressSync(body, { params }).length,
  };
}

function inventory(dir: string, prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
    const path = prefix + item.name;
    if (item.isDirectory()) return inventory(join(dir, item.name), path + '/');
    if (!item.isFile()) throw new Error('Non-regular release file at ' + path);
    return [path];
  });
}

function moduleEdges(file: string, source: string): Edges {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest);
  const eager: string[] = [];
  const dynamic: string[] = [];
  const media: string[] = [];
  function record(target: string[], argument?: ts.Node) {
    if (!argument || !ts.isStringLiteralLike(argument))
      throw new Error('Cannot account for a computed dependency in ' + file);
    target.push(argument.text);
  }
  function visit(node: ts.Node) {
    if (
      ts.isStringLiteralLike(node) &&
      /\/_astro\/[^/]+\.(?:avif|webp|png|jpe?g|mp3|wav|ogg)$/i.test(node.text)
    )
      media.push(node.text);
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) record(eager, node.moduleSpecifier);
    }
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword
    )
      record(dynamic, node.arguments[0]);
    ts.forEachChild(node, visit);
  }
  visit(tree);
  return { eager, dynamic, media };
}

function inTemplate(element: Element) {
  let parent = element.parentNode;
  while (parent && 'parentNode' in parent) parent = parent.parentNode;
  return parent?.nodeName === '#document-fragment';
}

function linkDetails(element: Element) {
  const get = (key: string) => element.attrs.find((a) => a.name === key)?.value;
  const rel = get('rel')?.toLowerCase().split(/\s+/) ?? [];
  const as = get('as')?.toLowerCase();
  return {
    hint: rel.some((r) =>
      ['preload', 'prefetch', 'modulepreload', 'prerender'].includes(r),
    ),
    text:
      rel.includes('modulepreload') ||
      rel.includes('stylesheet') ||
      ((rel.includes('preload') || rel.includes('prefetch')) &&
        (as === 'script' || as === 'style' || as === 'fetch')),
    attributes: {
      rel,
      href: get('href'),
      as,
      srcset: get('imagesrcset'),
      sizes: get('imagesizes'),
    },
  };
}

function scriptSources(file: string, element: Element) {
  const get = (key: string) => element.attrs.find((a) => a.name === key)?.value;
  if (get('type') === 'application/ld+json') return [];
  const src = get('src');
  if (!src) throw new Error('Unexpected inline script in ' + file);
  return [src];
}

function documentDependencies(file: string, active: Element[]) {
  const eager: string[] = [];
  const preloads = [];
  for (const element of active) {
    if (element.tagName === 'script') eager.push(...scriptSources(file, element));
    if (element.tagName !== 'link') continue;
    const { hint, text, attributes } = linkDetails(element);
    if (hint) preloads.push(attributes);
    if (!text) continue;
    if (!attributes.href) throw new Error('Missing link target in ' + file);
    eager.push(attributes.href);
  }
  return { eager, preloads };
}

function documentRoots(file: string, html: string, prefix: string) {
  const elements = nodes(parse(html));
  const active = elements.filter((element) => !inTemplate(element));
  if (active.some((element) => element.tagName === 'base'))
    throw new Error('Unexpected base in ' + file);
  const shells = active.filter((el) => el.attrs.some((a) => a.name === 'data-scene'));
  return {
    ...documentDependencies(file, active),
    shells: shells.map((el) =>
      Object.fromEntries(el.attrs.map((a) => [a.name, a.value])),
    ),
    elements: elements.length,
    templateElements: elements.length - active.length,
    templateSha256: createHash('sha256')
      .update(
        active
          .filter((el) => el.tagName === 'template')
          .map((el) =>
            serializeOuter(el).replaceAll('src="' + prefix + 'media/', 'src="/media/'),
          )
          .join(''),
      )
      .digest('hex'),
  };
}

function sum(values: Sizes[]) {
  const total = { raw: 0, gzip: 0, brotli: 0 };
  for (const item of values) {
    total.raw += item.raw;
    total.gzip += item.gzip;
    total.brotli += item.brotli;
  }
  return total;
}

// Only resolve against the inventory. No document or script controls a disk read.
function resolveEdge(base: URL, from: string, reference: string) {
  const url = new URL(reference, new URL(from, base));
  if (
    url.origin !== base.origin ||
    !url.pathname.startsWith(base.pathname) ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  )
    throw new Error('Unsupported release reference in ' + from);
  return url.pathname.slice(base.pathname.length);
}

function closure(file: string, graph: Map<string, Edges>, base: URL) {
  const seen = new Set([file]);
  for (const path of seen) {
    const edges = graph.get(path);
    if (!edges) throw new Error('Missing entry dependency ' + path);
    for (const target of edges.eager) seen.add(resolveEdge(base, path, target));
  }
  return [...seen];
}

function duplicatePaths(files: { path: string; sha256: string }[]) {
  const groups = new Map<string, string[]>();
  for (const { path, sha256 } of files) {
    const paths = groups.get(sha256) ?? [];
    paths.push(path);
    groups.set(sha256, paths);
  }
  return [...groups.values()].filter((paths) => paths.length > 1);
}

// The portfolio emits local, width-described poster candidates. Leave selection
// to the browser and check that every alternative is actually present.
function checkHints(
  hints: ReturnType<typeof documentRoots>['preloads'],
  paths: string[],
  base: URL,
  file: string,
) {
  for (const { href, srcset } of hints) {
    const candidates = href ? [href] : [];
    if (srcset) {
      for (const part of srcset.split(',')) {
        const url = /^(\S+)\s+\d+w$/.exec(part.trim())?.[1];
        if (!url) throw new Error('Unsupported responsive preload in ' + file);
        candidates.push(url);
      }
    }
    if (
      !candidates.length ||
      candidates.some((url) => !paths.includes(resolveEdge(base, file, url)))
    )
      throw new Error('Missing preload or prefetch target in ' + file);
  }
}

/**
 * Read a complete release directory and resolve emitted links under prefix.
 * @returns File hashes, byte counts, module edges and initial costs by route.
 * Inert HTML counts toward the document and each static URL counts once per closure.
 * @throws For missing routes, unresolved dependencies or unflattened styles.
 */
export function performanceReport(directory: string, prefix = '/') {
  const base = new URL(siteBase(prefix), 'https://portfolio.invalid');
  const graph = new Map<string, Edges>();
  const documents = new Map<string, ReturnType<typeof documentRoots>>();
  const paths = inventory(directory).sort();
  const files = paths.map((path) => {
    const body = readFileSync(join(directory, path));
    const sha256 = createHash('sha256').update(body).digest('hex');
    if (/\.(?:json|xml|svg|glsl|txt)$/i.test(path))
      graph.set(path, { eager: [], dynamic: [] });
    if (/\.[cm]?js$/i.test(path)) graph.set(path, moduleEdges(path, body.toString()));
    if (/\.css$/i.test(path)) {
      if (/@import/i.test(body.toString()))
        throw new Error('Expected flattened release CSS in ' + path);
      graph.set(path, { eager: [], dynamic: [] });
    }
    if (localizedPages.some((page) => page.file === path)) {
      const doc = documentRoots(path, body.toString(), base.pathname);
      documents.set(path, doc);
      graph.set(path, { eager: doc.eager, dynamic: [] });
    }
    const compress = /\.(?:html|[cm]?js|css|json|xml|svg|glsl|txt)$/i.test(path);
    const raw = body.length;
    return {
      path,
      sha256,
      compress,
      ...(compress ? sizes(body) : { raw, gzip: raw, brotli: raw }),
    };
  });
  const routes = localizedPages.map(({ file }) => {
    const doc = documents.get(file);
    if (!doc) throw new Error('Missing localized document ' + file);
    const entry = closure(file, graph, base);
    checkHints(doc.preloads, paths, base, file);
    const cost = (pattern: RegExp) =>
      sum(files.filter((f) => entry.includes(f.path) && pattern.test(f.path)));
    return {
      file,
      ...doc,
      entry,
      text: cost(/./),
      html: cost(/\.html$/i),
      javascript: cost(/\.[cm]?js$/i),
      stylesheets: cost(/\.css$/i),
      hintedPaths: doc.preloads.flatMap(({ href, srcset }) => {
        const choices =
          srcset?.split(',').map((item) => item.trim().split(/\s+/)[0] ?? '') ?? [];
        return [...(href ? [href] : []), ...choices].map((target) =>
          resolveEdge(base, file, target),
        );
      }),
    };
  });
  const modules = [...graph].map(([path, edges]) => {
    const resolve = (ref: string) => {
      const to = resolveEdge(base, path, ref);
      if (!graph.has(to)) throw new Error('Missing dependency ' + to);
      return to;
    };
    return {
      path,
      eager: edges.eager.map(resolve),
      dynamic: edges.dynamic.map(resolve),
      media: (edges.media ?? []).map((url) => resolveEdge(base, path, url)),
    };
  });
  return {
    files,
    duplicatePaths: duplicatePaths(files),
    routes,
    modules,
    javascript: sum(files.filter((f) => /\.[cm]?js$/i.test(f.path))),
    stylesheets: sum(files.filter((f) => /\.css$/i.test(f.path))),
    distributionBytes: sum(files).raw,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  console.log(
    JSON.stringify(
      performanceReport(process.argv[2] ?? 'dist', process.env.PORTFOLIO_BASE),
      null,
      2,
    ),
  );
