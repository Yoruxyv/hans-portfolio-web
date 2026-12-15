// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import rail from './recordings/rail.mp3?url&no-inline';
import pane from './recordings/pane.mp3?url&no-inline';
import tide from './recordings/tide.mp3?url&no-inline';
import surf from './recordings/surf.mp3?url&no-inline';
export const tracks = {
  rail: [
    rail,
    'sha256-HL5RECS1tS8cGn9CvyGkpt3y4eLktDFtp/udbLHl1vo=',
    75,
    1490,
    0.020269853727545223,
  ],
  pane: [
    pane,
    'sha256-ISdPfadM59b4nzkJGE1KKL74CbtkgflEyen0UTg+EPc=',
    155,
    6600,
    0.012587893690455574,
  ],
  tide: [
    tide,
    'sha256-n9yxYJDJqdCQV/VUnMHedssS+BEFu/GwLpWajkWYAf4=',
    110,
    8000,
    0.0038092673892582206,
  ],
  surf: [
    surf,
    'sha256-Yn56Qh0KDpE1iVJnksUJxOnJ6kXicpCqUOYktmImrQU=',
    155,
    5650,
    0.07701307931710932,
  ],
} as const;
