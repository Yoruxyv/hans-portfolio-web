import { listeners, onAbort } from '@/shared/listen';
import type { mix } from './wind-audio';

export function windSound(
  signal: AbortSignal,
  toggle: HTMLElement,
  hear: HTMLElement,
  status: HTMLElement,
) {
  const on = listeners(signal),
    preference = 'midnight-frequencies.environment.v1';
  let enabled = true,
    scene = -1,
    latest = -1,
    context: AudioContext | undefined;
  let sound: ReturnType<typeof mix> | undefined,
    frame = 0,
    timer = 0;
  try {
    enabled = localStorage.getItem(preference) !== 'off';
  } catch {
    /* Storage is optional. */
  }
  function update() {
    toggle.setAttribute('aria-pressed', String(enabled));
    hear.hidden = !enabled || !!context;
  }
  function cancelStart() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = timer = 0;
  }
  function stop() {
    cancelStart();
    sound?.stop();
    sound = undefined;
    context?.close().catch(() => {});
    context = undefined;
    update();
  }
  function fail() {
    enabled = false;
    stop();
    status.textContent = toggle.dataset.error ?? '';
  }
  function play(id: number, bell = -1) {
    scene = id;
    latest = bell;
    if (!enabled || document.hidden || signal.aborted) return;
    if (context) {
      sound?.play(id, bell);
      return;
    }
    // Opening the system audio device can block the main thread on a cold
    // start. Let the bell paint first. Explicit sound controls start inline
    // for browsers requiring resume() within the original user gesture.
    if (bell < 0) {
      cancelStart();
      start();
    } else if (!frame) {
      frame = requestAnimationFrame(() => {
        timer = window.setTimeout(start, 0);
      });
    }
  }
  function start() {
    frame = 0;
    if (!enabled || document.hidden || signal.aborted) return;
    try {
      const ctx = (context = new AudioContext({ sampleRate: 44100 }));
      const failed = () => {
        if (ctx === context) fail();
      };
      timer = window.setTimeout(failed, 5000);
      update();
      status.textContent = '';
      Promise.all([ctx.resume(), import('./wind-audio')])
        .then(([, module]) => {
          if (context !== ctx) return;
          clearTimeout(timer);
          sound = module.mix(ctx);
          sound.play(scene, latest);
        })
        .catch(failed);
    } catch {
      fail();
    }
  }
  function choose(value: boolean) {
    enabled = value;
    update();
    try {
      localStorage.setItem(preference, enabled ? 'on' : 'off');
    } catch {
      /* Session only. */
    }
    if (enabled) play(scene);
    else stop();
  }
  on(toggle, 'click', () => {
    choose(!enabled);
  });
  on(hear, 'click', () => {
    play(scene);
    toggle.focus();
  });
  on(window, 'storage', (e) => {
    if (e.key === preference && e.newValue === 'off') {
      enabled = false;
      stop();
    }
  });
  on(window, 'blur', stop);
  onAbort(signal, stop);
  update();
  return { stop, play };
}
