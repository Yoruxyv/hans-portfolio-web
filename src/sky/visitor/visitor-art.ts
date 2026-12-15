// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { clamp, mix, smooth, type Visitor } from './visitor-motion';
const { abs, max, min, sin } = Math;
/** Bind the kitten SVG parts to the motion model for repeated frame updates. */
export function illustrator(svg: SVGSVGElement, visitor: Visitor) {
  const { cat, lamp, head, fire } = visitor;
  const set = (name: string, attribute: string, value: string | number) => {
    const layer = svg.getElementById('mv-' + name);
    const next = String(value);
    if (layer.getAttribute(attribute) !== next) layer.setAttribute(attribute, next);
  };
  const path = (name: string, d: string) => {
    set(name, 'd', d);
  };
  const opacity = (name: string, value: number) => {
    set(name, 'opacity', value);
  };
  const place = (name: string, x: number, y: number, a = 0, s = 1, h = s) => {
    set(
      name,
      'transform',
      `translate(${x} ${y}) rotate(${(a * 180) / Math.PI}) scale(${s} ${h})`,
    );
  };
  const sides = [-1, 1];
  function face(x: number, y: number, lx: number, ly: number, t: number) {
    const yaw = clamp(lx / 140, -1, 1),
      pitch = clamp(ly / 167, -1, 1);
    place('head', x, y, cat.tilt, 1 + cat.squish * 0.085, 1 - cat.squish * 0.1);
    for (const d of sides)
      place(
        `ear${d}`,
        73 * d,
        -58,
        d *
          (cat.tilt * 0.25 +
            cat.twitch * (d > 0 ? 0.3 : -0.6) +
            0.22 * cat.pet -
            cat.dilate * 0.09),
        d,
        1,
      );
    place('muzzle', yaw * 14, pitch * 13 + cat.pet * 4, -cat.pet * 0.045);
    place('rim', yaw * 116, pitch * 88);
    path(
      'whiskers',
      [0, 1, 2]
        .map(
          (j) =>
            `M35 ${40 + j * 5}Q86 ${28 + j * 10} 143 ${26 + j * 16 + 3 * sin(t * 2 + j)}`,
        )
        .join(''),
    );
    // Move the lids over round pupils without compressing their highlights.
    const h = 35 * (1 - max(cat.blink, cat.pet * 0.98, cat.doze * 0.97));
    opacity('blink', Number(h < 7));
    opacity('gaze', Number(h >= 7));
    path(
      'lid',
      `M-31 1C-31 -${h * 1.27} 15 -${h * 1.35} 30 -${h * 0.39}Q36 ${h * 1.04} 0 ${h * 0.91}Q-29 ${h * 0.92} -31 1`,
    );
    place('look', yaw * 8, pitch * 6);
    set('reflex', 'cx', 7 * yaw);
    set('spot', 'rx', 17 + cat.dilate * 6.2);
    set('spot', 'ry', 21 + cat.dilate * 6.2);
  }
  function feet(x: number, chest: number, t: number) {
    const { R, K } = visitor.window;
    for (const d of sides) {
      const u = d === cat.paw ? cat.reach : 0;
      const shift = clamp(-cat.xV / 260, -1, 1),
        wobble = max(0, d * shift) * sin(t * 16);
      const X = mix(
          d * 67 + shift * 12,
          clamp(cat.grabX, (-R - cat.x) / K + 33, (R - cat.x) / K - 33),
          u,
        ),
        Y = mix(2 - 10 * abs(wobble), cat.grabY, u);
      const shoulder = chest + 25;
      const elbowX = clamp(
        d * (78 + u * 65),
        (-R - cat.x) / K + 28,
        (R - cat.x) / K - 28,
      );
      const elbowY = shoulder + mix(-shoulder * 0.57, 32, u);
      const stem =
        u > 0.015
          ? `M${x * 0.46 + d * 52} ${shoulder}Q${elbowX} ${elbowY} ${X} ${Y + 5}`
          : '';
      path(`elbow${d}`, stem);
      path(
        `leg${d}`,
        stem ||
          (cat.up > 0.5
            ? `M${x * 0.41 + d * 56} ${chest + 24}Q${d * 65} -58 ${X} 0`
            : ''),
      );
      const scale = 1 + u * 0.08;
      place(`foot${d}`, X, Y, d * (0.04 + u * 0.27), scale);
      opacity(`toe${d}`, Number(u <= 0.21));
      opacity(`pad${d}`, smooth(0.2, 0.88, u));
    }
  }
  function moth(t: number, still: boolean) {
    place(
      'moth',
      lamp.x,
      lamp.y,
      clamp(lamp.xV / 1000, -0.5, 0.5),
      visitor.window.W < 835 ? 0.85 : 1,
    );
    const trail = svg.getElementById('mv-trail');
    let count = 0;
    for (let i = fire.length - 1; i >= 0; i--) {
      const b = fire[i];
      if (!b) continue;
      const a = t - b.t;
      if (a > b.life || still) {
        fire.splice(i, 1);
        continue;
      }
      const f = 1 - a / b.life,
        x = b.x + a * b.dx,
        y = b.y + b.dy * a + 40 * a * a;
      const particle =
        trail.children[count++] ??
        trail.appendChild(document.createElementNS(svg.namespaceURI, 'use'));
      const href = b.burst ? '#mv-spark' : '#mv-dot';
      if (particle.getAttribute('href') !== href) particle.setAttribute('href', href);
      particle.setAttribute('transform', `translate(${x} ${y}) scale(${6 * f})`);
      particle.setAttribute('opacity', String(f));
    }
    while (trail.childElementCount > fire.length) trail.lastElementChild?.remove();
  }
  return (still: boolean) => {
    const { K, R, sill } = visitor.window,
      t = visitor.time;
    const y =
      -71 -
      cat.up * 154 +
      cat.duck * 41 -
      cat.stretch * 64 +
      cat.doze * 21 +
      sin(t * 2.35) * 2.5;
    const x = clamp(cat.lean, (-R - cat.x) / K + 119, (R - cat.x) / K - 119);
    place('kitten', cat.x, sill, 0, K);
    const tip = 214 + 26 * sin(t * 2.25),
      tipY = -98 - cat.up * 73 + 25 * sin(t * 2.5);
    place(
      'swish',
      0,
      0,
      0,
      cat.tailSide * clamp((R - cat.tailSide * cat.x - 14) / (K * 284), 0.33, 1),
      1,
    );
    path('curl', `M65 -8C151 6 199-7 174-70S${tip - 42} ${tipY - 25} ${tip} ${tipY}`);
    place('tip', tip, tipY);
    const chest = min(-58, y + 77);
    path(
      'body',
      `M-105 23Q-115 -60 ${x - 64} ${chest - 35}L${x + 64} ${chest - 35}Q111 -53 109 23Z`,
    );
    path(
      'bib',
      `M${x - 52} ${chest - 10}Q-40 -35-5-16L1-28 14-20Q42 -48 ${x + 49} ${chest - 13}Z`,
    );
    face(x, y, (lamp.x - cat.x) / K - x, (lamp.y - sill) / K - y, t);
    feet(x, chest, t);
    head.x = cat.x + x * K;
    head.y = sill + y * K;
    moth(t, still);
  };
}
