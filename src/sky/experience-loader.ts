import { listeners } from '@/shared/listen';
import type { Setup, Package } from './experience';
import type { LaunchStar } from './painting';

function loadStyle(link: HTMLLinkElement, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      signal.removeEventListener('abort', failed);
      link.onerror = link.onload = null;
    };
    const failed = () => {
      cleanup();
      link.remove();
      reject(new Error('Stylesheet unavailable'));
    };
    link.onload = () => {
      cleanup();
      resolve();
    };
    link.onerror = failed;
    signal.addEventListener('abort', failed, { once: true });
    document.head.append(link);
  });
}

async function loadScene(dialog: HTMLDialogElement, signal: AbortSignal) {
  const { scene, integrity } = dialog.dataset;
  if (!scene || !integrity) throw new Error('Missing scene');
  return fetch(scene, {
    mode: 'same-origin',
    redirect: 'error',
    integrity,
    signal,
  });
}

const scenes = new Map<string, () => Promise<{ mount: Setup }>>([
  ['nursery-dialog', () => import('./nursery')],
  ['visitor-dialog', () => import('./visitor')],
]);

// Successful responses belong to this localized dialog. A visit owns its own signal.
export function bindExperience(
  dialog: HTMLDialogElement,
  button: HTMLButtonElement,
  close: HTMLElement,
  launch: LaunchStar,
  lifetime: AbortSignal,
) {
  const progress = dialog.querySelector<HTMLElement>('[data-loading]');
  const retry = dialog.querySelector<HTMLButtonElement>('[data-retry]');
  const load = scenes.get(dialog.id);
  if (!progress || !retry || !load) return;
  let cached: Package | undefined;
  let style: HTMLLinkElement | undefined;
  const stylesheet = (signal: AbortSignal) => {
    if (style?.sheet) return;
    // Never reuse a pending link. Its late load event belongs to the old visit.
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = dialog.dataset.stylesheet ?? '';
    style = link;
    return loadStyle(link, signal);
  };

  let visit: AbortController | undefined;

  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    timer = 0;
    visit?.abort();
    visit = undefined;
  };
  const open = () => {
    if (!dialog.open || lifetime.aborted) return;
    stop();
    cached?.clear?.();
    const current = new AbortController();
    visit = current;

    const { signal } = current;
    const active = () => dialog.open && !signal.aborted;
    const fail = () => {
      if (!active()) return;
      stop();
      progress.textContent = progress.dataset.error ?? '';
      retry.hidden = false;
      retry.focus({ preventScroll: true });
    };
    if (document.activeElement === retry) close.focus({ preventScroll: true });
    retry.hidden = true;
    progress.textContent = progress.dataset.loading ?? '';
    timer = window.setTimeout(fail, 8000);
    Promise.all([
      import('./experience'),
      load(),
      cached ?? loadScene(dialog, signal),
      stylesheet(signal),
    ])
      .then(async ([{ present }, module, resource]) => {
        if (!active()) return;
        const ready = await present(
          module.mount,
          dialog,
          button,
          launch,
          signal,
          resource,
        );
        if (!active()) return;
        cached = ready;
        clearTimeout(timer);
        timer = 0;
        progress.textContent = '';
      })
      .catch(fail);
  };
  const on = listeners(lifetime);
  on(retry, 'click', open);
  on(dialog, 'close', () => {
    if (dialog.open) return;
    stop();
  });
  on(window, 'pagehide', (event) => {
    if (event.persisted && timer) stop();
  });
  on(window, 'pageshow', (event) => {
    if (event.persisted && dialog.open && !visit && retry.hidden) open();
  });
  lifetime.addEventListener(
    'abort',
    () => {
      stop();
      cached?.clear?.();
      style?.remove();
      cached = undefined;
    },
    { once: true },
  );
  return open;
}
