export function pose(x: number, y: number, angle: number, scale: number) {
  return `left:${x - 108}px;top:${y - 108}px;--angle:${angle}rad;--flight-size:${scale}`;
}
