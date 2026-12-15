// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type common from './locales/en/common.json';
import type home from './locales/en/home.json';
import type projects from './locales/en/projects.json';
import type contributions from './locales/en/contributions.json';
import type experience from './locales/en/experience.json';
import type seo from './locales/en/seo.json';

export type EnglishCatalog = {
  common: typeof common;
  home: typeof home;
  projects: typeof projects;
  contributions: typeof contributions;
  experience: typeof experience;
  seo: typeof seo;
};

export type Namespace = keyof EnglishCatalog;
export type MessageKey = {
  [Domain in Namespace]: `${Domain}.${keyof EnglishCatalog[Domain] & string}`;
}[Namespace];

export type Values = Readonly<Record<string, string | number>>;
export type Catalog = {
  [Domain in Namespace]: Record<keyof EnglishCatalog[Domain], string>;
};
