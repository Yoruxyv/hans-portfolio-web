// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import {
  type View,
  type Brush,
  type Stop,
  rng,
  ellipse,
  grad,
  glow,
  path,
  line,
  star,
  horizon,
  scenes,
  cos,
  sin,
  abs,
  PI,
  min,
} from './train-paint';
// Keep the seeded brush order stable across resizes and revisits.
/** Paint the selected stop in stages so opening can yield between layers. */
export function* coast(g: Brush, view: View, id: Stop) {
  const { W, H, D } = view;
  const r = rng(2038 + id * 622),
    p = scenes[id],
    y = H * horizon;
  g.scale(D, D);
  g.fillStyle = grad(
    g,
    0,
    0,
    0,
    y,
    p.sky[0],
    [0.47, p.sky[1]],
    [0.84, p.sky[2]],
    p.sky[3],
  );
  g.fillRect(0, 0, W, y + 1);
  skyLights(g, view, id, r, y);

  yield;
  yield* clouds(g, view, id, r, y);
  yield;
  yield* waves(g, view, id, r, y);
  yield;
  hills(g, view, p, r, y);
  yield;
  yield* villages(g, view, id, r, y);
  lighthouse(g, view, id, r, y);
  return g.canvas;
}
function skyLights(g: Brush, view: View, id: Stop, r: Random, y: number) {
  const { W, H, U } = view;
  if (id !== 1) {
    for (let j = 0; j < 630; j++) {
      const x = W * r(),
        Y = y * r(),
        z = (0.25 + 1.68 * r() ** 5) * U;
      ellipse(g, x, Y, z, z, '#ecfcff' + (j % 3 ? '94' : 'ef'));
      if (!(j % 33)) {
        glow(g, x, Y, z * 12, '#90f3ff', 0.65);
        star(g, x, Y, z * 3.5, '#fffedf');
      }
    }
  }
  if (id === 4 || id === 3) {
    aurora(g, W, H, id, r);
  }
}

