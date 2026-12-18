// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { z } from 'zod';
import { githubAccount } from './identity';

export const avatarByteLimit = 48_000;
export const githubLogin = z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/i);
export const githubSlug = z.string().regex(/^[a-z0-9-]+\/(?!\.{1,2}$)[\w.-]+$/i);
const ref = z.string().min(1).max(255);
const dimension = z.number().int().min(64).max(460);

export const avatarSchema = z.strictObject({
  webp: z
    .string()
    .min(1)
    .max(Math.ceil(avatarByteLimit / 3) * 4),
  sha256: z.string().regex(/^[\da-f]{64}$/),
  width: dimension,
  height: dimension,
});

export const publicProfileSchema = z.strictObject({
  id: z.literal(githubAccount.id),
  login: githubLogin,
});

export const publicRepoSchema = z.strictObject({
  id: z.number().int().positive(),
  slug: githubSlug,
  defaultBranch: ref,
});

export const profileSnapshotSchema = z.strictObject({
  version: z.literal(1),
  observedAt: z.iso.datetime(),
  profile: publicProfileSchema,
  avatar: avatarSchema,
  repositories: z
    .array(publicRepoSchema)
    .refine(
      (repos) =>
        new Set(repos.map((repo) => repo.slug.toLowerCase())).size === repos.length,
      'Duplicate repository slug in the project snapshot.',
    ),
});

export type ProfileSnapshot = z.infer<typeof profileSnapshotSchema>;

/** Derive the public avatar path from its content digest. */
export function avatarPath(sha256: string) {
  return 'profile/' + sha256 + '.webp';
}
