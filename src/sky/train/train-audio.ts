// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { verified } from '@/sky/core/verified';
import { tracks } from './train-recordings';
import type { environment } from '@/sky/audio/environment';

/** Create the carriage and weather mix on the scene device using verified clips. */
export function mix(
  ctx: AudioContext,
  create: typeof environment,
  verify: typeof verified,
) {
  const { change, range, run } = create(verify, ctx, tracks, 166, 605, 20, true);
  return {
    stop: run(),
    play(id: number) {
      change(id, (setAir, layer) => {
        const bird = [
            [0.28, 3.64],
            [8.28, 4.18],
          ],
          night = [
            [0.32, 4.86],
            [5.62, 5.97],
          ];
        switch (id) {
          case 0:
            setAir(0.073, 0.012);
            layer('rail', 0.0095, 0.985, 1160, -0.14, 0.06);
            layer('pane', 0.0076, 1, 5950, 0.2, 0.14);
            break;
          case 1:
            setAir(0.053, 0.012);
            layer('tide', 0.0094, 1, 7450, 0.09, 0.19);
            layer('surf', 0.0046, 0.981, 4720, -0.27, 0.18);
            break;
          case 2:
            setAir(0.043, 0.007);
            layer('tide', 0.0078, 0.89, 4060, -0.12, 0.19);
            layer(
              'bird',
              0.002,
              0.925,
              3990,
              0.23,
              0.39,
              bird,
              [11, 22],
              range(1.4, 2.8),
            );
            break;
          case 3:
            setAir(0.099, 0.003);
            layer('surf', 0.011, 0.622, 540, 0.04, 0.27);
            layer('tide', 0.0052, 0.695, 895, -0.07, 0.22);
            break;
          case 4:
            setAir(0.024, 0.0016);
            layer('bugs', 0.00168, 0.928, 4720, -0.12, 0.28, night, [4.8, 10.7], 0.78);
            layer('tide', 0.0021, 0.786, 1420, 0.14, 0.12);
            break;
        }
      });
    },
  };
}
