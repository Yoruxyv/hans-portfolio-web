// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { z } from 'zod';
import { githubAccount } from '@/profile/identity';
import { githubLogin, githubSlug, profileSnapshotSchema } from '@/profile/snapshot';
import { projectSelections, repositoryOwnerPrefix } from '@/projects/definition';
import { GitHubError, type Client } from '../client';
import { acquireAvatar } from './avatar';

const apiUser = z.object({
  id: z.literal(githubAccount.id),
  login: githubLogin,
  type: z.literal('User'),
  avatar_url: z.url(),
});

const apiRepo = z.object({
  id: z.number().int().positive(),
  full_name: githubSlug,
  private: z.literal(false),
  visibility: z.literal('public'),
  default_branch: z.string().min(1).max(255),
});

async function approvedRepository(
  client: Client,
  definition: (typeof projectSelections.approved)[number]['repository'],
) {
  const repo = await client(
    '/repos/' + definition.slug,
    apiRepo,
    'Public project metadata',
  );
  const owner = repositoryOwnerPrefix(definition.slug);
  if (repo.id !== definition.id || !repo.full_name.toLowerCase().startsWith(owner))
    throw new GitHubError(
      'Public project no longer matches its approved repository identity.',
    );
  return { id: repo.id, slug: repo.full_name, defaultBranch: repo.default_branch };
}

/**
 * Read the approved account and repository identities through the API client.
 * @param fetchAvatar - Separate image reader for the public avatar URL.
 * @param now - Supplies the observation date after fetching the avatar.
 * @returns A validated profile ready for publication. No file is written here.
 * @throws If identities disagree or any required acquisition fails.
 */
export async function observeProfile(
  client: Client,
  fetchAvatar: typeof acquireAvatar = acquireAvatar,
  now = () => new Date(),
) {
  const user = await client(`/user/${githubAccount.id}`, apiUser, 'Public profile');
  if (user.login.toLowerCase() !== githubAccount.login.toLowerCase())
    throw new GitHubError(
      'GitHub account login changed. Verify the approved identity before refreshing.',
    );
  const projects = [];
  for (const { repository } of projectSelections.approved)
    projects.push(await approvedRepository(client, repository));
  const avatar = await fetchAvatar(user.avatar_url);
  return profileSnapshotSchema.parse({
    version: 1,
    observedAt: now().toISOString(),
    profile: { id: user.id, login: user.login },
    repositories: projects,
    avatar,
  });
}
