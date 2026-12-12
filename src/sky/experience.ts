import { observeSize } from '@/shared/observe-size';
import { listeners } from '@/shared/listen';
import { reducedMotionQuery } from './preference';
import type { LaunchStar } from './painting';

export interface Visit {
  dialog: HTMLDialogElement;
  opener: HTMLButtonElement;
  launch: LaunchStar;
  signal: AbortSignal;
  scene: HTMLElement;
  still: () => boolean;
}
interface Controls {
  cancel: () => void;
  sync: (paused: boolean) => void;
  resize: () => void;
  surface?: Element;
}
export type Setup = (visit: Visit) => Controls;
function run(visit: Visit, mount: Setup) {
  const { dialog, signal } = visit;
  const { cancel, sync, resize, surface } = mount(visit);
  const on = listeners(signal);
  let suspended = false;
  const update = () => {
    const paused = suspended || document.hidden;
    if (paused) cancel();
    dialog.toggleAttribute('data-paused', paused);
    sync(paused);
  };
  on(window, 'pagehide', () => {
    suspended = true;
    update();
  });
  on(window, 'pageshow', () => {
    suspended = false;
    update();
  });
  on(document, 'visibilitychange', update);
  on(matchMedia(reducedMotionQuery), 'change', update);
  if (surface) observeSize(surface, resize, signal);
  else on(window, 'resize', resize);
  resize();
  update();
}

export interface Package {
  template: HTMLTemplateElement;
  clear?: () => void;
}
async function parseScene(response: Response) {
  if (!response.ok || !response.headers.get('content-type')?.startsWith('text/plain'))
    throw new Error('Scene unavailable');
  const template = document.createElement('template');
  // Only verified Astro markup reaches this sink.
  template.innerHTML = await response.text();
  return template;
}

// A dialog can reopen before its previous transition ends. Keep a clean
// template per locale and let the temporary clone go when the fade ends.
export async function present(
  mount: Setup,
  dialog: HTMLDialogElement,
  opener: HTMLButtonElement,
  launch: LaunchStar,
  signal: AbortSignal,
  resource: Response | Package,
) {
  const template =
    resource instanceof Response ? await parseScene(resource) : resource.template;
  if (signal.aborted || !dialog.open) return;
  const content = template.content.firstElementChild?.cloneNode(true);
  if (!(content instanceof HTMLElement)) throw new Error('Invalid scene');
  const scene = content;
  let timer = 0;
  const cached: Package = { template, clear };
  function clear() {
    delete cached.clear;
    clearTimeout(timer);
    dialog.removeEventListener('transitionend', finish);
    scene.remove();
    dialog.classList.remove(dialog.id);
    dialog.removeAttribute('data-paused');
  }
  function finish(event: TransitionEvent) {
    if (
      !dialog.open &&
      event.target === dialog &&
      !event.pseudoElement &&
      event.propertyName === 'display'
    )
      clear();
  }
  dialog.classList.add(dialog.id);
  dialog.append(scene);
  try {
    run(
      {
        dialog,
        opener,
        launch,
        signal,
        scene,
        still: () => document.body.classList.contains('motion-off'),
      },
      mount,
    );
  } catch (error) {
    clear();
    throw error;
  }
  signal.addEventListener(
    'abort',
    () => {
      dialog.addEventListener('transitionend', finish);
      timer = window.setTimeout(clear, 400);
    },
    { once: true },
  );
  return cached;
}
