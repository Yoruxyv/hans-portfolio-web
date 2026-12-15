// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { mix, mixPt, at, rot } from '../night-field';
import type { Brush } from '../night-brush';
const { sin, cos } = Math;
/** Bind the kite and its wind-driven motion to the encounter brush. */
export function makeKite(brush: Brush) {
  const { layerAt, dot, slash, glow, ribbon, shape, ramp, diamond, halo } = brush;
  function kite(t: number, z: number, hover: boolean) {
    const beat = sin(t * 1.6);
    const tilt = 0.68 + 0.18 * beat - 0.56 * z;
    const line = (v: number) => {
      const tail = at(-21 - 156 * v, 24 - 18 * v + sin(7.6 * v - t * 1.72) * 13 * v);
      const radius = 36 - 26 * v;
      const turn = 8.91 * v + 0.61;
      const spiral = at(
        -85 + radius * cos(turn) + 32 * (1 - v) ** 9,
        5 + radius * sin(turn),
      );
      const line = mixPt(tail, spiral, z);
      const near = (1 - v) ** 15;
      return at(
        line.x + near * (-40 * sin(tilt) + mix(21, 53 - 36 * cos(0.61), z)),
        line.y + near * (40 * cos(tilt) - 2 * beat - mix(24, 5 + 36 * sin(0.61), z)),
      );
    };
    ribbon(line, 0, 1, 0.52 + z * 0.39, 1.45 + z * 3, true);
    for (let k = 1; k <= 6; k++) {
      const u = k * 0.16,
        p = line(u),
        angle = rot(line(u - 0.01), line(u + 0.01));
      layerAt(p.x, p.y, angle + 0.16 * sin(t * 4 - k), 1 - k * 0.059, 1, () => {
        shape('M-6 -4L6 5L6 -6L-6 4Z', k % 2 ? '#e67840' : '#77c9d8');
        shape('M-6 -4L6 5M6 -6L-6 4', '#ffde92', 1.16);
        dot(0, 0, 1.5, '#fff7cc');
        if (z > 0.05) diamond(0, 0, z * 6, '#ffefb5');
      });
    }
    layerAt(0, -2 * beat, tilt, 1, 1, () => {
      halo(44, hover ? '#ef8a48' : '#539fcd');
      const diamondPath = 'M0 -39Q14 -23 32 -9L0 40L-32 -9Q-15 -22 0 -39';
      shape(
        diamondPath,
        ramp(-25, -22, 21, 7, '#ffdc68', '#f49839', '#cb5730', '#9f3b28'),
      );
      shape(
        'M0 -39Q14 -23 32 -9L0 -12ZM-32 -9L0 -12L0 40Z',
        ramp(-21, -26, 34, 4, '#242f5d', '#4374ad', '#72d3db'),
      );
      for (let i = 0; i < 6; i++) {
        const a = 9 + i * 2.86;
        slash(-a, -6, -a * 0.48, 5, 0, 28 - i * 2, i % 2 ? '#8ac9db' : '#294781', 1.68);
        slash(a, -6, a * 0.42, 7, 0, 21 - i * 3, i % 2 ? '#ffc959' : '#ad3927', 1.49);
        slash(
          -a + 5,
          -16,
          -5,
          -24 + i,
          0,
          -36 + i,
          i % 2 ? '#f8a643' : '#ffe58a',
          1.18,
        );
      }
      shape(diamondPath, '#ffdd93', 1.58);
      shape('M0 -39L0 40M-32 -9Q0 -19 32 -9', '#fff0b2', 1.24);
      glow(0, -12, 17, true, 0.96);
      diamond(0, -12, 8, '#fffbe0');
    });
  }

  return kite;
}
