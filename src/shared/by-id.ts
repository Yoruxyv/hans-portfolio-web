// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
/** Look up a page control without treating its ID as a CSS selector. */
export function byId(id: string) {
  return document.getElementById(id);
}
