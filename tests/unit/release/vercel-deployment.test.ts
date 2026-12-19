// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { localizedPages, localizedUrls } from '@/seo/site';
import { z } from 'zod';
import {
  immutableDeploymentUrl,
  servingDeployment,
  smokeDeployment,
  verifyDeployment,
} from '../../../scripts/release/vercel-publish';
import {
  packageRelease,
  productionUrl,
  sha256,
  vercelOutput,
  verifyRelease,
} from '../../../scripts/release/vercel-release';

const revision = 'a'.repeat(40);
const stagingUrl = 'https://portfolio-immutable.vercel.app/';
const stylesheet = '/_astro/Portfolio.BLxsuRJV.css';
const workspaces: string[] = [];
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const path of workspaces.splice(0))
    rmSync(path, { recursive: true, force: true });
});

type VerificationOptions = Parameters<typeof verifyDeployment>[0];

function verificationFixture(
  phase: 'staging' | 'production' = 'production',
  sizes?: Record<string, number>,
) {
  const { dist, directory, evidence } = fixture(sizes);
  if (phase === 'staging') {
    mkdirSync(join(dist, '_astro'));
    writeFileSync(join(dist, stylesheet.slice(1)), 'a{color:navy}');
  }
  packageRelease(dist, directory, revision, evidence);
  const release = verifyRelease(directory, revision);
  const avatar = `/profile/${release.avatarSha256}.webp`;
  const confirmAlias = vi
    .fn<VerificationOptions['confirmAlias']>()
    .mockResolvedValue(undefined);
  const confirmIdentity = vi
    .fn<NonNullable<VerificationOptions['confirmIdentity']>>()
    .mockResolvedValue(undefined);
  const save = vi.fn<VerificationOptions['save']>();
  const respond = (url: URL) => {
    const file =
      localizedPages.find(({ path }) => '/' + path === url.pathname)?.file ??
      url.pathname.slice(1);
    return new Response(readFileSync(join(dist, file)), {
      headers: {
        'Content-Type': file.endsWith('.jpg') ? 'image/jpeg' : 'text/plain',
        'Cache-Control': [avatar, stylesheet].includes(url.pathname)
          ? 'immutable'
          : 'must-revalidate',
        'X-Robots-Tag': 'noindex',
      },
    });
  };
  const verification = (
    request: VerificationOptions['request'],
    previous?: VerificationOptions['previous'],
  ) =>
    verifyDeployment({
      url: phase === 'staging' ? stagingUrl : productionUrl,
      release,
      bypass: phase === 'staging' ? 'fixture-bypass' : undefined,
      confirmIdentity: phase === 'staging' ? confirmIdentity : undefined,
      confirmAlias,
      save,
      request,
      previous,
    });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  return {
    avatar,
    confirmAlias,
    confirmIdentity,
    save,
    respond,
    verification,
    release,
  };
}

it('accepts whole Cache-Control flags with mixed case, spaces and horizontal tabs', async () => {
  const { respond, verification } = verificationFixture();
  for (const [before, after] of [
    [' ', ''],
    [' \t', '\t '],
  ]) {
    await verification((url) => {
      const response = respond(url);
      const flag = response.headers.get('cache-control')?.toUpperCase();
      response.headers.set(
        'cache-control',
        `public, ext="one,two",${before}${flag}${after}, max-age=0`,
      );
      return Promise.resolve(response);
    });
  }
});

it.each(['immutable', 'must-revalidate'])(
  'rejects near matches, quoted values and non-HTTP whitespace for %s',
  async (flag) => {
    const { respond, verification, save } = verificationFixture();
    for (const value of [
      `not-${flag}`,
      `${flag}-later`,
      `other=${flag}`,
      `other="one,${flag},two"`,
      `other="escaped\\",${flag},end"`,
      `\u00a0${flag}`,
      `${flag}\u00a0`,
      `\v${flag}`,
      `${flag}\f`,
    ]) {
      const check = verification((url) => {
        const response = respond(url);
        if (response.headers.get('cache-control') === flag)
          response.headers.set('cache-control', 'public, ' + value);
        return Promise.resolve(response);
      });
      await expect(check, value).rejects.toThrow(
        flag === 'immutable' ? 'must be immutable' : 'must revalidate',
      );
      expect(save.mock.lastCall?.[1].attempts).toBe(1);
    }
  },
);

it('bounds reads and finishes all integrity checks before final alias confirmation', async () => {
  const { confirmAlias, respond, verification } = verificationFixture();
  let active = 0;
  let peak = 0;
  await verification(async (url) => {
    expect(confirmAlias).toHaveBeenCalledTimes(1);
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    return respond(url);
  });
  expect(peak).toBe(4);
  expect(active).toBe(0);
  expect(confirmAlias).toHaveBeenCalledTimes(2);
});

