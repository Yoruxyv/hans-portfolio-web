import { bindDialog } from '@/browser/dialogs';
import { visitNursery } from './nursery';
import type { LaunchCreation } from './nursery-formation';

export function bindVillageWindows(
  windows: Iterable<HTMLButtonElement>,
  launch: LaunchCreation,
  signal: AbortSignal,
) {
  for (const button of windows) {
    const dialog = document.getElementById(button.getAttribute('aria-controls') ?? '');
    if (!(dialog instanceof HTMLDialogElement)) continue;
    const close = dialog.querySelector<HTMLElement>('.desk-close');
    if (!close) continue;

    const open = bindDialog(dialog, close, signal);
    button.addEventListener(
      'click',
      (event) => {
        if (dialog.open) return;
        button.dataset.found = 'true';
        dialog.toggleAttribute('data-window-flight', event.detail > 0);
        const { x, y, width, height } = button.getBoundingClientRect();
        dialog.style.setProperty('--desk-star-x', `${x + width / 2}px`);
        dialog.style.setProperty('--desk-star-y', `${y + height / 2}px`);
        open(button);
        if (button.hasAttribute('data-village-window'))
          visitNursery(dialog, button, launch, signal);
      },
      { signal },
    );
  }
}
