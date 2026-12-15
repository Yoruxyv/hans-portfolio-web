// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';
import river from './music/river.ogg?url&no-inline';
import windows from './music/windows.ogg?url&no-inline';
import blue from './music/blue.ogg?url&no-inline';
import { verified } from '@/sky/core/verified';

const score = [
  [river, 'sha256-GjLXoGmI9ItfF3z/0VXxYB5BKAXG9ANBUiM7itZDQgE=', 168],
  [windows, 'sha256-jTkT1HEWfDBGODcittqTJ7p1fJ9z0OgMT5FQtpvp0+8=', 156],
  [blue, 'sha256-gqYAP4vlEMEjdCh+fIVn5lKDpJemMSXQ0FRLFxBkg94=', 184],
] as const;
const overlap = 6;
const lead = 22;

// Keep compressed bytes and the two playheads across a mute, never a decoder.
type Part = { index: number; at: number; blob?: Blob };
let first: Part = { index: 0, at: 0 };
let second: Part | undefined;
const bookmark = 'midnight-frequencies.music.v1';
let storageFailed = false;

// Each tab owns its place across reloads and localized documents. Never
// serialize audio, URLs or consent. Keep the in-memory position if denied.
function savePosition() {
  const duration = score[first.index]?.[2] ?? 0;
  if (second?.at && duration - first.at < 0.25) {
    first = second;
    second = undefined;
  }
  try {
    sessionStorage.setItem(
      bookmark,
      [first.index, first.at, second?.at ?? 0].join(':'),
    );
    storageFailed = false;
  } catch {
    // Never replace the in-memory position with an earlier failed write.
    storageFailed = true;
  }
}

function restorePosition() {
  if (storageFailed) return;
  let saved: string | null;
  try {
    saved = sessionStorage.getItem(bookmark);
  } catch {
    return;
  }
  if (!saved || saved.length > 64 || !/^\d+:\d+(?:\.\d+)?:\d+(?:\.\d+)?$/.test(saved))
    return;
  const [index = -1, at = -1, incoming = 0] = saved.split(':').map(Number);
  const duration = score[index]?.[2];
  if (!duration || at >= duration || incoming > overlap) return;
  if (incoming && at < duration - overlap) return;
  if (first.index === index && first.at === at && (second?.at ?? 0) === incoming)
    return;
  first = { index, at };
  second = incoming ? { index: (index + 1) % score.length, at: incoming } : undefined;
}

function musicBus(ctx: AudioContext, signal: AbortSignal) {
  const bus = new GainNode(ctx, { gain: 0 });
  bus.connect(ctx.destination);
  const mix = () => {
    const scene = document.querySelector('.desk-dialog[open]');
    // Keep one level throughout a visit, including the flight and every cue.
    let target = 0.36;
    if (scene) target = scene.hasAttribute('data-sound') ? 0.14 : 0.18;
    bus.gain.setTargetAtTime(
      target,
      ctx.currentTime,
      target < bus.gain.value ? 0.24 : 0.48,
    );
  };
  const watch = new MutationObserver(mix);
  for (const dialog of document.querySelectorAll('.desk-dialog'))
    watch.observe(dialog, { attributeFilter: ['open'] });
  mix();
  onAbort(signal, () => {
    watch.disconnect();
    bus.disconnect();
  });
  return bus;
}

function deck(ctx: AudioContext, bus: GainNode, part: Part, bytes: Blob) {
  const media = new Audio();
  const input = ctx.createMediaElementSource(media);
  const gain = new GainNode(ctx, { gain: 0 });
  input.connect(gain).connect(bus);
  const url = URL.createObjectURL(bytes);
  media.loop = true;
  media.src = url;
  if (part.at) media.currentTime = part.at;
  const release = () => {
    media.ontimeupdate = media.onended = null;
    if (media.currentTime > 0) part.at = media.currentTime;
    media.pause();
    input.disconnect();
    gain.disconnect();
    media.removeAttribute('src');
    media.load();
    URL.revokeObjectURL(url);
  };
  return { media, level: gain.gain, release };
}
type Deck = ReturnType<typeof deck>;

async function prepare(
  ctx: AudioContext,
  bus: GainNode,
  part: Part,
  signal: AbortSignal,
) {
  const track = score[part.index];
  if (!track) throw new Error('Music unavailable');
  if (!part.blob) {
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(16000)]);
    const response = await verified(track[0], track[1], deadline);
    const blob = await response.blob();
    deadline.throwIfAborted();
    part.blob = blob;
  }
  signal.throwIfAborted();
  return deck(ctx, bus, part, part.blob);
}

/**
 * Schedule complementary sine and cosine gains over the remaining overlap.
 * Both decks must share the context clock. Restoration can begin mid-fade.
 */
