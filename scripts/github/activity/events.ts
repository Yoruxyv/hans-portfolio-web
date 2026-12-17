// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { z } from 'zod';
import { githubAccount } from '@/profile/identity';
import { githubSlug, type ProfileSnapshot } from '@/profile/snapshot';
import {
  isUnlistedRepository,
  projectSelections,
  repositoryOwnerPrefix,
} from '@/projects/definition';
import type { Client } from '../client';

const publicEvents = z
  .array(
    z.object({
      type: z.string(),
      public: z.boolean(),
      actor: z.object({ id: z.number().int().positive() }),
      repo: z.object({ id: z.number().int().positive(), name: githubSlug }),
      created_at: z.iso.datetime(),
      payload: z.unknown(),
    }),
  )
  .max(100);

const pullEvent = z.object({ action: z.string(), number: z.number().int().positive() });
type Event = z.infer<typeof publicEvents>[number];
type Project = ProfileSnapshot['repositories'][number];
export type Candidate = {
  id: number;
  slug: string;
  defaultBranch?: string;
  number: number;
  at: number;
};

function candidate(event: Event, curated: Map<number, Project>, oldest: number) {
  const at = Date.parse(event.created_at);
  if (
    event.type !== 'PullRequestEvent' ||
    !event.public ||
    event.actor.id !== githubAccount.id ||
    at < oldest
  )
    return;
  const { id, name } = event.repo;
  const project = curated.get(id);
  if (
    !project &&
    (repositoryOwnerPrefix(name) !== githubAccount.login.toLowerCase() + '/' ||
      !isUnlistedRepository(id, name))
  )
    return;
  const { action, number } = pullEvent.parse(event.payload);
  // A close is only a lead. The PR itself must confirm the merge.
  if (action !== 'merged' && action !== 'closed') return;
  return { ...(project ?? { id, slug: name }), number, at };
}

/** GitHub exposes at most 300 events. Filtered pages can be short even with a next link. */
export async function recentCandidates(
  client: Client,
  profile: ProfileSnapshot,
  oldest: number,
) {
  const url =
    '/users/' +
    encodeURIComponent(profile.profile.login) +
    '/events/public?per_page=100';
  const approved = new Set(
    projectSelections.recent.map(({ repository }) => repository.id),
  );
  const curated = new Map(
    profile.repositories
      .filter(({ id }) => approved.has(id))
      .map((repo) => [repo.id, repo]),
  );
  const unique = new Map<string, Candidate>();
  for (let page = 1; page <= 3; page++) {
    const pagination = { hasNext: false };
    const events = await client(
      page === 1 ? url : `${url}&page=${page}`,
      publicEvents,
      'Public project activity',
      pagination,
    );
    for (const event of events) {
      const item = candidate(event, curated, oldest);
      if (!item) continue;
      const key = `${item.id}:${item.number}`;
      const previous = unique.get(key);
      if (!previous || previous.at < item.at) unique.set(key, item);
    }
    if (!pagination.hasNext && events.length < 100) break;
  }
  return [...unique.values()].sort(
    (left, right) =>
      right.at - left.at || left.id - right.id || right.number - left.number,
  );
}
