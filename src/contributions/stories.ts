// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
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
const previewStrings = z.strictObject({
  features: text,
  docs: text,
  heading: text,
  description: text,
  learnMore: text,
  installOptions: text,
});
const localization = z.strictObject({
  localizedStrings: z.number().int().positive(),
  passingTests: z.number().int().positive(),
  changedFiles: z.number().int().positive(),
  en: previewStrings,
  id: previewStrings,
  destinations: z.strictObject({
    features: publicLink,
    docs: publicLink,
    quickStart: publicLink,
    learnMore: publicLink,
    installOptions: publicLink,
  }),
  engineering: z.array(
    z.strictObject({ title: text, description: text, excerpt: text, source }),
  ),
});
export type LocalizationShowcase = z.infer<typeof localization>;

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
  localization: localization.optional(),
});

export const contributionStoriesSchema = z.strictObject({
  $schema: z.literal('./stories.schema.json').optional(),
  subtitle: text,
  stories: z.array(story),
});

/** Validate authored story records before rendering their evidence. */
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
    return {
      ...record,
      date: formatDate(record.date),
      dateIso: record.date,
      url,
      diffUrl: url + '/files',
    };
  });
  return { subtitle: result.data.subtitle, stories };
}

export const { subtitle: storySubtitle, stories } = parseContributionStories(authored);
