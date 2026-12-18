// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { projectSelections, repositoryOwnerPrefix } from '@/projects/definition';
import { freshObservation } from '@/shared/freshness';
import { githubAccount } from './identity';
import {
  avatarByteLimit,
  profileSnapshotSchema,
  type ProfileSnapshot,
} from './snapshot';

/** Decode the snapshot avatar and reject bytes that disagree with its metadata. */
export function avatarBytes(data: ProfileSnapshot['avatar']) {
  const bytes = Buffer.from(data.webp, 'base64');
  if (
    bytes.length === 0 ||
    bytes.length > avatarByteLimit ||
    bytes.toString('base64') !== data.webp ||
    createHash('sha256').update(bytes).digest('hex') !== data.sha256
  )
    throw new Error('The synchronized avatar bytes failed verification.');
  if (
    bytes.toString('ascii', 0, 4) !== 'RIFF' ||
    bytes.toString('ascii', 8, 12) !== 'WEBP'
  )
    throw new Error('The synchronized avatar must be WebP.');
  if (data.width !== data.height)
    throw new Error('The synchronized avatar dimensions disagree.');
  return bytes;
}

function verifyRepositories(observed: ProfileSnapshot['repositories']) {
  const byId = new Map(observed.map((repo) => [repo.id, repo]));
  const approved = projectSelections.approved.map(({ repository }) => repository);
  if (byId.size !== observed.length || byId.size !== approved.length)
    throw new Error(
      'The project snapshot must contain each approved repository exactly once.',
    );
  for (const expected of approved) {
    const actual = byId.get(expected.id);
    const owner = repositoryOwnerPrefix(expected.slug);
    if (!actual?.slug.toLowerCase().startsWith(owner))
      throw new Error(
        'The project snapshot contains an unapproved repository identity.',
      );
  }
}

/**
 * Return undefined without reading a file when requireLive is false.
 * Otherwise parse the JSON supplied by readLive and check freshness against
 * now in epoch milliseconds before returning the validated snapshot.
 * @throws On stale data, wrong identity, repository mismatch or invalid avatar.
 */
export async function loadProfileWithAvatar(
  requireLive: boolean,
  readLive = () => readFile(resolve('src/profile/live.json'), 'utf8'),
  now = Date.now(),
) {
  if (!requireLive) return undefined;
  const snapshot = profileSnapshotSchema.parse(JSON.parse(await readLive()));
  if (!freshObservation(snapshot.observedAt, now))
    throw new Error(
      'The GitHub profile snapshot is stale or future-dated. Refresh before building.',
    );
  if (snapshot.profile.login.toLowerCase() !== githubAccount.login.toLowerCase())
    throw new Error('The GitHub profile snapshot belongs to an unapproved login.');
  verifyRepositories(snapshot.repositories);
  return { snapshot, bytes: avatarBytes(snapshot.avatar) };
}

/** Return only the snapshot when the caller does not emit the verified bytes. */
export async function loadProfile(...args: Parameters<typeof loadProfileWithAvatar>) {
  return (await loadProfileWithAvatar(...args))?.snapshot;
}
