import { bindDialog } from '@/browser/dialogs';

export function bindWindowDialog(
  dialog: HTMLDialogElement,
  close: HTMLElement,
  button: HTMLButtonElement,
  signal: AbortSignal,
) {
  const open = bindDialog(dialog, close, signal);
  return (event: MouseEvent) => {
    dialog.toggleAttribute('data-window-flight', event.detail > 0);
    const { x, y, width, height } = button.getBoundingClientRect();
    dialog.style.setProperty('--desk-star-x', `${x + width / 2}px`);
    dialog.style.setProperty('--desk-star-y', `${y + height / 2}px`);
    open(button);
  };
}

function loadWorkshop(dialog: HTMLDialogElement, signal: AbortSignal) {
  const log = dialog.querySelector<HTMLElement>('[data-workshop-log]');
  if (!log) return;
  import('./workshop')
    .then(({ mountWorkshop }) => {
      if (!signal.aborted) mountWorkshop(dialog, log, signal);
    })
    .catch(() => {
      if (!signal.aborted) log.textContent = log.dataset.unavailable ?? '';
    });
}

export function bindVillageWindows(
  windows: Iterable<HTMLButtonElement>,
  signal: AbortSignal,
) {
  for (const button of windows) {
    const dialog = document.getElementById(button.getAttribute('aria-controls') ?? '');
    if (!(dialog instanceof HTMLDialogElement)) continue;
    const close = dialog.querySelector<HTMLElement>('[data-village-close]');
    if (!close) continue;

    button.addEventListener('click', bindWindowDialog(dialog, close, button, signal), {
      signal,
    });
    if (dialog.id === 'workshop-dialog') {
      button.addEventListener(
        'click',
        () => {
          loadWorkshop(dialog, signal);
        },
        {
          once: true,
          signal,
        },
      );
    }
  }
}
