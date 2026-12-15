// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import '@/projects/definition';
import { summarize } from '@/contributions/model';
import { createClient, GitHubError } from '../client';
import { publishSnapshot } from './publish';
import { synchronize } from './synchronize';

const destination = fileURLToPath(
  new URL('../../../src/contributions/live.json', import.meta.url),
);

const reportPath = process.env.PORTFOLIO_SYNC_REPORT;
const started = performance.now();
const requests: { status: number; rate: Record<string, string> }[] = [];
const waitsMs: number[] = [];
const rateHeaders = [
  'x-ratelimit-resource',
  'x-ratelimit-limit',
  'x-ratelimit-remaining',
  'x-ratelimit-used',
  'x-ratelimit-reset',
  'retry-after',
];
const observedFetch: typeof fetch = async (input, init) => {
  try {
    const response = await fetch(input, init);
    const rate = Object.fromEntries(
      rateHeaders.flatMap((key) => {
        const value = response.headers.get(key);
        return value === null ? [] : [[key, value]];
      }),
    );
    requests.push({ status: response.status, rate });
    return response;
  } catch (error) {
    requests.push({ status: 0, rate: {} });
    throw error;
  }
};
let acquisition: object | undefined;

try {
  const token = process.env.GH_TOKEN;
  const client = createClient({
    ...(token ? { token } : {}),
    ...(reportPath
      ? {
          fetch: observedFetch,
          sleep: async (ms) => {
            waitsMs.push(ms);
            await sleep(ms);
          },
        }
      : {}),
  });
  const snapshot = await publishSnapshot(destination, async () => synchronize(client));
  acquisition = {
    ...snapshot.validation,
    ...summarize(snapshot.repositories),
    observedAt: snapshot.observedAt,
  };
  console.log(
    `GitHub refresh verified. Wrote ${snapshot.repositories.length} qualifying repositories.`,
  );
} catch (error) {
  console.error(
    error instanceof GitHubError
      ? error.message
      : 'Contribution refresh failed validation or could not write its snapshot.',
  );
  process.exitCode = 1;
} finally {
  if (reportPath) {
    await writeFile(
      reportPath,
      JSON.stringify({
        authenticated: Boolean(process.env.GH_TOKEN),
        elapsedMs: Math.round(performance.now() - started),
        acquisition,
        requests,
        waitsMs,
      }),
    );
  }
}
