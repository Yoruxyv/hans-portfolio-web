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
import { projectSelections } from '@/projects/definition';
import { githubAccount } from '@/profile/identity';
import type { ProfileSnapshot } from '@/profile/snapshot';
import type { Client } from '../client';

const publicEvents = z
  .array(
    z.object({
      type: z.string(),
      public: z.boolean(),
      actor: z.object({ id: z.number().int() }),
      repo: z.object({ id: z.number().int() }),
      created_at: z.iso.datetime(),
      payload: z.unknown(),
    }),
  )
  .max(100);

const pullEvent = z.object({ action: z.string(), number: z.number().int().positive() });
const pull = z.object({
  number: z.number().int().positive(),
  title: z.string().trim().min(1),
  merged_at: z.iso.datetime().nullable(),
  user: z.object({ id: z.number().int(), type: z.string() }).nullable(),
  base: z.object({ ref: z.string(), repo: z.object({ id: z.number().int() }) }),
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

type Event = z.infer<typeof publicEvents>[number];
type Project = ProfileSnapshot['repositories'][number];
type Candidate = { project: Project; number: number; at: number };

function eventCandidate(event: Event, byId: Map<number, Project>, oldest: number) {
  const project = byId.get(event.repo.id);
  const at = Date.parse(event.created_at);
  if (!project || !event.public || event.actor.id !== githubAccount.id || at < oldest)
    return;
  if (event.type !== 'PullRequestEvent') return;
  const payload = pullEvent.parse(event.payload);
  if (payload.action !== 'merged') return undefined;
  return { project, number: payload.number, at };
}

function relevantCandidates(events: Event[], projects: Project[], oldest: number) {
  const byId = new Map(projects.map((project) => [project.id, project]));
  const key = ({ project, number }: Candidate) => `${project.id}:${number}`;
  const eligible = events
    .map((event) => eventCandidate(event, byId, oldest))
    .filter((candidate) => candidate !== undefined)
    .sort(
      (left, right) =>
        right.at - left.at ||
        left.project.id - right.project.id ||
        right.number - left.number,
    );
  const unique = new Map(eligible.map((candidate) => [key(candidate), candidate]));
  return [...unique.values()].slice(0, 10);
}

function isMaintainerMerge(details: z.infer<typeof pull>, candidate: Candidate) {
  return (
    details.number === candidate.number &&
    details.user?.id === githubAccount.id &&
    details.user.type === 'User' &&
    details.base.repo.id === candidate.project.id &&
    details.base.ref === candidate.project.defaultBranch
  );
}

function isMaintenance(details: z.infer<typeof pull>) {
  return (
    maintenanceTitle.test(details.title) ||
    details.labels.some((label) => maintenanceLabels.has(label.name.toLowerCase()))
  );
}

async function verifyMerge(
  client: Client,
  candidate: Candidate,
  now: number,
): Promise<RecentMerge | undefined> {
  const { project, number } = candidate;
  const url = `/repos/${project.slug}/pulls/${number}`;
  const details = await client(url, pull, 'Recent project merge');
  if (
    !isMaintainerMerge(details, candidate) ||
    isMaintenance(details) ||
    !details.merged_at
  )
    return;
  const mergedAt = Date.parse(details.merged_at);
  if (mergedAt > now || now - mergedAt > activityWindowMs) return;
  const changed = await client(
    url + '/files?per_page=100',
    files,
    'Recent project changes',
  );
  if (!changed.some((file) => !maintenanceFile.test(file.filename))) return;
  return {
    repositoryId: project.id,
    number,
    title: details.title.slice(0, 160),
    mergedAt: details.merged_at,
  };
}

/**
 * Verify recent public merges through the API client.
 * @param profile - Supplies the account login and observed project identities
 * to intersect with the catalog's recent-work selection.
 * @param clock - Epoch milliseconds sampled once for this observation.
 * @returns A validated feed of up to four items. An empty result is valid.
 */
export async function observeActivity(
  client: Client,
  profile: ProfileSnapshot,
  clock = Date.now,
) {
  const now = clock();
  const url =
    '/users/' +
    encodeURIComponent(profile.profile.login) +
    '/events/public?per_page=100';
  const events = await client(url, publicEvents, 'Public project activity');
  const recentIds = new Set(
    projectSelections.recent.map(({ repository }) => repository.id),
  );
  const verified = [];
  for (const candidate of relevantCandidates(
    events,
    profile.repositories.filter(({ id }) => recentIds.has(id)),
    now - activityWindowMs,
  ))
    verified.push(await verifyMerge(client, candidate, now));

  return activitySnapshotSchema.parse({
    version: 1,
    observedAt: new Date(now).toISOString(),
    items: verified
      .filter((item) => item !== undefined)
      .sort(newestFirst)
      .slice(0, activityLimit),
  });
}
