// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { expect, type Locator } from '@playwright/test';

/** Assert keyboard focus on the painted pane within one CSS pixel of its center. */
export async function expectVillageFocus(button: Locator) {
  await expect(button).toBeFocused();
  const focus = await button.evaluate((el) => {
    const pane = getComputedStyle(el, '::before');
    const ring = getComputedStyle(el, '::after');
    return {
      keyboard: el.matches(':focus-visible'),
      content: ring.content,
      visibility: ring.visibility,
      opacity: ring.opacity,
      width: parseFloat(ring.width),
      height: parseFloat(ring.height),
      buttonOutline: getComputedStyle(el).outlineStyle,
      outline: ring.outlineStyle,
      thickness: parseFloat(ring.outlineWidth),
      radius: ring.borderRadius,
      origin: ring.translate,
      pointer: ring.pointerEvents,
      dx: parseFloat(ring.left) - parseFloat(pane.left),
      dy: parseFloat(ring.top) - parseFloat(pane.top),
    };
  });
  expect(focus).toMatchObject({
    keyboard: true,
    visibility: 'visible',
    opacity: '1',
    buttonOutline: 'none',
    outline: 'solid',
    radius: '50%',
    origin: '-50% -50%',
    pointer: 'none',
  });
  expect(focus.content).not.toBe('none');
  expect(focus.width).toBeGreaterThanOrEqual(20);
  expect(focus.height).toBeCloseTo(focus.width, 1);
  expect(focus.thickness).toBeGreaterThanOrEqual(2);
  expect(Math.hypot(focus.dx, focus.dy)).toBeLessThan(1);
}

/**
 * Hit-test and click the current center with a real pointer. Waiting for a
 * stationary bounding box would stall while the painting translates the village.
 */
export async function clickVillageWindow(button: Locator) {
  await expect(button).toBeVisible();
  await expect(button).toBeEnabled();
  const { x, y, clear } = await button.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    return { x, y, clear: element.contains(document.elementFromPoint(x, y)) };
  });
  expect(clear, 'The window must receive pointer input at its center').toBe(true);
  await button.page().mouse.click(x, y);
}
