// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createClient } from '../../../scripts/github/client';
import { discover } from '../../../scripts/github/contributions/search';
import { synchronize } from '../../../scripts/github/contributions/synchronize';
import { publishSnapshot } from '../../../scripts/github/contributions/publish';

const now = new Date('2026-12-07T12:00:00Z');
const merged = '2025-01-01T01:00:00Z';
const searchItem = (number: number, repo = 'org/archived') => ({
  node_id: `github-node-${number}`,
  number,
  user: { login: 'Yoruxyv' },
  repository_url: `https://api.github.com/repos/${repo}`,
  pull_request: {
    url: `https://api.github.com/repos/${repo}/pulls/${number}`,
    merged_at: merged,
  },
});
const page = (numbers: number[], total = numbers.length, incomplete = false) =>
  Response.json({
    total_count: total,
    incomplete_results: incomplete,
    items: numbers.map((number) => searchItem(number)),
  });
const numbers = (start: number, count: number) =>
  Array.from({ length: count }, (_, i) => i + start);
const url = (input: string | URL | Request) =>
  new URL(input instanceof Request ? input.url : input);
const emptyDelay = () => Promise.resolve();
const replyWith =
  (respond: (input: Parameters<typeof fetch>[0]) => Response): typeof fetch =>
  (input) =>
    Promise.resolve(respond(input));

describe('complete search acquisition', () => {
  it('partitions the API ceiling into disjoint ranges and reconciles 1001 items', async () => {
    const log: string[] = [];
    const client = createClient({
      fetch: replyWith((input) => {
        const params = url(input).searchParams;
        const query = params.get('q') ?? '';
        const index = Number(params.get('page'));
        log.push(query);
        if (!query.includes('created:')) return page(numbers(1, 100), 1001);
        const left = query.includes('2008-01-01..');
        const count = left ? 1000 : 1;
        return page(
          numbers(left ? (index - 1) * 100 + 1 : 1001, left ? 100 : 1),
          count,
        );
      }),
    });
    expect((await discover(client, now)).map((item) => item.number)).toEqual(
      numbers(1, 1001),
    );
    expect(log).toHaveLength(12);
    for (const query of log) {
      expect(query.split(' ')).toEqual(
        expect.arrayContaining([
          'author:Yoruxyv',
          'is:pr',
          'is:merged',
          'is:public',
          '-user:yoruxyv',
          '-user:pangankita-labs',
        ]),
      );
    }
    expect(log.at(-1)).toMatch(/created:20\d\d-\d\d-\d\d\.\.2026-12-07/);
  });

  it.each([99, 100, 101, 199, 200, 201])(
    'reconciles identities across pages for %i results',
    async (size) => {
      const ids = numbers(1, size);
      for (const change of ['none', 'repeat', 'omit', 'extra']) {
        const rows = [...ids];
        if (change === 'repeat') rows[size - 1] = 1;
        if (change === 'omit') rows.pop();
        if (change === 'extra' && size % 100 === 0) continue;
        if (change === 'extra') rows.push(size + 1);
        const client = createClient({
          fetch: replyWith((input) => {
            const start = (Number(url(input).searchParams.get('page')) - 1) * 100;
            return page(rows.slice(start, start + 100), size);
          }),
        });
        const result = discover(client, now);
        if (change === 'none')
          expect((await result).map((item) => item.number)).toEqual(ids);
        else await expect(result).rejects.toThrow(/reconcile/);
      }
    },
  );

  it('fails on an irreducible one-day ceiling', async () => {
    const client = createClient({ fetch: replyWith(() => page([], 1001)) });
    await expect(discover(client, new Date('2008-01-01T03:00:00Z'))).rejects.toThrow(
      /one UTC day/,
    );
  });

  it.each([
    ['incomplete', () => page([1], 2, true), /remained incomplete/],
    ['duplicate', () => page([1, 1], 2), /did not reconcile/],
    ['missing', () => page([1], 2), /did not reconcile/],
    [
      'malformed',
      () => Response.json({ items: [] }),
      /unexpected GitHub response fields/,
    ],
  ] as const)('rejects %s results', async (_, response, error) => {
    await expect(
      discover(createClient({ fetch: replyWith(() => response()) }), now),
    ).rejects.toThrow(error);
  });

  it('fails when the result count changes between pages', async () => {
    const client = createClient({
      fetch: replyWith((input) =>
        url(input).searchParams.get('page') === '1'
          ? page(numbers(1, 100), 101)
          : page([101], 102),
      ),
    });
    await expect(discover(client, now)).rejects.toThrow(/changed during/);
  });
});