// Billowing cloud banks are built from ridges of overlapping gouache marks.
function bank(
  g: Brush,
  colors: Palette['clouds'],
  x: number,
  y: number,
  z: number,
  flip: number,
  seed: number,
) {
  const rr = rng(seed);
  g.save();
  g.translate(x, y);
  g.scale(z * flip, z);

  function tuft(x: number, y: number, w: number, h: number) {
    const shape: [number, number, number][] = [];
    for (let j = 0; j < 23; j++) {
      const a = (j / 22) * PI,
        m = 0.8 + rr() * 0.2;
      shape.push([x + w * cos(a) * m, y - h * sin(a) * m, w * (0.12 + rr() * 0.3)]);
    }
    for (let j = 0; j < 4; j++) {
      const k = 3 - j,
        off = [0, 1.9, 7.4, 16][j] ?? 0;
      for (const [a, b, d] of shape) {
        ellipse(g, a - off * 0.4, b + off, d, d * 0.79, colors[k] ?? colors[0]);
      }
      ellipse(
        g,
        x - off * 0.4,
        y - h * 0.25 + off,
        w,
        h * 0.56,
        colors[k] ?? colors[0],
      );
    }
    for (let j = 0; j < 80; j++) {
      const a = x + (rr() - 0.5) * w * 2.18,
        b = y - h * 0.68 + rr() * h * 0.96,
        d = rr() * w * 0.35;
      ellipse(
        g,
        a,
        b,
        d,
        rr() * d * 0.36,
        (j % 5 ? colors[1] : colors[2]) + '34',
        -0.064,
      );
    }
  }
  for (const [cx, cy, w, h] of [
    [0, -38, 142, 158],
    [88, -78, 86, 180],
    [106, -176, 64, 93],
    [72, -232, 45, 62],
    [29, -258, 51, 87],
    [12, -302, 32, 69],
    [147, -93, 66, 98],
    [214, -68, 42, 69],
    [243, -58, 45, 38],
    [149, -32, 98, 73],
    [64, -60, 130, 89],
    [80, -3, 126, 68],
    [245, 0, 101, 42],
    [333, 12, 63, 17],
  ] as const)
    tuft(cx, cy, w, h);
  for (let j = 0; j < 300; j++) {
    const x = rr() * 381 - 80,
      y = rr() * 71 - 25;
    ellipse(
      g,
      x,
      y,
      rr() * 99,
      rr() * 7,
      (colors[j % 3] ?? colors[0]) + (j % 6 ? '7e' : '9a'),
      -0.04,
    );
  }
  g.restore();
}
function* waves(g: Brush, view: View, id: Stop, r: Random, y: number) {
  const { H, W, U } = view,
    p = scenes[id],
    lightX = W * 0.788,
    sunX = W * 0.446;
  // Broken bands of reflected sky and seams of light.
  g.fillStyle = grad(g, 0, y, 0, H, ...p.sea);
  g.fillRect(0, y, W, H - y);
  for (let j = 0; j < 5900; j++) {
    if (j && j % 1500 === 0) yield;
    const f = r() ** 1.4,
      Y = y + f * H * 0.4,
      x = r() * W,
      w = (0.5 + r() ** 2 * 48) * U * (0.32 + f * 1.4);
    const pigment =
      (j % 5 ? (p.sea[j % 3] ?? p.sea[0]) : p.sky[3]) + (j % 4 ? '47' : '99');
    ellipse(g, x, Y, w, U * (0.3 + f * r() * 1.2), pigment);
  }
  const reflection = (x: number, col: string, n: number) => {
    for (let j = 0; j < n; j++) {
      const t = r(),
        Y = y + H * (0.4 * t);
      const X = x + (r() + r() + r() - 1.5) * (42 + t * 130) * U;
      ellipse(
        g,
        X,
        Y,
        (2 + r() * 32) * U * (0.2 + t),
        U * (0.24 + r() * 1.29),
        col + (j % 4 ? '9f' : 'ef'),
      );
    }
  };
  reflection(sunX, p.glint, id === 2 ? 970 : 200);
  reflection(lightX, '#ffd696', 123);
}
function hills(g: Brush, view: View, p: Palette, r: Random, y: number) {
  const { W, U } = view;
  for (let k = 0; k < 3; k++) {
    const x = W * (0.57 + 0.27 * k),
      v = k ? 1 : -1;
    g.fillStyle = p.land[k === 2 ? 1 : 0];
    g.beginPath();
    g.moveTo(x, y);
    for (let j = 0; j <= 600; j++) {
      const q = j / 600,
        X = x + q * W * 0.48 * v;
      const f =
        0.58 +
        0.25 * sin(q * 8 + k) +
        0.09 * sin(q * 27 - 4) +
        0.054 * cos(q * 48) +
        0.018 * sin(q * 135);
      g.lineTo(X, y - min(1, 3 * q) * f * U * (69 + 23 * k) - r() * U * 2);
    }
    g.lineTo(x + W * 0.48 * v, y + U * (3 + k));
    g.fill();
  }
}
function* villages(g: Brush, view: View, id: Stop, r: Random, y: number) {
  const { W, H, U } = view,
    p = scenes[id];
  function house(j: number, end: number, h: (u: number) => number) {
    const f = r() * 0.87,
      x = W * f * end,
      Y = h(f) + r() * (y + 40 * U - h(f)),
      z = (0.6 + r() * 0.85) * U;
    const w = z * (7 + 16 * r()),
      height = z * (5 + r() * 18);
    g.fillStyle = j % 4 ? p.land[2] : p.land[1];
    g.fillRect(x, Y - height, w, height);
    g.fillStyle = p.land[3];
    g.beginPath();
    g.moveTo(x - 3 * z, Y - height);
    g.lineTo(x + w * 0.23, Y - height - z * 5);
    g.lineTo(x + w * 0.86, Y - height - z * 5);
    g.lineTo(x + w + 2 * z, Y - height);
    g.fill();
    line(
      g,
      x + w * 0.23,
      Y - height - 5 * z,
      x + w * 0.86,
      Y - height - 5 * z,
      p.sky[3] + '88',
      0.83 * z,
    );
    for (let k = 0; k < 3; k++) {
      if (r() > 0.53) continue;
      const X = x + w * (0.15 + 0.29 * k),
        b = Y - height * 0.78;
      g.fillStyle = id === 1 ? '#b9eaec' : k % 2 ? '#ffc878' : '#ffeda8';
      g.fillRect(X, b, z * 2, z * 3);
      if (id !== 1) glow(g, X, b, 11 * z, '#ffa455', 0.52);
    }
  }
  function village(dir: number) {
    g.save();
    if (dir < 0) {
      g.translate(W, 0);
      g.scale(-1, 1);
    }
    const end = dir === 1 ? 0.349 : 0.327;
    function h(u: number) {
      return (
        y +
        U * (dir === 1 ? 59 : 45) -
        U *
          (1 - u) *
          ((dir === 1 ? 207 : 98) +
            26 * sin(u * 11) +
            10 * sin(u * 31) +
            6 * sin(u * 69))
      );
    }
    g.fillStyle = grad(g, 0, h(0.12), 0, y + H * 0.14, p.land[1], p.land[2], p.land[3]);
    g.beginPath();
    g.moveTo(0, y + 90 * U);
    for (let j = 0; j < 500; j++) {
      const u = j / 500;
      g.lineTo(W * u * end, h(u) - r() * U * 9);
    }
    g.lineTo(W * end, y + U * 60);
    g.fill();
    for (let j = 0; j < 300; j++) house(j, end, h);
    for (let j = 0; j < 720; j++) {
      const x = r() * end * W,
        Y = y + U * (47 + r() ** 2 * 95);
      ellipse(
        g,
        x,
        Y,
        r() * 16 * U,
        U * r(),
        j % 4 ? p.land[2] + '8f' : p.glint + '71',
      );
    }
    g.restore();
  }
  village(1);
  yield;
  village(-1);
}
function lighthouse(g: Brush, view: View, id: Stop, r: Random, y: number) {
  const { W, U } = view,
    p = scenes[id],
    lx = W * 0.788;
  // Beacon, keeper's cottage, railings, lantern room and a stripe of vermilion.
  const ly = y - 172 * U;
  g.save();
  g.translate(lx, ly);
  g.scale(U, U);
  path(
    g,
    'M-140 214Q-94 192 -64 148L-36 131L-22 127L36 128L92 154L161 210Z',
    p.land[2],
  );
  for (let k = 0; k < 200; k++) {
    const x = r() * 160 - 80,
      Y = 133 + abs(x) * 0.7 + r() * 25;
    ellipse(g, x, Y, 5 + 9 * r(), 3 + r() * 9, p.land[k % 4 === 1 ? 3 : 2]);
  }
  g.fillStyle = p.land[1];
  g.fillRect(11, 102, 48, 26);
  path(g, 'M9 102L21 89H49L64 102Z', '#7e3640');
  g.fillStyle = p.glint;
  g.fillRect(39, 110, 8, 8);
  path(
    g,
    'M-12 17L-21 129H21L12 17Z',
    grad(
      g,
      -21,
      0,
      21,
      0,
      id === 1 ? '#fffceb' : '#f5ca98',
      p.clouds[2],
      p.land[1],
      p.land[2],
    ),
    p.land[2],
    1.3,
  );
  path(
    g,
    'M-14 41L-16 65H16L14 41Z',
    grad(g, -15, 0, 15, 0, '#ff6c42', '#ba3340', '#5d2243'),
  );
  for (let k = 0; k < 3; k++) {
    g.fillStyle = p.land[2];
    g.fillRect(-4, 26 + k * 36, 5, 10);
  }
  path(g, 'M-17 15H17L12 21H-12ZM-15 -7L0 -18L15 -7Z', p.land[3]);
  g.fillStyle = '#fff3ab';
  g.fillRect(-10, -7, 20, 15);
  for (let i = -1; i <= 1; i++) line(g, i * 10, -7, i * 10, 14, p.land[3], 1.7);
  for (let i = -3; i <= 3; i++) line(g, i * 5.7, 6, i * 5.7, 15, p.land[3], 1.3);
  line(g, -18, 7, 18, 7, p.land[3], 1.6);
  line(g, 0, -18, 0, -29, p.land[3], 1.5);
  glow(g, 0, 1, 43, '#ffbc4c', 0.85);
  star(g, 0, 1, 17, '#fff8c8');
  g.restore();
}

