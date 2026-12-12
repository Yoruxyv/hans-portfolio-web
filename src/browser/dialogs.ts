import { listeners } from '@/shared/listen';
/** Owns backdrop dismissal and focus restoration for native modal dialogs. */
export function bindDialog(
  dialog: HTMLDialogElement,
  close: HTMLElement,
  signal: AbortSignal,
) {
  const on = listeners(signal);
  let opener: HTMLElement | undefined;
  let outside = false;
  const onBackdrop = (event: MouseEvent) => {
    const box = dialog.getBoundingClientRect();
    return (
      event.target === dialog &&
      (event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom)
    );
  };
  on(close, 'click', () => {
    dialog.close();
  });
  on(dialog, 'pointerdown', (event) => {
    outside = onBackdrop(event);
  });
  on(dialog, 'click', (event) => {
    if (outside && onBackdrop(event)) dialog.close();
    outside = false;
  });
  on(dialog, 'close', () => {
    if (dialog.open) return;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = undefined;
  });

  return (button: HTMLElement) => {
    if (dialog.open) return;
    outside = false;
    opener = button;
    dialog.showModal();
    dialog.scrollTop = 0;
    close.focus({ preventScroll: true });
  };
}