describe('GitHub response handling', () => {
  const get = z.object({ value: z.number() });

  it('retries network and quota responses with bounded, injectable waits', async () => {
    const sleep = vi.fn(emptyDelay);
    const response = vi
      .fn<typeof fetch>()
      .mockRejectedValueOnce(new Error('opaque private diagnostic'))
      .mockResolvedValueOnce(
        new Response(null, { status: 429, headers: { 'retry-after': '2' } }),
      )
      .mockResolvedValueOnce(Response.json({ value: 3 }));
    expect(
      await createClient({ fetch: response, sleep })('/test', get, 'test'),
    ).toEqual({ value: 3 });
    expect(sleep.mock.calls).toEqual([[1000], [2000]]);
  });

  it('honors rate reset and refuses a wait outside the retry cap', async () => {
    const sleep = vi.fn(emptyDelay);
    const time = 1_700_000_000_000;
    const response = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 403,
          headers: {
            'x-ratelimit-remaining': '0',
            'x-ratelimit-reset': String(time / 1000 + 4),
          },
        }),
      )
      .mockResolvedValueOnce(
        new Response(null, { status: 429, headers: { 'retry-after': '120' } }),
      );
    await expect(
      createClient({ fetch: response, sleep, now: () => time })('/test', get, 'Read'),
    ).rejects.toThrow(/HTTP 429/);
    expect(sleep.mock.calls).toEqual([[5000]]);
  });

  it('backs off for secondary limits without server timing', async () => {
    const sleep = vi.fn(emptyDelay);
    const response = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json(
          { message: 'You have exceeded a secondary rate limit.' },
          {
            status: 403,
            headers: { 'x-ratelimit-remaining': '17' },
          },
        ),
      )
      .mockResolvedValueOnce(
        Response.json(
          { message: 'You have exceeded a secondary rate limit.' },
          {
            status: 429,
          },
        ),
      )
      .mockResolvedValueOnce(Response.json({ value: 2 }));
    await expect(
      createClient({ fetch: response, sleep })('/test', get, 'Read'),
    ).resolves.toEqual({ value: 2 });
    expect(sleep.mock.calls).toEqual([[60_000], [120_000]]);
  });

  it.each([JSON.stringify({ message: 'private permission details' }), '<html>'])(
    'fails ordinary permission errors immediately with response %s',
    async (body) => {
      const sleep = vi.fn(emptyDelay);
      const response = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(new Response(body, { status: 403 }));
      await expect(
        createClient({ fetch: response, sleep })('/test', get, 'Read'),
      ).rejects.toThrow('Read: GitHub HTTP 403. Check access and quota, then retry.');
      expect(sleep).not.toHaveBeenCalled();
      expect(response).toHaveBeenCalledTimes(1);
    },
  );

  it('does not reflect headers, untrusted redirect locations or response contents', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(
      replyWith(
        () =>
          new Response(null, {
            status: 302,
            headers: { location: 'https://bad.example/path' },
          }),
      ),
    );
    const client = createClient({ token: 'example-value-for-tests', fetch: fetcher });
    await expect(client('/test', get, 'Read')).rejects.toThrow('untrusted redirect');
    expect(fetcher).toHaveBeenCalledTimes(1);
    await expect(client('https://bad.example/', get, 'Read')).rejects.toThrow(
      'Untrusted GitHub API endpoint',
    );
  });

  it('operates on same-origin redirects and refuses excessive redirects', async () => {
    const fetcher = vi.fn<typeof fetch>().mockImplementation(
      replyWith((input) =>
        url(input).pathname === '/destination'
          ? Response.json({ value: 4 })
          : new Response(null, {
              status: 301,
              headers: { location: '/destination' },
            }),
      ),
    );
    expect(await createClient({ fetch: fetcher })('/previous', get, 'Read')).toEqual({
      value: 4,
    });
    await expect(
      createClient({
        fetch: replyWith(
          () => new Response(null, { status: 302, headers: { location: '/cycle' } }),
        ),
      })('/cycle', get, 'Read'),
    ).rejects.toThrow(/redirect limit/);
    await expect(
      createClient({ fetch: replyWith(() => new Response(null, { status: 302 })) })(
        '/broken',
        get,
        'Read',
      ),
    ).rejects.toThrow(/without a destination/);
  });

  it('aborts stalled requests and retries only three times', async () => {
    const keepAlive = setInterval(() => {}, 20);
    const fetcher = vi.fn<typeof fetch>().mockImplementation(
      async (_, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => {
              reject(new Error('private raw response'));
            },
            { once: true },
          );
        }),
    );
    try {
      await expect(
        createClient({ fetch: fetcher, sleep: emptyDelay, timeoutMs: 10 })(
          '/test',
          get,
          'Read',
        ),
      ).rejects.toThrow(
        'Read: request timed out, failed, or returned invalid JSON after 3 attempts.',
      );
      expect(fetcher).toHaveBeenCalledTimes(3);
    } finally {
      clearInterval(keepAlive);
    }
  });
});

