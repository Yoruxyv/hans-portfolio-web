import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import provenance from '@/content/provenance.json';
import { profile } from '@/profile/editorial';
import { socialImage } from '@/seo/site';

const root = new URL('../../', import.meta.url);
const path = (file: string) => fileURLToPath(new URL(file, root));
const fontfile = path('src/assets/manrope-variable.ttf');
const { width, height } = socialImage;

function text(value: string, size: number, color: string, weight: string) {
  const escaped = value.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  return sharp({
    text: {
      text: `<span foreground="${color}">${escaped}</span>`,
      font: `Manrope ${weight} ${size}`,
      fontfile,
      rgba: true,
    },
  })
    .resize({ width: 620, withoutEnlargement: true })
    .png()
    .toBuffer();
}

const artwork = await sharp(path('public/media/' + provenance.artwork.file))
  .resize(734, height, { fit: 'cover', position: 'east' })
  .toBuffer();
const shade = Buffer.from(`
  <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs>
      <linearGradient id="shade">
        <stop offset=".39" stop-color="#080e25"/>
        <stop offset=".62" stop-color="#080e25" stop-opacity=".74"/>
        <stop offset="1" stop-color="#080e25" stop-opacity=".10"/>
      </linearGradient>
    </defs>
    <rect width="1200" height="630" fill="url(#shade)"/>
    <path fill="#ecdeb2" d="m115 186 3.4 11.6 11.6 3.4-11.6 3.4-3.4 11.6-3.4-11.6-11.6-3.4 11.6-3.4Z"
      transform="rotate(22 115 201)"/>
  </svg>
`);
const title = await text(profile.displayName, 75, '#f1eee4', 'Bold');
const subtitle = await text(profile.seo.topic, 29, '#ecdeb2', 'SemiBold');

await sharp({ create: { width, height, channels: 3, background: '#080e25' } })
  .composite([
    { input: artwork, left: width - 734, top: 0 },
    { input: shade },
    { input: title, left: 99, top: 248 },
    { input: subtitle, left: 103, top: 353 },
  ])
  .jpeg({ quality: 84, mozjpeg: true })
  .toFile(path('public/' + socialImage.file));

const favicon = path('public/favicon.svg');
await sharp(favicon).resize(32, 32).png().toFile(path('public/favicon-32.png'));
await sharp(favicon).resize(180, 180).png().toFile(path('public/apple-touch-icon.png'));
