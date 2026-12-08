export function mountNavigation(motion: () => boolean, signal: AbortSignal) {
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

  const reveal = new IntersectionObserver(
    (entries, observer) => {
      for (const entry of entries.filter((item) => item.isIntersecting)) {
        if (motion()) entry.target.classList.add('in-view');
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.08 },
  );
  for (const element of document.querySelectorAll('.reveal')) reveal.observe(element);
  signal.addEventListener(
    'abort',
    () => {
      reveal.disconnect();
    },
    { once: true },
  );
}
