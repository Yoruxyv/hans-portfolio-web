// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import sharp from 'sharp';
import { expect, it } from 'vitest';
import { depthMaskFile } from '@/shared/painting-depth';
import {
  deskWindow,
  moonkeeperWindow,
  nurseryWindow,
  trainWindow,
  visitorWindow,
  windWindow,
} from '@/sky/build/artwork';

it('keeps every moving opening on the flat village contour, including bilinear neighbours', async () => {
  const {
    data,
    info: { width, height },
  } = await sharp('public/media/' + depthMaskFile)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  // Combined pointer and ambient extrema, at the largest (fine pointer) scale.
  const disparity = (143 / 255 - 0.24) * 1.05;
  const dx = (0.012 + 0.007) * disparity;
  const dy = (0.006 + 0.0018) * disparity;
  for (const point of [
    deskWindow,
    deskWindow.compact,
    nurseryWindow,
    visitorWindow,
    windWindow,
    trainWindow,
    moonkeeperWindow,
  ]) {
    const u = point.x / 1879;
    const v = point.y / 1500;
    // Outside the sky flow and the shader's edge attenuation.
    expect(v - dy).toBeGreaterThan(0.77);
    expect(Math.min(u - dx, 1 - u - dx, 1 - v - dy)).toBeGreaterThan(0.077);
    const depths = new Set<number | undefined>();
    const left = Math.floor((u - dx) * width - 0.5);
    const right = Math.ceil((u + dx) * width - 0.5);
    const top = Math.floor((v - dy) * height - 0.5);
    const bottom = Math.ceil((v + dy) * height - 0.5);
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) depths.add(data[y * width + x]);
    expect([...depths], JSON.stringify(point)).toEqual([143]);
  }
});
