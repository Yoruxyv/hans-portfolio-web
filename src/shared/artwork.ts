import provenance from '@/content/provenance.json';
import { media } from './media';

export const painting = provenance.artwork;
export const paintingSizes = '(max-width: 760px) 100vw, 80vw';
export const paintingSrcset = painting.renditions
  .map((asset) => `${media(asset.file)} ${asset.width}w`)
  .join(', ');