type Palette = (typeof scenes)[number];
type Random = () => number;
function* clouds(g: Brush, view: View, id: Stop, r: Random, y: number) {
  const { W, H, U } = view,
    p = scenes[id];
  const z = min(W / 1170, H / 640);
  g.save();
  g.beginPath();
  g.rect(0, 0, W, y);
  g.clip();
  // Backlit strips of cirrus pull toward the vanishing point.
  for (let k = 0; k < 57; k++) {
    const x = W * r(),
      Y = y * (0.24 + 0.73 * r() ** 0.37),
      w = U * (r() * 180 + 53);
    for (let j = 0; j < 20; j++) {
      const a = r() * 2 - 1,
        m = w * (r() * 0.4 + 0.03);
      ellipse(
        g,
        x + w * a,
        Y + (sin(a * 5) * 4 + 8 * r()) * U,
        m,
        U * (0.43 + 4 * r()),
        (p.clouds[k % 4] ?? p.clouds[0]) + '20',
        -0.043,
      );
    }
  }
  yield;
  bank(g, p.clouds, -z * 6, y - H * 0.092, z * (id === 1 ? 1 : 0.84), 1, 177 + id);
  yield;
  bank(
    g,
    p.clouds,
    W + z * 32,
    y - H * 0.08,
    z * (id === 2 ? 1.03 : 0.68),
    -1,
    432 + id,
  );
  for (let k = 0; k < 240; k++) {
    const x = W * r(),
      Y = H * (0.524 + 0.078 * r());
    ellipse(
      g,
      x,
      Y,
      U * (6 + r() * 84),
      U * (0.6 + 3 * r()),
      (p.clouds[k % 3] ?? p.clouds[0]) + '51',
      -0.02,
    );
  }
  sun(g, view, id, r, y);
  g.restore();
}

