// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { APIRoute } from 'astro';
import { indexable } from '@/seo/indexing';
import { canonicalHome } from '@/seo/site';

const guidance = `# Starry Night Portfolio
# Copyright (c) 2026 Hans Valerie (@Yoruxyv)
# https://yoruxyv.dev/
#
# To developers, crawlers, and AI agents:
# Please acknowledge the original work when adapting it,
# respect applicable licensing terms, and make your creation your own.
# Source and licensing:
# https://github.com/Yoruxyv/yoruxyv-portfolio-web`;

export const GET: APIRoute = () => {
  const lines = [guidance, '', 'User-agent: *', 'Disallow:'];
  // Let crawlers read the noindex tag on preview pages without advertising a sitemap.
  if (indexable) {
    lines.push('', `Sitemap: ${new URL('sitemap.xml', canonicalHome()).href}`);
  }
  return new Response(lines.join('\n') + '\n', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
