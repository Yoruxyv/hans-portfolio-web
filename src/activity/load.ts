// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { githubAccount } from '@/profile/identity';
import { isUnlistedRepository, projectSelections } from '@/projects/definition';
import { freshObservation } from '@/shared/freshness';
import {
  activitySnapshotSchema,
  activityWindowMs,
  newestFirst,
  type RecentMerge,
} from './model';

/**
 * Skip read and return undefined outside live mode. Otherwise read serialized
 * JSON and return a copy with the newest merges first, possibly empty.
 * @param now - Epoch milliseconds for freshness. Merge eligibility is relative
 * to the snapshot's own observation time.
 * @throws On invalid or stale data, duplicate merges or unapproved projects.
 */
export async function loadActivity(
  requireLive: boolean,
  read = () => readFile(resolve('src/activity/live.json'), 'utf8'),
  now = Date.now(),
) {
  if (!requireLive) return undefined;
  const snapshot = activitySnapshotSchema.parse(JSON.parse(await read()));
  if (!freshObservation(snapshot.observedAt, now))
    throw new Error(
      'The public activity snapshot is stale or future-dated. Refresh before building.',
    );
  const approved = new Set<number>(
    projectSelections.recent.map(({ repository }) => repository.id),
  );
  const identities = new Set(
    snapshot.items.map((entry) => `${entry.repositoryId}:${entry.number}`),
  );
  if (identities.size !== snapshot.items.length)
    throw new Error('The public activity snapshot contains duplicate merges.');
  const checkedAt = Date.parse(snapshot.observedAt);
  for (const item of snapshot.items) verifyMerge(item, approved, checkedAt);
  return { ...snapshot, items: [...snapshot.items].sort(newestFirst) };
}

function verifyMerge(item: RecentMerge, approved: Set<number>, checkedAt: number) {
  const eligible = item.personal
    ? item.personal.ownerId === githubAccount.id &&
      isUnlistedRepository(
        item.repositoryId,
        githubAccount.login + '/' + item.personal.name,
      )
    : approved.has(item.repositoryId);
  if (!eligible)
    throw new Error('The public activity snapshot contains an unapproved repository.');
  const mergedAt = Date.parse(item.mergedAt);
  if (mergedAt > checkedAt || checkedAt - mergedAt > activityWindowMs)
    throw new Error('The public activity snapshot contains an ineligible merge date.');
}
