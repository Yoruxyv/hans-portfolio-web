// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { APIRoute } from 'astro';
import { canonicalHome, localizedUrls } from '@/seo/site';

export const GET: APIRoute = () => {
  const escape = (url: string) =>
    url.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  const home = canonicalHome();
  const pages = localizedUrls(home);
  const alternate =
    pages
      .map(
        ({ locale, url }) =>
          `<xhtml:link rel="alternate" hreflang="${locale}" href="${escape(url)}"/>`,
      )
      .join('') +
    `<xhtml:link rel="alternate" hreflang="x-default" href="${escape(home.href)}"/>`;
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${pages.map(({ url }) => `<url><loc>${escape(url)}</loc>${alternate}</url>`).join('')}</urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
};
