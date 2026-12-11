import { bindVillageWindows, bindWindowDialog } from './village';

export function mountDiscovery(
  stir: (x: number, y: number) => void,
  signal: AbortSignal,
) {
  const hero = document.getElementById('top');
  const surface = document.querySelector('.painting-surface');
  const moon = document.getElementById('moon-discovery');
  const windowButton = document.querySelector<HTMLButtonElement>('#window-discovery');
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

  const villageWindows = hero.querySelectorAll<HTMLButtonElement>(
    '[data-village-window]',
  );
  bindVillageWindows(villageWindows, signal);
  const align = () => {
    const outer = hero.getBoundingClientRect();
    const paint = surface.getBoundingClientRect();
    const position = (button: HTMLElement, x: number, y: number) => {
      button.style.left = `${paint.left - outer.left + paint.width * x}px`;
      button.style.top = `${paint.top - outer.top + paint.height * y}px`;
      button.dataset.positioned = 'true';
    };
    position(moon, 0.895, 0.19);
    position(windowButton, 0.68, 0.84);
    for (const button of villageWindows)
      position(button, Number(button.dataset.x), Number(button.dataset.y));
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

  const open = bindWindowDialog(desk, close, windowButton, signal);
  windowButton.addEventListener(
    'click',
    (event) => {
      windowButton.dataset.found = 'true';
      open(event);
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
