// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import {
  type Point,
  type View,
  type Brush,
  type Stop,
  clamp,
  rng,
  ellipse,
  grad,
  glow,
  path,
  line,
  star,
  horizon,
  scenes,
  mod,
  sin,
  cos,
  exp,
  atan2,
  round,
  min,
  floor,
  max,
} from './train-paint';
/**
 * Composite the selected stop's moving details in the glass view. Strength is
 * the layer's transition weight and t is elapsed animation time in seconds.
 */
export function effects(c: Brush, view: View, id: Stop, strength: number, t: number) {
  const { W, H, U } = view;
  if (strength <= 0) return;
  c.save();
  c.globalAlpha = strength;
  const p = scenes[id],
    Y = H * horizon;
  const rd = rng(87);
  for (let j = 0; j < 126; j++) {
    const y = Y + rd() * 0.3 * H,
      x = rd() * W,
      z = U * rd() * (0.6 + 0.6 * sin(t * 3 + j));
    ellipse(c, x, y, z * 13, z, p.glint);
    if (j % 7 === 0) star(c, x, y, z * 8, '#fffae3');
  }
  if (id !== 1) {
    const len = min(H * 0.73, W * 0.53),
      a = -0.23 + 0.23 * sin(t * 0.48),
      x = W * 0.788,
      y = Y - 172 * U;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.fillStyle = grad(c, 0, 0, -len, 0, '#ffec9e94', '#ffe5a100');
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(-len, len * 0.092);
    c.lineTo(-len, -len * 0.12);
    c.fill();
    c.restore();
    glow(c, x, y, U * 65, '#fff5a8', 0.7 + 0.22 * sin(t * 2));
  }
  if (id === 3)
    whale(
      c,
      t,
      0.47 * W + sin(t * 0.22) * 0.084 * W,
      0.314 * H + sin(t * 0.6) * H * 0.025,
      U * 0.86,
    );
  if (id === 4) risingLights(c, view, rd, t);
  if (id === 0) rainStreaks(c, view, rd, t);
  c.restore();
}
function risingLights(c: Brush, { W, H, U }: View, rd: () => number, t: number) {
  for (let j = 0; j < 59; j++) {
    const x = W * rd(),
      y = mod(rd() * 0.73 * H - t * U * 12, H * 0.73),
      z = U * (0.52 + rd() ** 2);
    glow(c, x, y, 18 * z, '#ffd672', 0.61);
    star(c, x, y, 6 * z, '#fff1bc');
  }
}
function rainStreaks(c: Brush, { W, H, U }: View, rd: () => number, t: number) {
  c.fillStyle = grad(c, 0, 0, 0, H, '#3f80b025', '#105f9749', '#08427333');
  c.fillRect(0, 0, W, H);
  for (let j = 0; j < 167; j++) {
    const x = mod(rd() * W - t * 92 * U, W),
      y = mod(rd() * H + t * (18 + rd() * 150) * U, H);
    line(c, x, y, x + U * 7, y - U * 21, '#c3faff38', U);
  }
}
// The painted whale flies through the dawn in the direction of the moving carriage.
function whale(c: Brush, t: number, x: number, y: number, z: number) {
  c.save();
  c.translate(x, y);
  c.rotate(-0.12 + sin(t * 0.61) * 0.047);
  c.scale(z, z);
  const body =
    'M-195 -14Q-194 -52 -97 -64C11 -79 63 16 151 11Q166 -2 172 -17L187 -11Q174 35 128 39C41 45 16 82 -97 59Q-189 39 -195 -14Z';
  c.save();
  c.clip(new Path2D(body));
  c.fillStyle = grad(
    c,
    0,
    -71,
    0,
    68,
    '#86ffff',
    '#175486',
    '#10234c',
    '#20779c',
    '#a8fff4',
  );
  c.fillRect(-201, -80, 395, 155);
  path(c, 'M-198 -13Q-104 22 -59 18Q53 56 172 20L136 93H-199Z', '#a5ece9');
  for (let k = 0; k < 9; k++) {
    path(c, `M-191 -8Q-91 ${27 + 9 * k} 64 ${36 + 5 * k}`, null, '#266993', 1.75);
  }
  const r = rng(65);
  for (let k = 0; k < 120; k++) {
    const x = r() * 360 - 176,
      y = r() * 100 - 72;
    ellipse(c, x, y, r() * 2, r() * 1.7, '#defff796');
    if (k % 11 === 0) star(c, x, y, 5, '#efffff');
  }
  c.restore();
  path(c, body, null, '#b2fff0', 1.7);
  path(
    c,
    'M-61 18Q-19 72 78 89Q65 67 36 47Q2 20 -26 15',
    grad(c, 0, 17, 0, 89, '#0b315d', '#319fc4', '#b2fff0'),
    '#a5ffff',
    1.6,
  );
  path(c, 'M14 -29Q42 -40 56 -34L49 -12', '#205784', '#92efff', 1);
  c.save();
  c.translate(176, -11);
  c.rotate(0.18 * sin(t * 0.8));
  path(
    c,
    'M-4 8Q-44 -9 -47 -66Q-3 -50 6 -20Q32 -51 82 -38Q54 4 -2 8',
    grad(c, 0, -62, 0, 8, '#60dce4', '#103564'),
    '#a5ffff',
    1.5,
  );
  c.restore();
  ellipse(c, -116, -9, 3, 3, '#081529');
  ellipse(c, -117, -10, 1, 1, '#fffde2');
  c.restore();
  for (let j = 0; j < 54; j++) {
    const x1 = x + z * (176 + mod(73 * j + t * 38, 231)),
      y1 = y + z * (sin(j * 7 + t) * 24 - 41);
    glow(c, x1, y1, 6 * z, '#8fffef', 0.68);
    ellipse(c, x1, y1, z * 1.4, z * 1.4, '#cfffff');
  }
}
function sparrow(
  c: Brush,
  t: number,
  x: number,
  y: number,
  s: number,
  angle: number,
  phase: number,
  dark: boolean,
) {
  const a = sin(t * 6.7 + phase),
    b = cos(t * 6.7 + phase);
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(s, s);
  const ink = dark ? '#122442' : '#fff6cc',
    shade = dark ? '#264d65' : '#f0b675';
  path(
    c,
    `M.13 0Q-.45 ${-0.26 - a * 0.81} -1 ${-0.08 - a * 1.09}L-.57 -.13L-.31 .06Z`,
    shade,
  );
  path(
    c,
    'M.4 -.09L.74 -.06L.46 .04Q.29 .21 -.27 .11L-1.04 .31L-.55 .026L-1.16 -.12L-.26 -.06Q.24 -.36 .4 -.09Z',
    ink,
  );
  path(
    c,
    `M.06 .04Q-.27 ${-0.29 - a * 0.87} ${-1.45 + 0.25 * b} ${-1.18 * a - 0.33}L-.64 .004L-.33 .16Z`,
    ink,
  );
  path(c, 'M-.33 .14L-.6 .015L.1 .06Z', shade);
  c.restore();
}
function route(c: Brush, points: Point[]) {
  const first = points[0];
  if (!first) return;
  c.beginPath();
  c.moveTo(first.x, first.y);
  for (const a of points) c.lineTo(a.x, a.y);
  if (points.length === 1) c.lineTo(first.x + 0.1, first.y);
}
/** Draw a sampled stroke with opacity a at the current drawing scale U. */
export function trace(c: Brush, U: number, points: Point[], a: number) {
  if (a <= 0) return;
  c.save();
  c.globalAlpha = clamp(a);
  c.lineJoin = c.lineCap = 'round';
  route(c, points);
  for (let k = 0; k < 3; k++) {
    c.strokeStyle = ['#ffeab62b', '#ffe8ab68', '#fff7cc'][k] ?? '';
    c.lineWidth = ([16, 6, 1.65][k] ?? 1.65) * U;
    c.stroke();
  }
  c.restore();
}
/**
 * Animate birds along the sampled flight in glass coordinates at drawing scale U.
 * Scene selects contrast. Both t and flight age are in seconds. An empty path draws nothing.
 */
