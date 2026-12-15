// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { onAbort } from './listen';
/** Schedule both the first measurement and later resizes after layout. */
export function observeSize(element: Element, update: () => void, signal: AbortSignal) {
  const observer = new ResizeObserver(update);
  onAbort(signal, () => {
    observer.disconnect();
  });
  observer.observe(element);
}