function filePage(target: URL, detail: string, fileCount: number) {
  if (detail === 'missing-files') return Response.json([]);
  if (detail === 'new-translation') {
    return Response.json([
      { filename: 'docs/fr/install.md' },
      { filename: 'src/locales/fr.json' },
      {
        filename: 'scripts/check-translation-sync.js',
        patch: "@@ -1 +1,2 @@\n const translatedGuides = [\n+  'docs/fr/install.md',",
        additions: 1,
        deletions: 0,
      },
    ]);
  }
  const next = target.searchParams.get('page') === '2';
  if (detail === 'duplicate' && next)
    return Response.json([{ filename: 'src/file0.ts' }]);
  if (detail === 'shifted')
    return Response.json(
      numbers(next ? 99 : 0, next ? 2 : 99).map((index) => ({
        filename: `src/file${index}.ts`,
      })),
    );
  const files = next
    ? [{ filename: 'docs/readme.id.md', previous_filename: 'docs/readme.en.md' }]
    : numbers(0, Math.min(100, fileCount)).map((index) => ({
        filename: `src/file${index}.ts`,
        patch: '@@ -1 +1,2 @@\n // Existing module\n+export const enabled = true;',
        additions: 1,
        deletions: 0,
      }));
  return Response.json(files);
}

function archive(stars: number, alternate = 104, detail = 'valid', fileCount = 101) {
  const items = [searchItem(3), searchItem(9, 'org/other')];
  const response = (input: Parameters<typeof fetch>[0]) => {
    const target = url(input);
    if (target.pathname === '/search/issues')
      return Response.json({
        total_count: items.length,
        incomplete_results: false,
        items,
      });
    const isOther = target.pathname.includes('/other');
    const id = isOther ? 51 : 61;
    if (target.pathname.endsWith('/files')) return filePage(target, detail, fileCount);
    if (target.pathname.includes('/pulls/')) {
      const number = isOther ? 9 : 3;
      return Response.json({
        node_id: detail === 'wrong-id' ? 'other-node' : `github-node-${number}`,
        number,
        title: 'Historical merge',
        merged: detail !== 'unmerged',
        merged_at: detail === 'unmerged' ? null : merged,
        user: { login: 'Yoruxyv' },
        changed_files: fileCount,
        base: { repo: { id } },
      });
    }
    return Response.json({
      id,
      private: false,
      visibility: 'public',
      owner: { login: 'Org' },
      name: isOther ? 'other' : 'renamed',
      stargazers_count: isOther ? alternate : stars,
    });
  };
  return createClient({ fetch: replyWith(response) });
}

it('rediscovers changes to stars in either direction and uses the current renamed destination', async () => {
  const first = await synchronize(archive(100), now);
  expect(first.repositories.map((repo) => repo.name)).toEqual(['other']);
  const next = await synchronize(archive(140, 100), now);
  expect(next.repositories.map((repo) => repo.name)).toEqual(['renamed']);
  expect(next.repositories[0]?.pulls[0]?.categories).toEqual([
    'code',
    'documentation',
    'localization',
  ]);
});

it('classifies a newly discovered merge from its file diff without a reviewed override', async () => {
  const snapshot = await synchronize(archive(130, 100, 'new-translation', 3), now);
  expect(snapshot.repositories[0]?.pulls).toEqual([
    {
      id: 'github-node-3',
      number: 3,
      title: 'Historical merge',
      mergedAt: merged,
      categories: ['documentation', 'localization'],
    },
  ]);
});

it.each([
  [100, 100, 'valid', 0, /No qualifying pulls/],
  [101, 100, 'wrong-id', 0, /disagreed/],
  [101, 100, 'unmerged', 0, /disagreed/],
  [101, 100, 'missing-files', 4, /did not reconcile/],
  [101, 100, 'duplicate', 101, /did not reconcile/],
  [101, 100, 'shifted', 101, /did not reconcile/],
  [101, 100, 'valid', 3001, /ceiling/],
] as const)(
  'refuses inconsistent refresh inputs %s %s %s %s',
  async (stars, alt, detail, files, message) => {
    await expect(synchronize(archive(stars, alt, detail, files), now)).rejects.toThrow(
      message,
    );
  },
);

it('preserves last published data on refresh and write failures and replaces it on success', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'portfolio-publication-'));
  const destination = join(directory, 'live.json');
  try {
    await writeFile(destination, 'last complete file');
    await expect(
      publishSnapshot(destination, async () =>
        synchronize(archive(101, 100, 'missing-files', 2), now),
      ),
    ).rejects.toThrow(/did not reconcile/);
    expect(await readFile(destination, 'utf8')).toBe('last complete file');
    const snapshot = await publishSnapshot(destination, async () =>
      synchronize(archive(130, 100), now),
    );
    expect(JSON.parse(await readFile(destination, 'utf8'))).toEqual(snapshot);
    await expect(
      publishSnapshot(directory, async () => Promise.resolve(snapshot)),
    ).rejects.toThrow();
    expect(await readdir(directory)).toEqual(['live.json']);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
