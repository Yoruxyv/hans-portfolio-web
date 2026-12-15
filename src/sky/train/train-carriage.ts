// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import {
  type View,
  type Brush,
  TAU,
  rng,
  ellipse,
  grad,
  glow,
  path,
  line,
  mod,
  floor,
  PI,
  sin,
  max,
} from './train-paint';
// The near verge moves faster than the wires. Tile both to avoid jumps.
/** Paint the reusable foreground strip incrementally in the window coordinate system. */
export function* verge(g: Brush, { W, H, D, U }: View) {
  const r = rng(173);
  g.scale(D, D);
  g.translate(0, H * 0.315);
  const count = floor((370 * W) / H);
  function layer(col: string) {
    for (let j = 0; j < count; j++) {
      const x = r() * W,
        z = (0.23 + r() ** 2) * U;
      const a = r() * 41 * z,
        y = -(34 + 56 * r() + 22 * sin((x / W) * TAU * 3)) * z;
      g.beginPath();
      g.moveTo(x, 0);
      g.quadraticCurveTo(x + a * 0.16, y * 0.6, x + a, y);
      g.quadraticCurveTo(x + a * 0.16 + 11 * z, y * 0.45, x + 7 * z, 0);
      g.fillStyle = col;
      g.fill();
      if (j % 6 === 1) flowers(g, r, x, y, z, a, col);
    }
  }
  layer('#17334a');
  yield;
  layer('#0c273c');
  yield;
  layer('#051c2d');
  yield;
  layer('#041222');
  g.fillStyle = grad(g, 0, -H * 0.08, 0, 0, '#030e1c00', '#030e1c');
  g.fillRect(0, -H * 0.08, W, H * 0.08);
  return g.canvas;
}
/** Draw the wire layer independently from the faster foreground strip. */
export function wires(c: Brush, { W, H, U }: View, t: number) {
  // Once the train leaves the station the overhead lines slip out of view.
  const step = max(W * 0.94, H * 1.34),
    x = W * 0.129 - mod(t * U * 34, step),
    co = '#061024';
  for (let k = -1; k < 3; k++) {
    const X = x + step * k;
    c.save();
    c.translate(X, 0);
    for (let j = 0; j < 4; j++) {
      const y = H * (0.125 + j * 0.024 + (j > 2 ? 0.045 : 0)),
        a = U * (62 + 14 * sin(j * 2));
      c.strokeStyle = co;
      c.lineWidth = U * (j === 3 ? 3.6 : 1.7);
      c.beginPath();
      c.moveTo(0, y);
      c.quadraticCurveTo(step * 0.5, y + a, step, y);
      c.stroke();
    }
    if (X > -100 * U && X < W + 100 * U) {
      pole(c, H, U, co);
    }
    c.restore();
  }
}
/** Generate the rain sheet independently of the selected coast. */
export function* droplets(g: Brush, view: View) {
  const { W, H, D, U } = view;
  const r = rng(651);
  g.scale(D, D);
  // Each drop paints the same gradient in its own transformed coordinates.
  const water = grad(g, 0, -1, 0, 1, '#010c2abf', '#12255642', '#abe9ff96');
  const glint = new Path2D('M-.6 .39Q-.27 1.1 .58 .54Q.17 1.3 -.6 .39');
  const count = floor((W * H) / 256);
  for (let k = 0; k < count; k++) {
    if (k && k % 400 === 0) yield;
    const x = W * r(),
      y = H * r(),
      z = (r() ** 5 * 5.6 + 0.47) * U;
    g.save();
    g.translate(x, y);
    g.rotate(0.22);
    g.scale(z, z * (1 + r() * 0.53));
    if (z > 3 && r() < 0.28) line(g, 0.1, -0.2, 0.12, -r() * 14, '#b3ecff3d', 0.21);
    ellipse(g, 0, 0, 0.88, 1.1, water);
    ellipse(g, -0.27, -0.49, 0.22, 0.15, '#f3ffffd5', -0.6);
    if (z > 1.6) {
      g.fillStyle = '#defcff';
      g.fill(glint);
    }
    g.restore();
  }
  reflectedLights(g, view, r);
  return g.canvas;
}

function reflectedLights(g: Brush, { W, H, U }: View, r: () => number) {
  g.save();
  g.globalCompositeOperation = 'screen';
  for (let k = 0; k < 15; k++) {
    const x = r() * W,
      y = H * (0.55 + r() * 0.26),
      z = (8 + r() * 25) * U;
    if (x > 0.23 * W && x < 0.74 * W) continue;
    const color = k % 3 ? '#ffb060' : '#b8ffff';
    glow(g, x, y, z * 2, color, 0.44);
    ellipse(g, x, y, z, z, color + '32');
  }
  g.restore();
}

function flowers(
  g: Brush,
  r: () => number,
  x: number,
  y: number,
  z: number,
  a: number,
  col: string,
) {
  line(g, x, 0, x + a * 0.48, y * 1.36, col, 1.6 * z);
  for (let n = 0; n < 6; n++) {
    const X = x + a * 0.48 + (r() - 0.5) * z * 23,
      Y = y * 1.36 + r() * z * 19;
    ellipse(
      g,
      X,
      Y,
      (2 + r() * 3) * z,
      (1 + r() * 3) * z,
      n % 3 ? '#eca640' : '#ffe79b',
      r() * PI,
    );
    if (n === 1) glow(g, X, Y, z * 16, '#ffa835', 0.75);
  }
}

function pole(c: Brush, H: number, U: number, co: string) {
  c.translate(0, H * 0.125);
  c.scale(U, U);
  path(c, 'M-6 -63L5 -63L15 900H-9Z', co);
  line(c, 5, -62, 12, 878, '#f2a86b55', 2);
  for (let j = 0; j < 4; j++) {
    const y = (j * H * 0.024) / U + (j > 2 ? (0.045 * H) / U : 0);
    line(c, -45, y + 6, 45, y + 6, co, 5);
    line(c, -37, y + 6, 0, y + 31, co, 2);
    for (let a = -1; a <= 1; a += 2) {
      line(c, a * 37, y + 6, a * 37, y - 11, co, 3);
      for (let n = 0; n < 3; n++) ellipse(c, a * 37, y - 9 + n * 3, 4, 1.3, co);
    }
  }
  c.fillStyle = co;
  c.fillRect(-25, 142, 24, 45);
  c.fillRect(-24, 136, 21, 4);
  path(
    c,
    'M-22 169C-53 179 -21 282 -5 231M4 302C54 288 41 212 3 187M-31 113L-107 263',
    null,
    co,
    2.4,
  );
  line(c, -3, 294, 67, 243, co, 5);
  line(c, 8, 310, 54, 252, co, 2);
  ellipse(c, 67, 245, 12, 5, co);
  ellipse(c, 67, 248, 8, 2.4, '#fff6ac');
  glow(c, 67, 250, 58, '#ffb343', 0.97);
}
