import { listeners } from '@/shared/listen';
import { byId } from '@/shared/by-id';
import { bindVillageWindows } from './village';
import type { LaunchStar } from './painting';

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

  let jump: HTMLElement | null = null;
  for (const link of desk.querySelectorAll<HTMLAnchorElement>('[data-desk-jump]')) {
    on(link, 'click', (event) => {
      jump = byId(link.hash.slice(1));
      if (!jump) return;
      event.preventDefault();
      desk.close();
    });
  }
  on(desk, 'close', () => {
    const target = jump;
    jump = null;
    if (!target) return;
    target.scrollIntoView({ block: 'start' });
    const heading = target.querySelector<HTMLElement>('h2,h3') ?? target;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  });
  signal.addEventListener(
    'abort',
    () => {
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
    },
    { once: true },
  );
}
