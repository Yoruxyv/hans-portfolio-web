import { createHash } from 'node:crypto';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { localePath, type Locale } from '@/i18n/locales';
import NurseryScene from '@/sky/NurseryScene.astro';

// Generate the endpoint and its integrity attribute from the same localized markup.
export async function nurseryContent(locale: Locale) {
  const container = await AstroContainer.create();
  const request = new Request(
    new URL(localePath(import.meta.env.BASE_URL, locale), 'https://localhost'),
  );
  const html = await container.renderToString(NurseryScene, { request });
  const hash = createHash('sha256').update(html).digest();
  return {
    html,
    // Match the eight-character fingerprint recognized by the deployment verifier.
    fingerprint: hash.toString('base64url').slice(0, 8),
    integrity: 'sha256-' + hash.toString('base64'),
  };
}
