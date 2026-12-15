// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { parse } from 'yaml';
import { z } from 'zod';

const upstream = {
  release: 'v9.8.1',
  commit: 'c09135bc6c34671e03daa576b228b2f8863ab44d',
  languagesSha256: 'bd94f41e98cbba24ccd0aa4349fa785a908e0a00dafdca878b14ba3d14f2b0ef',
  licenseSha256: '7717070c5a8c85440ff2312930bb30dd19002ab5bc235c9800042767f6f5242f',
};
const list = z.array(z.string().min(1)).optional();
const languagesSchema = z.record(
  z.string(),
  z.object({
    type: z.enum(['programming', 'markup', 'data', 'prose']),
    extensions: list,
    filenames: list,
    interpreters: list,
  }),
);

function verifyDigest(bytes: Buffer, expected: string, name: string) {
  if (createHash('sha256').update(bytes).digest('hex') !== expected)
    throw new Error(`Linguist ${name} failed SHA-256 verification.`);
}

async function downloadLanguages() {
  const base = new URL('https://raw.githubusercontent.com/github-linguist/linguist/');
  const response = await fetch(
    new URL(`${upstream.commit}/lib/linguist/languages.yml`, base),
    { redirect: 'error', signal: AbortSignal.timeout(30_000) },
  );
  if (!response.ok)
    throw new Error('Could not retrieve the pinned Linguist languages.');
  const bytes = Buffer.from(await response.arrayBuffer());
  verifyDigest(bytes, upstream.languagesSha256, 'languages.yml');
  return bytes;
}

function index(values: [string, number][]) {
  const entries = new Map<string, Set<number>>();
  for (const [key, language] of values) {
    const candidate = key.toLowerCase();
    const ids = entries.get(candidate) ?? new Set<number>();
    ids.add(language);
    entries.set(candidate, ids);
  }
  return Object.fromEntries(
    [...entries.keys()].sort().map((key) => [key, [...(entries.get(key) ?? [])]]),
  );
}

const folder = new URL('./', import.meta.url);
const license = await readFile(new URL('LICENSE', folder));
verifyDigest(license, upstream.licenseSha256, 'LICENSE');
const source = await downloadLanguages();
const input = languagesSchema.parse(parse(source.toString('utf8')));
const entries = Object.entries(input)
  .sort(([left], [right]) => (left < right ? -1 : Number(left > right)))
  .map(([name, definition]) => ({ name, ...definition }));
const keys = ['extensions', 'filenames', 'interpreters'] as const;
const indexes = Object.fromEntries(
  keys.map((key) => [
    key,
    index(
      entries.flatMap((entry, id) =>
        (entry[key] ?? []).map((value): [string, number] => [value, id]),
      ),
    ),
  ]),
);
const registry = {
  upstream,
  languages: entries.map(({ name, type }) => ({ name, type })),
  ...indexes,
};
const destination = new URL('registry.json', folder);
const config = await resolveConfig(fileURLToPath(destination));
const contents = await format(JSON.stringify(registry), { ...config, parser: 'json' });
await writeFile(destination, contents);
console.log(
  'Generated Linguist lookups for ' + entries.length.toString() + ' languages.',
);
