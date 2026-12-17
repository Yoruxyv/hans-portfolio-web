// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { z } from 'zod';

export const activityLimit = 4;
export const activityWindowMs = 30 * 24 * 60 * 60 * 1_000;

const instant = z.iso.datetime();
const personalProject = z.strictObject({
  ownerId: z.number().int().positive(),
  name: z
    .string()
    .max(100)
    .regex(/^(?!\.{1,2}$)[\w.-]+$/),
});
export const recentMergeSchema = z.strictObject({
  repositoryId: z.number().int().positive(),
  personal: personalProject.optional(),
  number: z.number().int().positive(),
  title: z.string().min(1).max(160),
  mergedAt: instant,
});

function consistentRepositories(items: RecentMerge[]) {
  const names = new Map<number, string>();
  const ids = new Map<string, number>();
  for (const { repositoryId, personal } of items) {
    if (!personal) continue;
    const key = personal.name.toLowerCase();
    if (names.has(repositoryId) && names.get(repositoryId) !== personal.name)
      return false;
    if (ids.has(key) && ids.get(key) !== repositoryId) return false;
    names.set(repositoryId, personal.name);
    ids.set(key, repositoryId);
  }
  return true;
}

export const activitySnapshotSchema = z.strictObject({
  version: z.literal(1),
  observedAt: instant,
  items: z
    .array(recentMergeSchema)
    .max(activityLimit)
    .refine(consistentRepositories, 'Inconsistent activity repository identities.'),
});

export type RecentMerge = z.infer<typeof recentMergeSchema>;
export type ActivitySnapshot = z.infer<typeof activitySnapshotSchema>;

/**
 * Order merges by descending time, then repository ID ascending and PR number descending.
 */
export function newestFirst(left: RecentMerge, right: RecentMerge) {
  return (
    Date.parse(right.mergedAt) - Date.parse(left.mergedAt) ||
    left.repositoryId - right.repositoryId ||
    right.number - left.number
  );
}
