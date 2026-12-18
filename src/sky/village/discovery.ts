// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';
import { byId } from '@/shared/by-id';
import { bindVillageWindows } from './village';
import type { LaunchStar } from '@/sky/painting/painting';

/**
 * Bind the moon, village and desk. Stir uses normalized painting coordinates
 * while launch receives viewport coordinates from the releasing scene.
 */
export function mountDiscovery(
  stir: (x: number, y: number) => void,
  launch: LaunchStar,
  signal: AbortSignal,
) {
  const on = listeners(signal);
  const map = document.querySelector<HTMLElement>('.painting-map');
  const moon = byId('moon-discovery');
  const desk = byId('desk-dialog');
  if (!map || !moon || !(desk instanceof HTMLDialogElement)) return;

  const villageWindows = map.querySelectorAll<HTMLButtonElement>(
    'button[aria-controls]',
  );
  bindVillageWindows(villageWindows, launch, signal);
  map.hidden = false;
  let timeout = 0;
  let frame = 0;
  on(moon, 'click', () => {
    clearTimeout(timeout);
    moon.classList.remove('awake');
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      moon.classList.add('awake');
    });
    stir(0.895, 0.19);
    moon.dataset.found = 'true';
    timeout = window.setTimeout(() => {
      moon.classList.remove('awake');
    }, 2400);
  });

  for (const link of desk.querySelectorAll<HTMLAnchorElement>('[data-desk-jump]')) {
    on(link, 'click', (event) => {
      const target = byId(link.hash.slice(1));
      if (!target) return;
      event.preventDefault();
      desk.close();
      // Let the page unlock scrolling, unless another modal took focus.
      queueMicrotask(() => {
        if (signal.aborted || document.querySelector('dialog[open]')) return;
        target.scrollIntoView({ block: 'start' });
        const heading = target.querySelector<HTMLElement>('h2,h3') ?? target;
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      });
    });
  }
  onAbort(signal, () => {
    clearTimeout(timeout);
    cancelAnimationFrame(frame);
  });
}
