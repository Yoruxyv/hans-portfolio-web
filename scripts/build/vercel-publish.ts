import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  assertFresh,
  object,
  productionUrl,
  releaseDirectory,
  sha256,
  verifyRelease,
} from './vercel-release.ts';

const receiptPath = '.quality/vercel-deployment.json';
const deploymentId = /^dpl_[a-z0-9]+$/i;
const apexHost = new URL(productionUrl).hostname;
const wwwHost = 'www.' + apexHost;

export function immutableDeploymentUrl(value: string) {
  const url = URL.parse(value);
  assert(
    url &&
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      url.port === '' &&
      url.pathname === '/' &&
      !url.search &&
      !url.hash &&
      /^[a-z0-9-]+\.vercel\.app$/.test(url.hostname),
    'Invalid immutable deployment URL.',
  );
  return url.href;
}

export async function smokeDeployment(
  url: string,
  release: ReturnType<typeof verifyRelease>,
  bypass?: string,
  request: (url: URL, options: RequestInit) => Promise<Response> = globalThis.fetch,
) {
  const origin = url === productionUrl ? productionUrl : immutableDeploymentUrl(url);
  const headers = new Headers();
  if (bypass && origin !== productionUrl)
    headers.set('x-vercel-protection-bypass', bypass);
  for (const file of release.files.filter(({ path }) => path.startsWith('static/'))) {
    const path = file.path.slice('static/'.length);
    const target = new URL(path === 'index.html' ? '/' : path, origin);
    const response = await request(target, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
    assert.equal(response.status, 200, `The deployment did not serve /${path}.`);
    const noindex = /\bnoindex\b/i.test(response.headers.get('x-robots-tag') ?? '');
    assert.equal(
      noindex,
      origin !== productionUrl || !release.allowIndexing,
      `The deployment returned an unexpected indexing policy for /${path}.`,
    );
    const bytes = new Uint8Array(await response.arrayBuffer());
    assert.equal(bytes.length, file.bytes, `Deployed size differs for /${path}.`);
    assert.equal(sha256(bytes), file.sha256, `Deployed bytes differ for /${path}.`);
    if (path === 'social-card.jpg')
      assert(
        response.headers.get('content-type')?.startsWith('image/jpeg'),
        'The social card must be image/jpeg.',
      );
    if (path.startsWith('_astro/') || path.startsWith('profile/'))
      assert(
        response.headers.get('cache-control')?.includes('immutable'),
        'Fingerprinted assets must be immutable.',
      );
    if (['index.html', 'robots.txt', 'sitemap.xml', 'social-card.jpg'].includes(path))
      assert(
        response.headers.get('cache-control')?.includes('must-revalidate'),
        'Unversioned release files must revalidate.',
      );
  }
}

async function api(base: string, path: string, token: string) {
  const response = await fetch(base + path, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
  });
  assert(response.ok, `Release API request failed (HTTP ${response.status}).`);
  return object(await response.json());
}

async function verifyDomains() {
  for (const path of ['', 'social-card.jpg']) {
    const response = await fetch(`https://${wwwHost}/${path}`, {
      redirect: 'manual',
      signal: AbortSignal.timeout(15_000),
    });
    await response.body?.cancel();
    assert(
      [301, 308].includes(response.status) &&
        response.headers.get('location') === productionUrl + path,
      'Configure www to permanently redirect to the HTTPS apex and preserve paths before promoting.',
    );
  }
  const apex = await fetch(productionUrl, {
    redirect: 'manual',
    signal: AbortSignal.timeout(15_000),
  });
  await apex.body?.cancel();
  assert.equal(
    apex.status,
    200,
    'The apex must serve the current production deployment before promotion.',
  );
}

export function servingDeployment(alias: Record<string, unknown>, project: string) {
  const id = alias['deploymentId'];
  assert(
    alias['projectId'] === project &&
      !alias['redirect'] &&
      typeof id === 'string' &&
      deploymentId.test(id),
    'The production alias has no verifiable deployment in this project.',
  );
  return id;
}

function cli(args: string[], token: string, project: string, owner: string) {
  const executable = process.env.VERCEL_CLI_PATH;
  assert(executable, 'The pinned Vercel CLI is unavailable.');
  const result = spawnSync(
    process.execPath,
    [executable, ...args, '--token', token, '--cwd', releaseDirectory],
    {
      encoding: 'utf8',
      timeout: 300_000,
      env: {
        PATH: process.env.PATH,
        HOME: process.env.HOME,
        CI: '1',
        VERCEL_PROJECT_ID: project,
        VERCEL_ORG_ID: owner,
        VERCEL_TELEMETRY_DISABLED: '1',
      },
    },
  );
  assert(
    !result.error && result.status === 0,
    'Vercel CLI failed. Inspect the Vercel deployment dashboard for details.',
  );
  return result.stdout.trim();
}

