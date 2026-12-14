import { byId } from '@/shared/by-id';
import { listeners } from '@/shared/listen';

// The poster and the live renderer share the same responsive surface.
// Neither the portfolio nor the hit targets participate in the camera move.
export function enterVillage(
  image: HTMLImageElement,
  reduced: MediaQueryList,
  map: HTMLElement | null | undefined,
  release: () => void,
) {
  const lamps = byId('lamps');
  const roofs = lamps?.parentElement;
  if (!lamps || !roofs || !map) return;
  const visit = new AbortController();
  const tracks: Animation[] = [];
  const stop = () => {
    visit.abort();
    for (const track of tracks) track.cancel();
    lamps.remove();
    release();
  };
  function play(
    node: Element,
    frames: PropertyIndexedKeyframes,
    duration: number,
    delay = 0,
  ) {
    const track = node.animate(frames, {
      duration,
      delay,
      fill: 'both',
      easing: 'ease-in-out',
    });
    tracks.push(track);
    return track;
  }
  try {
    const key = 'hans-valerie:village';
    if (localStorage.getItem(key)) {
      stop();
      return;
    }
    localStorage.setItem(key, '1');
    if (
      reduced.matches ||
      image.complete ||
      document.hidden ||
      location.hash ||
      scrollY ||
      navigator.userActivation.hasBeenActive
    ) {
      stop();
      return;
    }
    const on = listeners(visit.signal);
    // Focus and activation still win immediately. A touch down may
    // become a swipe, so wait for the browser to distinguish the two.
    for (const type of [
      'click',
      'focusin',
      'resize',
      'pagehide',
      'visibilitychange',
    ] as const)
      on(window, type, stop, { capture: true });
    on(image, 'error', stop);
    lamps.hidden = false;
    const camera = play(roofs, { transform: ['var(--near)', 'var(--far)'] }, 5000);
    play(image, { opacity: [1, 1] }, 5000);
    play(map, { opacity: [0, 0] }, 5000);
    for (const pane of lamps.children)
      play(pane, { opacity: [0, 1, 0.82] }, 420, Number(pane.getAttribute('data-at')));
    const firstHandoff = tracks.length;
    let duration = 1840;
    const present = (canvas?: HTMLCanvasElement) => {
      if (!camera.onfinish || visit.signal.aborted) return;
      camera.onfinish = null;
      try {
        for (const track of tracks) track.pause();
        // Before the third light, leave the close-up behind the incoming
        // sky rather than racing through the remaining houses.
        if (canvas && Number(camera.currentTime) < 1300) {
          duration = 1050;
          play(
            canvas,
            {
              transform: ['var(--sky)', 'none'],
              mask: ['var(--dusk)', 'var(--skyline)'],
            },
            duration,
          );
        } else {
          const ascent = { transform: [getComputedStyle(roofs).transform, 'none'] };
          // Keep the poster above a renderer arriving mid-settle.
          play(roofs, { ...ascent, zIndex: canvas ? 0 : [1, 1] }, duration);
          if (canvas) play(canvas, { ...ascent, opacity: [0, 0, 1] }, duration);
          play(lamps, { opacity: [1, 0] }, duration);
        }
        play(map, { opacity: [0, 0, 1] }, duration).onfinish = stop;
      } catch {
        stop();
      }
    };
    // A stalled renderer can finish the ascent on the poster alone.
    camera.onfinish = () => {
      present();
    };
    // Join the handoff in place or begin it on the poster. Only retime
    // the remaining movement, never the paused lamp cues.
    on(
      window,
      'scroll',
      () => {
        present();
        for (const track of tracks.slice(firstHandoff))
          track.playbackRate = Math.max(
            1,
            (duration - Number(track.currentTime)) / 250,
          );
      },
      { once: true },
    );
    return { stop, present };
  } catch {
    stop();
    return;
  }
}
