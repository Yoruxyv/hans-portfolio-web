// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
/** Arithmetic mean and unbiased sample variance for recorded, measured batches. */
export function summarizeMeasurements(observations: number[]) {
  if (
    observations.length < 2 ||
    observations.some((value) => !Number.isFinite(value) || value <= 0)
  ) {
    throw new Error(
      'Recorded measurements require at least two positive finite observations.',
    );
  }
  const mean =
    observations.reduce((sum, value) => sum + value, 0) / observations.length;
  const deviation = Math.sqrt(
    observations.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
      (observations.length - 1),
  );
  return { mean, deviation };
}
