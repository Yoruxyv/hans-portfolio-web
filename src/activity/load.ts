// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { projectSelections } from '@/projects/definition';
import { freshObservation } from '@/shared/freshness';
import {
  activitySnapshotSchema,
  activityWindowMs,
  newestFirst,
  type RecentMerge,
} from './model';

/**
 * Return no feed in fixture mode. A required live observation must validate
 * before a sorted copy of its items can be displayed.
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
  if (!approved.has(item.repositoryId))
    throw new Error('The public activity snapshot contains an unapproved repository.');
  const mergedAt = Date.parse(item.mergedAt);
  if (mergedAt > checkedAt || checkedAt - mergedAt > activityWindowMs)
    throw new Error('The public activity snapshot contains an ineligible merge date.');
}