it('a concurrent integrity failure prevents retry of an immutable 404', async () => {
  const { avatar, respond, verification, save } = verificationFixture();
  const request = vi.fn(async (url: URL) => {
    if (url.pathname === avatar) return new Response(null, { status: 404 });
    if (url.pathname === '/robots.txt') {
      await Promise.resolve();
      return new Response('robots.bad', { headers: respond(url).headers });
    }
    return respond(url);
  });
  await expect(verification(request)).rejects.toThrow('Deployed bytes differ');
  expect(request).toHaveBeenCalledTimes(5);
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 1,
    failures: [{ path: '/robots.txt' }],
  });
});

const previousHost = 'portfolio-previous.vercel.app';
const previousId = 'dpl_previous';
const project = 'prj_portfolio';

// Synthetic pages reproduce the incident lengths. The scheduled refresh changed
// the manifest on the same revision, while the earlier push changed the revision.
function propagationFixture(path = '/id/', oldSize = 900, newSize = 900) {
  const checks = verificationFixture('production', { [path]: newSize });
  const sourceRevision = path === '/' ? revision : 'b'.repeat(40);
  const oldPage = Buffer.from(
    `<a href="https://github.com/Yoruxyv/yoruxyv-portfolio-web/tree/${sourceRevision}">Previous</a>`.padEnd(
      oldSize,
    ),
  );
  const deployment = {
    id: previousId,
    projectId: project,
    url: previousHost,
    readyState: 'READY',
    target: 'production',
    meta: { sourceRevision, releaseManifestSha256: 'c'.repeat(64) },
  };
  const lookup = vi
    .fn<NonNullable<VerificationOptions['previous']>['lookup']>()
    .mockResolvedValue(deployment);
  const previous = { id: previousId, project, lookup, bypass: 'fixture-secret' };
  const cached = (body = oldPage) =>
    new Response(body, {
      headers: {
        'cache-control': 'public, max-age=0, must-revalidate',
        'x-vercel-cache': 'HIT',
        'x-robots-tag': 'noindex',
      },
    });
  const request = vi.fn<NonNullable<VerificationOptions['request']>>((url) =>
    Promise.resolve(url.pathname === path ? cached() : checks.respond(url)),
  );
  const run = () => checks.verification(request, previous);
  return { ...checks, run, cached, oldPage, deployment, lookup, request, previous };
}

it.each([
  ['50246127828', '/id/', 205_825, 205_825],
  ['50470759488', '/', 202_883, 205_250],
] as const)(
  'rechecks the full apex after a proven previous page in run %s',
  async (_, path, oldSize, newSize) => {
    vi.useFakeTimers({ now: 0 });
    const { run, release, respond, oldPage, request, save, confirmAlias, lookup } =
      propagationFixture(path, oldSize, newSize);
    const done = run();
    await vi.advanceTimersByTimeAsync(1_999);
    expect(confirmAlias).toHaveBeenCalledTimes(1);
    expect(lookup).toHaveBeenCalledOnce();
    expect(save.mock.lastCall?.[0]).toBe('promoted');
    const firstPass = request.mock.calls.length;
    request.mockImplementation((url) => Promise.resolve(respond(url)));
    await vi.advanceTimersByTimeAsync(1);
    await done;
    expect(confirmAlias).toHaveBeenCalledTimes(3);
    expect(request.mock.calls.slice(firstPass).map(([url]) => url.pathname)).toEqual([
      '/id/',
      '/',
      `/profile/${release.avatarSha256}.webp`,
      '/robots.txt',
      '/sitemap.xml',
      '/social-card-id.jpg',
      '/social-card-zh.jpg',
      '/social-card.jpg',
      '/zh/',
    ]);
    expect(
      request.mock.calls
        .filter(([url]) => url.hostname === previousHost)
        .map(([url]) => url.href),
    ).toEqual([`https://${previousHost}${path}`]);
    for (const [url, init] of request.mock.calls) {
      expect(init.redirect).toBe('error');
      expect(new Headers(init.headers).get('x-vercel-protection-bypass')).toBe(
        url.hostname === previousHost ? 'fixture-secret' : null,
      );
    }
    expect(save.mock.lastCall?.[0]).toBe('production-verified');
    expect(save.mock.lastCall?.[1]).toMatchObject({
      attempts: 2,
      deadlineExceeded: false,
      failures: [
        {
          path,
          status: 200,
          vercelCache: 'HIT',
          mismatch: {
            actualBytes: oldSize,
            expectedBytes: newSize,
            actualSha256: sha256(oldPage),
            expectedSha256: sha256(
              new Uint8Array(await respond(new URL(path, productionUrl)).arrayBuffer()),
            ),
            previousPage: 'matched',
          },
        },
      ],
    });
    expect(JSON.stringify(save.mock.calls)).not.toMatch(/fixture-secret|<a href/);
  },
);

