import { listeners, onAbort } from '@/shared/listen';
import { verified } from './verified';
import type { environment } from './environment';
interface Mix {
  stop: () => void;
  play: (id: number, bell: number) => void;
}
type Load = () => Promise<{
  mix: (ctx: AudioContext, create: typeof environment, verify: typeof verified) => Mix;
}>;

export function soundControl(
  load: Load,
  initial: number,
  signal: AbortSignal,
  toggle: HTMLElement,
  hear: HTMLElement,
  status: HTMLElement,
) {
  const on = listeners(signal),
    preference = 'midnight-frequencies.environment.v1';
  let enabled = true,
    scene = initial,
    latest = -1,
    context: AudioContext | undefined;
  let sound: Mix | undefined,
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
    if (context) {
      context.onstatechange = null;
      context.close().catch(() => {});
    }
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
      try {
        sound?.play(id, bell);
      } catch {
        fail();
      }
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
    if (context || document.hidden) return;
    try {
      const ctx = (context = new AudioContext({ sampleRate: 44100 }));
      const failed = () => {
        if (ctx === context) fail();
      };
      ctx.onstatechange = () => {
        if (
          context === ctx &&
          ctx.state !== 'running' &&
          (sound || ctx.state !== 'suspended')
        )
          stop();
      };
      timer = window.setTimeout(failed, 5000);
      update();
      status.textContent = '';
      Promise.all([ctx.resume(), load(), import('./environment')])
        .then(([, module, shared]) => {
          if (context !== ctx) return;
          clearTimeout(timer);
          sound = module.mix(ctx, shared.environment, verified);
          sound.play(scene, latest);
        })
        .catch(failed);
    } catch {
      fail();
    }
  }
  function choose() {
    enabled = !enabled;
    try {
      localStorage.setItem(preference, enabled ? 'on' : 'off');
    } catch {
      /* Session only. */
    }
    if (enabled) play(scene);
    else stop();
  }
  on(toggle, 'click', choose);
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
  return {
    stop,
    play,
    change(id: number) {
      scene = id;
      if (context) play(id);
    },
  };
}
