// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { ZodType } from 'zod';
import { apiVersion } from '@/contributions/model';

const origin = 'https://api.github.com';
const defaultSleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Report an acquisition failure without embedding the API response body. */
export class GitHubError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GitHubError';
  }
}

type Options = {
  token?: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
  now?: () => number;
};

function advertisedRetryDelay(response: Response, now: number): number | undefined {
  const retry = response.headers.get('retry-after');
  const reset = response.headers.get('x-ratelimit-reset');
  if (retry !== null) {
    const seconds = Number(retry);
    return Math.max(
      0,
      Number.isFinite(seconds) ? seconds * 1000 : Date.parse(retry) - now,
    );
  }
  if (response.headers.get('x-ratelimit-remaining') === '0' && reset !== null) {
    return Math.max(0, Number(reset) * 1000 - now + 1000);
  }
  return undefined;
}

async function retryDelay(response: Response, fallback: number, now: number) {
  const advertised = advertisedRetryDelay(response, now);
  if (advertised !== undefined) {
    return advertised <= 65_000 ? advertised : undefined;
  }
  if (response.status === 403 || response.status === 429) {
    const body: unknown = await response
      .clone()
      .json()
      .catch(() => null);
    if (
      body &&
      typeof body === 'object' &&
      'message' in body &&
      typeof body.message === 'string' &&
      /secondary rate limit/i.test(body.message)
    ) {
      // Without server timing, GitHub requires at least one minute of backoff.
      return fallback * 60;
    }
  }
  if (response.status === 429 || response.status >= 500) return fallback;
  return undefined;
}

/**
 * Create a schema-validating GitHub reader with bounded attempts.
 * @param options - Optional token, transport, clock and sleep. timeoutMs applies per attempt.
 * @returns A reader taking an API path, response schema and safe diagnostic label.
 * Keep credentials out of the label. Failures omit response bodies and headers.
 */
export function createClient(options: Options = {}) {
  const fetcher = options.fetch ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? Date.now;
  const headers = new Headers({
    accept: 'application/vnd.github+json',
    'x-github-api-version': apiVersion,
  });
  if (options.token) headers.set('authorization', `Bearer ${options.token}`);

  async function request(url: URL, signal: AbortSignal): Promise<Response> {
    for (let redirects = 0; redirects <= 3; redirects++) {
      const response = await fetcher(url, { headers, signal, redirect: 'manual' });
      if (![301, 302, 307, 308].includes(response.status)) return response;
      const location = response.headers.get('location');
      await response.body?.cancel();
      if (!location)
        throw new GitHubError('GitHub returned a redirect without a destination.');
      url = new URL(location, url);
      if (url.origin !== origin || url.username || url.password)
        throw new GitHubError('GitHub returned an untrusted redirect.');
    }
    throw new GitHubError('GitHub exceeded the redirect limit.');
  }

  async function validatedBody<T>(
    response: Response,
    schema: ZodType<T>,
    phase: string,
    pagination?: { hasNext: boolean },
  ) {
    const value: unknown = await response.json();
    const validated = schema.safeParse(value);
    if (!validated.success)
      throw new GitHubError(`${phase}: unexpected GitHub response fields.`);
    // Report pagination without handing callers an API-provided request URL.
    if (pagination)
      pagination.hasNext = /;\s*rel="next"/i.test(response.headers.get('link') ?? '');
    return validated.data;
  }

  return async function get<T>(
    path: string,
    schema: ZodType<T>,
    phase: string,
    pagination?: { hasNext: boolean },
  ): Promise<T> {
    const url = new URL(path, origin);
    if (url.origin !== origin || url.username || url.password)
      throw new GitHubError('Untrusted GitHub API endpoint.');
    for (let attempt = 0; attempt < 3; attempt++) {
      const backoff = 1000 * 2 ** attempt;
      let delay = backoff;
      try {
        const response = await request(
          url,
          AbortSignal.timeout(options.timeoutMs ?? 15_000),
        );
        if (response.ok)
          return await validatedBody(response, schema, phase, pagination);
        const retry = await retryDelay(response, backoff, now());
        await response.body?.cancel();
        if (retry === undefined || !Number.isFinite(retry) || attempt === 2) {
          throw new GitHubError(
            `${phase}: GitHub HTTP ${response.status}. Check access and quota, then retry.`,
          );
        }
        delay = retry;
      } catch (error) {
        if (error instanceof GitHubError) throw error;
        if (attempt === 2)
          throw new GitHubError(
            `${phase}: request timed out, failed, or returned invalid JSON after 3 attempts.`,
          );
      }
      await sleep(delay);
    }
    throw new GitHubError(`${phase}: retry limit exceeded.`);
  };
}
export type Client = ReturnType<typeof createClient>;
