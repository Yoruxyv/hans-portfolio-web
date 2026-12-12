/** Owns backdrop dismissal and focus restoration for native modal dialogs. */
export function bindDialog(
  dialog: HTMLDialogElement,
  close: HTMLElement,
  signal: AbortSignal,
) {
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
  close.addEventListener(
    'click',
    () => {
      dialog.close();
    },
    { signal },
  );
  dialog.addEventListener(
    'pointerdown',
    (event) => {
      outside = onBackdrop(event);
    },
    { signal },
  );
  dialog.addEventListener(
    'click',
    (event) => {
      if (outside && onBackdrop(event)) dialog.close();
      outside = false;
    },
    { signal },
  );
  dialog.addEventListener(
    'close',
    () => {
      if (dialog.open) return;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
      opener = undefined;
    },
    { signal },
  );

  return (button: HTMLElement) => {
    if (dialog.open) return;
    outside = false;
    opener = button;
    dialog.showModal();
    dialog.scrollTop = 0;
    close.focus({ preventScroll: true });
  };
}
