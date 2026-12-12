/** Schedule both the first measurement and later resizes after layout. */
export function observeSize(element: Element, update: () => void, signal: AbortSignal) {
  const observer = new ResizeObserver(update);
  signal.addEventListener(
    'abort',
    () => {
      observer.disconnect();
    },
    { once: true },
  );
  observer.observe(element);
}
