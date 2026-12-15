import { expect, type Locator } from '@playwright/test';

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

// The painting continuously translates the village, so a stationary bounding
// box is not a prerequisite for a real pointer click.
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
