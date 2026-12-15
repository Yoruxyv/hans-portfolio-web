// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { siteBase } from './site-base';
import { localizedPages } from '@/seo/site';

/** Collect descendant elements including the otherwise inert contents of templates. */
export function nodes(
  node: DefaultTreeAdapterTypes.Node,
): DefaultTreeAdapterTypes.Element[] {
  if (!('childNodes' in node)) return [];
  const elements = [];
  for (const child of node.childNodes) {
    if ('attrs' in child) {
      elements.push(child);
      if ('content' in child) elements.push(...nodes(child.content));
    }
    elements.push(...nodes(child));
  }
  return elements;
}

/**
 * Check rendered HTML, including inert evidence templates, against a built directory.
 * @param base - Hosting prefix for local targets.
 * @param page - Current directory relative to base, such as "id/" or "" at root.
 * @returns Diagnostics for missing or incorrectly cased targets, bad anchors
 * and disallowed links. External HTTPS targets are not fetched here.
 */
export async function brokenLinks(
  html: string,
  directory: string,
  base = '/',
  page = '',
) {
  const elements = nodes(parse(html));
  const ids = new Set(
    elements.flatMap((node) =>
      node.attrs.filter((attr) => attr.name === 'id').map((attr) => attr.value),
    ),
  );
  const attrs = elements.flatMap((node) =>
    node.attrs.flatMap((attr) => {
      if (attr.name === 'srcset')
        return attr.value.split(',').map((entry) => entry.trim().split(/\s+/)[0] ?? '');
      return ['href', 'src'].includes(attr.name) ? [attr.value] : [];
    }),
  );
  const root = new URL(siteBase(base), 'https://portfolio.invalid');
  const errors: string[] = [];
  for (const value of new Set(attrs)) {
    const error = await invalidLink(value, root, page, ids, directory);
    if (error) errors.push(error);
  }
  return errors;
}

async function invalidLink(
  value: string,
  root: URL,
  page: string,
  ids: Set<string>,
  directory: string,
): Promise<string | undefined> {
  if (value.startsWith('mailto:')) return;
  const url = new URL(value, new URL(page, root));
  if (url.origin !== root.origin) {
    return url.protocol !== 'https:' ? `Unsafe link scheme: ${value}` : undefined;
  }
  if (!url.pathname.startsWith(root.pathname))
    return `Link points outside the hosting base: ${value}`;
  const relative = decodeURIComponent(url.pathname.slice(root.pathname.length));
  const path =
    relative.endsWith('/') || relative === '' ? relative + 'index.html' : relative;
  if (path === page + 'index.html')
    return url.hash && !ids.has(decodeURIComponent(url.hash.slice(1)))
      ? `Missing anchor: ${value}`
      : undefined;
  if (!(await existsWithCase(directory, path.split('/'))))
    return `Missing asset or incorrect path case: ${value}`;
  if (!url.hash || !path.endsWith('.html')) return;
  const anchor = decodeURIComponent(url.hash.slice(1));
  const present = nodes(parse(await readFile(resolve(directory, path), 'utf8'))).some(
    (node) => node.attrs.some((attr) => attr.name === 'id' && attr.value === anchor),
  );
  return present ? undefined : `Missing anchor: ${value}`;
}

async function existsWithCase(directory: string, parts: string[]) {
  let parent = directory;
  for (const [index, part] of parts.entries()) {
    const names = await readdir(parent, { withFileTypes: true });
    const entry = names.find((candidate) => candidate.name === part);
    if (!(index === parts.length - 1 ? entry?.isFile() : entry?.isDirectory()))
      return false;
    parent = resolve(parent, part);
  }
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const directory = fileURLToPath(new URL('../../dist/', import.meta.url));
  const errors = (
    await Promise.all(
      localizedPages.map(async ({ file, path }) =>
        (
          await brokenLinks(
            await readFile(resolve(directory, file), 'utf8'),
            directory,
            process.env.PORTFOLIO_BASE,
            path,
          )
        ).map((error) => `${file}: ${error}`),
      ),
    )
  ).flat();
  if (errors.length > 0) throw new Error(errors.join('\n'));
  console.log('Static assets and in-page links resolve with exact case.');
}
