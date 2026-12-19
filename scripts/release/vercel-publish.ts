// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import assert from 'node:assert/strict';
import { localizedPages } from '#portfolio-site';
import { spawnSync } from 'node:child_process';
import { renameSync, writeFileSync } from 'node:fs';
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
const immutableHost = /^[a-z0-9-]+\.vercel\.app$/;
const apexHost = new URL(productionUrl).hostname;
const wwwHost = 'www.' + apexHost;
const verificationDeadline = 45_000;
const retryDelays = [0, 2_000, 5_000, 10_000];
const fingerprintedAsset =
  /^\/(?:_astro\/[\w.-]+\.[\w-]{8}\.[a-z\d]+|profile\/[a-f\d]{64}\.webp)$/;

type PreviousPage = 'matched' | 'different' | 'invalid-identity' | 'unavailable';
type AssetDiagnostics = {
  path: string;
  status: number | null;
  timestamp: string;
  vercelId: string | null;
  vercelCache: string | null;
  mismatch?: {
    expectedBytes: number;
    actualBytes: number;
    expectedSha256: string;
    actualSha256: string;
    previousPage?: PreviousPage;
  };
};

function canRetryAsset(asset?: AssetDiagnostics) {
  return (
    (asset?.status === 404 && fingerprintedAsset.test(asset.path)) ||
    asset?.mismatch?.previousPage === 'matched'
  );
}

class AssetVerificationError extends Error {
  readonly diagnostics: AssetDiagnostics;

  constructor(message: string, diagnostics: AssetDiagnostics) {
    super(message);
    this.diagnostics = diagnostics;
  }
}

type DeploymentRequest = (url: URL, options: RequestInit) => Promise<Response>;
type Release = ReturnType<typeof verifyRelease>;
type PreviousProduction = {
  id: string;
  project: string;
  lookup: (signal: AbortSignal) => Promise<Record<string, unknown>>;
  bypass?: string | undefined;
};

type VerificationFailure = {
  attempt: number;
  phase: 'identity' | 'alias' | 'assets';
  timestamp: string;
} & Partial<AssetDiagnostics>;

type Verification = {
  attempts: number;
  failures: VerificationFailure[];
  deadlineExceeded: boolean;
};

const verificationStates = {
  staging: ['staged', 'staging-verified', 'staging-verification-failed'],
  production: ['promoted', 'production-verified', 'production-verification-failed'],
} as const;
type VerificationState =
  (typeof verificationStates)[keyof typeof verificationStates][number];
type ReceiptState = 'promotion-requested' | VerificationState;
type DeploymentCheck = (signal: AbortSignal) => Promise<void>;

function requestSignal(timeout: number, deadline?: AbortSignal) {
  const signal = AbortSignal.timeout(timeout);
  return deadline ? AbortSignal.any([deadline, signal]) : signal;
}

/** Validate the deployment origin before using a preview credential. */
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
      immutableHost.test(url.hostname),
    'Invalid immutable deployment URL.',
  );
  return url.href;
}

// Both required directives are bare flags. A quoted extension can itself contain
// commas or escaped quotes, so only split at commas outside a quoted value.
function hasCacheFlag(headers: Headers, flag: 'immutable' | 'must-revalidate') {
  const field = headers.get('cache-control') ?? '';
  // RFC 9110 §5.6.3 permits only space and horizontal tab around a directive.
  const required = new RegExp(`^[ \t]*${flag}[ \t]*$`, 'i');
  let start = 0;
  let quoted = false;
  for (let i = 0; i <= field.length; i++) {
    if (quoted && field[i] === '\\') i++;
    else if (field[i] === '"') quoted = !quoted;
    else if (!quoted && (field[i] === ',' || i === field.length)) {
      if (required.test(field.slice(start, i))) return true;
      start = i + 1;
    }
  }
  return false;
}

async function verifyAssetResponse(
  path: string,
  file: Release['files'][number],
  response: Response,
  expectedNoindex: boolean,
) {
  assert.equal(response.status, 200, `The deployment did not serve /${path}.`);
  const noindex = /\bnoindex\b/i.test(response.headers.get('x-robots-tag') ?? '');
  assert.equal(
    noindex,
    expectedNoindex,
    `The deployment returned an unexpected indexing policy for /${path}.`,
  );
  if (
    localizedPages.some(({ file, image }) => file === path || image === path) ||
    ['robots.txt', 'sitemap.xml'].includes(path)
  )
    assert(
      hasCacheFlag(response.headers, 'must-revalidate'),
      'Unversioned release files must revalidate.',
    );
  const bytes = new Uint8Array(await response.arrayBuffer());
  const digest = sha256(bytes);
  if (bytes.length !== file.bytes || digest !== file.sha256) {
    return {
      expectedBytes: file.bytes,
      actualBytes: bytes.length,
      expectedSha256: file.sha256,
      actualSha256: digest,
    };
  }
  if (localizedPages.some(({ image }) => image === path))
    assert(
      response.headers.get('content-type')?.startsWith('image/jpeg'),
      'The social card must be image/jpeg.',
    );
  if (path.startsWith('_astro/') || path.startsWith('profile/'))
    assert(
      hasCacheFlag(response.headers, 'immutable'),
      'Fingerprinted assets must be immutable.',
    );
  return undefined;
}

