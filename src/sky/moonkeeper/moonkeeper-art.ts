// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { cos, sin, PI, max, smooth, type Sky } from './moonkeeper-motion';

/** Borrow the stage, reflection buffer and verified atlas for one sky model. */
export function painter(
  c: CanvasRenderingContext2D,
  mirror: CanvasRenderingContext2D,
  art: ImageBitmap,
  sky: Sky,
) {
  const field = c.canvas;
  const stars = new Path2D(field.dataset.stars);
  const rays = new Path2D(field.dataset.rays);
  const loops = new Path2D(field.dataset.loops);
  const pearl = '#fffce4';
  function circle(
    x: number,
    y: number,
    r: number,
    color: string,
    line = 0,
    squash = 1,
  ) {
    c.beginPath();
    c.ellipse(x, y, r, r * squash, 0, 0, 2 * PI);
    if (line) {
      c.strokeStyle = color;
      c.lineWidth = line;
      c.stroke();
    } else {
      c.fillStyle = color;
      c.fill();
    }
  }
  function glow(x: number, y: number, r: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'transparent');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  function eclipse(t: number) {
    const { radius, dark, orbit, total } = sky;
    const x = orbit * 100,
      y = x * (-0.175 + 0.054 * orbit);
    c.save();
    c.translate(0, 318);
    c.scale(radius / 100, radius / 100);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.rotate(0.06 * sin(t * 0.16));
    c.globalAlpha = 0.75 * (1 - total);
    c.drawImage(art, 0, 960, 576, 576, -400, -400, 800, 800);
    c.globalAlpha = total;
    c.drawImage(art, 576, 960, 576, 576, -400, -400, 800, 800);
    c.rotate(0.1 * sin(t * 0.29));
    c.strokeStyle = '#bcddff32';
    c.stroke(rays);
    c.globalAlpha = 0.86;
    c.globalCompositeOperation = 'source-over';
    c.strokeStyle = total > 0.45 ? '#ff5876' : '#ff9635';
    c.stroke(loops);
    c.restore();
    c.drawImage(art, 4, 1560, 188, 192, -105, -107, 210, 214);
    c.drawImage(art, 198, 1560, 192, 192, x - 106, y - 107, 212, 214);
    c.globalAlpha = dark;
    circle(x, y, 103, '#040610');
    c.globalAlpha = 1;
    circle(x, y, 103, '#ffe6b48c', 1.4);
    c.globalAlpha = total;
    circle(0, 0, 105, pearl, 1.6);
    c.globalCompositeOperation = 'lighter';
    glow(78, -70, 43 + 8 * sin(t), pearl);
    c.globalAlpha = 4 * total * (1 - total);
    glow(orbit > 0 ? -102 : 102, 0, 92, pearl);
    c.restore();
  }

  function life() {
    const { fish, light, scale, total } = sky;
    const color = fish?.blue ? '#70efff' : '#ffbf59';
    c.save();
    if (fish) {
      const { x, y } = fish;
      c.globalAlpha = 0.38 * (1 - fish.depth);
      glow(x, y, 98 * scale, color);
      c.globalAlpha = 1 - smooth(0.1, 1, fish.depth);
      // Bind strips of the ink to a lagging spine, from the nose to the silk fins.
      c.save();
      c.translate(x, y);
      const flip = cos(fish.angle) < 0 ? -1 : 1;
      c.scale(scale, scale * flip);
      for (const [i, a] of fish.tail.entries()) {
        if (i * 8 >= fish.length) break;
        const angle = flip * (a + smooth(2, 28, i) * 0.59 * sin(fish.beat - i * 0.283));
        c.rotate(angle);
        c.drawImage(
          art,
          (fish.blue ? 1138 : 754) - (i + 1) * 11.04,
          1540,
          16,
          232,
          -8,
          -84,
          11.2,
          168,
        );
        c.translate(-8, 0);
        c.rotate(-angle);
      }
      c.restore();
    }
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = total;
    glow(light.x, light.y, 44, color);
    circle(light.x, light.y, 7, pearl);
    c.restore();
  }
  function lake(t: number) {
    const { width, marks } = sky;
    mirror.drawImage(
      field,
      0,
      0,
      field.width,
      (field.height * 641) / 900,
      0,
      0,
      960,
      288,
    );
    for (let i = 0; i < 96; i++) {
      const u = i / 96;
      const shift =
        (2 + 14 * u) * (sin(3.13 * i + 0.84 * t) + 0.59 * sin(i * 2.26 - 1.46 * t));
      c.drawImage(
        mirror.canvas,
        0,
        285 - 233 * u,
        960,
        3,
        -width / 2 - 26 + shift,
        641 + 259 * u,
        width + 52,
        3.75,
      );
    }
    c.fillStyle = pearl;
    for (let i = 0; i < 170; i++) {
      const u = i / 170;
      c.globalAlpha = 0.3 + 0.29 * sin(t * 1.66 + i * 17);
      c.fillRect(
        (23 + u * 166) * sin(i * 29) + 9 * cos(t + i),
        642 + 257 * u,
        3 + 16 * c.globalAlpha,
        1 + u,
      );
    }
    for (const mark of marks) {
      for (let i = 0; i < 3; i++) {
        const u = (t - mark.start - i * 0.15) / 1.68;
        if (u <= 0 || u >= 1) continue;
        c.globalAlpha = (0.65 - i * 0.12) * (1 - u) ** 1.5;
        circle(mark.x, mark.y, (9 + 148 * u * (2 - u)) * sky.scale, pearl, 1.8, 0.2);
      }
    }
    c.globalAlpha = 1;
  }
  return () => {
    const { time, width, dark } = sky;
    c.setTransform(field.width / width, 0, 0, field.height / 900, field.width / 2, 0);
    c.save();
    c.scale(max(0.67, width / 1536), 1);
    if (dark < 1) c.drawImage(art, 0, 0, 1152, 478, -768, 0, 1536, 642);
    c.globalAlpha = dark;
    c.drawImage(art, 0, 482, 1152, 476, -768, 0, 1536, 642);
    c.fillStyle = pearl;
    c.globalAlpha = dark * dark;
    c.fill(stars);
    c.restore();
    eclipse(time);
    life();
    lake(time);
    c.save();
    c.beginPath();
    c.rect(-width / 2, 641, width, 259);
    c.clip();
    life();
    c.restore();
  };
}
