import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
  verifyProduction,
} from '../../scripts/build/vercel-publish';
import {
  packageRelease,
  productionUrl,
  sha256,
  vercelOutput,
  verifyRelease,
} from '../../scripts/build/vercel-release';

const revision = 'a'.repeat(40);
const workspaces: string[] = [];
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  for (const path of workspaces.splice(0))
    rmSync(path, { recursive: true, force: true });
});

function productionFixture() {
  const { dist, directory, evidence } = fixture();
  packageRelease(dist, directory, revision, evidence);
  const release = verifyRelease(directory, revision);
  const avatar = `/profile/${release.avatarSha256}.webp`;
  const confirmAlias = vi
    .fn<Parameters<typeof verifyProduction>[1]>()
    .mockResolvedValue(undefined);
  const save = vi.fn<Parameters<typeof verifyProduction>[2]>();
  const respond = (url: URL) => {
    const file =
      localizedPages.find(({ path }) => '/' + path === url.pathname)?.file ??
      url.pathname.slice(1);
    return new Response(readFileSync(join(dist, file)), {
      headers: {
        'Content-Type': file.endsWith('.jpg') ? 'image/jpeg' : 'text/plain',
        'Cache-Control': url.pathname === avatar ? 'immutable' : 'must-revalidate',
        'X-Robots-Tag': 'noindex',
      },
    });
  };
  const verification = (request: Parameters<typeof verifyProduction>[3]) =>
    verifyProduction(release, confirmAlias, save, request);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  return { avatar, confirmAlias, save, respond, verification };
}

it('recovers from an asset 404 with a fresh, complete apex pass', async () => {
  const now = new Date('2026-12-11T03:16:11Z');
  vi.useFakeTimers({ now });
  const { avatar, confirmAlias, save, respond, verification } = productionFixture();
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
  const { avatar, save, respond, verification } = productionFixture();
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
  const { avatar, confirmAlias, save, respond, verification } = productionFixture();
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
  const { avatar, confirmAlias, save, respond, verification } = productionFixture();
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
  const { avatar, confirmAlias, save, respond, verification } = productionFixture();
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

function fixture() {
  const workspace = mkdtempSync(join(tmpdir(), 'portfolio-vercel-'));
  workspaces.push(workspace);
  const dist = join(workspace, 'dist');
  mkdirSync(join(dist, 'profile'), { recursive: true });
  const repo = 'https://github.com/Yoruxyv/hans-portfolio-web';
  const pages = localizedUrls(new URL(productionUrl));
  const alternates = [...pages, { locale: 'x-default', url: productionUrl }]
    .map(
      ({ locale, url }) => `<link rel="alternate" hreflang="${locale}" href="${url}">`,
    )
    .join('');
  const pageSha256 = Object.fromEntries(
    pages.map(({ file, locale, path, url, image }) => {
      const html = Buffer.from(
        `<html lang="${locale}"><link rel="canonical" href="${url}">${alternates}<meta property="og:image" content="${productionUrl}${image}?v=2">` +
          `<a href="${repo}/tree/${revision}">Source code</a><a href="${repo}/blob/${revision}/docs/licensing.md">License &amp; attribution</a>`,
      );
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
