import { bindDialog } from '@/browser/dialogs';

export function mountDiscovery(
  stir: (x: number, y: number) => void,
  signal: AbortSignal,
) {
  const hero = document.getElementById('top');
  const surface = document.querySelector('.painting-surface');
  const moon = document.getElementById('moon-discovery');
  const windowButton = document.getElementById('window-discovery');
  const desk = document.getElementById('desk-dialog');
  const close = document.getElementById('desk-close');
  if (
    !hero ||
    !surface ||
    !moon ||
    !windowButton ||
    !(desk instanceof HTMLDialogElement) ||
    !close
  )
    return;

  function position(button: HTMLElement, x: number, y: number) {
    const outer = hero?.getBoundingClientRect();
    const paint = surface?.getBoundingClientRect();
    if (!outer || !paint) return;
    button.style.left = `${paint.left - outer.left + paint.width * x}px`;
    button.style.top = `${paint.top - outer.top + paint.height * y}px`;
    button.dataset.positioned = 'true';
  }
  const align = () => {
    position(moon, 0.895, 0.19);
    position(windowButton, 0.68, 0.84);
  };
  let observer: ResizeObserver | undefined;
  try {
    observer = new ResizeObserver(align);
    observer.observe(hero);
    observer.observe(surface);
  } catch {
    observer?.disconnect();
  }
  window.addEventListener('resize', align, { passive: true, signal });
  align();
  let timeout = 0;
  let frame = 0;
  moon.addEventListener(
    'click',
    () => {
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
    },
    { signal },
  );

  const open = bindDialog(desk, close, signal);
  windowButton.addEventListener(
    'click',
    (event) => {
      windowButton.dataset.found = 'true';
      desk.toggleAttribute('data-window-flight', event.detail > 0);
      const { x, y, width, height } = windowButton.getBoundingClientRect();
      desk.style.setProperty('--desk-star-x', `${x + width / 2}px`);
      desk.style.setProperty('--desk-star-y', `${y + height / 2}px`);
      open(windowButton);
    },
    { signal },
  );

  let jump: HTMLElement | null = null;
  for (const link of desk.querySelectorAll<HTMLAnchorElement>('[data-desk-jump]')) {
    link.addEventListener(
      'click',
      (event) => {
        jump = document.getElementById(link.hash.slice(1));
        if (!jump) return;
        event.preventDefault();
        desk.close();
      },
      { signal },
    );
  }
  desk.addEventListener(
    'close',
    () => {
      const target = jump;
      jump = null;
      if (!target) return;
      target.scrollIntoView({ block: 'start' });
      const heading = target.querySelector<HTMLElement>('h2,h3') ?? target;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      observer?.disconnect();
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
    },
    { once: true },
  );
}
