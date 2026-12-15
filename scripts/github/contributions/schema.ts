// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { z } from 'zod';
import {
  identifier,
  instant,
  login,
  nonnegative,
  positive,
  repositoryName,
} from '@/contributions/model';

const owner = z.object({ login });
const repositoryPath = /^https:\/\/api\.github\.com\/repos\/[\w-]+\/[\w.-]+$/;
const apiPullPath = /^https:\/\/api\.github\.com\/repos\/[\w-]+\/[\w.-]+\/pulls\/\d+$/;
export const searchItem = z.object({
  node_id: identifier,
  number: positive,
  repository_url: z.string().regex(repositoryPath),
  user: owner.nullable(),
  pull_request: z.object({
    url: z.string().regex(apiPullPath),
    merged_at: instant.nullable(),
  }),
});
export const searchResult = z.object({
  total_count: nonnegative,
  incomplete_results: z.boolean(),
  items: z.array(searchItem).max(100),
});
export const pullDetails = z.object({
  node_id: identifier,
  number: positive,
  title: identifier,
  merged: z.boolean(),
  merged_at: instant.nullable(),
  user: owner.nullable(),
  changed_files: nonnegative,
  base: z.object({ repo: z.object({ id: positive }) }),
});
export const repositoryDetails = z.object({
  id: positive,
  private: z.boolean(),
  visibility: z.enum(['public', 'private', 'internal']),
  owner,
  name: repositoryName,
  stargazers_count: nonnegative,
});
const changedFile = z.object({
  filename: identifier,
  previous_filename: identifier.optional(),
  patch: z.string().optional(),
  additions: nonnegative.optional(),
  deletions: nonnegative.optional(),
});
export const changedFiles = z.array(changedFile).max(100);
export type ChangedFile = z.infer<typeof changedFile>;
