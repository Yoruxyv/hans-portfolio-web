// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { APIRoute, GetStaticPaths } from 'astro';
import { validateProjectMedia } from '@/projects/media';

const screenshotDirectory =
  process.env.PORTFOLIO_VISUAL_CONTENT === '1'
    ? 'tests/fixtures/visual/media'
    : undefined;

/**
 * Pass verified screenshot bytes through route props so GET needs no path-based file lookup.
 */
export const getStaticPaths: GetStaticPaths = async () =>
  [...(await validateProjectMedia(undefined, screenshotDirectory))].map(
    ([screenshot, data]) => ({
      params: { screenshot },
      props: { data },
    }),
  );

export const GET: APIRoute = ({ params, props }) => {
  const data: unknown = props['data'];
  if (!(data instanceof Uint8Array))
    throw new Error('Missing verified screenshot bytes.');
  return new Response(Uint8Array.from(data), {
    headers: {
      'Content-Type': params['screenshot']?.endsWith('.webp')
        ? 'image/webp'
        : 'image/png',
    },
  });
};