it('never accepts a persistent previous page, including on the last pass', async () => {
  vi.useFakeTimers({ now: 0 });
  const { run, save, lookup, confirmAlias } = propagationFixture();
  const failure = expect(run()).rejects.toThrow('Deployed bytes differ');
  await vi.advanceTimersByTimeAsync(17_000);
  await failure;
  expect(lookup).toHaveBeenCalledTimes(4);
  expect(confirmAlias).toHaveBeenCalledTimes(4);
  expect(save.mock.calls.map(([state]) => state)).toEqual([
    'promoted',
    'promoted',
    'promoted',
    'production-verification-failed',
  ]);
  expect(
    save.mock.lastCall?.[1].failures.map(({ timestamp }) => Date.parse(timestamp)),
  ).toEqual([0, 2_000, 7_000, 17_000]);
});

it('rejects a cache HIT with the previous length but an unknown digest immediately', async () => {
  const { run, oldPage, cached, request, save } = propagationFixture('/id/', 850, 900);
  const corrupt = Buffer.from(oldPage);
  corrupt[0] = 0;
  request.mockResolvedValueOnce(cached(corrupt));
  await expect(run()).rejects.toThrow('Deployed size differs');
  expect(request).toHaveBeenCalledTimes(2);
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 1,
    failures: [
      { mismatch: { actualSha256: sha256(corrupt), previousPage: 'different' } },
    ],
  });
});

it.each([
  ['x-vercel-cache', 'MISS', 'Deployed bytes differ'],
  ['cache-control', 'not-must-revalidate', 'must revalidate'],
  ['x-robots-tag', 'index', 'unexpected indexing policy'],
])('does not investigate a page with unexpected %s', async (key, value, message) => {
  const { run, cached, request, lookup } = propagationFixture();
  const response = cached();
  response.headers.set(key, value);
  request.mockResolvedValueOnce(response);
  await expect(run()).rejects.toThrow(message);
  expect(request).toHaveBeenCalledOnce();
  expect(lookup).not.toHaveBeenCalled();
});

it('keeps cached HTML mismatches terminal on staging', async () => {
  const { verification, respond } = verificationFixture('staging');
  const { previous, cached, lookup } = propagationFixture();
  await expect(
    verification(
      (url) => Promise.resolve(url.pathname === '/id/' ? cached() : respond(url)),
      previous,
    ),
  ).rejects.toThrow('Deployed size differs');
  expect(lookup).not.toHaveBeenCalled();
});

it('prioritizes a simultaneous corrupt file over a cached page and a 404', async () => {
  const { run, request, lookup, avatar, cached, respond, save } =
    propagationFixture('/');
  request.mockImplementation((url) => {
    if (url.pathname === '/') return Promise.resolve(cached());
    if (url.pathname === avatar)
      return Promise.resolve(new Response(null, { status: 404 }));
    if (url.pathname === '/robots.txt') return Promise.resolve(cached());
    return Promise.resolve(respond(url));
  });
  await expect(run()).rejects.toThrow('Deployed size differs for /robots.txt');
  expect(lookup).not.toHaveBeenCalled();
  expect(save.mock.lastCall?.[1].attempts).toBe(1);
});

it('keeps evidence lookup errors private and the original mismatch terminal', async () => {
  const { run, lookup, save } = propagationFixture();
  lookup.mockRejectedValueOnce(new Error('provider-secret'));
  await expect(run()).rejects.toThrow('Deployed bytes differ');
  expect(save).toHaveBeenCalledOnce();
  expect(save.mock.lastCall?.[1].failures[0]?.mismatch?.previousPage).toBe(
    'unavailable',
  );
  expect(JSON.stringify(save.mock.calls)).not.toContain('provider-secret');
  expect(console.warn).toHaveBeenCalledOnce();
  expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain(
    'provider-secret',
  );
});

it('cancels the protected response body when previous content cannot be verified', async () => {
  const { run, request, cached } = propagationFixture();
  const cancel = vi.fn();
  request
    .mockResolvedValueOnce(cached())
    .mockResolvedValueOnce(
      new Response(new ReadableStream({ cancel }), { status: 401 }),
    );
  await expect(run()).rejects.toThrow('Deployed bytes differ');
  expect(cancel).toHaveBeenCalledOnce();
  expect(request).toHaveBeenCalledTimes(2);
});

it.each([
  { id: 'dpl_wrong' },
  { projectId: 'prj_other' },
  { target: 'preview' },
  { readyState: 'ERROR' },
  { url: 'evil.vercel.app.example' },
  { url: 'wrong@evil.vercel.app' },
  { meta: {} },
])(
  'stops before sending credentials for invalid previous identity %j',
  async (override) => {
    const { run, deployment, lookup, request, save } = propagationFixture();
    lookup.mockResolvedValue({ ...deployment, ...override });
    await expect(run()).rejects.toThrow('Deployed bytes differ');
    expect(request).toHaveBeenCalledOnce();
    expect(save.mock.lastCall?.[0]).toBe('production-verification-failed');
    expect(save.mock.lastCall?.[1].failures[0]?.mismatch?.previousPage).toBe(
      'invalid-identity',
    );
  },
);

