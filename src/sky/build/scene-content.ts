import { createHash } from 'node:crypto';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { localePath, type Locale } from '@/i18n/locales';
import TrainScene from '@/sky/train/TrainScene.astro';
import WindScene from '@/sky/wind/WindScene.astro';
import MoonkeeperScene from '@/sky/moonkeeper/MoonkeeperScene.astro';
import NurseryScene from '@/sky/nursery/NurseryScene.astro';
import VisitorScene from '@/sky/visitor/VisitorScene.astro';
import AtlasScene from '@/sky/atlas/AtlasScene.astro';

const scenes = {
  atlas: AtlasScene,
  wind: WindScene,
  train: TrainScene,
  nursery: NurseryScene,
  visitor: VisitorScene,
  moonkeeper: MoonkeeperScene,
};
export const sceneNames = [
  'nursery',
  'visitor',
  'moonkeeper',
  'wind',
  'train',
  'atlas',
] as const;

// Generate the endpoint and its integrity attribute from the same localized markup.
export async function sceneContent(name: keyof typeof scenes, locale: Locale) {
  const container = await AstroContainer.create();
  const request = new Request(
    new URL(localePath(import.meta.env.BASE_URL, locale), 'https://localhost'),
  );
  const html = await container.renderToString(scenes[name], { request });
  const hash = createHash('sha256').update(html).digest();
  return {
    html,
    // Match the eight-character fingerprint recognized by the deployment verifier.
    fingerprint: hash.toString('base64url').slice(0, 8),
    integrity: 'sha256-' + hash.toString('base64'),
  };
}
