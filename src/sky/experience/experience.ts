// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { observeSize } from '@/shared/observe-size';
import { listeners, onAbort } from '@/shared/listen';
import { reducedMotionQuery } from '@/sky/core/preference';
import type { LaunchStar } from '@/sky/painting/painting';
import type { soundControl } from '@/sky/audio/sound';

/**
 * One mounted clone. Borrow the bitmap until abort and register cleanup before
 * awaiting further setup. The opener and dialog survive the clone.
 * Only textured scenes receive ink. Only Wind and Train receive control.
 */
export interface Visit {
  ink: ImageBitmap | undefined;
  control: typeof soundControl | undefined;
  dialog: HTMLDialogElement;
  opener: HTMLButtonElement;
  launch: LaunchStar;
  signal: AbortSignal;
  scene: HTMLElement;
  /** Read the current motion preference separately from visibility suspension. */
  still: () => boolean;
}
/**
 * Reusable lifecycle hooks. Omit surface to track window resizes.
 */
interface Controls {
  /** Stop transient work without destroying state needed on resume. */
  cancel: () => void;
  /** Paused means page suspension or hidden document. Read still() separately. */
  sync: (paused: boolean) => void;
  /** Called once after setup and again on observed size or window changes. */
  resize: () => void;
  surface?: Element;
}
/** Return hooks only after initial setup. A rejected mount triggers loader cleanup. */
export type Setup = (visit: Visit) => Controls | Promise<Controls>;

/** Reusable localized source. Optional clear retires the prior visit's fading clone. */
export interface Package {
  template: HTMLTemplateElement;
  blob: Blob | undefined;
  clear?: () => void;
}
/**
 * Mount a fresh clone in an open dialog. The caller owns rollback on failure.
 * @param mount - Scene setup that must register partial cleanup before awaiting.
 * @param dialog - Localized shell that outlives the visit.
 * @param opener - Trigger used as the origin for scene interactions.
 * @param launch - Transfers accepted flights to the longer-lived painting.
 * @param signal - Visit lifetime for bitmap, clone and observers. Abort on failure.
 * @param resource - Verified plain-text Astro fragment or this dialog's package.
 * @param texture - Verified compressed artwork for a cold textured visit.
 * @param control - Optional scene audio factory for Train and Wind.
 * @returns A reusable package after setup, or undefined if closed or aborted
 * at the pre-clone check. A late bitmap is closed before that early return.
 * @throws On invalid markup, failed decode or setup, or abort during mount.
 */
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
