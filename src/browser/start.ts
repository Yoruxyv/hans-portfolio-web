import { mountDiscovery } from '@/sky/discovery';
import { mountNight } from '@/sky/night';
import { mountPainting } from '@/sky/painting';
import { reducedMotionQuery } from '@/sky/preference';
import { mountArchive } from '@/contributions/archive.browser';
import { mountContact } from '@/profile/contact.browser';
import { mountLightbox } from '@/projects/screenshot.browser';
import { mountEvidence } from '@/evidence/studio.browser';
import { mountNavigation } from './navigation';

function motionTitle(playing: boolean, reduced: boolean) {
  if (reduced) return 'Your system prefers reduced motion. The sky is still.';
  return playing
    ? 'Pause the painted sky and stars'
    : 'Resume the painted sky and stars';
}

function starTitle(playing: boolean, reduced: boolean) {
  if (playing) return 'Send a shooting star across the sky';
  return reduced
    ? 'The sky is still while reduced motion is enabled'
    : 'Turn on motion to send a shooting star';
}

function lockPage(modal: boolean) {
  const { body, documentElement: root } = document;
  if (!modal) root.classList.remove('modal-gutter');
  else if (!body.classList.contains('studio-open')) {
    root.classList.toggle('modal-gutter', root.clientWidth < innerWidth);
  }
  body.classList.toggle('studio-open', modal);
}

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

  const update = () => {
    const playing = motion();
    const modal = Boolean(document.querySelector('dialog[open]'));
    document.body.classList.toggle('motion-off', !playing);
    if (!playing) {
      for (const item of document.querySelectorAll('.reveal.in-view'))
        item.classList.remove('in-view');
    }
    lockPage(modal);
    document.documentElement.style.scrollBehavior = playing ? 'smooth' : 'auto';
    const title = playing ? 'Pause animation' : 'Resume animation';
    if (toggle && label) {
      toggle.disabled = reduced.matches;
      toggle.dataset.skyPlaying = String(playing);
      toggle.setAttribute(
        'aria-label',
        reduced.matches
          ? 'Animation off. Reduced motion enabled in system settings'
          : title,
      );
      label.textContent = reduced.matches ? 'Animation off' : title;
      toggle.title = motionTitle(playing, reduced.matches);
    }
    for (const button of starButtons) {
      button.disabled = !playing;
      button.title = starTitle(playing, reduced.matches);
    }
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
  const night = mountOptional('night renderer', () => mountNight(reduced));
  const painting = mountOptional('painting renderer', () =>
    mountPainting(reduced, () => night?.launchStar() ?? false),
  );
  mountOptional('discovery controls', () => {
    mountDiscovery((x, y) => painting?.stir(x, y), signal);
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
