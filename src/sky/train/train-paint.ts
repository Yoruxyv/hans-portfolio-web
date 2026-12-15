// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
export const { min, max, round, floor, hypot, sin, cos, abs, PI, exp, atan2 } = Math;
export const TAU = 2 * PI;
export type Brush = CanvasRenderingContext2D;
/** Window width W and height H in CSS pixels, backing scale D and drawing scale U. */
export interface View {
  W: number;
  H: number;
  D: number;
  U: number;
}
/** Window-local CSS coordinates before applying the backing scale. */
export interface Point {
  x: number;
  y: number;
}
export type Stop = 0 | 1 | 2 | 3 | 4;
export const horizon = 0.603;
export const mod = (x: number, m: number) => ((x % m) + m) % m;
type Ink = string | CanvasGradient;
type Color = string | [number, string];
export const clamp = (x: number, a = 0, b = 1) => max(a, min(b, x));
/** Create an independent repeatable stream in [0, 1) for a painted layer. */
export const rng = (seed: number) => () =>
  (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
/**
 * Allocate a detached canvas with rounded backing dimensions. The caller owns
 * its storage. Throws when a 2D context cannot be acquired.
 */
export function paint(w: number, h: number) {
  const el = document.createElement('canvas');
  el.width = round(w);
  el.height = round(h);
  const g = el.getContext('2d');
  if (!g) throw Error('Canvas unavailable');
  return g;
}
/**
 * Mutate the gradient. Plain colors use their index among all stops, while
 * pairs specify an explicit offset from zero to one.
 */
export function stops(grad: CanvasGradient, ...colors: Color[]) {
  colors.forEach((s, i) => {
    if (Array.isArray(s)) grad.addColorStop(...s);
    else grad.addColorStop(i / (colors.length - 1), s);
  });
  return grad;
}
/**
 * Create a linear gradient in current drawing coordinates using the same offset rules as stops.
 */
export function grad(
  g: Brush,
  x: number,
  y: number,
  X: number,
  Y: number,
  ...p: Color[]
) {
  return stops(g.createLinearGradient(x, y, X, Y), ...p);
}
/** Fill using radii w and h and rotation a in radians in the current transform. */
export function ellipse(
  g: Brush,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: Ink,
  a = 0,
) {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, w, h, a, 0, TAU);
  g.fill();
}
/** Append alpha stops to a six-digit hex color and scale the current opacity by p. */
export function glow(g: Brush, x: number, y: number, r: number, col: string, p = 1) {
  g.save();
  g.globalAlpha *= p;
  const l = stops(
    g.createRadialGradient(x, y, 0, x, y, r),
    col + 'ff',
    [0.29, col + '58'],
    col + '00',
  );
  g.fillStyle = l;
  g.fillRect(x - r, y - r, 2 * r, 2 * r);
  g.restore();
}
/** Paint SVG path data in the current transform. Pass null for stroke-only work. */
export function path(g: Brush, d: string, f: Ink | null, s?: Ink, w = 1) {
  const p = new Path2D(d);
  if (f) {
    g.fillStyle = f;
    g.fill(p);
  }
  if (s) {
    g.strokeStyle = s;
    g.lineWidth = w;
    g.stroke(p);
  }
}
/** Stroke in current drawing units, leaving stroke style and width on the context. */
export function line(
  g: Brush,
  x: number,
  y: number,
  X: number,
  Y: number,
  s: Ink,
  w = 1,
) {
  g.strokeStyle = s;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(X, Y);
  g.stroke();
}
let sparkle: Path2D | undefined;
/** Draw the reusable sparkle shape at the requested center and radius. */
export function star(g: Brush, x: number, y: number, r: number, color: Ink) {
  g.save();
  g.translate(x, y);
  g.scale(r, r);
  sparkle ??= new Path2D(
    'M0 -1Q.06 -.06 .74 0Q.06 .06 0 1Q-.06 .06 -.74 0Q-.06 -.06 0 -1',
  );
  g.fillStyle = color;
  g.fill(sparkle);
  g.restore();
}
export const scenes = [
  {
    sky: ['#061338', '#163573', '#4a71a2', '#eb908a'],
    clouds: ['#101e50', '#314477', '#79679d', '#ffb5a0'],
    sea: ['#364f80', '#121e42', '#050f27'],
    land: ['#4d5982', '#242d51', '#0a1b38', '#061027'],
    glint: '#ffc990',
  },
  {
    sky: ['#094490', '#0b92d0', '#60ddeb', '#fff5bf'],
    clouds: ['#467fbc', '#abcde1', '#fff7ef', '#fffde6'],
    sea: ['#048dba', '#01809d', '#094579'],
    land: ['#609dc3', '#34769a', '#164468', '#03263e'],
    glint: '#ffffde',
  },
  {
    sky: ['#352b66', '#ac4a75', '#ff875b', '#ffe293'],
    clouds: ['#582c68', '#bb4566', '#ff9360', '#ffeb95'],
    sea: ['#ef704b', '#9e3c5a', '#331c52'],
    land: ['#c96458', '#84385a', '#39204b', '#1a1333'],
    glint: '#fff5b0',
  },
  {
    sky: ['#080d3b', '#103f79', '#00b1ba', '#bfffe1'],
    clouds: ['#122a68', '#097b98', '#42c2c2', '#dbffeb'],
    sea: ['#19bec4', '#0d4872', '#08153b'],
    land: ['#298ba4', '#145471', '#0e284b', '#050e28'],
    glint: '#94fff0',
  },
  {
    sky: ['#100a33', '#352678', '#81509a', '#ffa398'],
    clouds: ['#191041', '#402366', '#a44695', '#ffae85'],
    sea: ['#6057ab', '#252255', '#130c37'],
    land: ['#755394', '#362465', '#170e3b', '#0b0923'],
    glint: '#ffc7af',
  },
] as const;
