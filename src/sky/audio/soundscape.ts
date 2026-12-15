// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';
import kitten from './kitten.wav?url&no-inline';
import { verified } from '@/sky/core/verified';
import { cue, install, listen, preference, type Moment, type Player } from './cues';
import { grain, palette } from './timbre';
import { paintVoice } from './voices';

const digest = 'sha256-0XIu/njSK6G3yXhzKc50z+EytvNkFKuF4lm9Ji8J6zo=';
let recording: AudioBuffer | undefined;
function saveSound(enabled: boolean) {
  try {
    localStorage.setItem(preference.name, enabled ? 'on' : 'off');
  } catch {
    preference.fallback = enabled;
  }
}

async function chirrup(ctx: AudioContext, out: GainNode, signal: AbortSignal) {
  if (!recording) {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(850)]);
    const bytes = await (await verified(kitten, digest, deadline)).arrayBuffer();
    deadline.throwIfAborted();
    // Decoding cannot take a signal. Recheck the deadline before publishing to the document cache.
    const clip = await ctx.decodeAudioData(bytes);
    deadline.throwIfAborted();
    recording = clip;
  }
  const source = new AudioBufferSourceNode(ctx, { buffer: recording });
  source.connect(out);
  source.start();
  onAbort(signal, () => {
    source.stop(ctx.currentTime + 0.018);
  });
  return source;
}

/**
 * Share noise across a device session. A new foreground voice supersedes
 * the previous one while a visit signal can end its own voice early.
 */
function foreground(ctx: AudioContext, button: HTMLElement) {
  const noise = grain(ctx);
  let active: AbortController | undefined;
  const stop = () => active?.abort();
  function play(id: Moment, visit?: AbortSignal) {
    if (visit?.aborted || document.hidden || ctx.state !== 'running') return;
    const controller = (active = new AbortController());
    const { signal } = controller;
    // Use the final scheduled source, not the safety timeout or the download.
    const show = (source: AudioScheduledSourceNode) => {
      if (signal.aborted) return;
      button.toggleAttribute('data-playing', true);
      source.addEventListener(
        'ended',
        () => {
          button.removeAttribute('data-playing');
        },
        { signal },
      );
    };
    const end = () => {
      controller.abort();
    };
    const out = new GainNode(ctx, { gain: 1.14 });
    out.connect(ctx.destination);
    const timer = window.setTimeout(
      end,
      id === 'kitten' ? 3800 : id === 'flight' ? 1200 : 1600,
    );
    visit?.addEventListener('abort', end);
    onAbort(signal, () => {
      button.removeAttribute('data-playing');
      clearTimeout(timer);
      visit?.removeEventListener('abort', end);
      if (active === controller) active = undefined;
      out.gain.setTargetAtTime(0, ctx.currentTime, 0.003);
      setTimeout(() => {
        out.disconnect();
      }, 20);
    });
    if (id === 'kitten') {
      chirrup(ctx, out, signal).then(show).catch(end);
      return;
    }
    // Gate both the direct sound and the reflection on cancellation.
    const dry = new GainNode(ctx);
    dry.connect(out);
    dry
      .connect(new DelayNode(ctx, { delayTime: 0.037 }))
      .connect(new GainNode(ctx, { gain: 0.09 }))
      .connect(out);
    const ink = palette(
      ctx,
      dry,
      noise,
      id === 'back' ? -1 : 1,
      ctx.currentTime + 0.01,
    );
    paintVoice(id, ink);
    if (ink.last) show(ink.last);
  }
  return { play, stop };
}

function remembered() {
  try {
    return localStorage.getItem(preference.name) === 'on';
  } catch {
    return preference.fallback;
  }
}

// Restore the switch without opening an audio device on navigation.
function standby(button: HTMLElement, lifetime: AbortSignal) {
  if (!remembered()) return;
  const waiting = new AbortController();
  const signal = AbortSignal.any([waiting.signal, lifetime]);
  const on = listeners(signal);
  let starting = false;
  const cancel = () => {
    waiting.abort();
  };
  onAbort(signal, () => {
    install();
    if (!starting) button.ariaPressed = 'false';
  });
  install((id) => {
    if (id === 'mute') {
      saveSound(false);
      cancel();
    }
  });
  button.ariaPressed = 'true';
  const start = (event: Event) => {
    if (!event.isTrusted || document.hidden || event.composedPath().includes(button))
      return;
    starting = true;
    cancel();
    toggle(lifetime, false).catch(() => {
      button.ariaPressed = 'false';
    });
  };
  on(document, 'click', start, { capture: true });
  on(
    document,
    'keydown',
    (event) => {
      if (event.key === 'Enter' || event.key === ' ') start(event);
    },
    { capture: true },
  );
  on(window, 'storage', (event) => {
    if (event.key === preference.name && event.newValue !== 'on') cancel();
  });
  on(window, 'pageshow', (event) => {
    if (event.persisted && !remembered()) cancel();
  });
}

