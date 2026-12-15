import { observeSize } from '@/shared/observe-size';
import { listeners, onAbort } from '@/shared/listen';
import { reducedMotionQuery } from '@/sky/core/preference';
import type { LaunchStar } from '@/sky/painting/painting';
import type { soundControl } from '@/sky/audio/sound';

export interface Visit {
  ink: ImageBitmap | undefined;
  control: typeof soundControl | undefined;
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
export type Setup = (visit: Visit) => Controls | Promise<Controls>;

export interface Package {
  template: HTMLTemplateElement;
  blob: Blob | undefined;
  clear?: () => void;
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
  texture: Response | undefined,
  control: Visit['control'],
) {
  let template: HTMLTemplateElement, blob: Blob | undefined;
  if (resource instanceof Response) {
    if (!resource.headers.get('content-type')?.startsWith('text/plain'))
      throw new Error('Invalid scene');
    template = document.createElement('template');
    // Only verified Astro markup reaches this sink.
    template.innerHTML = await resource.text();
    blob = await texture?.blob();
  } else ({ template, blob } = resource);
  const ink = blob && !signal.aborted ? await createImageBitmap(blob) : undefined;
  if (signal.aborted || !dialog.open) {
    ink?.close();
    return;
  }
  onAbort(signal, () => {
    ink?.close();
  });
  const scene = template.content.firstElementChild?.cloneNode(true);
  if (!(scene instanceof HTMLElement)) throw new Error('Invalid scene');
  let timer = 0;
  const clear = () => {
    delete cached.clear;
    clearTimeout(timer);
    scene.remove();
    dialog.classList.remove(dialog.id);
    dialog.removeAttribute('data-paused');
  };
  const cached: Package = { template, blob };
  dialog.classList.add(dialog.id);
  dialog.append(scene);
  // A pending mount must detach immediately on abort, before a reopen.
  onAbort(signal, () => {
    if (cached.clear) timer = window.setTimeout(clear, 160);
    else clear();
  });
  const { cancel, sync, resize, surface } = await mount({
    ink,
    control,
    dialog,
    opener,
    launch,
    signal,
    scene,
    still: () => document.body.classList.contains('motion-off'),
  });
  signal.throwIfAborted();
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
  cached.clear = clear;
  return cached;
}
