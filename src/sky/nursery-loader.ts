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
  const response = await fetch(scene, {
    mode: 'same-origin',
    redirect: 'error',
    integrity,
    signal,
  });
  if (!response.ok || !response.headers.get('content-type')?.startsWith('text/plain'))
    throw new Error('Scene unavailable');
  return response.text();
}

// One owner per localized document. Only successful resources survive a visit.
export function bindNursery(
  dialog: HTMLDialogElement,
  button: HTMLButtonElement,
  close: HTMLElement,
  launch: LaunchStar,
  lifetime: AbortSignal,
) {
  const progress = dialog.querySelector<HTMLElement>('[data-loading]');
  const retry = dialog.querySelector<HTMLButtonElement>('[data-retry]');
  if (!progress || !retry) return;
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
  let html: string | undefined;
  let visit: AbortController | undefined;
  let pending = false;
  let timer = 0;
  let fade = 0;

  const clear = () => {
    clearTimeout(fade);
    dialog.querySelector('[data-nursery]')?.remove();
    dialog.classList.remove('nursery-dialog');
    dialog.removeAttribute('data-paused');
  };
  const stop = () => {
    clearTimeout(timer);
    visit?.abort();
    visit = undefined;
    pending = false;
  };
  const open = () => {
    if (!dialog.open || lifetime.aborted) return;
    stop();
    clear();
    const current = new AbortController();
    visit = current;
    pending = true;
    const { signal } = current;
    const active = () => dialog.open && !signal.aborted;
    const fail = () => {
      if (!active()) return;
      stop();
      clear();
      progress.textContent = progress.dataset.error ?? '';
      retry.hidden = false;
      retry.focus({ preventScroll: true });
    };
    if (document.activeElement === retry) close.focus({ preventScroll: true });
    retry.hidden = true;
    progress.textContent = progress.dataset.loading ?? '';
    timer = window.setTimeout(fail, 8000);
    Promise.all([
      import('./nursery'),
      html ?? loadScene(dialog, signal),
      stylesheet(signal),
    ])
      .then(([module, markup]) => {
        if (!active()) return;
        clearTimeout(timer);
        progress.textContent = '';
        module.visitNursery(dialog, button, launch, signal, markup);
        pending = false;
        html = markup;
      })
      .catch(fail);
  };
  const options = { signal: lifetime };
  retry.addEventListener('click', open, options);
  dialog.addEventListener(
    'close',
    () => {
      if (dialog.open) return;
      stop();
      // The overlay transition can start late on a busy main thread.
      // Bound retention even if the browser cancels it or never starts it.
      fade = window.setTimeout(clear, 400);
    },
    options,
  );
  dialog.addEventListener(
    'transitionend',
    (event) => {
      if (
        !dialog.open &&
        event.target === dialog &&
        !event.pseudoElement &&
        event.propertyName === 'display'
      )
        clear();
    },
    options,
  );
  window.addEventListener(
    'pagehide',
    (event) => {
      if (event.persisted && pending) stop();
    },
    options,
  );
  window.addEventListener(
    'pageshow',
    (event) => {
      if (event.persisted && dialog.open && !visit && retry.hidden) open();
    },
    options,
  );
  lifetime.addEventListener(
    'abort',
    () => {
      stop();
      clear();
      style?.remove();
      html = undefined;
    },
    { once: true },
  );
  return open;
}
