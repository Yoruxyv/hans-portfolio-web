// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { byId } from '@/shared/by-id';
import { listeners } from '@/shared/listen';
/**
 * Bind backdrop and close-button dismissal until the page signal aborts.
 * @returns An opener taking the trigger to focus before showModal so native
 * dismissal restores it. An already open dialog is left alone.
 */
export function bindDialog(
  dialog: HTMLDialogElement,
  close: HTMLElement,
  signal: AbortSignal,
) {
  const on = listeners(signal);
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

  return (button: HTMLElement) => {
    if (dialog.open) return;
    outside = false;
    // Native dismissal restores the element focused before showModal().
    // A queued close handler could steal focus from the next window.
    button.focus({ preventScroll: true });
    dialog.showModal();
    dialog.scrollTop = 0;
    close.focus({ preventScroll: true });
  };
}

/**
 * Locate the persistent close button before any dialog content is mounted.
 * @param id - Static dialog ID in the current locale.
 * @param signal - Lifetime of the page, including cached restores.
 */
export function pageDialog(id: string, signal: AbortSignal) {
  const dialog = byId(id);
  const close = dialog?.querySelector('button');
  if (dialog instanceof HTMLDialogElement && close)
    return { dialog, show: bindDialog(dialog, close, signal) };
  return undefined;
}
