// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { z } from 'zod';
import { githubAccount } from '@/profile/identity';

export const author = githubAccount.login;
export const apiVersion = '2026-03-10';
export const excludedOwners = [author, 'PanganKita-Labs'].map((owner) =>
  owner.toLowerCase(),
);
export const externalMergedPullQuery = `author:${author} is:pr is:merged ${excludedOwners.map((owner) => `-user:${owner}`).join(' ')}`;
export const minimumStars = 101;
export const categories = ['code', 'documentation', 'localization'] as const;
export const categoryNames = {
  code: 'Code',
  documentation: 'Documentation',
  localization: 'Localization',
} satisfies Record<Category, string>;
export type Category = (typeof categories)[number];

export const identifier = z.string().min(1);
export const positive = z.number().int().positive();
export const nonnegative = z.number().int().nonnegative();
export const login = z.string().regex(/^[\w-]+$/);
export const repositoryName = z.string().regex(/^(?!\.{1,2}$)[\w.-]+$/);
export const instant = z.iso.datetime({ offset: true });
const digest = z.string().regex(/^[\da-f]{64}$/);
export const pullSchema = z.strictObject({
  id: identifier,
  number: positive,
  title: identifier,
  mergedAt: instant,
  categories: z
    .array(z.enum(categories))
    .refine((value) => new Set(value).size === value.length),
});
export const repositorySchema = z.strictObject({
  id: identifier,
  owner: login,
  name: repositoryName,
  stars: nonnegative.min(minimumStars),
  pulls: z.array(pullSchema).min(1),
});
const repositories = z.array(repositorySchema).min(1);
export const snapshotSchema = z
  .discriminatedUnion('source', [
    z.strictObject({
      version: z.literal(1),
      source: z.literal('v14'),
      observedAt: z.iso.date(),
      sourceSha256: digest,
      repositories,
    }),
    z.strictObject({
      version: z.literal(1),
      source: z.literal('github'),
      observedAt: instant,
      apiVersion: z.literal(apiVersion),
      author: z.literal(author),
      validation: z.strictObject({
        searchMatches: positive,
        examinedCandidates: positive,
        verifiedPulls: positive,
      }),
      repositories,
    }),
  ])
  .superRefine((snapshot, context) => {
    const repositoryIds = new Set<string>();
    const repositoryNames = new Set<string>();
    const pullIds = new Set<string>();
    for (const repository of snapshot.repositories) {
      const fullName = `${repository.owner}/${repository.name}`.toLowerCase();
      if (
        repositoryIds.has(repository.id) ||
        repositoryNames.has(fullName) ||
        excludedOwners.includes(repository.owner.toLowerCase())
      ) {
        context.addIssue({
          code: 'custom',
          message: 'Duplicate or excluded destination repository.',
        });
      }
      repositoryIds.add(repository.id);
      repositoryNames.add(fullName);
      const numbers = new Set<number>();
      for (const pull of repository.pulls) {
        if (
          pullIds.has(pull.id) ||
          numbers.has(pull.number) ||
          Date.parse(pull.mergedAt) >
            Date.parse(snapshot.observedAt) +
              (snapshot.source === 'v14' ? 86_399_999 : 0)
        ) {
          context.addIssue({
            code: 'custom',
            message: 'Duplicate or future-dated pull request.',
          });
        }
        pullIds.add(pull.id);
        numbers.add(pull.number);
      }
    }
    if (
      snapshot.source === 'github' &&
      (snapshot.validation.searchMatches !== snapshot.validation.examinedCandidates ||
        snapshot.validation.verifiedPulls > snapshot.validation.examinedCandidates ||
        pullIds.size !== snapshot.validation.verifiedPulls)
    ) {
      context.addIssue({
        code: 'custom',
        message: 'Pull request reconciliation failed.',
      });
    }
  });
export type Snapshot = z.infer<typeof snapshotSchema>;
export type Repository = z.infer<typeof repositorySchema>;
export type Pull = z.infer<typeof pullSchema>;

const compareText = (a: string, b: string) => (a < b ? -1 : Number(a > b));

/** Stable order independent of API pages, client locale, or current repository spelling. */
export function orderRepositories(repositories: Repository[]): Repository[] {
  return repositories
    .map((repository) => ({
      ...repository,
      pulls: [...repository.pulls].sort(
        (a, b) =>
          Date.parse(b.mergedAt) - Date.parse(a.mergedAt) ||
          b.number - a.number ||
          compareText(a.id, b.id),
      ),
    }))
    .sort((a, b) => b.stars - a.stars || compareText(a.id, b.id));
}

/**
 * Count each pull once overall and once in each applicable category. Category totals can overlap.
 */
export function summarize(repositories: Repository[]) {
  const pulls = repositories.flatMap((repository) => repository.pulls);
  return {
    total: pulls.length,
    repositoryCount: repositories.length,
    counts: {
      all: pulls.length,
      code: pulls.filter((pull) => pull.categories.includes('code')).length,
      documentation: pulls.filter((pull) => pull.categories.includes('documentation'))
        .length,
      localization: pulls.filter((pull) => pull.categories.includes('localization'))
        .length,
    },
  };
}

/** Compose a GitHub link from already validated owner and repository segments. */
export function repositoryUrl(repository: { owner: string; name: string }): string {
  return `https://github.com/${repository.owner}/${repository.name}`;
}

export const formatDate = (date: string, month: 'long' | 'short' = 'short') =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month,
    year: 'numeric',
    timeZone: 'UTC',
  })
    .format(new Date(date))
    .replace(/\bSept\b/, 'Sep');
