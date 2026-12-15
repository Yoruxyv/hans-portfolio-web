// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
export const portfolioPreviewPort = 4173;

/** Normalize the trailing slash for directory-relative preview links. */
export function siteBase(value = '/') {
  return value.replace(/\/$/, '') + '/';
}
