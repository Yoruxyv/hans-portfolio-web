import { bindVillageWindows } from './village';
import type { LaunchCreation } from './nursery-formation';

export function mountDiscovery(
  stir: (x: number, y: number) => void,
  launch: LaunchCreation,
  signal: AbortSignal,
) {
  const map = document.querySelector<HTMLElement>('.painting-map');
  const moon = document.getElementById('moon-discovery');
  const desk = document.getElementById('desk-dialog');
  if (!map || !moon || !(desk instanceof HTMLDialogElement)) return;

  const villageWindows = map.querySelectorAll<HTMLButtonElement>(
    'button[aria-controls]',
  );
  bindVillageWindows(villageWindows, launch, signal);
  map.hidden = false;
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
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
    },
    { once: true },
  );
}
