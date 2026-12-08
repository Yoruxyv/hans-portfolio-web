export function mountNavigation(motion: () => boolean, signal: AbortSignal) {
  const header = document.getElementById('site-header');
  const progress = document.getElementById('reading-line');
  const links = document.querySelectorAll<HTMLAnchorElement>('.nav a');
  let frame = 0;
  const update = () => {
    frame = 0;
    header?.classList.toggle('scrolled', scrollY > 16);
    const range = document.documentElement.scrollHeight - innerHeight;
    progress?.style.setProperty(
      'transform',
      `scaleX(${range > 0 ? Math.min(1, Math.max(0, scrollY / range)) : 0})`,
    );
  };
  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  window.addEventListener('scroll', schedule, { passive: true, signal });
  window.addEventListener('resize', schedule, { passive: true, signal });
  update();
  if (!('IntersectionObserver' in window)) return;

  const observeSections = new IntersectionObserver(
    (entries) => {
      for (const entry of entries.filter((item) => item.isIntersecting)) {
        for (const link of links) {
          if (link.hash === `#${entry.target.id}`)
            link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        }
      }
    },
    { rootMargin: '-12% 0px -65% 0px' },
  );

  const reveal = new IntersectionObserver(
    (entries, observer) => {
      for (const entry of entries.filter((item) => item.isIntersecting)) {
        if (motion()) entry.target.classList.add('in-view');
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.08 },
  );

  for (const section of document.querySelectorAll('main section[id]:not(#top)'))
    observeSections.observe(section);
  for (const element of document.querySelectorAll('.reveal')) reveal.observe(element);
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(frame);
      observeSections.disconnect();
      reveal.disconnect();
    },
    { once: true },
  );
}
