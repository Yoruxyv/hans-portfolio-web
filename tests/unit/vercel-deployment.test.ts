import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { z } from 'zod';
import {
  immutableDeploymentUrl,
  servingDeployment,
  smokeDeployment,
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
  for (const path of workspaces.splice(0))
    rmSync(path, { recursive: true, force: true });
});

function fixture() {
  const workspace = mkdtempSync(join(tmpdir(), 'portfolio-vercel-'));
  workspaces.push(workspace);
  const dist = join(workspace, 'dist');
  mkdirSync(join(dist, 'profile'), { recursive: true });
  const repo = 'https://github.com/Yoruxyv/hans-portfolio-web';
  const html = Buffer.from(
    `<link rel="canonical" href="${productionUrl}">` +
      `<a href="${repo}/tree/${revision}">Source code</a>` +
      `<a href="${repo}/blob/${revision}/docs/licensing.md">License &amp; attribution</a>`,
  );
  const avatar = Buffer.from('avatar');
  const avatarSha256 = sha256(avatar);
  writeFileSync(join(dist, 'index.html'), html);
  for (const name of ['social-card.jpg', 'robots.txt', 'sitemap.xml'])
    writeFileSync(join(dist, name), name);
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
      htmlSha256: sha256(html),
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
  writeFileSync(join(dist, 'index.html'), 'changed');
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
    const path = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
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
