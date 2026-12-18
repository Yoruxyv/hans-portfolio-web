// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import sharp from 'sharp';
import type { ProfileSnapshot } from '@/profile/snapshot';

/** Decode the emitted WebP once, after its digest has matched the live snapshot. */
export async function verifyAvatar(bytes: Buffer, expected: ProfileSnapshot['avatar']) {
  const image = sharp(bytes, { limitInputPixels: expected.width * expected.height });
  const { format, pages } = await image.metadata();
  if (format !== 'webp' || (pages ?? 1) !== 1)
    throw Error('Expected a single WebP avatar.');
  const { info } = await image.raw().toBuffer({ resolveWithObject: true });
  if (info.width !== expected.width || info.height !== expected.height)
    throw Error('Decoded avatar dimensions disagree with the snapshot.');
}
