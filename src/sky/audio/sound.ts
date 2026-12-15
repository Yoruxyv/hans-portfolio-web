// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';
import { verified } from '@/sky/core/verified';
import { cue, preference } from './cues';
import type { environment } from './environment';
interface Mix {
  stop: () => void;
  play: (id: number, bell: number) => void;
}
type Load = () => Promise<{
  mix: (ctx: AudioContext, create: typeof environment, verify: typeof verified) => Mix;
}>;

/**
 * Bind one scene's listening controls. Creating the binding leaves the device closed.
 * @param load - Lazy import for this scene's mix, started alongside device resume.
 * @param initial - Scene selection before the first change.
 * @param signal - Visit lifetime. Abort cancels startup and closes the device.
 * @param toggle - Preference switch and source of localized failure text.
 * @param hear - Start prompt visible when enabled without a device.
 * @param status - Receives a startup or playback failure message.
 * @returns play can start the device, change updates the selection without opening
 * one, and stop releases the mix without rewriting the saved preference.
 */
export function soundControl(
  load: Load,
  initial: number,
  signal: AbortSignal,
  toggle: HTMLElement,
  hear: HTMLElement,
  status: HTMLElement,
) {
  const on = listeners(signal);
  let enabled = preference.fallback,
    scene = initial,
    latest = -1,
    context: AudioContext | undefined;
  let sound: Mix | undefined,
    frame = 0,
    timer = 0;
  try {
    if (preference.name) enabled = localStorage.getItem(preference.name) !== 'off';
  } catch {
    /* Storage is optional. */
  }
  function update() {
    toggle.ariaPressed = String(enabled);
    hear.hidden = !enabled || !!context;
  }
  function cancelStart() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = timer = 0;
  }
  function stop() {
    cancelStart();
    if (sound) {
      cue?.('stop');
      sound.stop();
    }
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
          // Only the live mix takes over the waveform from the flight.
          cue?.('ambient');
        })
        .catch(failed);
    } catch {
      fail();
    }
  }
  function choose() {
    enabled = !enabled;
    preference.fallback = enabled;
    try {
      if (preference.name)
        localStorage.setItem(preference.name, enabled ? 'on' : 'off');
    } catch {
      /* The document still owns the current preference. */
    }
    if (enabled) play(scene);
    else {
      cue?.('mute');
      stop();
    }
  }
  on(toggle, 'click', choose);
  on(hear, 'click', () => {
    play(scene);
    toggle.focus();
  });
  on(window, 'storage', (e) => {
    if (e.key === preference.name && e.newValue === 'off') {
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
