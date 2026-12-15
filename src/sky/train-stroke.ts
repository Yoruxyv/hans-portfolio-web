import {
  type Point,
  type View,
  clamp,
  TAU,
  hypot,
  cos,
  sin,
  abs,
  min,
  max,
} from './train-paint';
export function zone(q: Point, H: number) {
  return q.y / H < 0.411 ? 1 : q.y / H < 0.628 ? 2 : 3;
}
export function extend(trail: Point[], p: Point, U: number) {
  const q = trail.at(-1);
  if (!q) return 0;
  const d = hypot(p.x - q.x, p.y - q.y);
  if (d < max(2, 4 * U)) return 0;

  const count = Math.ceil(d / max(4, 8 * U));
  for (let k = 1; k <= count; k++)
    trail.push({
      x: q.x + ((p.x - q.x) * k) / count,
      y: q.y + ((p.y - q.y) * k) / count,
    });
  if (trail.length > 640) trail.splice(1, trail.length - 640);
  return d;
}
export function destination(trail: Point[], length: number, { W, H }: View) {
  const q = trail[0],
    end = trail.at(-1);
  if (!q || !end) return 0;
  const dist = hypot(q.x - end.x, q.y - end.y);
  const closed =
    length > min(W, H) * 0.44 && dist < min(length * 0.21, min(W, H) * 0.23);
  const area = closed
    ? trail.reduce((sum, v, i) => {
        const z = trail[(i + 1) % trail.length] ?? q;
        return sum + v.x * z.y - z.x * v.y;
      }, 0)
    : 0;
  return abs(area) > min(W, H) ** 2 * 0.015 ? 4 : zone(q, H);
}
export function tapFlight(q: Point, { W, H }: View) {
  const trail: Point[] = [];
  const flip = q.x > W * 0.5 ? -1 : 1;
  for (let k = 0; k <= 55; k++) {
    const a = k / 55;
    trail.push({
      x: q.x + flip * a * W * 0.45,
      y: clamp(q.y + H * (0.082 * sin(a * 6.2) - 0.094 * a), H * 0.084, H * 0.94),
    });
  }
  return trail;
}
export function loop({ W, H }: View) {
  const trail: Point[] = [];
  const z = min(W, H) * 0.236;
  for (let k = 0; k <= 80; k++)
    trail.push({
      x: W * 0.51 + z * cos((k * TAU) / 80),
      y: H * 0.46 + z * sin((k * TAU) / 80),
    });
  return trail;
}
