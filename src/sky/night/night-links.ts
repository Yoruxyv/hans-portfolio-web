// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { Night } from './night-field';
// Nearby stars on one depth plane, all within the minimum viewport count.
const constellations = (
  [
    [6, 51, 36, 33, 63, 18],
    [32, 74, 2, 71, 65],
    [37, 16, 1, 64],
    [48, 66, 69, 60, 54],
  ] as const
).map(([first, ...rest]) => ({ first, rest }));
/** Draw connections using the host frame and its existing context. */
export function drawLinks(night: Night) {
  const { context, readability, renderedStars, data } = night;
  const { width, height, stars, elapsed, heroBottom, shooting, enabled, nextMeteor } =
    night.read();
  if (!heroBottom && !shooting && enabled) paintConstellation(context);
  if (renderedStars.length) paintPointerArcs(context);
  function paintConstellation(context: CanvasRenderingContext2D) {
    const phase = ((elapsed % 13) - 2.5) / 7;
    const fade = Math.min(1, phase * 5, (1 - phase) * 4, (nextMeteor - elapsed) * 1.8);
    if (fade <= 0) return;
    const path = constellations[Math.floor(elapsed / 13) % constellations.length];
    if (!path) return;
    const span = Math.min(width * 0.45, height * 0.29);
    let length = 0;
    let visibility = 1;
    let previous = stars[path.first]?.position;
    if (!previous) return;
    context.beginPath();
    context.moveTo(previous.x, previous.y);
    for (const index of path.rest) {
      const point = stars[index]?.position;
      if (!point) return;
      const segment = Math.hypot(point.x - previous.x, point.y - previous.y);
      if (segment > span) return;
      length += segment;
      visibility = Math.min(
        visibility,
        readability((point.x + previous.x) / 2, (point.y + previous.y) / 2),
      );
      context.lineTo(point.x, point.y);
      previous = point;
    }
    context.globalAlpha = fade * visibility * 0.38;
    context.strokeStyle = '#c0d8ff';
    context.lineWidth = 0.8;
    context.setLineDash([Math.min(1, phase * 2.6) * length, length]);
    context.stroke();
    context.setLineDash([]);
    context.globalAlpha = 1;
  }
  function paintPointerArcs(context: CanvasRenderingContext2D) {
    renderedStars.sort((a, b) => b.near - a.near);
    const count = Math.min(6, renderedStars.length);
    let traced = 0;
    for (let index = 0; index < count - 1 && traced < 4; index++) {
      const a = renderedStars[index],
        b = renderedStars[index + 1];
      if (!a || !b) break;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance < 17 || distance > 155) continue;
      const midX = (a.x + b.x) / 2,
        midY = (a.y + b.y) / 2;
      const bend = Math.min(17, distance * 0.18) * (traced ? -1 : 1);
      const controlX = midX - ((b.y - a.y) / distance) * bend;
      const controlY = midY + ((b.x - a.x) / distance) * bend;
      const alpha = Math.min(a.near, b.near) * 0.65 * readability(midX, midY);
      context.strokeStyle = 'rgba(229,211,155,' + alpha.toFixed(3) + ')';
      context.lineWidth = 0.85;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.quadraticCurveTo(controlX, controlY, b.x, b.y);
      context.stroke();
      traced++;
    }
    data('nearbyStars', count);
  }
}