it('requires the previous page to identify the recorded source revision', async () => {
  const { run, lookup, deployment, save } = propagationFixture();
  lookup.mockResolvedValue({
    ...deployment,
    meta: { ...deployment.meta, sourceRevision: revision },
  });
  await expect(run()).rejects.toThrow('Deployed bytes differ');
  expect(save.mock.lastCall?.[1].failures[0]?.mismatch?.previousPage).toBe(
    'invalid-identity',
  );
});

it('cannot attribute a mismatch to another deployment of the same manifest', async () => {
  const { run, lookup, deployment, release, request } = propagationFixture('/');
  lookup.mockResolvedValue({
    ...deployment,
    meta: { ...deployment.meta, releaseManifestSha256: release.manifestSha256 },
  });
  await expect(run()).rejects.toThrow('Deployed bytes differ');
  expect(request.mock.calls.every(([url]) => url.hostname !== previousHost)).toBe(true);
});

it('rejects alias drift before any recovery reads on the next pass', async () => {
  vi.useFakeTimers();
  const { run, confirmAlias, request, save } = propagationFixture();
  confirmAlias
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('Alias changed.'));
  const failure = expect(run()).rejects.toThrow('Alias changed');
  await vi.advanceTimersByTimeAsync(2_000);
  await failure;
  expect(request).toHaveBeenCalledTimes(2);
  expect(save.mock.lastCall?.[1].failures.at(-1)).toMatchObject({
    attempt: 2,
    phase: 'alias',
  });
});

it('bounds previous deployment evidence by the production deadline and ignores late results', async () => {
  vi.useFakeTimers();
  const { run, lookup, deployment, request, save } = propagationFixture();
  const pending = Promise.withResolvers<typeof deployment>();
  lookup.mockReturnValueOnce(pending.promise);
  const failure = expect(run()).rejects.toThrow('45 seconds');
  await vi.advanceTimersByTimeAsync(45_000);
  await failure;
  expect(lookup.mock.calls[0]?.[0].aborted).toBe(true);
  pending.resolve(deployment);
  await vi.advanceTimersByTimeAsync(0);
  expect(request).toHaveBeenCalledOnce();
  expect(save).toHaveBeenCalledOnce();
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 1,
    deadlineExceeded: true,
  });
});

it('recovers from an asset 404 with a fresh, complete apex pass', async () => {
  const now = new Date('2026-12-11T03:16:11Z');
  vi.useFakeTimers({ now });
  const { avatar, confirmAlias, save, respond, verification } = verificationFixture();
  const request = vi.fn((url: URL) =>
    Promise.resolve(
      url.pathname === avatar && confirmAlias.mock.calls.length === 1
        ? new Response('sensitive response body', {
            status: 404,
            headers: {
              'x-vercel-id': 'sin1::edge-12345',
              'x-vercel-cache': 'MISS',
              'set-cookie': 'fixture-secret',
            },
          })
        : respond(url),
    ),
  );
  const done = verification(request);
  await vi.advanceTimersByTimeAsync(1_999);
  expect(confirmAlias).toHaveBeenCalledTimes(1);
  expect(save.mock.lastCall?.[0]).toBe('promoted');
  await vi.advanceTimersByTimeAsync(1);
  await done;

  expect(confirmAlias).toHaveBeenCalledTimes(3);
  expect(request.mock.calls.map(([url]) => url.pathname)).toEqual([
    '/id/',
    '/',
    avatar,
    '/robots.txt',
    '/sitemap.xml',
    '/id/',
    '/',
    avatar,
    '/robots.txt',
    '/sitemap.xml',
    '/social-card-id.jpg',
    '/social-card-zh.jpg',
    '/social-card.jpg',
    '/zh/',
  ]);
  expect(save.mock.lastCall).toEqual([
    'production-verified',
    {
      attempts: 2,
      deadlineExceeded: false,
      failures: [
        {
          attempt: 1,
          phase: 'assets',
          path: avatar,
          status: 404,
          timestamp: now.toISOString(),
          vercelId: 'sin1::edge-12345',
          vercelCache: 'MISS',
        },
      ],
    },
  ]);
});

