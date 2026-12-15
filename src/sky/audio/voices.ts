// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { book } from './paper';
import type { Palette } from './timbre';
import type { Moment } from './cues';

/** Schedule the chosen synthesized gesture on the current foreground palette. */
export function paintVoice(id: Exclude<Moment, 'kitten'>, ink: Palette) {
  const { brush, glow, cloth, fibres, stroke } = ink;
  switch (id) {
    case 'flight':
      // One departure. Only the unpitched air remains at the continuation cap.
      brush(0, 0.43, 1430, 4560, 0.139, 0.32, -0.38, 0.14);
      brush(0.04, 1.15, 1040, 2200, 0.084, 0.22, -0.22, 0.35, 1.55);
      brush(0.31, 0.89, 2550, 910, 0.076, 0.39, 0.11, 0.38);
      glow(0.015, 0.79, 729, 0.009, -0.16);
      stroke(0.18, 0.92, 1480, 1510, 0.003, 0.33, 0.21, 0.21);
      fibres(0.047, 0.246, 7, 3700, 0.025, -0.34, 0.13);
      break;
    case 'release':
      brush(0, 0.51, 920, 3440, 0.152, 0.24, -0.14, 0.22);
      glow(0.044, 1.04, 493, 0.019, 0.11);
      fibres(0.12, 0.23, 7, 3460, 0.035, -0.11, 0.24);
      break;
    case 'spiral':
      cloth(0.02, 1.07, 580, 0.131, -0.48, 0.52);
      brush(0.21, 0.93, 412, 1050, 0.106, 0.35, 0.46, -0.33);
      glow(0.079, 1.41, 246, 0.022, -0.09);
      break;
    case 'koi':
      brush(0, 0.48, 366, 1290, 0.16, 0.27, -0.21, 0.14, 1.73);
      brush(0.105, 0.59, 1540, 316, 0.13, 0.18, 0.03, 0.31);
      fibres(0.07, 0.21, 8, 2350, 0.054, -0.12, 0.31);
      break;
    case 'cover':
    case 'back':
    case 'next':
      book(ink, id === 'cover');
      break;
    case 'last-swallow':
      cloth(0, 0.27, 1310, 0.148, -0.45, 0.28);
      cloth(0.148, 0.34, 1680, 0.125, -0.24, 0.51);
      break;
    case 'answering-star':
      brush(0, 0.85, 1170, 1550, 0.117, 0.31, -0.41, 0.35, 1.8);
      glow(0.03, 1.23, 549, 0.012, 0.18);
      break;
    case 'letter-to-the-stars':
      fibres(0, 0.15, 12, 2820, 0.093, -0.34, 0.24);
      brush(0, 0.23, 1340, 310, 0.13, 0.3, -0.24, 0.19);
      cloth(0.17, 0.49, 1860, 0.132, 0.14, 0.4);
      break;
    case 'golden-comet':
      brush(0, 0.67, 763, 2080, 0.129, 0.31, 0, 0.08);
      fibres(0.038, 0.278, 15, 3230, 0.082, 0, 0.41);
      fibres(0.048, 0.31, 14, 1930, 0.056, 0, -0.41);
      break;
    case 'sky-ray':
      brush(0, 1.09, 220, 640, 0.172, 0.36, -0.47, 0.42);
      glow(0.08, 1.17, 181, 0.022, 0.12);
      break;
    case 'lantern-jelly':
      brush(0, 0.94, 251, 681, 0.16, 0.37, -0.16, 0.11, 2.41);
      glow(0.083, 0.78, 297, 0.022);
      stroke(0.19, 0.516, 957, 987, 0.006, 0.29, 0.14, 0.14);
  }
}
