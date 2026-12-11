export const locales = {
  en: { path: '', label: 'EN', name: 'English', og: 'en_US' },
  id: { path: 'id/', label: 'ID', name: 'Bahasa Indonesia', og: 'id_ID' },
  'zh-Hans': { path: 'zh/', label: '中文', name: '简体中文', og: 'zh_CN' },
} as const;

export type Locale = keyof typeof locales;
export const languages = ['en', 'id', 'zh-Hans'] as const;

export function localeFromPath(pathname: string, base = '/'): Locale {
  const relative = pathname.slice(base.replace(/\/$/, '').length).replace(/^\//, '');
  if (relative === 'id' || relative.startsWith('id/')) return 'id';
  if (relative === 'zh' || relative.startsWith('zh/')) return 'zh-Hans';
  return 'en';
}

export function localePath(base: string, locale: Locale) {
  return base.replace(/\/$/, '') + '/' + locales[locale].path;
}