it('fails a persistent fingerprinted 404 after the 2, 5, and 10 second delays', async () => {
  vi.useFakeTimers({ now: 0 });
  const { avatar, save, respond, verification } = verificationFixture();
  const probeTimes: number[] = [];
  const request = (url: URL) => {
    if (url.pathname !== avatar) return Promise.resolve(respond(url));
    probeTimes.push(Date.now());
    return Promise.resolve(
      new Response(null, {
        status: 404,
        headers: {
          'x-vercel-id': 'sin1::edge-1234 bearer credential',
          'x-vercel-cache': 'MISS: credential',
        },
      }),
    );
  };
  const failure = expect(verification(request)).rejects.toThrow('did not serve');
  await vi.advanceTimersByTimeAsync(17_000);
  await failure;

  expect(probeTimes).toEqual([0, 2_000, 7_000, 17_000]);
  const [state, receipt] = save.mock.lastCall ?? [];
  expect(state).toBe('production-verification-failed');
  expect(receipt?.attempts).toBe(4);
  expect(receipt?.deadlineExceeded).toBe(false);
  expect(
    receipt?.failures.map(({ attempt, vercelId, vercelCache }) => [
      attempt,
      vercelId,
      vercelCache,
    ]),
  ).toEqual([
    [1, null, null],
    [2, null, null],
    [3, null, null],
    [4, null, null],
  ]);
  expect(JSON.stringify(save.mock.calls)).not.toContain('credential');
});

it('aborts an in-flight alias check at the overall deadline', async () => {
  vi.useFakeTimers();
  const { avatar, confirmAlias, save, respond, verification } = verificationFixture();
  confirmAlias.mockImplementationOnce(
    () => new Promise((resolve) => setTimeout(resolve, 19_000)),
  );
  confirmAlias.mockImplementationOnce(
    (signal) =>
      new Promise((_, reject) => {
        signal.addEventListener(
          'abort',
          () => {
            reject(new Error('sensitive abort detail'));
          },
          { once: true },
        );
      }),
  );
  const request = vi.fn((url: URL) =>
    Promise.resolve(
      url.pathname === avatar ? new Response(null, { status: 404 }) : respond(url),
    ),
  );
  const failure = expect(verification(request)).rejects.toThrow('45 seconds');
  await vi.advanceTimersByTimeAsync(44_999);
  expect(save.mock.lastCall?.[0]).toBe('promoted');
  await vi.advanceTimersByTimeAsync(1);
  await failure;

  expect(confirmAlias).toHaveBeenCalledTimes(2);
  expect(request.mock.calls.map(([url]) => url.pathname)).toEqual([
    '/id/',
    '/',
    avatar,
    '/robots.txt',
    '/sitemap.xml',
  ]);
  expect(save.mock.lastCall?.[0]).toBe('production-verification-failed');
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 2,
    deadlineExceeded: true,
    failures: [
      { attempt: 1, path: avatar },
      { attempt: 2, phase: 'alias' },
    ],
  });
  expect(JSON.stringify(save.mock.calls)).not.toContain('sensitive abort detail');
});

it('stops before repeating any asset requests after alias drift', async () => {
  vi.useFakeTimers();
  const { avatar, confirmAlias, save, respond, verification } = verificationFixture();
  confirmAlias
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(new Error('Alias changed.'));
  const request = vi.fn((url: URL) =>
    Promise.resolve(
      url.pathname === avatar ? new Response(null, { status: 404 }) : respond(url),
    ),
  );
  const failure = expect(verification(request)).rejects.toThrow('Alias changed.');
  await vi.advanceTimersByTimeAsync(2_000);
  await failure;
  expect(request.mock.calls.map(([url]) => url.pathname)).toEqual([
    '/id/',
    '/',
    avatar,
    '/robots.txt',
    '/sitemap.xml',
  ]);
  expect(save.mock.lastCall?.[0]).toBe('production-verification-failed');
  expect(save.mock.lastCall?.[1].failures.at(-1)).toMatchObject({
    attempt: 2,
    phase: 'alias',
  });
});

it.each([
  ['digest mismatch', 'Deployed bytes differ'],
  ['indexing mismatch', 'unexpected indexing policy'],
  ['unversioned 404', 'did not serve /robots.txt'],
])('fails immediately on %s', async (failure, message) => {
  const { avatar, confirmAlias, save, respond, verification } = verificationFixture();
  await expect(
    verification((url) => {
      if (failure === 'digest mismatch' && url.pathname === avatar)
        return Promise.resolve(
          new Response('other!', { headers: { 'x-robots-tag': 'noindex' } }),
        );
      if (failure === 'indexing mismatch' && url.pathname === '/')
        return Promise.resolve(new Response());
      if (failure === 'unversioned 404' && url.pathname === '/robots.txt')
        return Promise.resolve(new Response(null, { status: 404 }));
      return Promise.resolve(respond(url));
    }),
  ).rejects.toThrow(message);
  expect(confirmAlias).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.lastCall?.[0]).toBe('production-verification-failed');
  expect(save.mock.lastCall?.[1].attempts).toBe(1);
});

