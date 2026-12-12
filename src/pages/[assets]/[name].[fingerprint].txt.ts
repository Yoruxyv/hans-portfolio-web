import type { APIRoute } from 'astro';
import { sceneContent, sceneNames } from '@/components/scene-content';
import { languages } from '@/i18n/locales';

export function getStaticPaths() {
  return Promise.all(
    sceneNames.flatMap((name) =>
      languages.map(async (locale) => {
        const { html, fingerprint } = await sceneContent(name, locale);
        return {
          params: { assets: '_astro', name, fingerprint },
          props: { html },
        };
      }),
    ),
  );
}

export const GET: APIRoute<{ html: string }> = ({ props }) =>
  new Response(props.html, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
