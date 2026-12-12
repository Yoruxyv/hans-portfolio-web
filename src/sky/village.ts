import { byId } from '@/shared/by-id';
import { bindDialog } from '@/browser/dialogs';
import { bindNursery } from './nursery-loader';
import type { LaunchStar } from './painting';

export function bindVillageWindows(
  windows: Iterable<HTMLButtonElement>,
  launch: LaunchStar,
  signal: AbortSignal,
) {
  for (const button of windows) {
    const dialog = byId(button.getAttribute('aria-controls') ?? '');
    if (!(dialog instanceof HTMLDialogElement)) continue;
    const close = dialog.querySelector<HTMLElement>('.desk-close');
    if (!close) continue;

    const open = bindDialog(dialog, close, signal);
    const visit = button.hasAttribute('data-village-window')
      ? bindNursery(dialog, button, close, launch, signal)
      : undefined;
    button.addEventListener(
      'click',
      (event) => {
        if (dialog.open) return;
        const { x, y, width, height } = button.getBoundingClientRect();
        button.dataset.found = 'true';
        dialog.toggleAttribute('data-window-flight', event.detail > 0);
        dialog.style.setProperty('--desk-star-x', `${x + width / 2}px`);
        dialog.style.setProperty('--desk-star-y', `${y + height / 2}px`);
        open(button);
        visit?.();
      },
      { signal },
    );
  }
}
