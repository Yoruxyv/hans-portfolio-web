// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { z } from 'zod';
import {
  activityLimit,
  activitySnapshotSchema,
  activityWindowMs,
  newestFirst,
  type RecentMerge,
} from '@/activity/model';
import { githubAccount } from '@/profile/identity';
import { githubSlug, type ProfileSnapshot } from '@/profile/snapshot';
import { isUnlistedRepository, repositoryOwnerPrefix } from '@/projects/definition';
import { GitHubError, type Client } from '../client';
import { recentCandidates, type Candidate } from './events';

const repository = z.object({
  id: z.number().int().positive(),
  full_name: githubSlug,
  owner: z.object({ id: z.number().int().positive() }),
  private: z.boolean(),
  visibility: z.enum(['public', 'private', 'internal']),
  fork: z.boolean(),
  archived: z.boolean(),
  default_branch: z.string().min(1).max(255),
});
const pull = z.object({
  number: z.number().int().positive(),
  title: z.string().trim().min(1),
  merged: z.boolean(),
  merged_at: z.iso.datetime().nullable(),
  changed_files: z.number().int().nonnegative(),
  user: z.object({ id: z.number().int(), type: z.string() }).nullable(),
  base: z.object({ ref: z.string().min(1), repo: repository }),
  labels: z.array(z.object({ name: z.string() })),
});
const files = z.array(z.object({ filename: z.string().min(1) })).max(100);

const maintenanceLabels = new Set([
  'dependencies',
  'dependabot',
  'renovate',
  'automated',
]);
const maintenanceTitle =
  /^(?:ci|chore\((?:deps(?:-dev)?|release|ci)\)|build\(deps\))!?:/iu;
const maintenanceFile =
  /^(?:\.github\/|\.codescene\/|\.git(?:ignore|attributes)$|(?:package-lock\.json|pnpm-lock\.yaml|yarn\.lock|uv\.lock|poetry\.lock|Cargo\.lock)$)/u;

function eligibleRepository(repo: z.infer<typeof repository>, candidate: Candidate) {
  if (repo.private || repo.visibility !== 'public' || repo.fork || repo.archived)
    return false;
  const personal =
    repositoryOwnerPrefix(repo.full_name) === githubAccount.login.toLowerCase() + '/';
  if (personal && repo.owner.id !== githubAccount.id) return false;
  if (candidate.defaultBranch) {
    if (
      repo.full_name.toLowerCase() !== candidate.slug.toLowerCase() ||
      repo.default_branch !== candidate.defaultBranch
    )
      throw new GitHubError(
        'Recent project metadata disagrees with the verified profile.',
      );
    return true;
  }
  return personal && isUnlistedRepository(repo.id, repo.full_name);
}

function isMaintenance(details: z.infer<typeof pull>) {
  return (
    maintenanceTitle.test(details.title) ||
    details.labels.some((label) => maintenanceLabels.has(label.name.toLowerCase()))
  );
}

async function hasMeaningfulChange(client: Client, url: string, count: number) {
  const seen = new Set<string>();
  for (let page = 1; seen.size < count; page++) {
    if (page > 30)
      throw new GitHubError('Recent project changes exceed the GitHub files limit.');
    const changed = await client(
      url + '/files?per_page=100' + (page === 1 ? '' : `&page=${page}`),
      files,
      'Recent project changes',
    );
    const expected = Math.min(100, count - seen.size);
    for (const file of changed) seen.add(file.filename);
    if (changed.length !== expected || seen.size !== Math.min(count, page * 100))
      throw new GitHubError(
        'Recent project files did not reconcile with the pull request.',
      );
    if (changed.some((file) => !maintenanceFile.test(file.filename))) return true;
  }
  return false;
}

async function verifyMerge(
  client: Client,
  candidate: Candidate,
  now: number,
): Promise<RecentMerge | undefined> {
  const { id, slug, number } = candidate;
  const url = `/repos/${slug}/pulls/${number}`;
  const details = await client(url, pull, 'Recent project merge');
  const { repo, ref } = details.base;
  if (
    details.number !== number ||
    repo.id !== id ||
    details.merged !== (details.merged_at !== null)
  )
    throw new GitHubError('Recent project merge evidence is inconsistent.');
  if (
    !details.merged_at ||
    !eligibleRepository(repo, candidate) ||
    details.user?.id !== githubAccount.id ||
    details.user.type !== 'User' ||
    ref !== repo.default_branch ||
    isMaintenance(details)
  )
    return;
  const mergedAt = Date.parse(details.merged_at);
  if (mergedAt > now || now - mergedAt > activityWindowMs) return;
  if (!(await hasMeaningfulChange(client, url, details.changed_files))) return;
  return {
    repositoryId: id,
    ...(!candidate.defaultBranch && {
      personal: {
        ownerId: repo.owner.id,
        name: repo.full_name.slice(repo.full_name.indexOf('/') + 1),
      },
    }),
    number,
    title: details.title.slice(0, 160),
    mergedAt: details.merged_at,
  };
}

/** Verify public PRs against the approved profile and current base repository. */
export async function observeActivity(
  client: Client,
  profile: ProfileSnapshot,
  clock = Date.now,
) {
  const now = clock();
  const candidates = await recentCandidates(client, profile, now - activityWindowMs);
  const items: RecentMerge[] = [];
  let cutoff = now - activityWindowMs;
  for (const candidate of candidates) {
    if (candidate.at < cutoff) break;
    const item = await verifyMerge(client, candidate, now);
    if (!item) continue;
    items.push(item);
    items.sort(newestFirst);
    // Finish the current event timestamp and include delayed events down to the
    // fourth merge time. Older events cannot represent a more recent merge.
    const fourth = items[activityLimit - 1];
    if (fourth) cutoff = Math.min(candidate.at, Date.parse(fourth.mergedAt));
  }
  return activitySnapshotSchema.parse({
    version: 1,
    observedAt: new Date(now).toISOString(),
    items: items.slice(0, activityLimit),
  });
}