function crossfade(ctx: AudioContext, from: Deck, to: Deck) {
  const left = Math.max(0.05, from.media.duration - from.media.currentTime);
  const now = ctx.currentTime;
  for (let step = 0; step <= 16; step++) {
    const phase = (Math.max(0, 1 - ((1 - step / 16) * left) / overlap) * Math.PI) / 2;
    const at = now + (step * left) / 16;
    from.level.linearRampToValueAtTime(Math.cos(phase), at);
    to.level.linearRampToValueAtTime(Math.sin(phase), at);
  }
}

function sequence(ctx: AudioContext, bus: GainNode, signal: AbortSignal) {
  let current: Deck | undefined;
  let next: Deck | undefined;
  let pending = false;
  let retry = 0;
  let failures = 0;
  onAbort(signal, () => {
    clearTimeout(retry);
    current?.release();
    next?.release();
    savePosition();
  });

  function advance() {
    if (!next || !second || signal.aborted) return;
    current?.release();
    first = second;
    second = undefined;
    current = next;
    next = undefined;
    current.media.ontimeupdate = check;
    pending = false;
    failures = 0;
  }

  async function prepareNext(part: Part) {
    const ready = await prepare(ctx, bus, part, signal);
    if (signal.aborted) ready.release();
    else next = ready;
  }

  async function begin() {
    const incoming = await prepare(ctx, bus, first, signal);
    if (signal.aborted) {
      incoming.release();
      return;
    }
    current = incoming;
    // After navigation both sides of a saved crossfade need their bytes
    // before the outgoing clock starts counting down again.
    let recover: (() => void) | undefined;
    if (second?.at) {
      try {
        await prepareNext(second);
      } catch (error) {
        // The verified outgoing recording can still play and loop.
        signal.throwIfAborted();
        second = undefined;
        recover = () => {
          failed(error);
        };
      }
      signal.throwIfAborted();
    }
    await incoming.media.play();
    signal.throwIfAborted();
    incoming.level.setTargetAtTime(1, ctx.currentTime, 0.42);
    incoming.media.ontimeupdate = check;
    // A saved overlap is already inside the lead window. Respect the normal
    // retry delay instead of immediately requesting the failed file again.
    if (recover) {
      recover();
      return;
    }
    pending = false;
    check();
  }

  async function change(outgoing: Deck) {
    second ??= { index: (first.index + 1) % score.length, at: 0 };
    if (!next) await prepareNext(second);
    if (!next || signal.aborted) return;
    const left = outgoing.media.duration - outgoing.media.currentTime;
    // A very slow transfer may miss the transition. Let the seamless loop carry it.
    if (left > overlap || left < 0.25) {
      pending = false;
      return;
    }
    await next.media.play();
    signal.throwIfAborted();
    if (outgoing.media.duration - outgoing.media.currentTime > overlap) {
      next.media.pause();
      next.media.currentTime = 0;
      pending = false;
      return;
    }
    outgoing.media.onended = advance;
    outgoing.media.loop = false;
    crossfade(ctx, outgoing, next);
  }

  function failed(error: unknown) {
    if (signal.aborted) return;
    if (current && !current.media.paused) {
      next?.release();
      next = second = undefined;
    } else {
      current?.release();
      next?.release();
      next = undefined;
      current = undefined;
    }
    // Leave the active loop alone on permanent failures. A fresh gesture
    // can retry a blocked device without a background retry storm.
    if (
      error instanceof DOMException &&
      ['NotAllowedError', 'NotSupportedError'].includes(error.name)
    )
      return;
    failures++;
    if (!current && failures > 2) return;
    retry = window.setTimeout(
      () => {
        pending = false;
        check();
      },
      failures > 1 ? 30000 : 8000,
    );
  }

  function check() {
    if (signal.aborted || pending) return;
    if (current) {
      const left = current.media.duration - current.media.currentTime;
      if (!Number.isFinite(left) || left > (next ? overlap : lead)) return;
    }
    pending = true;
    (current ? change(current) : begin()).catch(failed);
  }
  check();
}

/**
 * Start optional Opus playback on the running effects context.
 * @param ctx - Borrowed audio clock and destination shared with foreground cues.
 * @param lifetime - Device signal. Abort releases players, URLs and the gain observer.
 * Hiding the document stops the playback session. Showing it can start another
 * within this lifetime. Unsupported codecs skip playback before fetching any track.
 */
export function music(ctx: AudioContext, lifetime: AbortSignal) {
  if (lifetime.aborted) return;
  if (!document.createElement('audio').canPlayType('audio/ogg; codecs="opus"')) return;
  restorePosition();
  let playback: AbortController | undefined;
  const sync = () => {
    playback?.abort();
    if (document.hidden || lifetime.aborted) return;
    playback = new AbortController();
    const signal = playback.signal;
    sequence(ctx, musicBus(ctx, signal), signal);
  };
  onAbort(lifetime, sync);
  listeners(lifetime)(document, 'visibilitychange', sync);
  sync();
}
