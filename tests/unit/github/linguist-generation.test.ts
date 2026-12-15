// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readFile, writeFile } from 'node:fs/promises';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import registry from '../../../scripts/github/contributions/linguist/registry.json';

vi.mock('node:fs/promises', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  readFile: vi.fn(),
  writeFile: vi.fn(),
}));

const license = new URL(
  '../../../scripts/github/contributions/linguist/LICENSE',
  import.meta.url,
);

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

afterEach(() => vi.unstubAllGlobals());

it('rejects a modified checked-in MIT notice before fetching or writing anything', async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  vi.mocked(readFile).mockResolvedValue(Buffer.from('Modified notice'));

  await expect(
    import('../../../scripts/github/contributions/linguist/generate'),
  ).rejects.toThrow('Linguist LICENSE failed SHA-256 verification.');

  expect(readFile).toHaveBeenCalledWith(license);
  expect(fetch).not.toHaveBeenCalled();
  expect(writeFile).not.toHaveBeenCalled();
});

it('rejects a changed response from the pinned language URL before writing the registry', async () => {
  const fs = await vi.importActual<{ readFile: typeof readFile }>('node:fs/promises');
  vi.mocked(readFile).mockResolvedValue(await fs.readFile(license));
  const fetch = vi
    .fn()
    .mockResolvedValue(new Response('Example:\n  type: programming\n'));
  vi.stubGlobal('fetch', fetch);

  await expect(
    import('../../../scripts/github/contributions/linguist/generate'),
  ).rejects.toThrow('Linguist languages.yml failed SHA-256 verification.');

  expect(fetch).toHaveBeenCalledExactlyOnceWith(
    new URL(
      `https://raw.githubusercontent.com/github-linguist/linguist/${registry.upstream.commit}/lib/linguist/languages.yml`,
    ),
    expect.objectContaining({ redirect: 'error' }),
  );
  expect(writeFile).not.toHaveBeenCalled();
});
