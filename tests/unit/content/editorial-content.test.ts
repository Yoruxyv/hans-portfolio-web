// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it } from 'vitest';
import profileSource from '@/content/profile.json';
import storySource from '@/content/stories.json';
import { parseContributionStories } from '@/contributions/stories';
import {
  localizedProfile,
  parseProfileContent,
  profile as originalProfile,
} from '@/profile/editorial';

it('derives public profile facts from one editable record', () => {
  const authored = structuredClone(profileSource);
  authored.name.given = 'Sample';
  authored.role = 'Software engineer';
  authored.location = 'Bandung';
  authored.education.program = 'Computing';
  authored.education.article = 'a';
  authored.education.status = 'graduate';
  const profile = parseProfileContent(authored);
  expect(profile.displayName).toBe('Sample Valerie');
  expect(profile.seo.title).toBe(`Sample Valerie | ${originalProfile.seo.topic}`);
  expect(profile.heroEyebrow).toBe('Software engineer · Bandung');
  expect(profile.profileLocation).toBe('Bandung · Computing graduate');
  expect(profile.educationIntro).toContain(
    'Computing graduate of Universitas Mikroskil, Bandung',
  );
  expect(profile.personDescription).toContain(
    'a Computing graduate and open-source contributor',
  );
});

it.each([
  ['en', 'Computer Science'],
  ['id', 'Teknik Informatika'],
  ['zh-Hans', '计算机科学'],
] as const)('describes the current study program in %s', (locale, program) => {
  const { education } = localizedProfile(locale);
  expect(education).toMatchObject({
    program,
    status: 'student',
    institution: 'Universitas Mikroskil',
  });
});

it('rejects an invalid social link and reports its source field', () => {
  const authored = structuredClone(profileSource);
  authored.socials.linkedin = 'javascript:alert(1)';
  expect(() => parseProfileContent(authored)).toThrow(
    /profile\.json · socials\.linkedin/,
  );
});

it('derives the PR destinations and keeps pinned source and displayed date', () => {
  const { stories, subtitle } = parseContributionStories(storySource);
  expect(subtitle).toBe(storySource.subtitle);
  expect(stories.map(({ url }) => url)).toEqual([
    'https://github.com/astral-sh/ruff/pull/31587',
    'https://github.com/career-ops-hq/career-ops/pull/5690',
    'https://github.com/alibaba/open-code-review/pull/2112',
  ]);
  expect(stories[1]).toMatchObject({
    date: '24 Oct 2026',
    url: 'https://github.com/career-ops-hq/career-ops/pull/5690',
    diffUrl: 'https://github.com/career-ops-hq/career-ops/pull/5690/files',
    beforeSource: storySource.stories[1]?.beforeSource,
  });
  expect(stories[0]?.date).toBe('7 Dec 2026');
  expect(stories[2]?.date).toBe('30 Nov 2026');
});

it('rejects a duplicate story ID and unpinned source', () => {
  const [original] = storySource.stories;
  if (!original) throw new Error('Missing a contribution story fixture.');
  expect(() =>
    parseContributionStories({ ...storySource, stories: [original, original] }),
  ).toThrow(/stories\.json · preserve-exception-expressions · id/);
  const unpinned = {
    ...original,
    beforeSource: 'https://github.com/example/repository/blob/main/demo.md',
  };
  expect(() =>
    parseContributionStories({ ...storySource, stories: [unpinned] }),
  ).toThrow(/stories\.0\.beforeSource.*pinned to a full commit SHA/);
});
