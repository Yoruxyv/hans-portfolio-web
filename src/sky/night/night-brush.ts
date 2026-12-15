// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { mix, spot, rot, clamp, type Point, type Night } from './night-field';
const { sin, PI } = Math;
type Paint = string | CanvasGradient;
export type Brush = ReturnType<typeof makeBrush>;
/** Borrow the night context and release cached drawing surfaces on host abort. */
export function makeBrush({ context, sprites, signal }: Night) {
  let ink = context;
  const cache = new Map<string, HTMLCanvasElement>();
  signal.addEventListener(
    'abort',
    () => {
      for (const bitmap of cache.values()) {
        bitmap.width = bitmap.height = 1;
      }
      cache.clear();
      shapes.clear();
    },
    { once: true },
  );
  function layerAt(
    x: number,
    y: number,
    angle: number,
    scale: number,
    opacity: number,
    paint: () => void,
  ) {
    if (opacity <= 0.002) return;
    ink.save();
    ink.translate(x, y);
    ink.rotate(angle);
    ink.scale(scale, scale);
    ink.globalAlpha *= clamp(opacity, 0, 1);
    paint();
    ink.restore();
  }
  function dot(x: number, y: number, r: number, color: Paint) {
    ink.beginPath();
    ink.fillStyle = color;
    ink.arc(x, y, r, 0, 2 * PI);
    ink.fill();
  }
  function stroke(color: Paint, w: number) {
    ink.strokeStyle = color;
    ink.lineWidth = w;
    ink.stroke();
  }
  function slash(
    x: number,
    y: number,
    u: number,
    v: number,
    ex: number,
    ey: number,
    color: Paint,
    w: number,
  ) {
    ink.beginPath();
    ink.moveTo(x, y);
    ink.quadraticCurveTo(u, v, ex, ey);
    stroke(color, w);
  }
  function glow(
    x: number,
    y: number,
    r: number,
    warm: boolean,
    alpha: number,
    soft = false,
  ) {
    const sprite = sprites[warm ? 0 : 1];
    if (!sprite) return;
    ink.save();
    ink.globalAlpha *= clamp(alpha, 0, 1);
    ink.drawImage(soft ? sprite.normal : sprite.bright, x - r, y - r, r * 2, r * 2);
    ink.restore();
  }
  function ribbon(
    sample: (t: number) => Point,
    start: number,
    end: number,
    strength: number,
    wide: number,
    warm: boolean,
  ) {
    if (strength < 0.004 || end - start < 0.01) return;
    const steps = 58,
      track = [];
    for (let j = 0; j <= steps; j++) track.push(sample(mix(start, end, j / steps)));
    const cool = [
      '#5280cc',
      '#527ab4',
      '#618bcb',
      '#91b4d6',
      '#a3cef6',
      '#b6d9f2',
      '#f2e6c2',
    ] as const;
    const amber = [
      '#ca9540',
      '#96705a',
      '#cc9b5e',
      '#dcac67',
      '#f6cc90',
      '#ffe2a1',
      '#fff1c2',
    ] as const;
    const palette = warm ? amber : cool;
    ink.save();
    ink.globalAlpha *= strength;
    for (const i of [0, 1, 2, 3, 4, 5, 6] as const) {
      const alpha = ink.globalAlpha;
      ink.globalAlpha *= ([0.12, 0.39, 0.48, 0.6, 0.72, 0.77, 0.81] as const)[i];
      const offset = ([0, -0.96, 0.79, -0.51, 0.34, -0.19, 0] as const)[i];
      ink.beginPath();
      for (let j = 0; j <= steps; j++) {
        const t = j / steps,
          pt = track[j];
        if (!pt) continue;
        const a = rot(track[j - 1] ?? pt, track[j + 1] ?? pt);
        const k = sin(t * PI) ** 0.67;
        const point = spot(
          pt,
          wide * k * (offset + 0.073 * sin(t * 11 + i * 4)),
          a + PI / 2,
        );
        if (!j || (i !== 0 && i !== 6 && sin(t * (18 + i * 7) + i * 2) < -0.79))
          ink.moveTo(point.x, point.y);
        else ink.lineTo(point.x, point.y);
      }
      stroke(palette[i], ([wide * 1.81, 1.6, 1.42, 1.8, 1.06, 1.1, 0.84] as const)[i]);
      ink.globalAlpha = alpha;
    }
    ink.restore();
  }
  const shapes = new Map<string, Path2D>();
  function shape(d: string, color: Paint, weight = 0) {
    let g = shapes.get(d);
    if (!g) {
      g = new Path2D(d);
      shapes.set(d, g);
    }
    if (weight) {
      ink.strokeStyle = color;
      ink.lineWidth = weight;
      ink.stroke(g);
    } else {
      ink.fillStyle = color;
      ink.fill(g);
    }
  }

  function ramp(x: number, y: number, u: number, v: number, ...colors: string[]) {
    const grad = ink.createLinearGradient(x, y, u, v);
    colors.forEach((c, i) => {
      grad.addColorStop(i / (colors.length - 1), c);
    });
    return grad;
  }
  function oval(
    x: number,
    y: number,
    w: number,
    h: number,
    a: number,
    color: Paint,
    weight = 0,
    start = 0,
    end = PI * 2,
  ) {
    ink.beginPath();
    ink.ellipse(x, y, w, h, a, start, end);
    if (weight) stroke(color, weight);
    else {
      ink.fillStyle = color;
      ink.fill();
    }
  }
  function diamond(x: number, y: number, r: number, hue: string) {
    layerAt(x, y, 0.12, r, 1, () => {
      shape('M0 -1 Q.05 -.08 .72 0 Q.05 .12 0 1 Q-.06 .1 -.72 0 Q-.06 -.08 0 -1', hue);
    });
  }
  function halo(r: number, c: string) {
    const g = ink.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, c + '99');
    g.addColorStop(0.48, c + '42');
    g.addColorStop(1, c + '00');
    dot(0, 0, r, g);
  }
  function withInk(target: CanvasRenderingContext2D, paint: () => void) {
    const old = ink;
    ink = target;
    try {
      paint();
    } finally {
      ink = old;
    }
  }
  /**
   * Cache by name alone. Use a stable radius and drawing for each name since
   * subsequent calls scale the first stamp without invoking draw again.
   * A refused offscreen context draws directly on the current surface.
   */
  function stamp(name: string, r: number, draw: () => void) {
    let cached = cache.get(name);
    if (!cached) {
      const c = document.createElement('canvas');
      c.width = c.height = 6 * r;
      const ctx = c.getContext('2d');
      if (!ctx) {
        draw();
        return;
      }
      withInk(ctx, () => {
        ctx.setTransform(3, 0, 0, 3, 3 * r, 3 * r);
        ctx.lineJoin = ctx.lineCap = 'round';
        draw();
      });
      cached = c;
      cache.set(name, c);
    }
    ink.drawImage(cached, -r, -r, 2 * r, 2 * r);
  }

  return {
    get ink() {
      return ink;
    },
    withInk,
    layerAt,
    dot,
    stroke,
    slash,
    glow,
    ribbon,
    shape,
    ramp,
    oval,
    diamond,
    halo,
    stamp,
  };
}
