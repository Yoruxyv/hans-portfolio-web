import { listeners } from '@/shared/listen';
import { byId } from '@/shared/by-id';
import { bindDialog } from '@/browser/dialogs';
import { bindExperience } from '@/sky/experience/experience-loader';
import { refresh } from '@/sky/core/memories';
import type { LaunchStar } from '@/sky/painting/painting';

export function bindVillageWindows(
  windows: Iterable<HTMLButtonElement>,
  launch: LaunchStar,
  signal: AbortSignal,
) {
  const on = listeners(signal);
  on(window, 'pageshow', refresh);
  on(window, 'storage', refresh);
  refresh();
  for (const button of windows) {
    const dialog = byId(button.getAttribute('aria-controls') ?? '');
    if (!(dialog instanceof HTMLDialogElement)) continue;
    const close = dialog.querySelector<HTMLElement>('.desk-close');
    if (!close) continue;

    const open = bindDialog(dialog, close, signal);
    const visit = bindExperience(dialog, button, close, launch, signal);
    on(button, 'click', (event) => {
      if (dialog.open) return;
      const { x, y, width, height } = button.getBoundingClientRect();
      button.dataset.found = 'true';
      dialog.toggleAttribute('data-window-flight', event.detail > 0);
      dialog.style.setProperty('--desk-star-x', `${x + width / 2}px`);
      dialog.style.setProperty('--desk-star-y', `${y + height / 2}px`);
      open(button);
      visit?.();
    });
  }
}
