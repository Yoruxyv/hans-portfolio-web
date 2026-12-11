export function mountNavigation(motion: () => boolean, signal: AbortSignal) {
  const language = document.querySelector<HTMLDetailsElement>('#language-selector');
  const summary = language?.querySelector('summary');
  if (language && summary) {
    document.addEventListener(
      'click',
      (event) => {
        if (event.target instanceof Node && !language.contains(event.target))
          language.open = false;
      },
      { signal },
    );
    document.addEventListener(
      'focusin',
      (event) => {
        if (event.target instanceof Node && !language.contains(event.target))
          language.open = false;
      },
      { signal },
    );
    language.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape' || !language.open) return;
        event.preventDefault();
        language.open = false;
        summary.focus();
      },
      { signal },
    );
  }
  const header = document.getElementById('site-header');
  const progress = document.getElementById('reading-line');
  const sections = [...document.querySelectorAll<HTMLAnchorElement>('.nav a')].flatMap(
    (link) => {
      const section = document.getElementById(link.hash.slice(1));
      return section ? [{ link, section }] : [];
    },
  );
  let active: HTMLAnchorElement | undefined;
  let frame = 0;
  let lastY = scrollY;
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
  window.addEventListener('scroll', schedule, { passive: true, signal });
  window.addEventListener('resize', schedule, { passive: true, signal });
  window.addEventListener('hashchange', schedule, { signal });
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(frame);
    },
    { once: true },
  );
  if ('ResizeObserver' in window) {
    const layout = new ResizeObserver(schedule);
    layout.observe(document.querySelector('main') ?? document.body);
    signal.addEventListener(
      'abort',
      () => {
        layout.disconnect();
      },
      { once: true },
    );
  }
  update();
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
  signal.addEventListener(
    'abort',
    () => {
      reveal.disconnect();
      reset.disconnect();
    },
    { once: true },
  );
}
