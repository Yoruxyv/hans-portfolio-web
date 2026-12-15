// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';
import type { Setup, Package } from './experience';
import type { LaunchStar } from '@/sky/painting/painting';
import { verified } from '@/sky/core/verified';

type Module = { mount: Setup };
const scenes: Record<string, () => Promise<Module>> = {
  'atlas-dialog': () => import('@/sky/atlas/atlas'),
  'nursery-dialog': () => import('@/sky/nursery/nursery'),
  'visitor-dialog': () => import('@/sky/visitor/visitor'),
  'train-dialog': () => import('@/sky/train/train'),
  'wind-dialog': () => import('@/sky/wind/wind'),
  'moonkeeper-dialog': () => import('@/sky/moonkeeper/moonkeeper'),
};
/**
 * Wire the localized shell's close, progress and retry controls in DOM order.
 * @param dialog - Supplies the scene ID, localized resource URLs and integrity metadata.
 * @param button - Village trigger passed to every new visit.
 * @param close - Focus destination when retry hides its own button.
 * @param launch - Hands released artwork to the longer-lived painting.
 * @param lifetime - Page signal owning listeners, clone cleanup and stylesheet removal.
 * @returns A starter to call after opening, or undefined for an unsupported shell.
 * Each start aborts the old visit. Active failures and the eight-second timeout
 * expose the retry control.
 */
export function bindExperience(
  dialog: HTMLDialogElement,
  button: HTMLButtonElement,
  close: HTMLElement,
  launch: LaunchStar,
  lifetime: AbortSignal,
) {
  const load = scenes[dialog.id];
  const [, progress, retry] = dialog.children;
  if (!load || !(progress instanceof HTMLElement) || !(retry instanceof HTMLElement))
    return;
  const data = dialog.dataset;
  let cached: Package | undefined;
  let style: HTMLLinkElement | undefined;
  const loadStyle = (signal: AbortSignal) => {
    if (style) return;
    // Never reuse a pending link. Its late load event belongs to the old visit.
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = data.stylesheet ?? '';
    return new Promise<void>((resolve, reject) => {
      link.onload = () => {
        signal.onabort = link.onload = link.onerror = null;
        style = link;
        resolve();
      };
      link.onerror = signal.onabort = () => {
        link.onload = null;
        link.remove();
        reject(new Error('Scene unavailable'));
      };
      document.head.append(link);
    });
  };

  let visit: AbortController | undefined;
  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    visit?.abort();
    visit = undefined;
  };
  const open = () => {
    stop();
    cached?.clear?.();
    visit = new AbortController();
    const { signal } = visit;
    // Imports can finish after close and reopen. The signal distinguishes two visits to the same open dialog.
    const active = () => !signal.aborted && dialog.open;
    const fail = () => {
      if (!active()) return;
      stop();
      progress.textContent = progress.dataset.error ?? '';
      retry.hidden = false;
      retry.focus({ preventScroll: true });
    };
    if (!retry.hidden) close.focus({ preventScroll: true });
    retry.hidden = true;
    progress.textContent = progress.dataset.loading ?? '';
    timer = window.setTimeout(fail, 8000);
    Promise.all([
      import('./experience'),
      load(),
      cached ?? verified(data.scene, data.integrity, signal),
      data.texture && !cached ? verified(data.texture, data.digest, signal) : undefined,
      data.sound ? import('@/sky/audio/sound') : undefined,
      loadStyle(signal),
    ])
      .then(async ([{ present }, { mount }, resource, texture, sound]) => {
        if (!active()) return;
        const ready = await present(
          mount,
          dialog,
          button,
          launch,
          signal,
          resource,
          texture,
          sound?.soundControl,
        );
        if (!active()) return;
        cached = ready;
        clearTimeout(timer);
        progress.textContent = '';
      })
      .catch(fail);
  };
  const on = listeners(lifetime);
  on(retry, 'click', open);
  on(dialog, 'close', () => {
    if (!dialog.open) stop();
  });
  on(window, 'pagehide', () => {
    if (progress.textContent) stop();
  });
  on(window, 'pageshow', () => {
    if (dialog.open && !visit && retry.hidden) open();
  });
  onAbort(lifetime, () => {
    stop();
    cached?.clear?.();
    style?.remove();
  });
  return open;
}
