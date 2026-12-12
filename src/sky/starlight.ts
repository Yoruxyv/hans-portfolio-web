export const colors = ['239,212,139', '192,216,255', '244,241,220'] as const;

// A canvas can be refused by the browser even when the API is present.
export function context2D(canvas: HTMLCanvasElement) {
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}

// Assigning even an unchanged dimension clears the backing store.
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

// Repeatable initial fields keep gestures independent of ambient meteor timing.
export function sequence(seed: number) {
  return () => {
    seed += 0x6d2b79f5;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