it('recovers a staging stylesheet 404 on the same immutable URL and verifies every file', async () => {
  vi.useFakeTimers({ now: 0 });
  const { confirmAlias, confirmIdentity, save, respond, verification } =
    verificationFixture('staging');
  const request = vi.fn((url: URL, init: RequestInit) => {
    expect(url.origin).toBe(new URL(stagingUrl).origin);
    expect(init.redirect).toBe('error');
    expect(new Headers(init.headers).get('x-vercel-protection-bypass')).toBe(
      'fixture-bypass',
    );
    if (url.pathname === stylesheet && confirmIdentity.mock.calls.length === 1)
      return Promise.resolve(
        new Response('sensitive response body', {
          status: 404,
          headers: { 'x-vercel-id': 'iad1::edge-12345', 'x-vercel-cache': 'MISS' },
        }),
      );
    return Promise.resolve(respond(url));
  });
  const done = verification(request);
  await vi.advanceTimersByTimeAsync(1_999);
  expect(save.mock.lastCall?.[0]).toBe('staged');
  expect(confirmIdentity).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  await done;
  expect(confirmIdentity).toHaveBeenCalledTimes(2);
  expect(confirmAlias).toHaveBeenCalledTimes(3);
  expect(request.mock.calls.map(([url]) => url.pathname)).toEqual([
    stylesheet,
    stylesheet,
    '/id/',
    '/',
    expect.stringMatching(/^\/profile\//),
    '/robots.txt',
    '/sitemap.xml',
    '/social-card-id.jpg',
    '/social-card-zh.jpg',
    '/social-card.jpg',
    '/zh/',
  ]);
  expect(save.mock.lastCall).toEqual([
    'staging-verified',
    {
      attempts: 2,
      deadlineExceeded: false,
      failures: [
        {
          attempt: 1,
          phase: 'assets',
          path: stylesheet,
          status: 404,
          timestamp: new Date(0).toISOString(),
          vercelId: 'iad1::edge-12345',
          vercelCache: 'MISS',
        },
      ],
    },
  ]);
  expect(JSON.stringify(save.mock.calls)).not.toContain('sensitive response body');
});

it('exhausts staging retries within the same phase and preserves the failure receipt', async () => {
  vi.useFakeTimers({ now: 0 });
  const { confirmAlias, confirmIdentity, save, verification } =
    verificationFixture('staging');
  const times: number[] = [];
  const request = vi.fn((url: URL) => {
    expect(url.pathname).toBe(stylesheet);
    times.push(Date.now());
    return Promise.resolve(new Response(null, { status: 404 }));
  });
  const failure = expect(verification(request)).rejects.toThrow('did not serve');
  await vi.advanceTimersByTimeAsync(17_000);
  await failure;
  expect(times).toEqual([0, 2_000, 7_000, 17_000]);
  expect(confirmIdentity).toHaveBeenCalledTimes(4);
  expect(confirmAlias).toHaveBeenCalledTimes(4);
  expect(save.mock.calls.map(([state]) => state)).toEqual([
    'staged',
    'staged',
    'staged',
    'staging-verification-failed',
  ]);
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 4,
    deadlineExceeded: false,
    failures: Array.from({ length: 4 }, (_, index) => ({
      attempt: index + 1,
      phase: 'assets',
      path: stylesheet,
      status: 404,
    })),
  });
});

it('stops staging at its overall deadline even during an unresponsive request', async () => {
  vi.useFakeTimers();
  const { save, verification } = verificationFixture('staging');
  const request = vi
    .fn<NonNullable<VerificationOptions['request']>>()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockImplementationOnce(() => new Promise(() => undefined));
  const failure = expect(verification(request)).rejects.toThrow(
    'Staging verification could not complete within 45 seconds',
  );
  await vi.advanceTimersByTimeAsync(45_000);
  await failure;
  expect(request.mock.calls[1]?.[1].signal?.aborted).toBe(true);
  expect(save.mock.lastCall?.[0]).toBe('staging-verification-failed');
  expect(save.mock.lastCall?.[1]).toMatchObject({
    attempts: 2,
    deadlineExceeded: true,
    failures: [
      { attempt: 1, status: 404 },
      { attempt: 2, phase: 'assets' },
    ],
  });
});

it.each(['alias', 'identity'] as const)(
  'rejects staging %s drift before re-probing',
  async (phase) => {
    vi.useFakeTimers();
    const { confirmAlias, confirmIdentity, save, verification } =
      verificationFixture('staging');
    const guard = phase === 'alias' ? confirmAlias : confirmIdentity;
    guard
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error(`${phase} changed`));
    const request = vi.fn(() => Promise.resolve(new Response(null, { status: 404 })));
    const failure = expect(verification(request)).rejects.toThrow(`${phase} changed`);
    await vi.advanceTimersByTimeAsync(2_000);
    await failure;
    expect(request).toHaveBeenCalledTimes(1);
    expect(save.mock.lastCall?.[0]).toBe('staging-verification-failed');
    expect(save.mock.lastCall?.[1].failures.at(-1)).toMatchObject({
      attempt: 2,
      phase,
    });
  },
);

