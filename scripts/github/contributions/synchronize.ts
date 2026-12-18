// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import {
  apiVersion,
  author,
  excludedOwners,
  minimumStars,
  orderRepositories,
  snapshotSchema,
  type Repository,
} from '@/contributions/model';
import { GitHubError, type Client } from '../client';
import { classify } from './classify';
import { discover } from './search';
import { changedFiles, pullDetails, repositoryDetails } from './schema';

type Candidate = {
  author: string | undefined;
  mergedAt: string | null;
  merged: boolean;
  owner: string;
  private: boolean;
  visibility: string;
  stars: number;
};

/** Check merge and author evidence against the destination's current public metadata. */
export function eligible(candidate: Candidate): boolean {
  return (
    candidate.author?.toLowerCase() === author.toLowerCase() &&
    candidate.merged &&
    candidate.mergedAt !== null &&
    !candidate.private &&
    candidate.visibility === 'public' &&
    !excludedOwners.includes(candidate.owner.toLowerCase()) &&
    candidate.stars >= minimumStars
  );
}

async function filesFor(client: Client, path: string, count: number) {
  if (count > 3000)
    throw new GitHubError(
      'A qualifying pull exceeds the GitHub Files API ceiling. Review it before deployment.',
    );
  const files = [];
  for (let page = 1; page <= Math.ceil(count / 100); page++) {
    const batch = await client(
      `${path}/files?per_page=100&page=${page}`,
      changedFiles,
      'Read changed files',
    );
    if (batch.length !== Math.min(100, count - files.length))
      throw new GitHubError('Changed files did not reconcile with the pull request.');
    files.push(...batch);
  }
  if (new Set(files.map((file) => file.filename)).size !== count) {
    throw new GitHubError('Changed files did not reconcile with the pull request.');
  }
  return files;
}

/**
 * Reconcile candidate PRs with current destination metadata through the API client.
 * @param now - Shared search reference date and snapshot observation timestamp.
 * @returns Validated GitHub data for the publisher. Acquisition never writes the file.
 * @throws If search, PR details or changed-file evidence cannot be reconciled.
 */
export async function synchronize(client: Client, now = new Date()) {
  const items = await discover(client, now);
  const repositories = new Map<string, Repository>();
  const metadata = new Map<string, Awaited<ReturnType<typeof readRepository>>>();
  async function readRepository(path: string) {
    return client(path, repositoryDetails, 'Verify destination repository');
  }

  for (const item of items) {
    const repositoryPath = new URL(item.repository_url).pathname;
    const key = repositoryPath.toLowerCase();
    const destination = metadata.get(key) ?? (await readRepository(repositoryPath));
    metadata.set(key, destination);
    const {
      id,
      name,
      stargazers_count: stars,
      owner: { login: owner },
    } = destination;
    if (
      !eligible({
        author: item.user?.login,
        merged: item.pull_request.merged_at !== null,
        mergedAt: item.pull_request.merged_at,
        owner,
        private: destination.private,
        visibility: destination.visibility,
        stars,
      })
    )
      continue;

    const path = new URL(item.pull_request.url).pathname;
    const pull = await client(path, pullDetails, 'Verify pull request');
    if (
      pull.node_id !== item.node_id ||
      pull.base.repo.id !== id ||
      pull.number !== item.number ||
      !eligible({
        author: pull.user?.login,
        merged: pull.merged,
        mergedAt: pull.merged_at,
        owner,
        private: destination.private,
        visibility: destination.visibility,
        stars,
      }) ||
      pull.merged_at === null
    ) {
      throw new GitHubError(
        'A qualifying pull or destination disagreed with the search index. Refresh again.',
      );
    }
    const repoId = String(id);
    const repository = repositories.get(repoId) ?? {
      id: repoId,
      name,
      owner,
      stars,
      pulls: [],
    };
    const currentPath = `/repos/${owner}/${name}/pulls/${pull.number}`;
    const files = await filesFor(client, currentPath, pull.changed_files);
    repository.pulls.push({
      id: pull.node_id,
      title: pull.title,
      number: pull.number,
      mergedAt: pull.merged_at,
      categories: classify(pull.node_id, files),
    });
    repositories.set(repoId, repository);
  }

  if (repositories.size === 0)
    throw new GitHubError(
      'No qualifying pulls found. Verify the author, scope, and index before publishing.',
    );
  return snapshotSchema.parse({
    version: 1,
    source: 'github',
    observedAt: now.toISOString(),
    apiVersion,
    author,
    validation: {
      searchMatches: items.length,
      examinedCandidates: items.length,
      verifiedPulls: [...repositories.values()].reduce(
        (sum, repo) => sum + repo.pulls.length,
        0,
      ),
    },
    repositories: orderRepositories([...repositories.values()]),
  });
}
