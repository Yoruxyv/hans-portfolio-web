// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { sequence } from '@/shared/sequence';
import type { Form, Point } from './nursery-formation';
import { colors, makeSprite } from '@/sky/core/starlight';

export const dustCount = 144;
const origin = { x: 0, y: 0 };

type Dust = (Point & { vx: number; vy: number; depth: number; goal?: Point })[];
/** Seed a repeatable field for a new visit. The animation mutates this array. */
export function makeDust(): Dust {
  // Two banks of dust and a thinner veil across the whole field.
  const sample = sequence(731);
  return Array.from({ length: dustCount }, (_, index) => {
    const depth = sample();
    const x =
      index % 3 ? (index % 2 ? 0.32 : 0.68) + (sample() - 0.5) * 0.46 : sample();
    const y =
      index % 3
        ? 0.5 + Math.sin(x * 6.3 + 0.6) * 0.19 + (sample() - depth) * 0.25
        : 0.07 + sample() * 0.86;
    return { x, y, vx: 0, vy: 0, depth };
  });
}

/**
 * Advance positions and velocities in place. Only unbound dust wraps at field edges.
 * @param dt - Scaled integration step supplied by the frame loop, capped there at 1.5.
 * @param aspect - Positive field width divided by height.
 * @param attractor - Normalized center for goal offsets. Omit for absolute goals.
 * @param turn - Signed swirl multiplier. Zero removes the tangential pull.
 * @param age - Formation time in seconds. Zero selects the idle envelope.
 */
export function moveDust(
  dust: Dust,
  dt: number,
  aspect: number,
  attractor?: Point,
  turn = 1,
  age = 0,
) {
  // Work in units of field height so circles stay circular on a narrow phone.
  const drag = Math.exp(-0.2 * dt);
  // Open a loose envelope, pull it into a knot, then let inertia carry
  // the lights past the finished outline. Never wrap a forming particle.
  const radius = !age ? 1 : age < 1.06 ? 1.38 : age < 1.78 ? 0.09 : 1.55;
  // A weak, alternating pull lets nearby dust breathe without accumulating
  // at the center. The first outward half-cycle coincides with ignition.
  const tide = age ? 0.025 * Math.sin(age * 1.6) : 1;
  for (const p of dust) {
    // Goals are offsets from the clamped formation center. Standalone
    // particles can also converge to an absolute target from the origin.
    const anchor = attractor ?? (p.goal ? origin : p);
    const goal = p.goal ?? origin;
    const dx = (anchor.x + radius * goal.x - p.x) * aspect;
    const dy = anchor.y + radius * goal.y - p.y;
    const pull = p.goal ? 1 : tide * Math.max(0, 1 - Math.hypot(dx, dy) / 0.52);
    const strength = pull * (0.009 + p.depth * 0.013);
    p.vx =
      (p.vx + dt * ((p.depth - 0.42) * 0.00014 + strength * (dx - dy * turn * 0.49))) *
      drag;
    p.vy = (p.vy + dt * (0.00004 + strength * (dy + dx * turn * 0.49))) * drag;
    p.x += (dt * p.vx) / aspect;
    p.y += dt * p.vy;
    if (!p.goal) {
      p.x = (p.x + 1) % 1;
      p.y = (p.y + 1) % 1;
    }
  }
}

// The contour belongs to the artwork. Give the visitor's own stroke the same
// inertia as the stardust, with a different destination for each point.
/**
 * Append particles along the selected SVG thread, starting at normalized trace
 * samples or the form center. Rotate by the form angle in radians and apply
 * scale before dividing offsets by field width and height. Missing threads
 * leave the existing dust array untouched.
 */
export function weave(
  dust: Dust,
  form: Form,
  trace: Point[],
  scale: number,
  width: number,
  height: number,
) {
  const path = document.querySelector<SVGPolylineElement>(`#thread-${form.kind}`);
  if (!path) return;
  const count = path.points.length - 1;
  const matrix = new DOMMatrix().rotate((form.angle * 180) / Math.PI).scale(scale);
  for (let i = 0; i < count; i++) {
    const f = i / count;
    const start = trace[Math.floor(trace.length * f)] ?? form.center;
    const end = matrix.transformPoint(path.points.getItem(i));
    dust.push({
      ...start,
      vx: 0,
      vy: 0,
      depth: 1 - f,
      goal: { x: end.x / width, y: end.y / height },
    });
  }
}

/** Reuse a canvas context and mutable dust field for successive frames. */
export function fieldPainter(ctx: CanvasRenderingContext2D, dust: Dust) {
  const warm = makeSprite(colors[0], true),
    cool = makeSprite(colors[1], true);
  return (
    width: number,
    height: number,
    age: number,
    trail?: Point[],
    seed?: Point,
    cursor?: Point,
  ) => {
    ctx.clearRect(0, 0, width, height);
    const light = (p: Point, size: number) => {
      const image = p.x < 0.5 ? warm : cool;
      if (image)
        ctx.drawImage(
          image,
          p.x * width - size / 2,
          p.y * height - size / 2,
          size,
          size,
        );
    };
    for (const p of dust)
      light(
        p,
        p.goal
          ? Math.min(17, (3 - age) * 13)
          : 7 + (17 + 4 * Math.sin(age * 1.8 + p.x * 36)) * p.depth ** 3,
      );
    if (trail) {
      ctx.strokeStyle = '#d7def899';
      ctx.beginPath();
      for (const point of trail) ctx.lineTo(point.x * width, point.y * height);
      ctx.stroke();
      cursor = trail.at(-1);
    }
    if (seed) light(seed, 68);
    if (cursor) light(cursor, 48);
  };
}
