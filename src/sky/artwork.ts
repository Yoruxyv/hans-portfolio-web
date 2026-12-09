import provenance from '@/content/provenance.json';
import { media } from '@/shared/media';

export const painting = provenance.artwork;
export const paintingSrcset = painting.delivery.renditions
  .map((asset) => `${media(asset.file)} ${asset.width}w`)
  .join(', ');
