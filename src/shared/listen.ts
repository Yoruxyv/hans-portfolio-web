export function onAbort(signal: AbortSignal, dispose: () => void) {
  signal.addEventListener('abort', dispose, { once: true });
}

// Group listeners by their owning document, renderer or visit.
type Events = WindowEventMap & {
  visibilitychange: Event;
  webglcontextlost: Event;
  change: Event;
};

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
