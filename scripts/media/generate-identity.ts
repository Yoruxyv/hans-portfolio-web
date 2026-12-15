// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import provenance from '@/content/provenance.json';
import { profile } from '@/profile/editorial';
import { localizedPages, socialImage } from '@/seo/site';
import { translate } from '@/i18n/index';

const root = new URL('../../', import.meta.url);
const path = (file: string) => fileURLToPath(new URL(file, root));
const fontfile = path('src/assets/manrope-variable.ttf');
const { width, height } = socialImage;
const safeInset = 72;
const safeTextWidth = height - safeInset * 2;
const artworkWidth = 840;
const artworkLeft = 96;

async function centeredText(
  value: string,
  size: number,
  color: string,
  weight: string,
  top: number,
  chinese = false,
) {
  const escaped = value.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  const { data, info } = await sharp({
    text: {
      text: `<span foreground="${color}">${escaped}</span>`,
      font: chinese ? `Noto Sans SC ${size}` : `Manrope ${weight} ${size}`,
      fontfile: chinese ? path('src/assets/noto-sans-sc-portfolio.woff2') : fontfile,
      rgba: true,
    },
  })
    .resize({ width: safeTextWidth, withoutEnlargement: true })
    .png()
    .toBuffer({ resolveWithObject: true });
  return { input: data, left: Math.floor((width - info.width) / 2), top };
}

const painting = sharp(path('public/media/' + provenance.artwork.file));
const { width: sourceWidth, height: sourceHeight } = await painting.metadata();
const artworkInset = 20;
const artwork = await painting
  .extract({
    left: artworkInset,
    top: artworkInset,
    width: sourceWidth - 2 * artworkInset,
    height: sourceHeight - 2 * artworkInset,
  })
  .resize(artworkWidth, height, { fit: 'cover', position: 'north' })
  .toBuffer();
const shade = Buffer.from(`
  <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs>
      <linearGradient id="shade">
        <stop offset="${artworkLeft / width}" stop-color="#080e25"/>
        <stop offset=".24" stop-color="#080e25" stop-opacity=".45"/>
        <stop offset=".69" stop-color="#080e25" stop-opacity=".12"/>
        <stop offset=".75" stop-color="#080e25" stop-opacity=".55"/>
        <stop offset="${(artworkLeft + artworkWidth) / width}" stop-color="#080e25"/>
      </linearGradient>
      <radialGradient id="text-wash" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse"
        gradientTransform="translate(${width / 2} 300) scale(390 208)">
        <stop offset=".45" stop-color="#080e25" stop-opacity=".90"/>
        <stop offset=".68" stop-color="#080e25" stop-opacity=".74"/>
        <stop offset="1" stop-color="#080e25" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${width}" height="${height}" fill="url(#shade)"/>
    <rect width="${width}" height="${height}" fill="url(#text-wash)"/>
    <path fill="#ecdeb2" d="M0-15 3.4-3.4 15 0 3.4 3.4 0 15-3.4 3.4-15 0-3.4-3.4Z"
      transform="translate(${width / 2} 194) rotate(22)"/>
  </svg>
`);
const title = await centeredText(profile.displayName, 84, '#f1eee4', 'Bold', 242);
for (const { locale, image } of localizedPages) {
  const subtitle = await centeredText(
    translate(locale, 'seo.topic'),
    29,
    '#ecdeb2',
    'SemiBold',
    348,
    locale === 'zh-Hans',
  );
  await sharp({ create: { width, height, channels: 3, background: '#080e25' } })
    .composite([
      { input: artwork, left: artworkLeft, top: 0 },
      { input: shade },
      title,
      subtitle,
    ])
    .jpeg({ quality: locale === 'en' ? 84 : 63, mozjpeg: true })
    .toFile(path('public/' + image));
}

const favicon = path('public/favicon.svg');
await sharp(favicon).resize(32, 32).png().toFile(path('public/favicon-32.png'));
await sharp(favicon).resize(180, 180).png().toFile(path('public/apple-touch-icon.png'));
