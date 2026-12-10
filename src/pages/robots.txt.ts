import type { APIRoute } from 'astro';
import { indexable } from '@/seo/indexing';
import { canonicalHome } from '@/seo/site';

export const GET: APIRoute = () => {
  const lines = ['User-agent: *', 'Disallow:'];
  // Let crawlers read the noindex tag on preview pages without advertising a sitemap.
  if (indexable) {
    lines.push('', `Sitemap: ${new URL('sitemap.xml', canonicalHome()).href}`);
  }
  return new Response(lines.join('\n') + '\n', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
