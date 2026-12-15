// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
/**
 * Register one cleanup before cancellation. An already aborted signal will never
 * replay the event, so check it after awaits before acquiring another resource.
 */
export function onAbort(signal: AbortSignal, dispose: () => void) {
  signal.addEventListener('abort', dispose, { once: true });
}

// Group listeners by their owning document, renderer or visit.
type Events = WindowEventMap & {
  visibilitychange: Event;
  webglcontextlost: Event;
  change: Event;
};

/**
 * Bind a group to one lifetime. The supplied signal overrides any per-call signal.
 * @example
 * const on = listeners(visit.signal)
 * on(window, 'resize', resize)
 */
export function listeners(signal: AbortSignal) {
  return function on<K extends keyof Events>(
    target: {
      addEventListener(
        name: NoInfer<K>,
        handle: (event: Events[NoInfer<K>]) => void,
        options: AddEventListenerOptions,
      ): void;
    },
    type: K,
    handler: (event: Events[K]) => void,
    options?: AddEventListenerOptions,
  ) {
    target.addEventListener(type, handler, { ...options, signal });
  };
}
