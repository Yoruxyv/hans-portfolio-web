// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { at } from '../night-field';
import type { Brush } from '../night-brush';
const { sin } = Math;
/** Bind the lantern glow and bell to the encounter brush for repeated frames. */
export function makeJelly(brush: Brush) {
  const { layerAt, dot, stroke, slash, glow, shape, ramp, oval, diamond, halo } = brush;
  function tentacles(t: number, z: number) {
    for (let i = -4; i <= 4; i++) filament(i, t, z);
  }
  function filament(i: number, t: number, z: number) {
    const step = i / 4;
    const flow = (v: number) =>
      at(
        -5 - v * (91 + 16 * sin(i * 5.1)) + sin(v * 3 - t) * 3,
        step * (21 + v * 7) +
          (5 + 8 * v) * sin(v * 8 - t * 2.1 + i * 0.6) * (1 - z * 0.59),
      );
    brush.ink.beginPath();
    for (let k = 0; k <= 29; k++) {
      const p = flow(k / 29);
      brush.ink.lineTo(p.x, p.y);
    }
    stroke(
      ramp(
        -117,
        0,
        -7,
        0,
        '#7bbcee00',
        i % 2 ? '#aa85ee9e' : '#74deeb9e',
        i % 2 ? '#e7b8ff' : '#a5f8fe',
      ),
      i % 2 ? 1.63 : 2.46,
    );
    for (let j = 0; j < 5; j++) {
      const v = (j * 0.2 + t * 0.18 + i * 3) % 1;
      const p = flow((v + 1) % 1);
      dot(p.x, p.y, i % 2 ? 0.91 : 1.37, z > 0.55 ? '#ffe48e' : '#c7f7fa');
    }
  }
  function jelly(t: number, z: number, hover: boolean) {
    const pulse = sin(t * 2.32);
    tentacles(t, z);
    halo(46, z > 0.32 || hover ? '#fbb158' : '#b084e2');
    layerAt(0, 0, -0.16 + 0.086 * sin(t * 1.2), 1, 1, () => {
      brush.ink.scale(1 + pulse * 0.065, 1 - pulse * 0.08);
      const cap =
        'M-16 -31C14 -43 39 -28 39 -1C39 27 12 40 -16 31Q-1 17 -15 11Q0 0 -15 -11Q-1 -17 -16 -31Z';
      shape(
        cap,
        ramp(
          6,
          -35,
          -2,
          35,
          '#ead0ff',
          '#af7febde',
          '#6858c3ac',
          '#737eeccb',
          '#7ce2ec',
        ),
      );
      shape(cap, '#ead9ff', 1.23);
      for (let j = -3; j <= 3; j++) {
        const dy = j * 9.4;
        slash(-10, dy, 25, dy * 1.31, 38, 0, j % 2 ? '#f0d1fb99' : '#a1f8ff80', 1.21);
        for (let k = 0; k < 4; k++) {
          const a = k * 0.17;
          dot(7 + k * 6.5, dy * (0.94 - a * 0.88), 0.84, '#fff0fe');
        }
      }
      shape('M-14 -30Q0 -17 -12 -11Q1 0 -12 11Q0 17 -14 30', '#b8ffff', 2.1);
      shape('M4 -31Q26 -29 32 -13M8 -28L19 -24M36 -6L36 2', '#fff2fd', 1.67);
      layerAt(8, 0, 0, 0.34 + z * 0.72, 1, () => {
        glow(0, 0, 33, true, 0.95, true);
        dot(0, 0, 11, '#fba842');
        dot(-0.9, -1.1, 9.8, '#ffdc82');
        dot(-2, -2, 7, '#fff5ca');
        diamond(-4, -4, 7, '#ffffff');
      });
      if (z > 0.01)
        for (let i = 0; i < 2; i++) {
          const f = (t * 0.52 + i * 0.5) % 1;
          layerAt(8, 0, 0, 1, z * (1 - f), () => {
            oval(0, 0, 12 + f * 30, 12 + f * 30, 0, '#ffe494', 1.41);
          });
        }
    });
  }

  return jelly;
}
