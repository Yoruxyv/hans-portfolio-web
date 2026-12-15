// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
export const locales = {
  en: { path: '', label: 'EN', name: 'English', og: 'en_US' },
  id: { path: 'id/', label: 'ID', name: 'Bahasa Indonesia', og: 'id_ID' },
  'zh-Hans': { path: 'zh/', label: '中文', name: '简体中文', og: 'zh_CN' },
} as const;

export type Locale = keyof typeof locales;
export const languages = ['en', 'id', 'zh-Hans'] as const;

/** Strip the known deployment prefix before matching id or zh. Default to English. */
export function localeFromPath(pathname: string, base = '/'): Locale {
  const relative = pathname.slice(base.replace(/\/$/, '').length).replace(/^\//, '');
  if (relative === 'id' || relative.startsWith('id/')) return 'id';
  if (relative === 'zh' || relative.startsWith('zh/')) return 'zh-Hans';
  return 'en';
}

/** Join a deployment base and locale as a directory URL ending in a slash. */
export function localePath(base: string, locale: Locale) {
  return base.replace(/\/$/, '') + '/' + locales[locale].path;
}
