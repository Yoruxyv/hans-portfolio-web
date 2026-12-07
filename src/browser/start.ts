import { mountDiscovery } from '@/sky/discovery';
import { mountNight } from '@/sky/night';
import { mountPainting } from '@/sky/painting';
import { reducedMotionQuery } from '@/sky/preference';
import { mountArchive } from './archive';
import { mountContact } from './contact';
import { mountLightbox } from './dialogs';
import { mountEvidence } from './evidence';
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

function mountPage() {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const reduced = matchMedia(reducedMotionQuery);
  const night = mountNight(reduced);
  const painting = mountPainting(reduced, signal, () => night?.launchStar() ?? false);
  const toggle = document.querySelector<HTMLButtonElement>('#motion-toggle');
  const label = toggle?.querySelector('.motion-label');
  const starButtons = document.querySelectorAll<HTMLButtonElement>('[data-send-star]');
  let requested = true;
  const motion = () => requested && !reduced.matches;

  const update = () => {
    const playing = motion();
    const modal = Array.from(document.querySelectorAll('dialog')).some(
      (dialog) => dialog.open,
    );
    document.body.classList.toggle('motion-off', !playing);
    document.body.classList.toggle('studio-open', modal);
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
    painting?.setMotion(playing && !modal);
    night?.setMotion(playing && !modal);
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
  mountDiscovery((x, y) => painting?.stir(x, y), signal);
  mountNavigation(motion, signal);
  update();

  window.addEventListener(
    'pagehide',
    (event) => {
      if (event.persisted) return;
      watchDialogs.disconnect();
      lifetime.abort();
      night?.dispose();
      painting?.dispose();
    },
    { signal },
  );
}

mountPage();
