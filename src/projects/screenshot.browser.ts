// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners } from '@/shared/listen';
import { byId } from '@/shared/by-id';
import { bindDialog } from '@/browser/dialogs';

/** Connect screenshot triggers to the shared viewer until page teardown. */
export function mountLightbox(signal: AbortSignal) {
  const dialog = byId('project-lightbox');
  const close = byId('lightbox-close');
  const output = byId('lightbox-image');
  const title = byId('lightbox-title');
  const caption = byId('lightbox-caption');
  if (
    !(dialog instanceof HTMLDialogElement) ||
    !(close instanceof HTMLElement) ||
    !(output instanceof HTMLImageElement) ||
    !title ||
    !caption
  )
    return;

  // Native lazy loading alone can start downloads several screens ahead.
  const reveal = (button: Element) => {
    const template = button.querySelector('template');
    if (template) button.querySelector('svg')?.replaceWith(template.content);
  };
  const buttons = document.querySelectorAll<HTMLElement>('[data-inspect]');
  const on = listeners(signal);
  on(window, 'beforeprint', () => {
    buttons.forEach(reveal);
  });
  const nearby = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries)
        if (isIntersecting) {
          reveal(target);
          nearby.unobserve(target);
        }
    },
    { rootMargin: '240px 0px' },
  );
  signal.addEventListener('abort', () => {
    nearby.disconnect();
  });
  const open = bindDialog(dialog, close, signal);
  for (const button of buttons) {
    nearby.observe(button);
    on(button, 'click', () => {
      reveal(button);
      const source = button.querySelector('img');
      if (!source) return;
      output.src = source.src;
      output.alt = source.alt;
      title.textContent =
        button.dataset.projectName ?? title.dataset.screenshotTitle ?? '';
      caption.textContent = source.alt;
      dialog.style.setProperty(
        '--lightbox-ratio',
        String(
          Number(source.getAttribute('width')) / Number(source.getAttribute('height')),
        ),
      );
      open(button);
    });
  }
  on(dialog, 'close', () => {
    output.removeAttribute('src');
  });
}
