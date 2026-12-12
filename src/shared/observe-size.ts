import { onAbort } from './listen';
/** Schedule both the first measurement and later resizes after layout. */
export function observeSize(element: Element, update: () => void, signal: AbortSignal) {
  const observer = new ResizeObserver(update);
  onAbort(signal, () => {
    observer.disconnect();
  });
  observer.observe(element);
}
