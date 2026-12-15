// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import grove from './recordings/grove.mp3?url&no-inline';
import rain from './recordings/rain.mp3?url&no-inline';
import summer from './recordings/summer.mp3?url&no-inline';
import festival from './recordings/festival.mp3?url&no-inline';
import dry from './recordings/dry.mp3?url&no-inline';
export const tracks = {
  grove: [
    grove,
    'sha256-lfCeUwvDUGPsTs1LjIXZd++/RkQy732GWdM8X9SP/AI=',
    120,
    7400,
    0.0006856187372677826,
  ],
  rain: [
    rain,
    'sha256-ThcfKdmMdGe+1Us7j+UMHtzIuM8Tk9aR1i4l+jRgEgY=',
    235,
    8550,
    0.001674013549387371,
  ],
  summer: [
    summer,
    'sha256-EWTAtIoreeGISUuGGLTpPft3UzvHk5NatctQH/mfj80=',
    850,
    7100,
    0.002585818396164134,
  ],
  festival: [
    festival,
    'sha256-ZskzSO+iJmE2zri1HgnWdFD+33EEPx8W1aBXLt+md3g=',
    75,
    2700,
    0.0026692030153153473,
  ],
  dry: [
    dry,
    'sha256-Wi7a4eWAkZcJYMATYRRQUdC4EY5kqcaAF8RduIGXuBA=',
    610,
    8500,
    0.0029814017383704957,
  ],
} as const;
