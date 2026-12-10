import type { APIRoute } from 'astro';
import { canonicalHome } from '@/seo/site';

export const GET: APIRoute = () => {
  const location = canonicalHome().href.replaceAll('&', '&amp;');
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${location}</loc></url></urlset>\n`,
    { headers: { 'Content-Type': 'application/xml; charset=utf-8' } },
  );
};
