// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { Locale } from '@/i18n/locales';
import type { MessageKey } from '@/i18n/types';
import { githubProfileUrl } from '@/profile/identity';
import type { RecentMerge } from './model';

/** Resolve a validated merge without adding discovered projects to the card catalog. */
export function activityLink(
  merge: RecentMerge,
  projects: ReadonlyMap<number, { name: string; repo: string }>,
) {
  const project = merge.personal
    ? { name: merge.personal.name, repo: githubProfileUrl + '/' + merge.personal.name }
    : projects.get(merge.repositoryId);
  if (!project) throw new Error('Missing recent project identity.');
  return { project: project.name, href: `${project.repo}/pull/${merge.number}` };
}

const activityTypes = new Map<string, keyof typeof activityTypeMessage>([
  ['feat', 'Feature'],
  ['fix', 'Fix'],
  ['docs', 'Documentation'],
  ['refactor', 'Refactor'],
  ['perf', 'Performance'],
  ['style', 'Style'],
  ['test', 'Tests'],
  ['build', 'Build'],
  ['ci', 'CI'],
  ['chore', 'Maintenance'],
  ['revert', 'Revert'],
]);

export const activityTypeMessage = {
  Feature: 'experience.typeFeature',
  Fix: 'experience.typeFix',
  Documentation: 'experience.typeDocumentation',
  Refactor: 'experience.typeRefactor',
  Performance: 'experience.typePerformance',
  Style: 'experience.typeStyle',
  Tests: 'experience.typeTests',
  Build: 'experience.typeBuild',
  CI: 'experience.typeCi',
  Maintenance: 'experience.typeMaintenance',
  Revert: 'experience.typeRevert',
  'Merged PR': 'experience.typeMerged',
} satisfies Record<string, MessageKey>;

const checkedAt = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
});

/**
 * Preserve the original PR title unless a recognized conventional prefix can be split out.
 */
export function formatActivityTitle(rawTitle: string) {
  const match =
    /^(?<prefix>[a-z]+)(?:\((?<scope>[^()\r\n]+)\))?(?<breaking>!)?: (?<title>\S.*)$/.exec(
      rawTitle,
    );
  const type = activityTypes.get(match?.groups?.prefix ?? '');
  if (!type || !match?.groups?.title)
    return { type: 'Merged PR' as const, title: rawTitle };

  const { title, scope, breaking } = match.groups;
  return {
    type,
    title,
    scope,
    breaking: Boolean(breaking),
  };
}

/** Format an observation instant in the user's locale while keeping the time zone UTC. */
export function formatSyncTime(instant: string, locale: Locale = 'en') {
  const format =
    locale === 'en'
      ? checkedAt
      : new Intl.DateTimeFormat(locale, {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'UTC',
        });
  return `${format.format(new Date(instant))} UTC`;
}
