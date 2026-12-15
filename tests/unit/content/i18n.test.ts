// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { describe, expect, it } from 'vitest';
import {
  catalogs,
  interpolate,
  resolveEditorial,
  richText,
  translate,
} from '@/i18n/index';
import { languages, localeFromPath, localePath } from '@/i18n/locales';
import profile from '@/content/profile.json';
import projects from '@/content/projects.json';
import stories from '@/content/stories.json';

const placeholders = (value: string) =>
  [...value.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort();
const tags = (value: string) =>
  [...value.matchAll(/<\/?(?:em|b|strong|link|time)>|<br>/g)]
    .map((match) => match[0])
    .sort();

function editorialReferences(value: unknown): string[] {
  if (typeof value === 'string') return value.startsWith('@i18n:') ? [value] : [];
  if (value === null || typeof value !== 'object') return [];
  return Object.values(value).flatMap(editorialReferences);
}

describe('static translation catalogs', () => {
  it('resolves editorial references in every locale and rejects unknown references', () => {
    const references = editorialReferences([profile, projects, stories]);
    expect(references.length).toBeGreaterThan(150);
    for (const locale of languages) {
      for (const reference of references)
        expect(resolveEditorial(locale, reference), reference).not.toBe(reference);
      expect(() =>
        resolveEditorial(locale, '@i18n:projects.noSuchProject.caption'),
      ).toThrow('Unknown translation key');
    }
  });
  it.each(languages)(
    '%s has exactly the English keys, variables and emphasis markers',
    (locale) => {
      const reference = Object.entries(catalogs.en);
      expect(Object.keys(catalogs[locale]).sort()).toEqual(
        reference.map(([key]) => key).sort(),
      );
      const catalogsByDomain: Record<string, Record<string, string>> = catalogs[locale];
      for (const [domain, strings] of reference) {
        const actual = catalogsByDomain[domain];
        if (!actual) throw new Error(`Missing ${locale} namespace ${domain}`);
        expect(Object.keys(actual).sort(), domain).toEqual(Object.keys(strings).sort());
        for (const [key, value] of Object.entries(strings)) {
          const message = actual[key];
          if (typeof message !== 'string')
            throw new Error(`Missing ${locale} ${domain}.${key}`);
          const textOnly = message.replace(
            /<(em|b|strong|link|time)>[^<>]*<\/\1>|<br>/g,
            '',
          );
          expect(message.trim(), `Blank ${domain}.${key}`).not.toBe('');
          expect(placeholders(message), `${domain}.${key} variables`).toEqual(
            placeholders(value),
          );
          expect(tags(message), `${domain}.${key} styling`).toEqual(tags(value));
          expect(textOnly, `Malformed markup in ${domain}.${key}`).not.toMatch(
            /<\/?[a-z][^>]*>/i,
          );
          expect(
            message.replace(/\{\w+\}/g, ''),
            `Malformed variable in ${domain}.${key}`,
          ).not.toMatch(/[{}]/);
        }
      }
    },
  );

  it('resolves the hosting base and each route without interpreting a prefix as a language', () => {
    expect(localeFromPath('/prefix/id/', '/prefix/')).toBe('id');
    expect(localeFromPath('/prefix/zh/', '/prefix')).toBe('zh-Hans');
    expect(localeFromPath('/prefix/', '/prefix')).toBe('en');
    expect(localeFromPath('/id/', '/id/')).toBe('en');
    expect(localePath('/work/', 'zh-Hans')).toBe('/work/zh/');
    expect(localePath('/', 'en')).toBe('/');
  });

  it('keeps interpolated data inert and reads browser placeholders without evaluating them', () => {
    expect(interpolate('{author} · {count}', { author: '{count}', count: 4 })).toBe(
      '{count} · 4',
    );
    expect(translate('id', 'contributions.resultsAll')).toContain('{total}');
    const text = richText('zh-Hans', 'experience.aboutTitle', {
      name: '<em>visitor</em>',
    });
    expect(text.filter(({ kind }) => kind === 'em')).toHaveLength(1);
    expect(text.find(({ kind }) => kind === 'text')?.text).toContain(
      '<em>visitor</em>',
    );
    expect(
      richText('en', 'home.closingQuote')
        .map(({ text }) => text)
        .join(''),
    ).toBe('“He who has a why to live can bear almost any how.”');
  });
});
