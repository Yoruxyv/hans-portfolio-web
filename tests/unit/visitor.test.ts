import { expect, it } from 'vitest';
import { visitorMotion } from '@/sky/visitor-motion';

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
