// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { freshObservation } from '@/shared/freshness';
import historical from './historical.json';
import { orderRepositories, snapshotSchema } from './model';

/**
 * Read a contribution snapshot and return repositories and pulls in display order.
 * @param requireLive - Require reconciled GitHub data instead of bundled history.
 * @param readLive - Supplies serialized JSON only on the live path.
 * @param now - Epoch milliseconds for the GitHub freshness check.
 * @throws If reading, parsing, source validation or freshness checks fail.
 */
export async function loadSnapshot(
  requireLive: boolean,
  readLive = async () => readFile(resolve('src/contributions/live.json'), 'utf8'),
  now = Date.now(),
) {
  const raw: unknown = requireLive ? JSON.parse(await readLive()) : historical;
  const snapshot = snapshotSchema.parse(raw);
  if (requireLive && snapshot.source !== 'github') {
    throw new Error('Production requires a reconciled GitHub snapshot.');
  }
  if (snapshot.source === 'github' && !freshObservation(snapshot.observedAt, now))
    throw new Error(
      'The GitHub contribution snapshot is stale or future-dated. Refresh before building.',
    );
  return { ...snapshot, repositories: orderRepositories(snapshot.repositories) };
}
