// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { onAbort } from './listen';
/**
 * Observe the first layout and subsequent size changes until signal aborts.
 * Pass a live signal and an update that can run again after a layout change.
 * @throws If ResizeObserver is unavailable. Callers choose their fallback.
 */
export function observeSize(element: Element, update: () => void, signal: AbortSignal) {
  const observer = new ResizeObserver(update);
  onAbort(signal, () => {
    observer.disconnect();
  });
  observer.observe(element);
}