/**
 * Handle a waveform press or restore a remembered switch.
 * @param restore - Arm trusted input without starting the device when true.
 * @param lifetime - Page signal that also bounds pending device initialization.
 */
export async function toggle(lifetime: AbortSignal, restore: boolean) {
  const button = listen;
  if (!button || lifetime.aborted) return;
  if (restore) {
    if (!cue) standby(button, lifetime);
    return;
  }
  if (cue) {
    cue('mute');
    return;
  }
  if (document.hidden) return;
  const ctx = new AudioContext({ sampleRate: 44100 });
  button.ariaBusy = 'true';
  const session = new AbortController();
  const signal = AbortSignal.any([session.signal, lifetime]);
  const on = listeners(signal);
  const close = () => {
    session.abort();
  };
  let player: ReturnType<typeof foreground> | undefined;
  const strokes = new WeakMap<AbortSignal, number>();
  let flying: HTMLDialogElement | undefined;
  const silence = () => {
    flying = undefined;
    player?.stop();
    button.removeAttribute('data-playing');
  };
  const control: Player = (id, visit) => {
    if (id === 'kitten' && visit) {
      const count = (strokes.get(visit) ?? 0) + 1;
      strokes.set(visit, count);
      if (count !== 3) return;
    }
    if (id === 'mute') {
      saveSound(false);
      close();
      return;
    }
    silence();
    if (id === 'stop') return;
    if (id === 'ambient') {
      button.toggleAttribute('data-playing', true);
      return;
    }
    try {
      player?.play(id, visit);
    } catch {
      silence();
    }
  };
  onAbort(signal, () => {
    silence();
    install();
    button.ariaPressed = 'false';
    button.ariaBusy = null;
    ctx.onstatechange = null;
    ctx.close().catch(() => {});
  });
  on(window, 'storage', (e) => {
    if (e.key === preference.name && e.newValue === 'off') close();
  });
  on(window, 'pagehide', (event) => {
    close();
    if (event.persisted && player) standby(button, lifetime);
  });
  on(window, 'blur', silence);
  on(document, 'visibilitychange', () => {
    if (document.hidden) silence();
  });
  // The letter has a separate final fold after its discovery. Rings and kite stay quiet.
  document.addEventListener(
    'portfolio:sky-discovery',
    (event) => {
      if (!(event instanceof CustomEvent)) return;
      const detail: unknown = event.detail;
      if (!detail || typeof detail !== 'object' || !('discovery' in detail)) return;
      const id = detail.discovery;
      if (
        id === 'last-swallow' ||
        id === 'answering-star' ||
        id === 'golden-comet' ||
        id === 'sky-ray' ||
        id === 'lantern-jelly'
      )
        control(id);
    },
    { signal },
  );
  // The CSS animation owns the clock. Its name survives the adaptive duration
  // change, and the browser reports the real finish when loading clears.
  on(document, 'animationstart', (e) => {
    if (
      e.animationName === 'desk-star-flight' &&
      e.target instanceof HTMLDialogElement &&
      e.target.open
    ) {
      control('flight');
      flying = e.target;
    }
  });
  const arrival = (e: AnimationEvent) => {
    if (e.target === flying && e.animationName === 'desk-star-flight') silence();
  };
  on(document, 'animationend', arrival);
  on(document, 'animationcancel', arrival);
  document.addEventListener(
    'close',
    (e) => {
      if (e.target === flying) silence();
    },
    { capture: true, signal },
  );
  const timer = window.setTimeout(close, 3000);
  // A second press can cancel even a device still waiting for permission.
  install((id) => {
    if (id === 'mute') {
      saveSound(false);
      close();
    }
  });
  try {
    await ctx.resume();
    if (
      signal.aborted ||
      ctx.state !== 'running' ||
      document.visibilityState === 'hidden'
    ) {
      close();
      return;
    }
    ctx.onstatechange = () => {
      if (ctx.state !== 'running') close();
    };
    player = foreground(ctx, button);
    saveSound(true);
    install(control);
    button.ariaPressed = 'true';
    import('./music')
      .then(({ music }) => {
        music(ctx, signal);
      })
      .catch(() => {
        /* Keep interaction sounds available if the optional music module fails. */
      });
  } catch {
    close();
  } finally {
    clearTimeout(timer);
    if (!signal.aborted) button.ariaBusy = null;
  }
}
