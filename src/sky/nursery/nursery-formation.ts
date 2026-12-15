// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
export type Creation = 'gold' | 'blue' | 'comet' | 'twin' | 'ring' | 'nebula';
export type Point = { x: number; y: number };
export type Form = {
  kind: Creation;
  center: Point;
  angle: number;
  variation: number;
  turn: number;
};

/** Begin a normalized gesture using the field width divided by its height as aspect. */
export function startTrace(point: Point, aspect: number) {
  return { points: [point], aspect };
}

export type Trace = ReturnType<typeof startTrace>;

function delta(from: Point, to: Point, aspect: number) {
  const x = (to.x - from.x) * Math.max(1, aspect);
  const y = (to.y - from.y) * Math.max(1, 1 / aspect);
  return { distance: Math.hypot(x, y), angle: Math.atan2(y, x) };
}

/** Mutate the trace with a normalized sample. Ignore jitter and thin dense paths. */
export function guideTrace(trace: Trace, point: Point) {
  const last = trace.points.at(-1);
  if (!last) return;
  if (delta(last, point, trace.aspect).distance < 0.012) return;
  // Keep the entry point of a slow loop even on a high-frequency digitizer.
  if (trace.points.length === 96)
    trace.points = trace.points.filter((_, i) => i % 2 === 0);
  trace.points.push(point);
}

// Signed shortest turn across the -π/π seam.
/** Return the signed shortest rotation from one heading to another in radians. */
export function turnBetween(from: number, to: number) {
  const turn = to - from;
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}

function summarize(points: Point[], aspect: number, first: Point) {
  let meanX = 0,
    meanY = 0,
    length = 0,
    turning = 0,
    previousAngle = 0;
  let prior = first;
  for (const point of points) {
    meanX += point.x;
    meanY += point.y;
    const { distance, angle } = delta(prior, point, aspect);
    if (length) turning += turnBetween(previousAngle, angle);
    previousAngle = angle;
    length += distance;
    prior = point;
  }
  return {
    center: { x: meanX / points.length, y: meanY / points.length },
    turning,
    length,
  };
}

function pathKind(length: number, span: number, turn: number, samples: number) {
  if (length >= 0.45 && span <= 0.12 && turn >= 3.85) return 'ring';
  if (span >= 0.35 && span >= length * 0.82) return 'comet';
  if (length >= 0.55 && turn >= 2.5 && samples >= 6) return 'nebula';
  return undefined;
}

/**
 * Classify a completed trace without changing its samples.
 * Supply normalized points in gesture order and the field width-to-height
 * ratio recorded at trace start.
 * @param seed - Previous dust position used when the path alone has no shape.
 * @returns A normalized center and angle in radians, or undefined if incomplete.
 */
export function formFrom({ points, aspect }: Trace, seed?: Point): Form | undefined {
  const first = points[0];
  if (!first) return;
  const { center, turning, length } = summarize(points, aspect, first);
  const chord = delta(first, points.at(-1) ?? first, aspect);
  const variation = (center.x * 9.71 + center.y * 11.29 + length * 3.13) % 1;
  let kind: Creation | undefined = pathKind(
    length,
    chord.distance,
    Math.abs(turning),
    points.length,
  );
  let angle = chord.angle;
  if (!kind) {
    if (!seed) return;
    const pair = delta(seed, center, aspect);
    center.x = (center.x + seed.x) / 2;
    center.y = (center.y + seed.y) / 2;
    if (pair.distance >= 0.27) {
      kind = 'twin';
      angle = pair.angle;
    } else kind = center.x < 0.5 ? 'gold' : 'blue';
  }
  // Keep the comet within half a turn of its vertical departure tangent.
  if (kind === 'comet') angle = turnBetween(-Math.PI / 2, angle) - Math.PI / 2;
  // A closed gesture has no useful chord. Preserve the entry point and winding.
  if (kind === 'ring') angle = delta(center, first, aspect).angle;
  const turn = kind === 'comet' ? 0 : turning < 0 ? -1 : 1;
  return { center, angle, variation, kind, turn };
}