it.each([
  [
    'digest mismatch',
    new Response('a{color:cyan}', { headers: { 'X-Robots-Tag': 'noindex' } }),
    'Deployed bytes differ',
  ],
  [
    'cache policy',
    new Response('a{color:navy}', { headers: { 'X-Robots-Tag': 'noindex' } }),
    'assets must be immutable',
  ],
  ['indexing policy', new Response('a{color:navy}'), 'unexpected indexing policy'],
  ['authorization', new Response(null, { status: 401 }), 'did not serve'],
  ['server error', new Response(null, { status: 503 }), 'did not serve'],
])('fails staging immediately on %s', async (_, response, message) => {
  const { confirmAlias, save, verification } = verificationFixture('staging');
  const request = vi.fn(() => Promise.resolve(response));
  await expect(verification(request)).rejects.toThrow(message);
  expect(request).toHaveBeenCalledTimes(1);
  expect(confirmAlias).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledTimes(1);
  expect(save.mock.lastCall?.[0]).toBe('staging-verification-failed');
  expect(save.mock.lastCall?.[1].attempts).toBe(1);
});

function fixture(sizes: Record<string, number> = {}) {
  const workspace = mkdtempSync(join(tmpdir(), 'portfolio-vercel-'));
  workspaces.push(workspace);
  const dist = join(workspace, 'dist');
  mkdirSync(join(dist, 'profile'), { recursive: true });
  const repo = 'https://github.com/Yoruxyv/yoruxyv-portfolio-web';
  const pages = localizedUrls(new URL(productionUrl));
  const alternates = [...pages, { locale: 'x-default', url: productionUrl }]
    .map(
      ({ locale, url }) => `<link rel="alternate" hreflang="${locale}" href="${url}">`,
    )
    .join('');
  const pageSha256 = Object.fromEntries(
    pages.map(({ file, locale, path, url, image }) => {
      const source =
        `<html lang="${locale}"><link rel="canonical" href="${url}">${alternates}<meta property="og:image" content="${productionUrl}${image}?v=2">` +
        `<a href="${repo}/tree/${revision}">Source code</a><a href="${repo}/blob/${revision}/docs/licensing.md">License &amp; attribution</a>`;
      const html = Buffer.from(source.padEnd(sizes['/' + path] ?? source.length));
      if (path) mkdirSync(join(dist, path));
      writeFileSync(join(dist, file), html);
      writeFileSync(join(dist, image), image);
      return [file, sha256(html)];
    }),
  );
  const avatar = Buffer.from('avatar');
  const avatarSha256 = sha256(avatar);
  writeFileSync(join(dist, 'robots.txt'), 'robots.txt');
  writeFileSync(
    join(dist, 'sitemap.xml'),
    pages.map(({ url }) => `<loc>${url}</loc>`).join(''),
  );
  writeFileSync(join(dist, 'profile', avatarSha256 + '.webp'), avatar);
  const observedAt = new Date().toISOString();
  return {
    dist,
    directory: join(workspace, 'release'),
    second: join(workspace, 'repeat'),
    evidence: {
      contributionsObservedAt: observedAt,
      profileObservedAt: observedAt,
      activityObservedAt: observedAt,
      avatarSha256,
      pageSha256,
    },
  };
}

it('rejects unexpected source paths before creating the release directory', () => {
  const { dist, directory, evidence } = fixture();
  writeFileSync(join(dist, '.hidden'), 'unexpected');
  expect(() => packageRelease(dist, directory, revision, evidence)).toThrow(
    'Unexpected release path',
  );
  expect(existsSync(directory)).toBe(false);
});

it('rejects copied asset drift before committing the manifest', () => {
  const { dist, directory, evidence } = fixture();
  writeFileSync(join(dist, 'extra.css'), 'body{}');
  // Evidence is read after the copy. Change a same-size non-HTML asset at that boundary.
  const changed = {
    ...evidence,
    get avatarSha256() {
      writeFileSync(join(directory, vercelOutput, 'static/extra.css'), 'html{}');
      return evidence.avatarSha256;
    },
  };
  expect(() => packageRelease(dist, directory, revision, changed)).toThrow(
    'differs from the source',
  );
  expect(existsSync(join(directory, 'manifest.json'))).toBe(false);
});

it('packages the exact verified files with deterministic digests and detects drift', () => {
  const { dist, directory, second, evidence } = fixture();
  packageRelease(dist, directory, revision, evidence);
  packageRelease(dist, second, revision, evidence);
  expect(verifyRelease(directory, revision)).toEqual(verifyRelease(second, revision));
  expect(() => verifyRelease(directory, 'b'.repeat(40))).toThrow(
    'source and licensing at the verified revision',
  );
  writeFileSync(join(directory, vercelOutput, 'static/robots.txt'), 'unverified bytes');
  expect(() => verifyRelease(directory, revision)).toThrow(
    'manifest or payload changed',
  );
});

