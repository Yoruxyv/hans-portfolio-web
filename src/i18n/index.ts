// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { localeFromPath, type Locale } from './locales';
import type { Catalog, MessageKey, Values } from './types';

import enCommon from './locales/en/common.json';
import enHome from './locales/en/home.json';
import enProjects from './locales/en/projects.json';
import enContributions from './locales/en/contributions.json';
import enExperience from './locales/en/experience.json';
import enSeo from './locales/en/seo.json';
import idCommon from './locales/id/common.json';
import idHome from './locales/id/home.json';
import idProjects from './locales/id/projects.json';
import idContributions from './locales/id/contributions.json';
import idExperience from './locales/id/experience.json';
import idSeo from './locales/id/seo.json';
import zhCommon from './locales/zh/common.json';
import zhHome from './locales/zh/home.json';
import zhProjects from './locales/zh/projects.json';
import zhContributions from './locales/zh/contributions.json';
import zhExperience from './locales/zh/experience.json';
import zhSeo from './locales/zh/seo.json';

export const catalogs = {
  en: {
    common: enCommon,
    home: enHome,
    projects: enProjects,
    contributions: enContributions,
    experience: enExperience,
    seo: enSeo,
  },
  id: {
    common: idCommon,
    home: idHome,
    projects: idProjects,
    contributions: idContributions,
    experience: idExperience,
    seo: idSeo,
  },
  'zh-Hans': {
    common: zhCommon,
    home: zhHome,
    projects: zhProjects,
    contributions: zhContributions,
    experience: zhExperience,
    seo: zhSeo,
  },
} satisfies Record<Locale, Catalog>;

function message(locale: Locale, key: string) {
  const dot = key.indexOf('.');
  const domain = key.slice(0, dot);
  const id = key.slice(dot + 1);
  const domains: Readonly<Record<string, Readonly<Record<string, string>>>> =
    catalogs[locale];
  const entries = Object.hasOwn(domains, domain) ? domains[domain] : undefined;
  const text = entries && Object.hasOwn(entries, id) ? entries[id] : undefined;
  if (text === undefined) throw new Error(`Unknown translation key: ${key}`);
  return text;
}

/** Expand an @i18n: reference in the selected locale and preserve literal copy. */
export function resolveEditorial(locale: Locale, value: string) {
  return value.startsWith('@i18n:') ? message(locale, value.slice(6)) : value;
}

/** Replace named placeholders from own properties. Missing keys remain visible. */
export function interpolate(template: string, values: Values = {}) {
  return template.replace(/\{(\w+)\}/g, (token, key: string) =>
    Object.hasOwn(values, key) ? String(values[key]) : token,
  );
}

/** Look up a catalog key and interpolate its values as plain text. */
export function translate(locale: Locale, key: MessageKey, values?: Values) {
  return interpolate(message(locale, key), values);
}

const marks = {
  em: 'em',
  b: 'b',
  strong: 'strong',
  link: 'link',
  time: 'time',
} as const;
type RichMark = keyof typeof marks;
const richMarks: Readonly<Record<string, RichMark>> = marks;

/**
 * Split approved marks into renderable parts before interpolating values.
 * Consumers render the resulting text through Astro escaping.
 */
export function richText(locale: Locale, key: MessageKey, values?: Values) {
  const template = message(locale, key);
  const parts: {
    kind: 'text' | RichMark | 'break';
    text: string;
  }[] = [];
  let start = 0;
  for (const token of template.matchAll(
    /<(em|b|strong|link|time)>([^<>]*)<\/\1>|<br>/g,
  )) {
    if (start < token.index)
      parts.push({
        kind: 'text',
        text: interpolate(template.slice(start, token.index), values),
      });
    const kind = richMarks[token[1] ?? ''];
    parts.push({ kind: kind ?? 'break', text: interpolate(token[2] ?? '', values) });
    start = token.index + token[0].length;
  }
  if (start < template.length)
    parts.push({ kind: 'text', text: interpolate(template.slice(start), values) });
  return parts;
}

/** Map stable classification keys to translated archive filter labels. */
export function categoryLabel(
  locale: Locale,
  category: 'code' | 'documentation' | 'localization',
) {
  const keys = {
    code: 'contributions.filterCode',
    documentation: 'contributions.filterDocumentation',
    localization: 'contributions.filterLocalization',
  } as const;
  return translate(locale, keys[category]);
}

/**
 * Bind copy, number and date helpers to a route for one static render.
 * @param pathname - Request pathname including the deployment prefix.
 * @param base - Astro base path shared with the locale routes.
 */
export function pageLanguage(pathname: string, base: string) {
  const locale = localeFromPath(pathname, base);
  return {
    locale,
    copy: (reference: string) => resolveEditorial(locale, reference),
    t: (key: MessageKey, values?: Values) => translate(locale, key, values),
    number: (value: number, options?: Intl.NumberFormatOptions) =>
      value.toLocaleString(locale, options),
    date: (value: string, month: 'long' | 'short' = 'short') =>
      new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : locale, {
        day: 'numeric',
        month,
        year: 'numeric',
        timeZone: 'UTC',
      })
        .format(new Date(value))
        .replace(/\bSept\b/, 'Sep'),
  };
}
