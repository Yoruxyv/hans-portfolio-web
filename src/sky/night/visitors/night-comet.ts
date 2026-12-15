// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { mix, at, phase } from '../night-field';
import type { Brush } from '../night-brush';
const { sin, cos, PI } = Math;
/** Bind comet and sunflower rendering to the shared sky brush. */
export function makeComet(brush: Brush) {
  const {
    layerAt,
    dot,
    stroke,
    glow,
    ribbon,
    shape,
    ramp,
    oval,
    diamond,
    halo,
    stamp,
  } = brush;
  function sunflower() {
    const petal = 'M-1 3Q-7 -5 -3 -13Q.4 -19 -1 -25Q8 -17 4 -8Q3 -2 -1 3Z';
    for (let i = 0; i < 34; i++) {
      const a = i * 2.4;
      const r = 15 + 1.6 * sin(i * 5);
      layerAt(
        r * cos(a),
        r * sin(a),
        a + PI / 2 + 0.12 * sin(i * 3),
        (i < 18 ? 1.13 : 0.88) + 0.13 * sin(i * 7),
        1,
        () => {
          const gold = i % 2 === 0;
          shape(
            petal,
            ramp(
              1,
              0,
              -1,
              -24,
              '#a24115',
              gold ? '#ec8710' : '#f4ae20',
              gold ? '#f8be1d' : '#ffda37',
              gold ? '#ffe154' : '#ffea84',
            ),
          );
          shape('M-1 1Q-6 -8 -1 -15L0 -21', gold ? '#d47111' : '#ee9e1b', 1.2);
          shape('M-1 -2Q0 -9 2 -13L1 -20M1 -5L3 -11', gold ? '#f5a012' : '#ffea85', 1);
          shape('M-1 -24Q6 -16 4 -10', gold ? '#ffd83f' : '#fff3a5', 0.96);
        },
      );
    }
    dot(0, 0, 14, '#b46513');
    dot(0, 0, 11, '#593321');
    dot(-2, -2, 7, '#382628');
    for (let i = 0; i < 119; i++) {
      const r = 1.29 * Math.sqrt(i),
        a = i * 2.39996;
      dot(
        r * cos(a),
        r * sin(a),
        i < 48 ? 0.82 : 1.19,
        [
          ['#a36028', '#bf6d24', '#855638', '#613317'],
          ['#d78a26', '#96531c', '#693119', '#9e6626'],
          ['#f5c345', '#e49421', '#be7218', '#f9ae32'],
        ][i < 45 ? 0 : i < 74 ? 1 : 2]?.[i % 4] ?? '#e49421',
      );
    }
  }
  function comet(t: number, z: number, hover: boolean) {
    const curl = phase(z, 0.04, 0.87);
    const tail = (u: number) => {
      const r = mix(166 * u, 18 + u * 24, curl);
      const a = 0.13 + 0.058 * sin(t * 1.5 + u * 5) + curl * (u * PI * 2.64 - 1.2);
      return at(-r * cos(a), r * sin(a) + 7 * sin(t * 2 + u * 8) * u * (1 - curl));
    };
    layerAt(0, 0, 0, 1, 1 - phase(z, 0.6, 1), () => {
      for (let k = 0; k < 11; k++) {
        const track = (v: number) => {
          const a = tail(v),
            r = (1 + v * 0.55) * sin(PI * v) ** 0.61;
          return at(
            a.x + r * ((k % 3) - 1) * 4,
            a.y + r * ((k - 5) * 2.2 + 3.7 * sin(v * 6 + t * 2 + k * 0.4)),
          );
        };
        brush.ink.beginPath();
        const end = 1 - (k % 4) * 0.089;
        for (let j = 0; j <= 40; j++) {
          const p = track((j / 40) * end);
          if (j === 0) brush.ink.moveTo(p.x, p.y);
          else brush.ink.lineTo(p.x, p.y);
        }
        const tint =
          ['#fab74d', '#db7224', '#fff2a9', '#ffe086', '#f39624'][k % 5] ?? '#ffe086';
        stroke(
          ramp(-175, 0, 0, 0, tint + '00', tint + '56', tint + 'b5', tint),
          k === 5 ? 6 : k % 3 === 0 ? 2.7 : 1.35,
        );
      }
      ribbon(tail, 0, 0.85, 0.72, 5.1, true);
      for (let k = 0; k < 7; k++) {
        const u = (k * 0.157 + t * 0.33) % 1,
          p = tail(u);
        layerAt(p.x, p.y + sin(k * 28) * 17, 0, 1, sin(PI * u), () => {
          diamond(0, 0, 2.1 + (k % 3), '#ffe6a2');
        });
      }
    });
    glow(0, 0, 35, true, 0.87 * (1 - z));
    halo(46 + z * 3, hover ? '#ffd763' : '#ff9b25');
    layerAt(0, 0, t * 0.73, 1, 1 - phase(z, 0.32, 0.84), () => {
      for (let k = 0; k < 7; k++) {
        const a = k * 2.41;
        oval(
          0,
          0,
          10 + k * 1.52,
          10 + k * 1.47,
          0,
          k % 2 ? '#fff5b8' : '#f4a32f',
          1.94,
          a,
          a + 3.65 - k * 0.24,
        );
      }
      dot(0, 0, 10, '#ffd449');
      dot(0, 0, 7, '#fff2a0');
      diamond(0, 0, 23, '#ffffdf');
    });
    if (z > 0)
      layerAt(
        0,
        0,
        (z - 1) * 2.3 + 0.05 * sin(t),
        0.14 + 0.86 * phase(z, 0.16, 1),
        phase(z, 0.12, 0.53),
        () => {
          stamp('sunflower', 50, sunflower);
          for (let j = 0; j < 3; j++) {
            const a = j * 2.12 + 0.56 * t;
            diamond(43 * cos(a), 43 * sin(a), 2.3 + sin(3 * t + j), '#fff5b7');
          }
        },
      );
  }
  // A pelagic visitor. The same points that speckle its fins become a pair
  // of long, luminous wings detached from the skin as it banks under them.

  return comet;
}
