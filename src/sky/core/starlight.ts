// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
export const colors = ['239,212,139', '192,216,255', '244,241,220'] as const;

/** Return null for both refused contexts and browsers that throw on acquisition. */
export function context2D(canvas: HTMLCanvasElement) {
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}

// Budget the surface independently of screen density on high-DPI devices.
// Scaling both axes by r costs r² times the CSS area.
/**
 * Cap the backing scale for a positive CSS width and height.
 * @param pixels - Area available to this surface after other allocations.
 * @param limit - Maximum scale even on a denser display.
 */
export function pixelRatio(
  width: number,
  height: number,
  pixels: number,
  limit: number,
) {
  return Math.min(devicePixelRatio, limit, Math.sqrt(pixels / width / height));
}

// Assigning even an unchanged dimension clears the backing store.
/** Resize in CSS units times ratio, preserving pixels if neither dimension changes. */
export function sizeCanvas(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  ratio: number,
) {
  const w = Math.max(1, Math.round(width * ratio));
  const h = Math.max(1, Math.round(height * ratio));
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
}

// Shared by the sky and the Nursery. Rasterize once, then vary size and intensity.
/**
 * Rasterize a reusable glow from a comma-separated RGB triple.
 * Return null if the backing canvas is unavailable.
 */
export function makeSprite(color: string, glint: boolean) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 64;
  const paint = context2D(sprite);
  if (!paint) return null;
  const glow = paint.createRadialGradient(32, 32, 0, 32, 32, 30);
  // The center and falloff use one fill. 0.12 × 30 px gives the pin of light.
  for (const [radius, alpha] of [
    [0.12, 1],
    [0.125, 0.4],
    [0.15, 0.34],
    [0.4, 0.07],
    [1, 0],
  ] as const)
    glow.addColorStop(radius, `rgba(${color},${alpha})`);
  paint.fillStyle = glow;
  paint.fillRect(0, 0, 64, 64);
  if (glint) {
    paint.strokeStyle = 'rgba(' + color + ',.38)';
    paint.lineWidth = 1.1;
    paint.stroke(new Path2D('M32 9V55M13 32H51'));
  }
  return sprite;
}
