// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { at, phase } from '../night-field';
import type { Brush } from '../night-brush';
const { sin } = Math;
/** Bind localized letter artwork and its fold sequence to the lower-sky brush. */
export function makeLetter(brush: Brush, lang: string) {
  const { layerAt, dot, slash, glow, shape, ramp, diamond, stamp } = brush;
  function plane() {
    const body = 'M-43 -19L49 -16L-32 23L-21 5L-43 -19Z';
    shape(body, ramp(-20, -16, 5, 22, '#fffad8', '#ffda8c', '#d9893d', '#8d5730'));
    shape(body, '#ffedbf', 1.34);
    shape('M-43 -19L49 -16L-14 -5Z', ramp(-27, -20, -27, -4, '#fffde8', '#f8d174'));
    shape('M-21 5L-14 -5L48 -16L-6 10L-9 20Z', '#805234');
    shape(
      'M-14 -5L49 -16L-3 10L-9 20Z',
      ramp(-13, 0, -5, 13, '#a16b39', '#d59a50', '#f4c675'),
    );
    shape('M-14 -5L49 -16L-11 2L-32 23Z', '#874926');
    shape(
      'M-11 2L49 -16L-32 23Z',
      ramp(-5, -2, 0, 14, '#fffce0', '#ffdf91', '#d18c42'),
    );
    shape('M-43 -19L49 -16L-12 1L-32 23L48 -16M-14 -5L36 -14', '#fffbea', 1.27);
    shape(
      'M-28 -15L-17 -10M-25 -16L6 -15M-18 13L-10 6L18 -6M-20 17L-12 12',
      '#fff5cd',
      1.1,
    );
    shape('M-32 -12L-22 -5M-5 1L23 -8M-11 6L0 2', '#c18a40', 0.81);
    diamond(-14, 9.7, 4.9, '#ae632d');
    glow(46, -15, 20, true, 0.79);
    diamond(46, -15, 4.2, '#fff9d1');
  }
  function note() {
    const paper =
      'M-97 -23Q-66 -27 -33 -25Q-6 -23 10 -25Q61 -28 95 -23L97 13L85 24Q38 27 9 24Q-9 22 -40 25L-94 23Q-99 3 -97 -23Z';
    shape(
      paper,
      ramp(-2, -27, 0, 29, '#eeb464', '#fff3c6', '#fff5d3', '#ffecad', '#dfa055'),
    );
    shape(paper, '#ffe8a2', 1.35);
    shape('M-91 -20Q-8 -24 89 -20M-91 19Q-43 22 -19 19M14 19L81 20', '#b3703859', 0.78);
    shape('M-93 -23L-45 -24M33 -24L74 -23M-93 -18L-92 9M-90 22L-55 23', '#fff7d4', 1);
    shape('M-23 -23L-19 23L-5 23Z', '#b9843220');
    shape('M85 24L85 13L97 13Z', '#a86835');
    shape('M85 24L82 11L97 13Z', '#f7c16f');
    shape('M85 24L82 11L97 13', '#fff6c4', 0.92);
    diamond(78, -10, 7, '#b57930');
    dot(83, -15, 0.89, '#ae6b30');
    dot(72, -6, 1.14, '#ae6b30');
    shape('M23 13Q42 11 61 13M39 15Q53 13 57 15', '#b17133', 0.79);
    brush.ink.textAlign = 'center';
    brush.ink.textBaseline = 'middle';
    const line =
      lang === 'id'
        ? 'Kusimpan bintang untukmu.'
        : lang === 'zh-Hans'
          ? '为你留了一颗星。'
          : 'I saved you a star.';
    brush.ink.font =
      lang === 'zh-Hans'
        ? '19px KaiTi,serif'
        : (lang === 'id' ? '14' : '18') +
          'px "Segoe Script","Bradley Hand","URW Chancery L",cursive';
    brush.ink.fillStyle = '#412c26';
    brush.ink.fillText(line, -4, 1, 151);
  }
  function letter(t: number, z: number, hover: boolean, size: number) {
    layerAt(0, 0, 0, 1, 1 - z, () => {
      const tail = (u: number) =>
        at(-31 - 156 * u, 7 + sin(t * 0.91 + u * 6.1) * 12 * u + sin(u * 7) * 9);
      for (let i = 0; i < 13; i++) {
        const k = i / 13,
          a = tail(k),
          b = tail(k + 0.049),
          m = tail(k + 0.025);
        slash(
          a.x,
          a.y,
          m.x,
          m.y,
          b.x,
          b.y,
          `rgba(255,222,153,${0.88 * (1 - k)})`,
          1.6 - k * 0.5,
        );
      }
      glow(-14, -1, 39, true, hover ? 1 : 0.78, true);
      layerAt(0, 0, 0.045 + 0.118 * sin(1.1 * t) - z * 1.4, 1 - z * 0.52, 1, () => {
        stamp('plane', 56, plane);
      });
    });
    if (z > 0) {
      layerAt(
        0,
        0,
        -0.02 + 0.18 * (1 - z),
        (0.61 + z * 0.39) * Math.max(1, 1 / size),
        phase(z, 0.02, 0.5),
        () => {
          glow(0, 0, 41, true, 0.58, true);
          brush.ink.save();
          const w = 20 + 80 * phase(z, 0.13, 0.95);
          brush.ink.beginPath();
          brush.ink.rect(-w, -30, w * 2, 60);
          brush.ink.clip();
          stamp('note', 101, note);
          brush.ink.restore();
          for (const dir of [-1, 1]) {
            layerAt(dir * w, 0, 0, 1, 1 - phase(z, 0.65, 1), () => {
              brush.ink.scale(dir, 1);
              shape('M0 -23L-29 -14L-6 22Z', '#e9a556');
              shape('M0 -23L-29 -14L-6 22Z', '#fff4bd', 1.3);
            });
          }
        },
      );
    }
  }

  return letter;
}
