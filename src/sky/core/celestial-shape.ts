// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
/** Center a 216px shape at CSS coordinates x and y with rotation in radians. */
export function pose(x: number, y: number, angle: number, scale: number) {
  return `left:${x - 108}px;top:${y - 108}px;--angle:${angle}rad;--flight-size:${scale}`;
}
