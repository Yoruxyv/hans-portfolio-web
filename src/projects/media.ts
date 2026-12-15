// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { z } from 'zod';
import provenance from '@/content/provenance.json';
import { depthMask } from '@/shared/painting-depth';
import { projectSelections } from './definition';

export const projectMediaDirectory = 'src/assets/project-screenshots';
export const screenshotPixelLimit = 18_000_000;
export const lazyImageBudget = 1360 * 1024;
export const imageExtension = /\.(?:avif|gif|ico|jpe?g|png|svg|webp)$/i;

const fileFacts = {
  file: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*\.(?:png|webp)$/),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  bytes: z.number().int().positive(),
};
const screenshot = z.strictObject({
  ...fileFacts,
  name: z.string().min(1),
  source_url: z.url({ protocol: /^https$/ }),
  source_repository: z.string().min(1),
  source_path: z.string().min(1),
  source_git_blob_sha: z.string().regex(/^[a-f0-9]{40}$/),
  rights: z.string().min(1).regex(/\S/),
  format: z.enum(['PNG', 'WEBP']),
  mode: z.enum(['RGB', 'RGBA']),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  unchanged_source_bytes: z.boolean(),
  original: z.strictObject(fileFacts).optional(),
});

export const projectScreenshots = z
  .array(screenshot)
  .parse(provenance.project_screenshots);
export const selectedScreenshotNames = new Set(
  projectSelections.highlighted.map(({ card }) => card.screenshot),
);
export const publicArtwork = [
  provenance.artwork,
  ...provenance.artwork.delivery.renditions,
];
const publicImages = new Set(
  [...publicArtwork, provenance.profile_avatar, depthMask].map(({ file }) => file),
);

export const sha256 = (bytes: Buffer) =>
  createHash('sha256').update(bytes).digest('hex');

/** Inspect encoded screenshot bytes before comparing them with provenance. */
export async function screenshotFacts(bytes: Buffer) {
  const { format, width, height, hasAlpha, pages } = await sharp(bytes, {
    limitInputPixels: screenshotPixelLimit,
  }).metadata();
  if (
    !width ||
    !height ||
    width * height > screenshotPixelLimit ||
    (format !== 'png' && format !== 'webp') ||
    (pages ?? 1) !== 1
  )
    throw new Error('Use a single PNG or WebP screenshot within the pixel limit.');
  return {
    format: format === 'png' ? 'PNG' : 'WEBP',
    mode: hasAlpha ? 'RGBA' : 'RGB',
    width,
    height,
    bytes: bytes.length,
    sha256: sha256(bytes),
  };
}

async function readScreenshot(
  expected: { file: string; bytes: number; sha256: string },
  filenames: Set<string>,
  directory: string,
) {
  if (!filenames.has(expected.file))
    throw new Error(`Missing file or wrong filename case: ${expected.file}.`);
  const bytes = await readFile(join(directory, expected.file));
  if (bytes.length !== expected.bytes || sha256(bytes) !== expected.sha256)
    throw new Error(`Byte count or SHA-256 does not match ${expected.file}.`);
  return bytes;
}

/**
 * Include the Git blob header so a local screenshot can be compared to its upstream object ID.
 */
export function gitBlobSha(actual: Buffer) {
  return createHash('sha1')
    .update(`blob ${actual.length}\0`)
    .update(actual)
    .digest('hex');
}

async function verifyDerivative(original: Buffer, derivative: Buffer) {
  const pixels = (image: Buffer) =>
    sharp(image, { limitInputPixels: screenshotPixelLimit })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
  const source = await pixels(original);
  const result = await pixels(derivative);
  if (
    source.info.width !== result.info.width ||
    source.info.height !== result.info.height ||
    !source.data.equals(result.data)
  )
    throw new Error(
      'A derived screenshot must preserve the original dimensions and decoded pixels.',
    );
}

async function validateScreenshot(
  item: z.infer<typeof screenshot>,
  filenames: Set<string>,
  directory: string,
) {
  const data = await readScreenshot(item, filenames, directory);
  const facts = await screenshotFacts(data);
  const extension = facts.format === 'PNG' ? '.png' : '.webp';
  for (const field of ['format', 'mode', 'width', 'height'] as const) {
    if (facts[field] !== item[field])
      throw new Error(
        `${field}: recorded ${item[field]}, file contains ${facts[field]}.`,
      );
  }
  if (!item.file.endsWith(extension))
    throw new Error(`Use the ${extension} filename extension.`);
  const url = new URL(item.source_url);
  if (url.username || url.password)
    throw new Error('Use a source URL without credentials.');
  if (item.unchanged_source_bytes === !!item.original)
    throw new Error('Record the original file for a derivative only.');
  const original = item.original
    ? await readScreenshot(item.original, filenames, directory)
    : data;
  if (gitBlobSha(original) !== item.source_git_blob_sha)
    throw new Error('Source bytes do not match the recorded Git blob.');
  if (item.original) await verifyDerivative(original, data);
  return data;
}

async function validateInventory(
  filenames: Set<string>,
  used: Set<string>,
  publicDirectory: string,
) {
  const unrecorded = [...filenames].find((file) => !used.has(file));
  if (unrecorded) throw new Error(`Project media lacks provenance: ${unrecorded}.`);
  const unreferenced = (await readdir(publicDirectory)).find(
    (file) => imageExtension.test(file) && !publicImages.has(file),
  );
  if (unreferenced)
    throw new Error(
      `Unreferenced public image: ${unreferenced}. Keep project originals in ${projectMediaDirectory}.`,
    );
}

/**
 * Validate every manifest entry before exposing selected screenshots.
 * @param shotsDirectory - Originals and derivatives, or the frozen visual equivalents.
 * @param publicDirectory - Separate public tree checked for unexpected images.
 * @returns Verified delivery bytes keyed by filename for selected screenshots only.
 * @throws If inventory, provenance, file identity or decoded metadata disagree.
 */
export async function validateProjectMedia(
  manifest = projectScreenshots,
  shotsDirectory = projectMediaDirectory,
  publicDirectory = 'public/media',
) {
  const filenames = new Set(await readdir(shotsDirectory));
  const used = new Set<string>();
  const result = new Map<string, Buffer>();
  const keys = new Set<string>();
  for (const item of manifest) {
    try {
      if (
        keys.has(item.name) ||
        used.has(item.file) ||
        (item.original && used.has(item.original.file))
      )
        throw new Error('Duplicate screenshot key or filename.');
      if (item.original?.file === item.file)
        throw new Error('Use distinct original and derivative filenames.');
      const data = await validateScreenshot(item, filenames, shotsDirectory);
      keys.add(item.name);
      used.add(item.file);
      if (item.original) used.add(item.original.file);
      if (selectedScreenshotNames.has(item.name)) result.set(item.file, data);
    } catch (error) {
      throw new Error(
        `src/content/provenance.json · ${item.name} · ${error instanceof Error ? error.message : 'Unable to validate screenshot.'}`,
        { cause: error },
      );
    }
  }
  await validateInventory(filenames, used, publicDirectory);
  return result;
}
