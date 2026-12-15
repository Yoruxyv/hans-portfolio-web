// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { APIRoute } from 'astro';
import { sceneContent, sceneNames } from '@/sky/build/scene-content';
import { languages } from '@/i18n/locales';

/**
 * Generate a distinct text resource for each localized scene using its rendered digest.
 */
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