it('rejects stale data and a build replaced after verification', () => {
  const { dist, directory, second, evidence } = fixture();
  expect(() =>
    packageRelease(dist, directory, revision, {
      ...evidence,
      profileObservedAt: '2000-01-01T00:00:00Z',
    }),
  ).toThrow('stale');
  writeFileSync(join(dist, 'zh/index.html'), 'changed');
  expect(() => packageRelease(dist, second, revision, evidence)).toThrow(
    'verified build',
  );
});

it('requires an explicit, matching sitemap policy and keeps non-apex deployments non-indexable', () => {
  const { dist, directory, second, evidence } = fixture();
  expect(() => packageRelease(dist, directory, revision, evidence, true)).toThrow(
    'indexing policy',
  );
  writeFileSync(
    join(dist, 'robots.txt'),
    `User-agent: *\nDisallow:\nSitemap: ${productionUrl}sitemap.xml\n`,
  );
  packageRelease(dist, second, revision, evidence, true);
  expect(verifyRelease(second, revision).allowIndexing).toBe(true);
  expect(readFileSync(join(second, vercelOutput, 'config.json'), 'utf8')).toContain(
    '"missing":[{"type":"host"',
  );
});

it('confines the protection bypass to immutable deployment requests and detects failed staging', async () => {
  const { dist, directory, evidence } = fixture();
  packageRelease(dist, directory, revision, evidence);
  const release = verifyRelease(directory, revision);
  const request = vi.fn((url: URL, init: RequestInit) => {
    expect(init.redirect).toBe('error');
    expect(new Headers(init.headers).get('x-vercel-protection-bypass')).toBe(
      url.origin === new URL(productionUrl).origin ? null : 'fixture-bypass',
    );
    const path =
      localizedPages.find(({ path: route }) => '/' + route === url.pathname)?.file ??
      url.pathname.slice(1);
    return Promise.resolve(
      new Response(readFileSync(join(dist, path)), {
        headers: {
          'Content-Type': path.endsWith('.jpg') ? 'image/jpeg' : 'text/plain',
          'Cache-Control': path.startsWith('profile/')
            ? 'immutable'
            : 'must-revalidate',
          'X-Robots-Tag': 'noindex',
        },
      }),
    );
  });
  await smokeDeployment(
    'https://portfolio-immutable.vercel.app/',
    release,
    'fixture-bypass',
    request,
  );
  await smokeDeployment(productionUrl, release, 'fixture-bypass', request);
  await expect(
    smokeDeployment(
      productionUrl,
      { ...release, allowIndexing: true },
      undefined,
      request,
    ),
  ).rejects.toThrow('unexpected indexing policy');
  await expect(
    smokeDeployment('https://portfolio-immutable.vercel.app/', release, undefined, () =>
      Promise.resolve(new Response('', { status: 401 })),
    ),
  ).rejects.toThrow('did not serve');
  expect(() =>
    immutableDeploymentUrl('https://evil.vercel.app.example/?secret=1'),
  ).toThrow('Invalid immutable deployment URL');
});

it('keeps the main and PR entry points on one verification pipeline and gates promotion', () => {
  const workflow = z
    .object({
      on: z.object({
        push: z.object({ branches: z.array(z.string()) }),
        pull_request: z.object({}),
      }),
      jobs: z.object({
        vercel: z.object({
          needs: z.string(),
          environment: z.string(),
          if: z.string(),
        }),
      }),
    })
    .parse(parse(readFileSync('.github/workflows/quality.yml', 'utf8')));
  expect(workflow.on.push.branches).toEqual(['main']);
  expect(workflow.jobs.vercel.needs).toBe('verification');
  expect(workflow.jobs.vercel.environment).toBe('vercel-production');
  expect(workflow.jobs.vercel.if).toContain("vars.VERCEL_PUBLISH_ENABLED == 'true'");
  expect(workflow.jobs.vercel.if).toContain("needs.verification.result == 'success'");
});

it('hands off PR rendered coverage even when a subsequent quality result is red', () => {
  const workflow = z
    .object({
      jobs: z.object({
        site: z.object({
          steps: z.array(
            z.object({
              name: z.string().optional(),
              if: z.string().optional(),
            }),
          ),
        }),
      }),
    })
    .parse(parse(readFileSync('.github/workflows/verify.yml', 'utf8')));
  const step = workflow.jobs.site.steps.find(
    ({ name }) => name === 'Preserve rendered URL inventory',
  );
  expect(step?.if).toBe("${{ !cancelled() && steps.external.outcome == 'success' }}");
});

it('records the deployment behind the serving alias for rollback', () => {
  const alias = { deploymentId: 'dpl_previous', projectId: 'prj_portfolio' };
  expect(servingDeployment(alias, 'prj_portfolio')).toBe(alias.deploymentId);
  expect(() => servingDeployment(alias, 'prj_other')).toThrow(
    'no verifiable deployment',
  );
  expect(() =>
    servingDeployment({ ...alias, redirect: 'www.yoruxyv.dev' }, 'prj_portfolio'),
  ).toThrow('no verifiable deployment');
});
