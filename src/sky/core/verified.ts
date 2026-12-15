// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
/**
 * Fetch one integrity-checked same-origin resource without following redirects.
 * @param url - Build-selected resource URL. The caller supplies the fingerprinted path.
 * @param integrity - Fetch integrity metadata from the matching build or asset table.
 * @param signal - Cancels the transfer and subsequent body consumption.
 * @returns A successful response whose body the caller still needs to consume.
 * @throws For absent metadata, transport or integrity failures, abort or non-2xx status.
 */
export async function verified(
  url: string | undefined,
  integrity: string | undefined,
  signal: AbortSignal,
) {
  if (!url || !integrity) throw new Error('Scene unavailable');
  const response = await fetch(url, {
    mode: 'same-origin',
    redirect: 'error',
    integrity,
    signal,
  });
  if (!response.ok) throw new Error('Scene unavailable');
  return response;
}
