import { mountDiscovery } from '@/sky/discovery';
import { mountNight } from '@/sky/night';
import { mountPainting } from '@/sky/painting';
import { reducedMotionQuery } from '@/sky/preference';
import { mountArchive } from '@/contributions/archive.browser';
import { mountContact } from '@/profile/contact.browser';
import { mountLightbox } from '@/projects/screenshot.browser';
import { mountEvidence } from '@/evidence/studio.browser';
import { mountNavigation } from './navigation';

function mountOptional<T>(name: string, mount: () => T): T | undefined {
  try {
    return mount();
  } catch (error) {
    console.warn(`Portfolio ${name} unavailable.`, error);
    return undefined;
  }
}

function mountPage() {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const reduced = matchMedia(reducedMotionQuery);

  const toggle = document.querySelector<HTMLButtonElement>('#motion-toggle');
  const label = toggle?.querySelector('.motion-label');
  const starButtons = document.querySelectorAll<HTMLButtonElement>('[data-send-star]');
  let requested = true;
  let suspended = false;
  const motion = () => requested && !reduced.matches;

  const updateControls = (playing: boolean) => {
    const still = reduced.matches;
    if (toggle && label) {
      const messages = toggle.dataset;
      const key = playing ? 'pause' : 'resume';
      const title = messages[key] ?? '';
      toggle.disabled = still;
      toggle.dataset.skyPlaying = String(playing);
      toggle.setAttribute('aria-label', (still && messages.offLabel) || title);
      label.textContent = (still && messages.off) || title;
      toggle.title = messages[`${still ? 'off' : key}Title`] ?? title;
    }
    const starLabel = playing ? 'starReady' : still ? 'starReduced' : 'starPaused';
    for (const button of starButtons) {
      button.disabled = !playing;
      button.title = button.dataset[starLabel] ?? '';
    }
  };

  // Let native deep-link positioning settle before enabling smooth in-page jumps.
  const root = document.documentElement;
  const scrollBehavior = () => {
    root.style.scrollBehavior = motion() ? 'smooth' : 'auto';
  };
  if (location.hash && document.readyState !== 'complete') {
    root.style.scrollBehavior = 'auto';
    window.addEventListener(
      'load',
      () => {
        requestAnimationFrame(scrollBehavior);
      },
      { once: true, signal },
    );
  }
  let previous: boolean | undefined;
  const syncPreference = (playing: boolean) => {
    if (playing === previous) return;
    if (previous !== undefined || !playing) scrollBehavior();
    previous = playing;
    document.body.classList.toggle('motion-off', !playing);
    if (!playing) {
      for (const item of document.querySelectorAll('.reveal.in-view'))
        item.classList.remove('in-view');
    }
    updateControls(playing);
  };
  const update = () => {
    const playing = motion();
    const modal = Boolean(document.querySelector('dialog[open]'));
    syncPreference(playing);
    if (!modal || !document.body.classList.contains('studio-open'))
      root.classList.toggle('modal-gutter', modal && root.clientWidth < innerWidth);
    document.body.classList.toggle('studio-open', modal);
    const animate = playing && !modal && !suspended;
    painting?.setMotion(animate);
    night?.setMotion(animate);
  };

  for (const button of starButtons) {
    button.addEventListener(
      'click',
      () => {
        if (motion()) night?.launchStar();
      },
      { signal },
    );
  }
  toggle?.addEventListener(
    'click',
    () => {
      requested = !requested;
      update();
    },
    { signal },
  );
  reduced.addEventListener('change', update, { signal });
  const watchDialogs = new MutationObserver(update);
  for (const dialog of document.querySelectorAll('dialog'))
    watchDialogs.observe(dialog, { attributes: true, attributeFilter: ['open'] });

  mountArchive(signal);
  mountContact(signal);
  mountEvidence(signal);
  mountLightbox(signal);
  mountNavigation(motion, signal);
  const night = mountOptional('night renderer', () => mountNight(motion()));
  const painting = mountOptional('painting renderer', () =>
    mountPainting(reduced, night?.launchStar),
  );
  mountOptional('discovery controls', () => {
    mountDiscovery(
      (x, y) => painting?.stir(x, y),
      (...args) => !suspended && motion() && (painting?.launchStar(...args) ?? false),
      signal,
    );
  });
  update();

  window.addEventListener(
    'pagehide',
    (event) => {
      if (event.persisted) {
        suspended = true;
        update();
        return;
      }
      watchDialogs.disconnect();
      lifetime.abort();
      night?.dispose();
      painting?.dispose();
    },
    { signal },
  );
  window.addEventListener(
    'pageshow',
    (event) => {
      if (!event.persisted) return;
      suspended = false;
      update();
    },
    { signal },
  );
}

mountPage();