export function flock(
  c: Brush,
  U: number,
  scene: Stop,
  t: number,
  flight: Point[],
  age: number,
) {
  if (!flight.length) return;
  trace(c, U, flight, 1 - age * 0.65);
  const n = clamp(round(flight.length / 4), 7, 30);
  const dark = scene === 1 || scene === 2;
  for (let i = 0; i < n; i++) {
    const start = i / n,
      life = max(0, age - 0.38 * start),
      s = U * (9 + 15 * (1 + sin(i * 345)) * 0.5);
    const j = floor(
        (flight.length - 1) * clamp(start + 0.067 * sin(life * 1.21) * (1 - start)),
      ),
      q = flight[j],
      next = flight[min(flight.length - 1, j + 2)];
    if (!q || !next) continue;
    const a = atan2(next.y - q.y, next.x - q.x),
      lift = max(0, life - 0.37);
    const x = q.x + lift * lift * U * (27 + sin(i * 393) * 12),
      y = q.y - lift * U * (59 + 38 * cos(i * 1288)) + U * 9 * sin(2 * t + i * 73);
    c.save();
    c.globalAlpha = clamp((6 - age) * 0.92);
    if (!dark) glow(c, x, y, 2.7 * s, '#ffdb74', 0.32);
    sparrow(
      c,
      t,
      x,
      y,
      s * (0.57 + 0.47 * clamp(life * 2)),
      a * exp(-3 * life) - 0.18,
      i * 3.6,
      dark,
    );
    c.restore();
  }
}
