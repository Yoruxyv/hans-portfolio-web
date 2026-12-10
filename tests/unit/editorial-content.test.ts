import { expect, it } from 'vitest';
import profileSource from '@/content/profile.json';
import storySource from '@/content/stories.json';
import { parseContributionStories } from '@/contributions/stories';
import { parseProfileContent } from '@/profile/editorial';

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
  expect(profile.seo.title).toBe(`Sample Valerie | ${authored.seo.topic}`);
  expect(profile.heroEyebrow).toBe('Software engineer · Bandung');
  expect(profile.profileLocation).toBe('Bandung · Computing graduate');
  expect(profile.educationIntro).toContain(
    'Computing graduate of Universitas Mikroskil, Bandung',
  );
  expect(profile.personDescription).toContain(
    'a Computing graduate and open-source contributor',
  );
});

it('rejects an invalid social link and reports its source field', () => {
  const authored = structuredClone(profileSource);
  authored.socials.linkedin = 'javascript:alert(1)';
  expect(() => parseProfileContent(authored)).toThrow(
    /profile\.json · socials\.linkedin/,
  );
});

it('derives the PR destinations and keeps pinned source and displayed date', () => {
  const stories = parseContributionStories(storySource);
  expect(stories[0]).toMatchObject({
    date: '24 Oct 2026',
    url: 'https://github.com/career-ops-hq/career-ops/pull/5690',
    diffUrl: 'https://github.com/career-ops-hq/career-ops/pull/5690/files',
    beforeSource: storySource.stories[0]?.beforeSource,
  });
  expect(stories[1]?.date).toBe('2 Sep 2026');
});

it('rejects a duplicate story ID and unpinned source', () => {
  const [original] = storySource.stories;
  if (!original) throw new Error('Missing a contribution story fixture.');
  expect(() => parseContributionStories({ stories: [original, original] })).toThrow(
    /stories\.json · preserve-posting-dates · id/,
  );
  const unpinned = {
    ...original,
    beforeSource: 'https://github.com/example/repository/blob/main/demo.md',
  };
  expect(() => parseContributionStories({ stories: [unpinned] })).toThrow(
    /stories\.0\.beforeSource.*pinned to a full commit SHA/,
  );
});
