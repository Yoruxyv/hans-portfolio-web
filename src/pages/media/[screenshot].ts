import type { APIRoute, GetStaticPaths } from 'astro';
import { validateProjectMedia } from '@/projects/media';

const screenshotDirectory =
  process.env.PORTFOLIO_VISUAL_CONTENT === '1'
    ? 'tests/fixtures/visual/media'
    : undefined;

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
