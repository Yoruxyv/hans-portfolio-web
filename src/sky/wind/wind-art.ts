// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { pixelRatio, sizeCanvas } from '@/sky/core/starlight';

const { sin, cos, exp, min, max, random, hypot } = Math;
const clamp = (n: number, f: number) => min(f, max(-f, n));
/** Use the borrowed atlas to paint bells aligned with the supplied controls. */
export function windArt(
  c: CanvasRenderingContext2D,
  ink: ImageBitmap,
  buttons: HTMLButtonElement[],
) {
  const bells = buttons.map((button, i) => ({
    button,
    i,
    x: 0,
    y: 0,
    s: 0,
    len: 1,
    v: 0,
    swing: 0,
    flick: 0,
    lit: 0,
  }));
  let w = 1,
    h = 1,
    u = 1,
    now = 0,
    wind = 0,
    active = -1,
    old = -1,
    veil = 0,
    boom = 0;
  let center = bells[0];
  const motes = Array.from({ length: 265 }, () => ({
    x: random(),
    y: random(),
    a: random() * 6,
    z: 0.18 + random() ** 2,
  }));
  const dust: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    i: number;
    age: number;
    life: number;
    z: number;
  }[] = [];
  let density = 0;
  function resize() {
    const canvas = c.canvas;
    const width = canvas.clientWidth || 1,
      height = canvas.clientHeight || 1;
    // ResizeObserver also reports the size just measured on mount.
    if (width === w && height === h && density === devicePixelRatio) return false;
    w = width;
    h = height;
    density = devicePixelRatio;
    u = min(w, h) / 740;
    sizeCanvas(canvas, w, h, pixelRatio(w, h, 1050000, 2));
    c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    const narrow = w / h < 0.8;
    for (const b of bells) layout(b, narrow);
    veil = 0;
    dust.length = 0;
    return true;
  }
  function layout(b: (typeof bells)[number], narrow: boolean) {
    const i = b.i;
    b.x =
      w *
      ((narrow ? [0.165, 0.324, 0.5, 0.676, 0.835] : [0.137, 0.313, 0.5, 0.687, 0.863])[
        i
      ] ?? 0);
    b.y =
      h *
      ((narrow
        ? [0.286, 0.533, 0.248, 0.533, 0.286]
        : [0.379, 0.269, 0.402, 0.267, 0.357])[i] ?? 0);
    let s: number;
    let bottom: number;
    if (narrow) {
      s = min(w * 0.14, h * 0.072);
      bottom = i % 2 ? 0.735 : 0.49;
    } else {
      const sideScale = i % 2 ? 0.89 : 1;
      s = min(w * 0.078, h * 0.105) * (i === 2 ? 1.14 : sideScale);
      bottom = 0.733;
    }
    b.s = s;
    b.len = max(0.54, min(1.1, ((bottom * h - b.y) / s - 1.2) / 1.8));
    const width = max(44, 2.06 * s);
    Object.assign(b.button.style, {
      left: String(b.x - width / 2) + 'px',
      top: String(b.y - s) + 'px',
      width: String(width) + 'px',
      height: String(s * (2.23 + b.len * 1.84)) + 'px',
    });
  }
  // Six complete paintings occupy the first three rows. Sakura is already
  // painted, so the first strike and resize never rebuild the blossoms.
  function sky(i: number) {
    const j = i < 0 ? 5 : i;
    // Frame the inner branches on phones. Keep the village above the story
    // instead of stretching the entire landscape into a portrait rectangle.
    const span = min(1120, Math.round((1060 * w) / h));
    const bottom = w < h ? h * 0.92 : h;
    if (bottom < h) {
      c.fillStyle = '#040b1d';
      c.fillRect(0, bottom - 1, w, h - bottom + 1);
    }
    c.drawImage(
      ink,
      (j % 2) * 1120 + (1120 - span) / 2,
      Math.floor(j / 2) * 720,
      span,
      720,
      0,
      0,
      w,
      bottom,
    );
  }
  function valley(dt: number) {
    if (!center || !veil) {
      sky(active);
      return;
    }
    veil = max(0, veil - dt * 0.81);
    sky(old);
    c.save();
    c.beginPath();
    c.arc(center.x, center.y, hypot(w, h) * (1 - veil) ** 0.75, 0, 6.29);
    c.clip();
    sky(active);
    c.strokeStyle = '#fff7dc55';
    c.lineWidth = 5 * u;
    c.stroke();
    c.restore();
  }
  function glow(x: number, y: number, r: number) {
    c.drawImage(ink, 1472, 2168, 64, 64, x - r, y - r, r * 2, r * 2);
  }
  function bell(b: (typeof bells)[number], dt: number) {
    const { x, y, s, i } = b;
    b.lit *= exp(-dt * 1.82);
    b.flick *= exp(-dt * 3);
    b.v += (-24 * b.swing - 2.25 * b.v + wind * 0.52) * dt;
    b.swing = clamp(b.swing + b.v * dt, 0.53);
    const a = b.swing + sin(now * 1.29 + i * 4) * 0.027;
    c.save();
    c.translate(x, 0);
    c.rotate(a * 0.19);
    c.strokeStyle = '#f7bf74';
    c.lineWidth = 1.25;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, y - 1.21 * s);
    c.stroke();
    c.translate(0, y);
    c.scale(s / 100, s / 100);
    c.globalAlpha = 0.17 + 0.38 * b.lit + (active === i ? 0.24 : 0);
    glow(0, 0, 168);
    c.globalAlpha = 1;
    c.drawImage(ink, i * 224, 2162, 224, 222, -112, -136, 224, 222);
    c.translate(0, 50);
    c.rotate(a * 1.36 + sin(now * 2.1 + i) * 0.052 + b.flick);
    c.scale(0.83 + 0.14 * cos(now * 2 + i + b.flick), 1);
    const left = 1120 + 64 * i;
    c.drawImage(ink, left, 2160, 64, 60, -32, -4, 64, 60);
    c.drawImage(ink, left, 2220, 64, 200, -32, 56, 64, 200 * b.len);
    c.restore();
  }
  function mark(i: number, x: number, y: number, r: number, a: number) {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    if (i === 0 || i === 1) {
      c.fillStyle = i ? '#cdf9ff88' : '#ffe4ec';
      c.beginPath();
      c.ellipse(0, 0, r, i ? u * 0.6 : r * 0.4, 0, 0, 6.29);
      c.fill();
    } else c.drawImage(ink, 22 + i * 144, 2394, 84, 84, -r, -r, r * 2, r * 2);
    c.restore();
  }
  function weather() {
    let k = 0;
    for (const m of motes) {
      if (active !== 1 && k >= 110) break;
      flake(m, k++);
    }
    if (active === 2) firework();
    c.globalAlpha = 1;
  }
  function flake(m: (typeof motes)[number], k: number) {
    const z = m.z * u,
      rain = active === 1;
    const x =
      (m.x * w +
        sin(now * 0.8 + m.a) * 12 * u +
        now * z * (active === 3 ? 96 : 18) +
        w) %
      w;
    const y = (m.y * h + now * z * (rain ? 890 : active < 0 ? 12 : 43)) % h;
    c.globalAlpha = min(1, (1 - y / h) * 3) * (0.55 + 0.28 * sin(now * 2 + m.a));
    if (active < 0 || active === 2 || k % ([1, 1, 1, 2, 8, 5][active] ?? 1))
      glow(x, y, z * 9);
    else mark(active, x, y, z * (rain ? 21 : 13), rain ? 1.64 : m.a + now * 1.6);
  }
  function firework() {
    const age = now - boom;
    if (age > 1.85) boom = now;
    for (let j = 0; j < 2; j++) {
      const t = age + j * 0.43;
      c.globalAlpha = max(0, 1 - t * 0.48);
      mark(
        2,
        w * (0.36 + 0.29 * j),
        h * (0.31 + 0.04 * j + t * t * 0.036),
        min(w, h) * 0.32 * (1 - exp(-t * 2.3)),
        boom,
      );
    }
  }
  function paint(dt: number, still: boolean) {
    if (still) {
      veil = 0;
      dust.length = 0;
      for (const b of bells) b.v = b.flick = b.swing = 0;
    }
    now += dt;
    wind *= exp(-dt * 2.2);
    valley(dt);
    weather();
    for (const b of bells) bell(b, dt);
    paintDust(dt);
  }
  function paintDust(dt: number) {
    for (let index = dust.length - 1; index >= 0; index--) {
      const p = dust[index];
      if (!p) continue;
      p.age += dt;
      p.vx *= exp(-dt * 1.55);
      p.vy += dt * u * 139;
      p.x += dt * (p.vx + wind * 60 * u);
      p.y += dt * p.vy;
      c.globalAlpha = max(0, 1 - p.age / p.life);
      mark(p.i, p.x, p.y, p.z, p.age * 4);
      if (p.age >= p.life) dust.splice(index, 1);
    }
    c.globalAlpha = 1;
  }
  function strike(index: number, d: number, all: boolean) {
    center = bells[index];
    wind = d * 1.8;
    const next = all ? 5 : index;
    if (active !== next) {
      old = active;
      active = next;
      veil = 1;
    }
    boom = now - 0.6;
    for (const b of bells) {
      const hit = b.i === index;
      b.v += d * (hit ? 2.25 : 0.22);
      b.flick = d * (hit ? 0.35 : 0.05);
      if (!hit && !all) continue;
      b.lit = 1;
      for (let k = 0; k < (all ? 26 : 35); k++) {
        const a = random() * 6.28,
          s = (85 + random() * 210) * u;
        dust.push({
          x: b.x,
          y: b.y,
          vx: s * sin(a) + d * 62 * u,
          vy: -s * (0.68 + cos(a)),
          i: b.i,
          age: 0,
          life: 1.2 + random() * 1.5,
          z: u * (3 + random() * 10),
        });
      }
    }
    dust.splice(0, max(0, dust.length - 165));
  }
  return {
    bells,
    paint,
    resize,
    strike,
    release() {
      c.canvas.width = c.canvas.height = 1;
    },
  };
}
