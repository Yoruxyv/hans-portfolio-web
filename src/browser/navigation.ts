// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';
import { byId } from '@/shared/by-id';
import { observeSize } from '@/shared/observe-size';

/**
 * Sample the motion preference at reveal time and coalesce layout reads per frame.
 * Aborting the page signal cancels pending work and disconnects both reveal zones.
 */
export function mountNavigation(motion: () => boolean, signal: AbortSignal) {
  const on = listeners(signal);
  const language = document.querySelector<HTMLDetailsElement>('#language-selector');
  const summary = language?.querySelector('summary');
  if (language && summary) {
    const closeOutside = (event: Event) => {
      if (event.target instanceof Node && !language.contains(event.target))
        language.open = false;
    };
    on(document, 'click', closeOutside);
    on(document, 'focusin', closeOutside);
    on(language, 'keydown', (event) => {
      if (event.key !== 'Escape' || !language.open) return;
      event.preventDefault();
      language.open = false;
      summary.focus();
    });
  }
  const header = byId('site-header');
  const progress = byId('reading-line');
  const sections = [...document.querySelectorAll<HTMLAnchorElement>('.nav a')].flatMap(
    (link) => {
      const section = byId(link.hash.slice(1));
      return section ? [{ link, section }] : [];
    },
  );
  let active: HTMLAnchorElement | undefined;
  let frame = 0;
  let lastY = 0;
  let upward = false;

  function updateLocation() {
    // Use a reading line within the old observer band. Document order breaks overlap ties.
    const line = innerHeight * 0.25;
    const next =
      scrollY > 0
        ? sections.findLast(({ section }) => {
            const { top, bottom } = section.getBoundingClientRect();
            return top <= line && bottom > line;
          })?.link
        : undefined;
    if (next === active) return;
    active?.removeAttribute('aria-current');
    next?.setAttribute('aria-current', 'location');
    active = next;
  }

  const update = () => {
    frame = 0;
    if (scrollY !== lastY) upward = scrollY < lastY;
    lastY = scrollY;
    header?.classList.toggle('scrolled', scrollY > 16);
    const range = document.documentElement.scrollHeight - innerHeight;
    progress?.style.setProperty(
      'transform',
      `scaleX(${range > 0 ? Math.min(1, Math.max(0, scrollY / range)) : 0})`,
    );
    updateLocation();
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  on(window, 'scroll', schedule, { passive: true });
  on(window, 'resize', schedule);
  on(window, 'hashchange', schedule);
  onAbort(signal, () => {
    cancelAnimationFrame(frame);
  });
  // The first size notification arrives after layout, including hash navigation.
  if ('ResizeObserver' in window) {
    observeSize(document.querySelector('main') ?? document.body, schedule, signal);
  } else schedule();
  if (!('IntersectionObserver' in window)) return;

  // The wider reset zone absorbs the animated travel and small scroll reversals.
  const reveal = new IntersectionObserver(
    (entries) => {
      if (!motion() || document.hidden) return;
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting || target.classList.contains('in-view')) continue;
        target.classList.toggle('reveal-up', upward);
        target.classList.add('in-view');
      }
    },
    // Account for the fixed header and the animation's starting translation.
    { rootMargin: '-108px 0px -20px' },
  );
  const reset = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) target.classList.remove('in-view');
      }
    },
    { rootMargin: '96px 0px' },
  );
  for (const element of document.querySelectorAll('.reveal')) {
    reset.observe(element);
    reveal.observe(element);
  }
  onAbort(signal, () => {
    reveal.disconnect();
    reset.disconnect();
  });
}