function assetDiagnostics(path: string, response?: Response): AssetDiagnostics {
  const vercelId = response?.headers.get('x-vercel-id') ?? '';
  const vercelCache = response?.headers.get('x-vercel-cache') ?? '';
  return {
    path,
    status: response?.status ?? null,
    timestamp: new Date().toISOString(),
    vercelId: /^(?:[a-z]{3}\d+::)+[a-z\d-]{1,100}$/.test(vercelId) ? vercelId : null,
    vercelCache: /^(?:HIT|MISS|STALE|BYPASS|REVALIDATED|PRERENDER)$/.test(vercelCache)
      ? vercelCache
      : null,
  };
}

// An alias can already point to the new ID while one edge still serves the
// previous page. Resolve only the recorded rollback ID, never a response header.
async function comparePreviousPage(
  previous: PreviousProduction,
  release: Release,
  path: string,
  mismatch: NonNullable<AssetDiagnostics['mismatch']>,
  request: DeploymentRequest,
  signal: AbortSignal,
): Promise<PreviousPage> {
  signal.throwIfAborted();
  const deployment = await previous.lookup(signal);
  const meta = object(deployment['meta']);
  const revision = meta['sourceRevision'];
  const manifest = meta['releaseManifestSha256'];
  const host = deployment['url'];
  if (
    deployment['id'] !== previous.id ||
    deployment['projectId'] !== previous.project ||
    deployment['readyState'] !== 'READY' ||
    deployment['target'] !== 'production' ||
    typeof revision !== 'string' ||
    !/^[a-f0-9]{40}$/.test(revision) ||
    typeof manifest !== 'string' ||
    !/^[a-f0-9]{64}$/.test(manifest) ||
    manifest === release.manifestSha256 ||
    typeof host !== 'string' ||
    !immutableHost.test(host)
  )
    return 'invalid-identity';
  signal.throwIfAborted();
  const headers = new Headers();
  if (previous.bypass) headers.set('x-vercel-protection-bypass', previous.bypass);
  const response = await request(new URL(path, 'https://' + host), {
    headers,
    redirect: 'error',
    signal: requestSignal(15_000, signal),
  });
  if (
    response.status !== 200 ||
    !hasCacheFlag(response.headers, 'must-revalidate') ||
    !/\bnoindex\b/i.test(response.headers.get('x-robots-tag') ?? '')
  ) {
    await response.body?.cancel();
    return 'unavailable';
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  if (
    !bytes.includes(
      `href="https://github.com/Yoruxyv/yoruxyv-portfolio-web/tree/${revision}"`,
    )
  )
    return 'invalid-identity';
  return bytes.length === mismatch.actualBytes &&
    sha256(bytes) === mismatch.actualSha256
    ? 'matched'
    : 'different';
}

// Drain the batch first. A known terminal failure takes precedence over any
// propagation evidence, even when a different response arrives earlier.
async function checkBatchFailures(
  failures: AssetVerificationError[],
  previous: PreviousProduction | undefined,
  release: Release,
  request: DeploymentRequest,
  deadline?: AbortSignal,
) {
  const first = failures[0];
  if (!first) return;
  const errors = failures.filter(({ diagnostics }) => !canRetryAsset(diagnostics));
  const failure = errors[0] ?? first;
  if (!previous || !deadline || !errors.length) throw failure;
  const terminal = errors.find(
    ({ diagnostics: asset }) =>
      !asset.mismatch ||
      asset.vercelCache !== 'HIT' ||
      !localizedPages.some(({ path }) => '/' + path === asset.path),
  );
  if (terminal) throw terminal;
  for (const error of errors) {
    const { path, mismatch } = error.diagnostics;
    if (!mismatch) throw error;
    // A failed comparison preserves the original integrity failure. Provider
    // errors, protected URLs and response bodies must stay out of diagnostics.
    mismatch.previousPage = await comparePreviousPage(
      previous,
      release,
      path,
      mismatch,
      request,
      deadline,
    ).catch(() => 'unavailable' as const);
    if (mismatch.previousPage !== 'matched') throw error;
  }
  throw failure;
}

/**
 * Verify each manifest-listed static response against the release.
 * @param url - Production root or validated immutable deployment URL.
 * @param bypass - Optional preview credential omitted on production requests.
 * @param request - Transport for checking responses without following redirects.
 * @param deadline - Phase cancellation signal shared across requests.
 * @param previous - Recorded rollback target for post-promotion comparisons only.
 * @throws On transport, content or indexing policy failure. Retry belongs to the phase.
 */
export async function smokeDeployment(
  url: string,
  release: Release,
  bypass?: string,
  request: DeploymentRequest = globalThis.fetch,
  deadline?: AbortSignal,
  previous?: PreviousProduction,
) {
  const origin = url === productionUrl ? productionUrl : immutableDeploymentUrl(url);
  const expectedNoindex = origin !== productionUrl || !release.allowIndexing;
  const headers = new Headers();
  if (bypass && origin !== productionUrl)
    headers.set('x-vercel-protection-bypass', bypass);
  const assets = release.files.filter(({ path }) => path.startsWith('static/'));
  const verify = async (file: (typeof assets)[number]) => {
    const path = file.path.slice('static/'.length);
    const page = localizedPages.find(({ file }) => file === path);
    const target = new URL(page?.path ?? path, origin);
    let response: Response | undefined;
    try {
      deadline?.throwIfAborted();
      response = await request(target, {
        headers,
        redirect: 'error',
        signal: requestSignal(15_000, deadline),
      });
      const mismatch = await verifyAssetResponse(path, file, response, expectedNoindex);
      if (!mismatch) return undefined;
      const diagnostics = assetDiagnostics(target.pathname, response);
      diagnostics.mismatch = mismatch;
      const difference =
        mismatch.actualBytes === file.bytes ? 'bytes differ' : 'size differs';
      return new AssetVerificationError(
        `Deployed ${difference} for /${path}.`,
        diagnostics,
      );
    } catch (error) {
      if (response && !response.bodyUsed)
        await response.body?.cancel().catch(() => undefined);
      return new AssetVerificationError(
        error instanceof assert.AssertionError
          ? error.message
          : `Unable to verify ${target.pathname}.`,
        assetDiagnostics(target.pathname, response),
      );
    }
  };

  // Fail closed on the first access check, then drain at most four reads at a
  // time. No request may overlap a retry or the final alias check.
  for (let start = 0; start < assets.length;) {
    const batch = assets.slice(start, start + (start ? 4 : 1));
    const failures = (await Promise.all(batch.map(verify))).filter(
      (failure) => failure !== undefined,
    );
    await checkBatchFailures(
      failures,
      origin === productionUrl ? previous : undefined,
      release,
      request,
      deadline,
    );
    start += batch.length;
  }
}

/**
 * Check one staging or production URL against its release under a 45-second deadline.
 * The optional identity callback runs before each pass. Alias checks bracket
 * the asset requests. All checks must respect the shared cancellation signal.
 * The save callback records pending retries and the terminal outcome.
 * @throws After an ineligible failure, exhausted propagation retries
 * or expiry. Callers must stop promotion when verification rejects.
 */
export async function verifyDeployment({
  url,
  release,
  bypass,
  confirmIdentity,
  confirmAlias,
  save,
  request,
  previous,
}: {
  url: string;
  release: Release;
  bypass?: string | undefined;
  confirmIdentity?: DeploymentCheck | undefined;
  confirmAlias: DeploymentCheck;
  save: (state: VerificationState, verification: Verification) => void;
  request?: DeploymentRequest | undefined;
  previous?: PreviousProduction | undefined;
}) {
  const production = url === productionUrl;
  const name = production ? 'Production' : 'Staging';
  const [pending, verified, failed] =
    verificationStates[production ? 'production' : 'staging'];
  const deadlineMessage = `${name} verification could not complete within 45 seconds.`;
  const controller = new AbortController();
  const { signal } = controller;
  const expiresAt = performance.now() + verificationDeadline;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(deadlineMessage));
    }, verificationDeadline);
  });
  const expired = () => signal.aborted || performance.now() >= expiresAt;
  const failures: VerificationFailure[] = [];
  let attempts = 0;
  let deadlineExceeded = false;
  const checkDeadline = (delay = 0) => {
    deadlineExceeded = expired() || delay >= expiresAt - performance.now();
    assert(!deadlineExceeded, deadlineMessage);
  };
  const record = (state: VerificationState) => {
    save(state, { attempts, failures: [...failures], deadlineExceeded });
  };
  try {
    for (const delay of retryDelays) {
      checkDeadline(delay);
      if (delay)
        await Promise.race([
          new Promise<void>((resolve) => setTimeout(resolve, delay)),
          deadline,
        ]);
      checkDeadline();
      attempts++;
      let phase: VerificationFailure['phase'] = 'identity';
      const verifyPass = async () => {
        if (confirmIdentity) {
          await confirmIdentity(signal);
          checkDeadline();
        }
        phase = 'alias';
        await confirmAlias(signal);
        checkDeadline();
        phase = 'assets';
        await smokeDeployment(url, release, bypass, request, signal, previous);
        checkDeadline();
        phase = 'alias';
        await confirmAlias(signal);
        checkDeadline();
      };
      try {
        await Promise.race([verifyPass(), deadline]);
      } catch (error) {
        const asset =
          error instanceof AssetVerificationError ? error.diagnostics : undefined;
        const failure = {
          attempt: attempts,
          phase,
          timestamp: new Date().toISOString(),
          ...asset,
        };
        failures.push(failure);
        console.warn(`${name} verification failure`, JSON.stringify(failure));
        checkDeadline();
        if (attempts === retryDelays.length || !canRetryAsset(asset)) throw error;
        record(pending);
        continue;
      }
      record(verified);
      return;
    }
  } catch (error) {
    deadlineExceeded ||= expired();
    record(failed);
    assert(!deadlineExceeded, deadlineMessage);
    throw error;
  } finally {
    controller.abort();
    clearTimeout(timer);
  }
}