function aurora(g: Brush, W: number, H: number, id: Stop, r: Random) {
  g.save();
  g.globalCompositeOperation = 'screen';
  for (let k = 0; k < 3; k++) {
    for (let j = 0; j < W; j++) {
      const x = j / W,
        a = 8 * x - 1 + k * 0.95,
        level = (0.24 + 0.058 * sin(a) + 0.043 * sin(a * 2) + 0.12 * x + k * 0.047) * H;
      const w = H * (0.14 + 0.18 * r() ** 2 + 0.14 * sin(a * 1.6) ** 2),
        co = ['#3affeb', '#633fff', '#faf073'][k] ?? '';
      g.globalAlpha = (0.19 + 0.5 * r()) * (id === 4 ? 0.76 : 0.42);
      g.fillStyle = grad(
        g,
        0,
        level - w,
        0,
        level,
        co + '00',
        [0.8, co + 'ba'],
        co + '00',
      );
      g.fillRect(j, level - w, 1.4, w);
    }
  }
  g.restore();
}

function sun(g: Brush, view: View, id: Stop, r: Random, y: number) {
  const { U, H, W } = view,
    p = scenes[id],
    sunX = W * 0.446;
  if (id === 2 || id === 1) {
    const Y = H * (id === 2 ? 0.48 : 0.22),
      R = (id === 2 ? 65 : 33) * U;
    glow(g, sunX, Y, R * 5.2, id === 2 ? '#ffb224' : '#fffaf1', 0.92);
    glow(g, sunX, Y, R * 2, '#ffef9d', 1);
    ellipse(g, sunX, Y, R, R, '#ffffe1');
    for (let j = 0; j < 24; j++) {
      const x = sunX + (r() - 0.5) * R * 6;
      ellipse(g, x, Y + R * (1 - 0.75 * r()), r() * R * 1.25, 0.9 * U, p.sky[3] + 'bb');
    }
  } else glow(g, sunX, y, H * 0.34, p.sky[3], 0.56);
}
