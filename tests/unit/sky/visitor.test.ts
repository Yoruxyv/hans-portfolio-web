// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, it } from 'vitest';
import { visitorMotion } from '@/sky/visitor/visitor-motion';

function visit(width = 1350) {
  const cat = visitorMotion();
  cat.resize(width);
  const advance = (seconds: number, held = false) => {
    let result = cat.step(0, false, held);
    for (let frame = 0; frame < seconds * 60; frame++)
      result = cat.step(1 / 60, false, held);
    return result;
  };
  return { ...cat, advance };
}

it('waits, anticipates a tap, catches the light and lets it fly', () => {
  const { advance, point, cat, lamp } = visit();
  expect(advance(0.5)).toBe('hover');
  point({ x: 140, y: 540 }, true, true);
  advance(0.07, true);
  expect(cat.reach).toBe(0);
  expect(advance(0.32)).toBe('bat');
  expect(cat.reach).toBeGreaterThan(0.9);
  const contact = lamp.y;
  advance(0.44);
  expect(lamp.y).toBeLessThan(contact - 45);
  advance(0.75);
  expect(cat.reach).toBe(0);
});
it('tracks, reaches up, leans into a pet, sleeps, then wakes', () => {
  const { advance, point, cat, head } = visit(416);
  point({ x: -110, y: 80 }, false, false);
  expect(advance(2)).toBe('stretch');
  expect(cat.stretch).toBeGreaterThan(0.9);
  head.x = cat.x;
  head.y = 360;
  point(head, true, false);
  expect(advance(0.65)).toBe('pet');
  expect(cat.pet).toBeGreaterThan(0.9);
  expect(advance(6)).toBe('doze');
  expect(cat.doze).toBeGreaterThan(0.95);
  point({ x: 175, y: 490 }, false, false);
  advance(1);
  expect(cat.doze).toBeLessThan(0.05);
  expect(cat.lean).toBeGreaterThan(0);
});
it('distinguishes a passing moth from stroking the face or tapping its edge', () => {
  const { point, advance, head } = visit(482);
  const cheek = { x: 107, y: head.y };
  point(head, false, false);
  expect(advance(0.08)).toBe('bat');
  point(cheek, false, true);
  expect(advance(0.08, true)).toBe('bat');
  point(head, false, true);
  expect(advance(0.08, true)).toBe('pet');
  point({ x: 200, y: 507 }, true, true);
  expect(advance(0.08)).toBe('track');
  point(cheek, true, true);
  expect(advance(0.08)).toBe('pet');
});

it('resting poses stay interactive without animation or particles', () => {
  const model = visitorMotion();
  model.resize(410);
  const still = () => model.step(0.016, true, false);
  expect(still()).toBe('hover');
  model.point(model.head, true, false);
  expect(still()).toBe('pet');
  model.point({ x: 35, y: 236 }, false, false);
  expect(still()).toBe('bat');
  expect(model.time).toBe(0);
  expect(model.fire).toHaveLength(0);
});
it('never emits an unbounded burst while playing or stroking', () => {
  const model = visitorMotion();
  model.resize(395);
  for (let frame = 0; frame < 150; frame++) {
    model.point(model.head, true, true);
    model.step(0.005, false, true);
  }
  expect(model.fire.length).toBeGreaterThan(0);
  expect(model.fire.length).toBeLessThanOrEqual(80);
});
