// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { basename, join, relative, sep } from 'node:path';
import {
  checkPerformance,
  windTextureLimit,
} from '../performance/performance-contract';
import { gzipSync } from 'node:zlib';
import provenance from '@/content/provenance.json';
import { loadProfile } from '@/profile/load';
import {
  imageExtension,
  lazyImageBudget,
  publicArtwork,
  selectedScreenshotNames,
} from '@/projects/media';
import { avatarByteLimit, avatarPath } from '@/profile/snapshot';
import { depthMask } from '@/shared/painting-depth';
import { localizedPages } from '@/seo/site';
import { verifyAvatar } from './verify-avatar';

const sha256 = (value: Buffer) => createHash('sha256').update(value).digest('hex');
const kib = 1024;
const budgets = {
  htmlGzip: 42 * kib,
  font: 74 * kib,
  hero: 770 * kib,
  lazyImages: lazyImageBudget,
  windTexture: windTextureLimit,
};

for (const file of await readdir('src/shared', { recursive: true })) {
  if (imageExtension.test(file) || /\.(?:ogg|wav|mp3|svg)$/i.test(file))
    throw new Error('Media needs a feature owner: src/shared/' + file);
}

const assets = await readdir('dist/_astro');
// Only this exact fingerprinted texture has a separate allowance. The full
// distribution inventory still owns and charges every file, including Wind.
const wind = assets.find((file) => /^wind\.[\w-]{8}\.webp$/.test(file));
if (!wind) throw new Error('Missing Wind texture.');
const valley = await readFile(join('dist/_astro', wind));
const artworkPaths = new Set(publicArtwork.map(({ file }) => 'media/' + file));
const lazyImagePaths = (await readdir('dist', { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && imageExtension.test(entry.name))
  .map((entry) =>
    relative('dist', join(entry.parentPath, entry.name)).split(sep).join('/'),
  )
  .filter((path) => !artworkPaths.has(path) && path !== '_astro/' + wind);
async function total(
  directory: string,
  files: string[],
  pattern: RegExp,
  gzip = false,
) {
  const relevant = files.filter((file) => pattern.test(file));
  if (relevant.length === 0)
    throw new Error(`Required build asset missing in ${directory}.`);
  const sizes = await Promise.all(
    relevant.map(async (file) => {
      const data = await readFile(join(directory, file));
      return gzip ? gzipSync(data).length : data.length;
    }),
  );
  return sizes.reduce((sum, value) => sum + value, 0);
}

const profile = await loadProfile(process.env.PORTFOLIO_REQUIRE_LIVE === '1');
const avatar = profile
  ? await readFile(join('dist', avatarPath(profile.avatar.sha256)))
  : undefined;
if (profile && (!avatar || sha256(avatar) !== profile.avatar.sha256))
  throw new Error('Generated avatar integrity failure.');
if (profile && avatar) await verifyAvatar(avatar, profile.avatar);

const knownFonts = [
  'manrope-variable',
  ...provenance.localized_typography.subsets.map(({ file }) =>
    file.replace('.woff2', ''),
  ),
];
const fontAssets = assets.filter((file) => file.endsWith('.woff2'));
if (fontAssets.length !== knownFonts.length)
  throw new Error('Unexpected set of built fonts.');

const measured = {
  htmlGzip: Math.max(
    ...(await Promise.all(
      localizedPages.map(({ file }) => total('dist', [file], /\.html$/, true)),
    )),
  ),
  font: Math.max(
    ...(await Promise.all(
      [
        /manrope-variable\..+\.woff2$/,
        /noto-sans-sc-portfolio\..+\.woff2$/,
        /noto-sans-sc-details\..+\.woff2$/,
      ].map((pattern) => total('dist/_astro', assets, pattern)),
    )),
  ),
  hero:
    (await readFile(join('dist/media', provenance.artwork.file))).length +
    (await readFile('dist/media/painting-shader.glsl')).length,
  windTexture: valley.length,
  lazyImages: await total('dist', lazyImagePaths, imageExtension),
};
for (const key of Object.keys(measured)) {
  const budget = Object.entries(budgets).find(([name]) => name === key)?.[1];
  const size = Object.entries(measured).find(([name]) => name === key)?.[1];
  if (size === undefined || budget === undefined || size > budget)
    throw new Error(
      `${key}: ${size ?? 'missing'} bytes exceeds ${budget ?? 'missing'}.`,
    );
  console.log(`${key}: ${size} / ${budget} bytes`);
}

// Offline checks reserve room for the largest authenticated profile.
if (measured.lazyImages - (avatar?.length ?? 0) + avatarByteLimit > lazyImageBudget)
  throw new Error('No room for a live avatar in the lazy image budget.');
const sheet = assets.find((file) => /^moonkeeper\.[\w-]{8}\.webp$/.test(file));
if (!sheet) throw new Error('Missing Moonkeeper texture.');
const texture = await readFile(join('dist/_astro', sheet));
const { width, height, hasAlpha } = await sharp(texture).metadata();
if (
  width !== 1152 ||
  height !== 1776 ||
  !hasAlpha ||
  !texture.equals(await readFile('src/sky/moonkeeper/moonkeeper.webp'))
)
  throw new Error('Invalid Moonkeeper texture.');

const facts = await sharp(valley).metadata();
if (
  facts.width !== 2240 ||
  facts.height !== 2496 ||
  !facts.hasAlpha ||
  !valley.equals(await readFile('src/sky/wind/wind.webp'))
)
  throw new Error('Invalid Wind texture.');

const images = [
  provenance.artwork,
  depthMask,
  ...provenance.artwork.delivery.renditions,
  ...provenance.project_screenshots.filter(({ name }) =>
    selectedScreenshotNames.has(name),
  ),
  provenance.profile_avatar,
];
for (const item of images) {
  if (sha256(await readFile(join('dist/media', basename(item.file)))) !== item.sha256)
    throw new Error(`Asset integrity failure: ${item.file}`);
}
for (const rendition of provenance.artwork.delivery.renditions) {
  const { length } = await readFile(join('dist/media', basename(rendition.file)));
  if (length !== rendition.bytes || length > budgets.hero)
    throw new Error(`Unexpected hero asset size: ${rendition.file} (${length} bytes).`);
}
for (const subset of provenance.localized_typography.subsets) {
  const asset = fontAssets.find((file) =>
    file.startsWith(subset.file.replace('.woff2', '.')),
  );
  if (!asset || sha256(await readFile(join('dist/_astro', asset))) !== subset.sha256)
    throw new Error(`Font integrity failure: ${subset.file}`);
}
const localizedLicense = provenance.localized_typography.license;
if (
  sha256(await readFile(join('dist/media', localizedLicense.file))) !==
  localizedLicense.sha256
)
  throw new Error('Noto Sans SC license integrity failure.');

for (const font of provenance.typography) {
  if (sha256(await readFile(join('src/assets', font.file))) !== font.sha256)
    throw new Error('Source font integrity failure.');
  const output = assets.find((file) => /^manrope-variable\..+\.woff2$/.test(file));
  if (
    !output ||
    sha256(await readFile(join('dist/_astro', output))) !== font.webfont.sha256
  )
    throw new Error('Font integrity failure.');
  if (
    sha256(await readFile(join('dist/media', font.license.file))) !==
    font.license.sha256
  )
    throw new Error('Font license integrity failure.');
}

const { report, activations, audio, trainAudio, encounters, effects, music } =
  checkPerformance();
console.log('Deferred lower sky', encounters);
console.log('Deferred Wind audio', audio);
console.log('Deferred Train audio', trainAudio);
console.log('Deferred soundscape', effects);
console.log('Deferred music', music);
console.log('Aggregate gzip bytes', {
  javascript: report.javascript.gzip,
  stylesheets: report.stylesheets.gzip,
  staticRaw: report.distributionBytes,
});
console.table(
  report.routes.map((r) => ({
    route: r.file,
    initial: r.text.brotli,
    html: r.html.brotli,
    js: r.javascript.brotli,
    decodedJs: r.javascript.raw,
    css: r.stylesheets.brotli,
    decodedCss: r.stylesheets.raw,
  })),
);
for (const item of activations)
  console.log('Cold activation per locale and distribution', item);
