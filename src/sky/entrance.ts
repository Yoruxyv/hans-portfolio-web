import { byId } from '@/shared/by-id';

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
    const options = { passive: true, capture: true, signal: visit.signal };
    for (const type of [
      'pointerdown',
      'click',
      'wheel',
      'touchstart',
      'keydown',
      'focusin',
      'scroll',
      'resize',
      'pagehide',
      'visibilitychange',
    ])
      window.addEventListener(type, stop, options);
    image.addEventListener('error', stop, options);
    lamps.hidden = false;
    const camera = play(roofs, { transform: ['var(--near)', 'var(--far)'] }, 5000);
    play(image, { opacity: [1, 1] }, 5000);
    play(map, { opacity: [0, 0] }, 5000);
    for (const pane of lamps.children)
      play(pane, { opacity: [0, 1, 0.82] }, 420, Number(pane.getAttribute('data-at')));
    const present = (canvas?: HTMLCanvasElement) => {
      if (!camera.onfinish || visit.signal.aborted) return;
      camera.onfinish = null;
      try {
        const t = Number(camera.currentTime);
        if (!t) {
          stop();
          return;
        }
        for (const track of tracks) track.pause();
        // Before the third light, leave the close-up behind the incoming
        // sky rather than racing through the remaining houses.
        const fast = canvas && t < 1300;
        const duration = fast ? 1050 : 1840;
        if (fast) {
          const mask = 'var(--horizon)';
          play(
            canvas,
            {
              transform: ['var(--sky)', 'none'],
              maskImage: [mask, mask],
              maskSize: ['100% 400%', '100% 400%'],
              maskPosition: ['0 100%', '0 0'],
            },
            duration,
          );
        } else {
          const ascent = { transform: [getComputedStyle(roofs).transform, 'none'] };
          play(roofs, ascent, duration);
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
    return { stop, present };
  } catch {
    stop();
    return;
  }
}