async function publish() {
  const {
    VERCEL_TOKEN: token,
    VERCEL_PROJECT_ID: project,
    VERCEL_ORG_ID: owner,
    GITHUB_TOKEN: githubToken,
    GITHUB_SHA: revision,
    GITHUB_REPOSITORY: repo,
  } = process.env;
  assert(
    token && project && owner && githubToken && revision && repo,
    'Production release configuration is incomplete.',
  );
  assert(
    /^prj_[a-z0-9]+$/i.test(project) && /^(?:team_)?[a-z0-9]+$/i.test(owner),
    'The Vercel project or owner ID is invalid.',
  );
  assert.equal(
    process.env.GITHUB_REF,
    'refs/heads/main',
    'The production job requires main.',
  );
  const release = verifyRelease(releaseDirectory, revision);
  const scope = owner.startsWith('team_') ? '?teamId=' + encodeURIComponent(owner) : '';
  const vercel = (path: string) => api('https://api.vercel.com', path + scope, token);
  const promote = process.env.PROMOTE_PRODUCTION === 'true';
  const productionAlias = '/v4/aliases/' + apexHost;
  const apex = await vercel(productionAlias);
  const servingAlias =
    !promote && apex['redirect'] === wwwHost
      ? '/v4/aliases/' + wwwHost
      : productionAlias;
  const previous = servingDeployment(
    servingAlias === productionAlias ? apex : await vercel(servingAlias),
    project,
  );
  const url = immutableDeploymentUrl(
    cli(
      [
        'deploy',
        '--prebuilt',
        '--prod',
        '--skip-domain',
        '--yes',
        '--meta',
        'sourceRevision=' + revision,
        '--meta',
        'releaseManifestSha256=' + release.manifestSha256,
      ],
      token,
      project,
      owner,
    ),
  );
  const staged = await vercel('/v13/deployments/' + new URL(url).hostname);
  const id = staged['id'];
  assert(
    typeof id === 'string' &&
      deploymentId.test(id) &&
      staged['projectId'] === project &&
      staged['readyState'] === 'READY' &&
      staged['target'] === 'production' &&
      object(staged['meta'])['releaseManifestSha256'] === release.manifestSha256 &&
      object(staged['meta'])['sourceRevision'] === revision,
    'The staged deployment identity does not match the release.',
  );
  const receipt = {
    revision,
    manifestSha256: release.manifestSha256,
    observations: release.observations,
    allowIndexing: release.allowIndexing,
    deploymentId: id,
    deploymentUrl: url,
    previousProductionId: previous,
  };
  const save = (state: string) => {
    writeFileSync(receiptPath, JSON.stringify({ ...receipt, state }, null, 2) + '\n');
  };
  save('staged');
  await smokeDeployment(url, release, process.env.VERCEL_AUTOMATION_BYPASS_SECRET);
  assert.equal(
    servingDeployment(await vercel(servingAlias), project),
    previous,
    'The production domain moved while staging. Inspect both deployments before proceeding.',
  );
  save('staging-verified');
  console.log(`Verified staged deployment ${id} at ${url}.`);
  if (!promote) return;

  await verifyDomains();
  const current = await vercel('/v9/projects/' + project);
  assert.equal(
    current['autoAssignCustomDomains'],
    false,
    'Disable automatic production domain assignment in Vercel before promoting.',
  );
  assert.equal(
    current['commandForIgnoringBuildStep'],
    'test "$VERCEL_ENV" = production',
    'Set the production-only Ignored Build Step in Vercel before promoting.',
  );
  assert.equal(
    servingDeployment(await vercel(productionAlias), project),
    previous,
    'The production domain moved after verification.',
  );
  const main = await api(
    'https://api.github.com',
    `/repos/${repo}/git/ref/heads/main`,
    githubToken,
  );
  assert.equal(
    object(main['object'])['sha'],
    revision,
    'Main moved after verification.',
  );
  assertFresh(release.observations);
  save('promotion-requested');
  cli(['promote', id, '--yes'], token, project, owner);
  save('promoted');
  assert.equal(
    servingDeployment(await vercel(productionAlias), project),
    id,
    'The production domain does not point to the verified deployment.',
  );
  await smokeDeployment(productionUrl, release);
  save('production-verified');
  console.log(
    `Verified production deployment ${id}. Previous deployment ${receipt.previousProductionId}.`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await publish();
  } catch (error) {
    // Child output, fetch errors and assertion values may include credentials or protected URLs.
    console.error(
      error instanceof assert.AssertionError
        ? error.message
        : 'Deployment verification failed. Inspect the deployment dashboard and saved receipt.',
    );
    process.exitCode = 1;
  }
}
