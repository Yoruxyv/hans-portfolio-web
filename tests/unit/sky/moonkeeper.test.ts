// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it } from 'vitest';
import { keeper } from '@/sky/moonkeeper/moonkeeper-motion';

function lake(width = 1500, onCross?: () => void) {
  const model = keeper(onCross);
  model.resize(width);
  const { sky, step } = model;
  function until(done: () => boolean) {
    for (let i = 0; i < 600 && !done(); i++) step(1 / 60);
    expect(done()).toBe(true);
  }
  model.toggle();
  until(() => sky.message === 'wake');
  until(() => sky.fish?.length === 256);
  return { ...model, until };
}

it('passes through both shadows and changes colour without waiting for a frame in still mode', () => {
  const { sky, step, align, guide, call, toggle, resize } = keeper();
  resize(480);
  align(-1);
  step(0, true);
  expect(sky.message).toBe('left');
  toggle();
  step(0, true);
  expect(sky.message).toBe('wake');
  expect(sky.dark).toBe(1);
  const before = sky.fish?.x;
  guide(-124, 440, true);
  step(0, true);
  expect(sky.fish?.x).not.toBe(before);
  expect(sky.light).toEqual({ x: -124, y: 440 });
  call();
  step(0, true);
  expect(sky.message).toBe('lakeBlue');
  call();
  step(0, true);
  expect(sky.message).toBe('skyGold');
  toggle();
  step(0, true);
  expect(sky.fish).toBeUndefined();
  expect(sky.marks).toEqual([]);
  expect(sky.time).toBe(0);
});

for (const width of [482, 1550]) {
  for (const depth of [0, 0.54, 0.94]) {
    it(`banks back on the same moving spine at depth ${depth} in a ${width}-unit window`, () => {
      const { sky, until, toggle, step, resize } = lake(width);
      const f = sky.fish;
      if (!f) throw new Error('Missing koi');
      toggle();
      until(() => sky.message === 'dive' && f.depth >= depth);
      const { x, y, speed, angle, beat, tail } = f;
      toggle();
      step(1 / 60);
      expect(sky.fish).toBe(f);
      expect(sky.message).toBe('return');
      expect(f.tail).toBe(tail);
      expect(Math.abs(f.angle - angle)).toBeLessThanOrEqual(0.101);
      expect(Math.abs(f.speed - speed)).toBeLessThan(45);
      expect(Math.hypot(f.x - x, f.y - y)).toBeLessThan(14);
      expect(f.beat).toBeGreaterThan(beat);
      expect(f.beat - beat).toBeLessThan(0.3);
      const previous = f.x;
      resize(width * 0.8);
      expect(f.x).toBeCloseTo(previous * 0.8);
      until(() => f.depth === 0 && sky.total === 1);
      expect(sky.fish).toBe(f);
      expect(f.length).toBe(256);
    });
  }
}

it('submerges gradually and leaves a bounded wake after the koi is gone', () => {
  const { sky, until, toggle } = lake();
  toggle();
  until(() => (sky.fish?.depth ?? 0) > 0.4);
  expect(sky.total).toBe(0);
  expect(sky.fish?.depth).toBeLessThan(0.42);
  until(() => !sky.fish);
  expect(sky.message).toBe('gone');
  expect(sky.marks.length).toBeLessThanOrEqual(4);
  expect(
    sky.marks.filter((m) => sky.time - m.start < 1.68).length,
  ).toBeGreaterThanOrEqual(2);
  until(() => sky.marks.every((m) => sky.time - m.start > 2));
  expect(sky.fish).toBeUndefined();
});

it('finds the passage when idle and can catch a visitor’s light', () => {
  let crossings = 0;
  const { sky, until, guide } = lake(1500, () => {
    crossings++;
  });
  until(() => sky.message === 'lakeBlue');
  expect(crossings).toBe(0);
  until(() => sky.fish?.length === 256);
  const f = sky.fish;
  if (!f) throw new Error('Missing koi');
  guide(f.x, f.y, true);
  until(() => ['skip', 'catch'].includes(sky.message));
  const x = sky.light.x;
  until(() => Math.abs(sky.light.x - x) > 5);
});
