// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
/** Resolve a relative media filename under the current Astro deployment base. */
export function media(file: string): string {
  return `${import.meta.env.BASE_URL.replace(/\/$/, '')}/media/${file}`;
}
