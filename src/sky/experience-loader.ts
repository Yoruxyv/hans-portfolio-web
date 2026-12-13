import { listeners, onAbort } from '@/shared/listen';
import type { Setup, Package } from './experience';
import type { LaunchStar } from './painting';
import { verified } from './verified';

type Module =
  { mount: Setup } | { prepare: (signal: AbortSignal) => Promise<{ mount: Setup }> };
const scenes = new Map<string, () => Promise<Module>>([
  ['nursery-dialog', () => import('./nursery')],
  ['visitor-dialog', () => import('./visitor')],
  ['train-dialog', () => import('./train')],
  ['wind-dialog', () => import('./wind')],
  ['moonkeeper-dialog', () => import('./moonkeeper')],
]);

// Successful responses belong to this localized dialog. A visit owns its own signal.
export function bindExperience(
  dialog: HTMLDialogElement,
  button: HTMLButtonElement,
  close: HTMLElement,
  launch: LaunchStar,
  lifetime: AbortSignal,
) {
  const load = scenes.get(dialog.id);
  const progress = dialog.querySelector<HTMLElement>('[data-loading]');
  const retry = dialog.querySelector<HTMLButtonElement>('[data-retry]');
  if (!progress || !retry || !load) return;
  const { scene, integrity, stylesheet } = dialog.dataset;
  let cached: Package | undefined;
  let style: HTMLLinkElement | undefined;
  const loadStyle = (signal: AbortSignal) => {
    if (style?.sheet) return;
    // Never reuse a pending link. Its late load event belongs to the old visit.
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = stylesheet ?? '';
    style = link;
    return new Promise<void>((resolve, reject) => {
      const finish = (loaded: boolean) => {
        signal.onabort = link.onload = link.onerror = null;
        if (loaded) resolve();
        else {
          link.remove();
          reject(new Error('Stylesheet unavailable'));
        }
      };
      link.onload = () => {
        finish(true);
      };
      link.onerror = signal.onabort = () => {
        finish(false);
      };
      document.head.append(link);
    });
  };

  let visit: AbortController | undefined;
  let timer = 0;
  const clearTimer = () => {
    clearTimeout(timer);
    timer = 0;
  };
  const stop = () => {
    clearTimer();
    visit?.abort();
    visit = undefined;
  };
  const open = () => {
    if (!dialog.open || lifetime.aborted) return;
    stop();
    cached?.clear?.();
    visit = new AbortController();
    const { signal } = visit;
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
      load().then((module) => ('prepare' in module ? module.prepare(signal) : module)),
      cached ?? verified(scene, integrity, signal),
      loadStyle(signal),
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
        clearTimer();
        progress.textContent = '';
      })
      .catch(fail);
  };
  const on = listeners(lifetime);
  on(retry, 'click', open);
  on(dialog, 'close', () => {
    if (!dialog.open) stop();
  });
  on(window, 'pagehide', (event) => {
    if (event.persisted && timer) stop();
  });
  on(window, 'pageshow', (event) => {
    if (event.persisted && !visit && retry.hidden) open();
  });
  onAbort(lifetime, () => {
    stop();
    cached?.clear?.();
    style?.remove();
    cached = undefined;
  });
  return open;
}
