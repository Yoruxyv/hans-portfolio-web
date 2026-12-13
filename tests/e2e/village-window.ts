import { expect, type Locator } from '@playwright/test';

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
