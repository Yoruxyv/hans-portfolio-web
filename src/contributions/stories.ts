import { z } from 'zod';
import { publicLink, text } from '@/content/editorial-schema';
import authored from '@/content/stories.json';
import { githubSlug } from '@/profile/snapshot';

import { formatDate } from './model';

const source = publicLink.refine((value) => {
  const url = URL.parse(value);
  return (
    url?.origin === 'https://github.com' &&
    /^\/[^/]+\/[^/]+\/blob\/[a-f0-9]{40}\/.+$/i.test(url.pathname)
  );
}, 'Use a GitHub file link pinned to a full commit SHA.');
const story = z.strictObject({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  kind: text,
  headline: text,
  repository: githubSlug,
  number: z.number().int().positive(),
  problem: text,
  title: text,
  teaser: text,
  validation: text,
  change: text,
  date: z.iso.date(),
  before: text,
  after: text,
  code: z.boolean(),
  excerptNote: text,
  beforeSource: source,
  afterSource: source,
  testSource: source.nullable().optional(),
  beforeLabel: text.optional(),
  afterLabel: text.optional(),
});

export const contributionStoriesSchema = z.strictObject({
  $schema: z.literal('./stories.schema.json').optional(),
  subtitle: text,
  stories: z.array(story),
});

export function parseContributionStories(input: unknown) {
  const result = contributionStoriesSchema.safeParse(input);
  if (!result.success)
    throw new Error(
      result.error.issues
        .map(
          ({ path, message }) =>
            `src/content/stories.json · ${path.join('.') || 'stories'} · ${message}`,
        )
        .join('\n'),
    );
  const ids = new Set<string>();
  const stories = result.data.stories.map((record) => {
    if (ids.has(record.id))
      throw new Error(
        `src/content/stories.json · ${record.id} · id · Use a unique story ID.`,
      );
    ids.add(record.id);
    const url = `https://github.com/${record.repository}/pull/${record.number}`;
    return { ...record, date: formatDate(record.date), url, diffUrl: url + '/files' };
  });
  return { subtitle: result.data.subtitle, stories };
}

export const { subtitle: storySubtitle, stories } = parseContributionStories(authored);
