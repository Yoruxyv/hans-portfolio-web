// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it } from 'vitest';
import { destination, extend, loop, tapFlight, zone } from '@/sky/train/train-stroke';

const view = { W: 1000, H: 500, D: 1, U: 1 };
const start = { x: 750, y: 90 };

it('retains the starting sky, horizon or water for an open stroke', () => {
  expect([410, 411, 627, 628].map((y) => zone({ x: 0, y }, 1000))).toEqual([
    1, 2, 2, 3,
  ]);
  expect(destination([], 0, view)).toBe(0);
  const points = [start];
  expect(extend(points, { x: 751, y: 91 }, 1)).toBe(0);
  expect(extend(points, { x: 750, y: 490 }, 1)).toBe(400);
  expect(destination(points, 400, view)).toBe(1);
  expect(points).toHaveLength(51);
  expect(tapFlight(start, view).at(-1)?.x).toBe(300);
});

it('requires area and closure in either direction, leaving a retraced line in its zone', () => {
  const ring = loop(view);
  expect(destination(ring, 740, view)).toBe(4);
  expect(destination(ring.reverse(), 740, view)).toBe(4);
  expect(destination(ring.slice(0, 40), 370, view)).toBe(2);
  expect(destination([start, { x: 5, y: 7 }, start], 1499, view)).toBe(1);
});

it('bounds long paths without losing their origin or endpoint', () => {
  const points = [start];
  for (let i = 0; i < 100; i++) extend(points, { x: (i % 2) * 1000, y: 450 }, 1);
  expect(points).toHaveLength(640);
  expect(points[0]).toBe(start);
  expect(points.at(-1)).toEqual({ x: 1000, y: 450 });
});
