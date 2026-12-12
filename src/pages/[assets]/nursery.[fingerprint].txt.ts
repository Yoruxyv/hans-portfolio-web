import type { APIRoute } from 'astro';
import { nurseryContent } from '@/components/nursery-content';
import { languages } from '@/i18n/locales';

export function getStaticPaths() {
  return Promise.all(
    languages.map(async (locale) => {
      const { html, fingerprint } = await nurseryContent(locale);
      return {
        params: { assets: '_astro', fingerprint },
        props: { html },
      };
    }),
  );
}

export const GET: APIRoute<{ html: string }> = ({ props }) =>
  new Response(props.html, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
