import { z } from 'zod';

export const activityLimit = 4;
export const activityWindowMs = 30 * 24 * 60 * 60 * 1_000;

const instant = z.iso.datetime();
export const recentMergeSchema = z.strictObject({
  repositoryId: z.number().int().positive(),
  number: z.number().int().positive(),
  title: z.string().min(1).max(160),
  mergedAt: instant,
});

export const activitySnapshotSchema = z.strictObject({
  version: z.literal(1),
  observedAt: instant,
  items: z.array(recentMergeSchema).max(activityLimit),
});

export type RecentMerge = z.infer<typeof recentMergeSchema>;
export type ActivitySnapshot = z.infer<typeof activitySnapshotSchema>;

export function newestFirst(left: RecentMerge, right: RecentMerge) {
  return (
    Date.parse(right.mergedAt) - Date.parse(left.mergedAt) ||
    left.repositoryId - right.repositoryId ||
    right.number - left.number
  );
}
