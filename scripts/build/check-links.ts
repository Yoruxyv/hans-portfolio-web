import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { siteBase } from './site-base';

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

/** Validate local targets with exact case on every filesystem and include embedded evidence links. */
export async function brokenLinks(html: string, directory: string, base = '/') {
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
    const error = await invalidLink(value, root, ids, directory);
    if (error) errors.push(error);
  }
  return errors;
}

async function invalidLink(
  value: string,
  root: URL,
  ids: Set<string>,
  directory: string,
): Promise<string | undefined> {
  if (value.startsWith('mailto:')) return;
  const url = new URL(value, root);
  if (url.origin !== root.origin) {
    return url.protocol !== 'https:' ? `Unsafe link scheme: ${value}` : undefined;
  }
  if (!url.pathname.startsWith(root.pathname))
    return `Link points outside the hosting base: ${value}`;
  const path = decodeURIComponent(url.pathname.slice(root.pathname.length));
  if (!path || path === 'index.html') {
    return url.hash && !ids.has(decodeURIComponent(url.hash.slice(1)))
      ? `Missing anchor: ${value}`
      : undefined;
  }
  if (!(await existsWithCase(directory, path.split('/'))))
    return `Missing asset or incorrect path case: ${value}`;
  return undefined;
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
  const errors = await brokenLinks(
    await readFile(resolve(directory, 'index.html'), 'utf8'),
    directory,
    process.env.PORTFOLIO_BASE,
  );
  if (errors.length > 0) throw new Error(errors.join('\n'));
  console.log('Static assets and in-page links resolve with exact case.');
}
