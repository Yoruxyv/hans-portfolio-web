// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { Palette } from './timbre';

// The cover settles last. A page starts at the outer edge and folds inward.
/** Schedule the cover when opening is true or a single page turn otherwise. */
export function book({ brush, cloth, fibres }: Palette, opening: boolean) {
  const at = opening ? 0.3 : 0,
    d = opening ? 0.56 : 0.64,
    f = opening ? 1710 : 1330,
    g = opening ? 0.098 : 0.146;
  const p = opening ? 0.21 : 0.45,
    to = opening ? -0.31 : -0.46;
  if (opening) {
    cloth(0.01, 0.74, 811, 0.15, -0.28, 0.19);
    fibres(0.069, 0.244, 14, 1160, 0.056, -0.32, -0.14);
    brush(0.03, 0.46, 220, 483, 0.109, 0.21, -0.22, -0.11, 2.62);
    brush(0.613, 0.23, 298, 113, 0.16, 0.04, -0.19);
  } else cloth(0.073, 0.45, 651, 0.071, 0.32, -0.23);
  brush(at, d * 0.62, f * 0.42, f * 1.52, g, 0.45, p, to);
  fibres(at + d * 0.1, d * 0.39, 8, f * 1.6, g * 0.45, p, to);
  brush(at + d * 0.39, d * 0.61, f * 1.6, f * 0.24, g * 0.79, 0.11, to, to * 0.62);
  brush(at + d * 0.6, d * 0.35, 373, 149, g * 0.93, 0.06, to);
}
