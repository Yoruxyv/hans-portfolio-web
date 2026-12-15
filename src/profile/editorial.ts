// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { z } from 'zod';
import authored from '@/content/profile.json';
import { publicLink, text } from '@/content/editorial-schema';
import { resolveEditorial } from '@/i18n/index';
import type { Locale } from '@/i18n/locales';

export const profileContentSchema = z.strictObject({
  $schema: z.literal('./profile.schema.json').optional(),
  name: z.strictObject({ given: text, family: text }),
  role: text,
  location: text,
  education: z.strictObject({
    status: z.enum(['student', 'graduate']),
    article: z.enum(['a', 'an']),
    program: text,
    institution: text,
  }),
  introduction: text,
  seo: z.strictObject({ topic: text, description: text, personFocus: text }),
  biography: z.tuple([text, text]),
  windowNote: z.strictObject({
    kicker: text,
    heading: text,
    paragraphs: z.tuple([text, text, text]),
    workLabel: text,
    contributionsLabel: text,
  }),
  exploring: text,
  interests: z
    .array(
      z.strictObject({
        label: text,
        value: text,
        link: z.strictObject({ href: publicLink, accessibleName: text }).optional(),
      }),
    )
    .min(1),
  collaboration: z.strictObject({ title: text, invitation: text }),
  socials: z.strictObject({ linkedin: publicLink, instagram: publicLink }),
});

/** Validate editorial input for the requested locale before building the profile. */
export function parseProfileContent(input: unknown, locale: Locale = 'en') {
  const result = profileContentSchema.safeParse(input);
  if (!result.success)
    throw new Error(
      result.error.issues
        .map(
          ({ path, message }) =>
            `src/content/profile.json · ${path.join('.') || 'profile'} · ${message}`,
        )
        .join('\n'),
    );
  const record = result.data;
  const copy = (value: string) => resolveEditorial(locale, value);
  const content = {
    ...record,
    role: copy(record.role),
    location: copy(record.location),
    introduction: copy(record.introduction),
    education: { ...record.education, program: copy(record.education.program) },
    seo: {
      topic: copy(record.seo.topic),
      description: copy(record.seo.description),
      personFocus: copy(record.seo.personFocus),
    },
    biography: [copy(record.biography[0]), copy(record.biography[1])] as const,
    windowNote: {
      kicker: copy(record.windowNote.kicker),
      heading: copy(record.windowNote.heading),
      paragraphs: record.windowNote.paragraphs.map(copy),
      workLabel: copy(record.windowNote.workLabel),
      contributionsLabel: copy(record.windowNote.contributionsLabel),
    },
    exploring: copy(record.exploring),
    interests: record.interests.map(({ label, value, link }) => ({
      label: copy(label),
      value: copy(value),
      link: link && { ...link, accessibleName: copy(link.accessibleName) },
    })),
    collaboration: {
      title: copy(record.collaboration.title),
      invitation: copy(record.collaboration.invitation),
    },
  };
  const { name, education, location, role } = content;
  const displayName = `${name.given} ${name.family}`;
  const credential = `${education.program} ${education.status}`;
  const studying = education.status === 'student';
  return {
    ...content,
    displayName,
    seo: { ...content.seo, title: `${displayName} | ${content.seo.topic}` },
    educationIntro: `I’m ${education.article} ${credential} ${studying ? 'at' : 'of'} ${education.institution}, ${location}.`,
    educationNote: `${education.program} · ${education.institution}`,
    studyLabel: studying ? 'Studying' : 'Education',
    profileLocation: `${location} · ${credential}`,
    heroEyebrow: `${role} · ${location}`,
    personDescription: `${displayName} is ${education.article} ${credential} and open-source contributor who ${content.seo.personFocus}`,
  };
}

export const profile = parseProfileContent(authored);

/** Resolve profile copy for the route locale, including the desk note. */
export function localizedProfile(locale: Locale) {
  return locale === 'en' ? profile : parseProfileContent(authored, locale);
}