async function api(base: string, path: string, token: string, deadline?: AbortSignal) {
  const response = await fetch(base + path, {
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' },
    redirect: 'error',
    signal: requestSignal(20_000, deadline),
  });
  assert(response.ok, `Release API request failed (HTTP ${response.status}).`);
  return object(await response.json());
}

async function verifyDomains() {
  for (const path of localizedPages.flatMap(({ path, image }) => [path, image])) {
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

/** Return the serving deployment ID only for a direct alias in the expected project. */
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
  const vercel = (path: string, deadline?: AbortSignal) =>
    api('https://api.vercel.com', path + scope, token, deadline);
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
  let id: string | undefined;
  const checks: { stagingVerification?: Verification; verification?: Verification } =
    {};
  const receipt = {
    revision,
    manifestSha256: release.manifestSha256,
    observations: release.observations,
    allowIndexing: release.allowIndexing,
    deploymentUrl: url,
    previousProductionId: previous,
  };
  const save = (state: ReceiptState) => {
    const temporary = receiptPath + '.tmp';
    writeFileSync(
      temporary,
      JSON.stringify({ ...receipt, deploymentId: id, state, ...checks }, null, 2) +
        '\n',
    );
    renameSync(temporary, receiptPath);
  };
  save('staged');
  await verifyDeployment({
    url,
    release,
    bypass: process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
    confirmIdentity: async (signal) => {
      const staged = await vercel('/v13/deployments/' + new URL(url).hostname, signal);
      signal.throwIfAborted();
      const found = staged['id'];
      const metadata = object(staged['meta']);
      assert(
        typeof found === 'string' &&
          deploymentId.test(found) &&
          (id === undefined || found === id) &&
          staged['projectId'] === project &&
          staged['readyState'] === 'READY' &&
          staged['target'] === 'production' &&
          metadata['releaseManifestSha256'] === release.manifestSha256 &&
          metadata['sourceRevision'] === revision,
        'The staged deployment identity does not match the release.',
      );
      if (id === undefined) {
        id = found;
        save('staged');
      }
    },
    confirmAlias: async (signal) => {
      assert.equal(
        servingDeployment(await vercel(servingAlias, signal), project),
        previous,
        'The production domain moved while staging. Inspect both deployments before proceeding.',
      );
    },
    save: (state, result) => {
      checks.stagingVerification = result;
      save(state);
    },
  });
  assert(id, 'The staged deployment identity is unavailable.');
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
  await verifyDeployment({
    url: productionUrl,
    release,
    previous: {
      id: previous,
      project,
      lookup: (signal) => vercel('/v13/deployments/' + previous, signal),
      bypass: process.env.VERCEL_AUTOMATION_BYPASS_SECRET,
    },
    confirmAlias: async (signal) => {
      assert.equal(
        servingDeployment(await vercel(productionAlias, signal), project),
        id,
        'The production domain does not point to the verified deployment.',
      );
    },
    save: (state, result) => {
      checks.verification = result;
      save(state);
    },
  });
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
      error instanceof assert.AssertionError || error instanceof AssetVerificationError
        ? error.message
        : 'Deployment verification failed. Inspect the deployment dashboard and saved receipt.',
    );
    process.exitCode = 1;
  }
}
