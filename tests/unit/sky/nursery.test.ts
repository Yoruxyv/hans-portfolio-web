// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { describe, expect, it } from 'vitest';
import { filament } from '@/sky/build/artwork';
import {
  formFrom,
  guideTrace,
  startTrace,
  turnBetween,
} from '@/sky/nursery/nursery-formation';
import type { Point } from '@/sky/nursery/nursery-formation';
import { makeDust, moveDust } from '@/sky/nursery/nursery-light';

function draw(points: Point[], aspect = 1) {
  const [first = { x: 0.5, y: 0.5 }, ...rest] = points;
  const trace = startTrace(first, aspect);
  for (const point of rest) guideTrace(trace, point);
  return trace;
}

describe('the Star Nursery', () => {
  it('shares one continuous contour between the stroke and 48 dust targets', () => {
    const points = filament(
      [0, 0],
      [
        [6, 12],
        [12, 0],
      ],
      [
        [12, 8],
        [0, 8],
        [0, 0],
      ],
    )
      .split(' ')
      .map(Number);
    expect(points).toHaveLength(2 * 49);
    expect(points.slice(24, 26)).toEqual([6, 6]);
    expect(points.slice(48, 50)).toEqual([12, 0]);
    expect(points.slice(72, 74)).toEqual([6, 6]);
    expect(points.slice(-2)).toEqual(points.slice(0, 2));
    expect(() => filament([0, 0])).toThrow(/samples/);
  });

  it('forms gold, blue, or twins based on where dust is gathered', () => {
    const gold = { x: 0.25, y: 0.5 };
    const blue = { x: 0.75, y: 0.5 };
    expect(formFrom(draw([gold]))).toBeUndefined();
    expect(formFrom(draw([gold]), gold)?.kind).toBe('gold');
    expect(formFrom(draw([blue]), blue)?.kind).toBe('blue');
    expect(formFrom(draw([blue]), gold)?.kind).toBe('twin');
  });

  it('recognizes sweeps and loops without mistaking backtracking for a loop', () => {
    const start = { x: 0.2, y: 0.45 };
    const end = { x: 0.8, y: 0.46 };
    expect(formFrom(draw([start, end]))?.kind).toBe('comet');
    expect(formFrom(draw([start, end, start]))).toBeUndefined();
    for (const aspect of [0.7, 1, 1.8]) {
      const loop = Array.from({ length: 17 }, (_, index) => {
        const angle = (index * Math.PI) / 8;
        return {
          x: 0.5 + (0.14 * Math.cos(angle)) / aspect,
          y: 0.5 + 0.14 * Math.sin(angle),
        };
      });
      expect(formFrom(draw(loop, aspect))?.kind).toBe('ring');
      expect(formFrom(draw(loop.toReversed(), aspect))?.kind).toBe('ring');
      expect(formFrom(draw(loop.slice(0, 12), aspect))?.kind).toBe('nebula');
    }
  });

  it('keeps a reverse stroke facing along the gesture and turns the short way on ascent', () => {
    const comet = formFrom(
      draw([
        { x: 0.9, y: 0.4 },
        { x: 0.1, y: 0.43 },
      ]),
    );
    expect(comet?.kind).toBe('comet');
    if (!comet) throw new Error('Missing comet');
    expect(Math.cos(comet.angle)).toBeLessThan(-0.99);
    expect(Math.sin(comet.angle)).toBeGreaterThan(0);
    expect(Math.abs(comet.angle + Math.PI / 2)).toBeLessThan(Math.PI);
  });

  it('uses gesture geometry for repeatable variation within one family', () => {
    const seed = { x: 0.25, y: 0.5 };
    const a = formFrom(draw([seed]), seed);
    const b = formFrom(draw([{ x: 0.29, y: 0.55 }]), seed);
    expect(a).toEqual(formFrom(draw([seed]), seed));
    expect(a?.kind).toBe(b?.kind);
    expect(a?.variation).not.toBe(b?.variation);
    expect(b?.variation).toBeGreaterThanOrEqual(0);
    expect(b?.variation).toBeLessThan(1);
  });

  it('preserves closure, direction and entry across the sample cap', () => {
    const path = Array.from({ length: 161 }, (_, i) => {
      const a = (Math.PI * i) / 80;
      return { x: 0.5 + 0.37 * Math.cos(a), y: 0.5 + 0.37 * Math.sin(a) };
    });
    for (const points of [path, path.toReversed()]) {
      const trace = draw(points);
      expect(trace.points).toHaveLength(65);
      expect(trace.points[0]).toEqual(points[0]);
      expect(formFrom(trace)).toMatchObject({
        kind: 'ring',
        turn: points === path ? 1 : -1,
      });
    }
    expect(turnBetween(Math.PI - 0.1, 0.1 - Math.PI)).toBeCloseTo(0.2);
    expect(turnBetween(0.1 - Math.PI, Math.PI - 0.1)).toBeCloseTo(-0.2);
  });

  it('follows contour targets at different refresh rates without wrapping or diverging', () => {
    for (const turn of [1, -1, 0]) {
      for (const dt of [0.5, 1, 1.5]) {
        const goal = { x: 0.12, y: 0.78 };
        const particle = { x: 0.82, y: 0.14, depth: 0.6, goal, vx: 0, vy: 0 };
        for (let time = 0; time < 60; time += dt)
          moveDust([particle], dt, 0.72, undefined, turn);
        expect(Math.hypot(particle.x - goal.x, particle.y - goal.y)).toBeLessThan(0.06);
      }
    }
  });

  it('gathers into a knot before opening past the contour at ignition', () => {
    const center = { x: 0.5, y: 0.5 };
    for (const dt of [8, 16, 33]) {
      const mote = {
        x: 0.3,
        y: 0.8,
        vx: 0,
        vy: 0,
        depth: 0.55,
        goal: { x: 0.1, y: 0 },
      };
      let time = 0;
      const distanceAt = (ms: number) => {
        while (time < ms) {
          time += dt;
          moveDust(
            [mote],
            Math.min(1.5, dt * (time < 1060 ? 0.017 : 0.055)),
            1,
            center,
            1,
            time / 1000,
          );
        }
        return Math.hypot(mote.x - center.x, mote.y - center.y);
      };
      expect(distanceAt(980)).toBeGreaterThan(0.15);
      expect(distanceAt(1670)).toBeLessThan(0.06);
      expect(distanceAt(2170)).toBeGreaterThan(0.1);
    }
  });

  it('pulls dust toward a seed without losing particles or producing invalid positions', () => {
    const dust = makeDust();
    expect(dust).toEqual(makeDust());
    const p = dust[0];
    if (!p) throw new Error('Dust is empty');
    const target = { x: 0.5, y: 0.5 };
    p.x = 0.75;
    p.y = 0.5;
    for (let i = 0; i < 90; i++) moveDust(dust, 1.5, 0.72, target);
    expect(Math.hypot(p.x - target.x, p.y - target.y)).toBeLessThan(0.12);
    expect(dust).toHaveLength(144);
    for (const mote of dust) {
      expect(mote.x).toBeGreaterThanOrEqual(0);
      expect(mote.x).toBeLessThan(1);
      expect(mote.y).toBeGreaterThanOrEqual(0);
      expect(mote.y).toBeLessThan(1);
    }
  });
});
