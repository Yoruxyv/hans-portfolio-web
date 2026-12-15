// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { bindDialog } from '@/browser/dialogs';
import { listeners, onAbort } from '@/shared/listen';
import type { Visit } from '@/sky/experience/experience';
import { carriage, finish, type Carriage } from './train-art';
import { remember, progress, write } from '@/sky/core/memories';
import { clamp, type Stop, type View } from './train-paint';

function need<T>(el: T | null | undefined) {
  if (!el) throw Error('Incomplete train window');
  return el;
}
function point(glass: HTMLCanvasElement, e: PointerEvent, { W, H }: View) {
  const rect = glass.getBoundingClientRect();
  return {
    x: clamp(((e.clientX - rect.left) * W) / rect.width, 0, W),
    y: clamp(((e.clientY - rect.top) * H) / rect.height, 0, H),
  };
}

/**
 * Keep the scene inert while painting or restoring its first frame.
 * The visit supplies the dialog, motion query and required scene audio control.
 * Abort releases pointer capture and surfaces even between batches. Only a
 * completed carriage can offer encoded sheets to the next visit.
 * @returns Pause, cancellation and resize hooks observing the scene root.
 * @throws On missing controls or contexts, cancellation or closure during setup.
 */
export async function mount({ signal, scene, dialog, still, control }: Visit) {
  const on = listeners(signal);
  const find = <T extends HTMLElement = HTMLElement>(sel: string) =>
    need(scene.querySelector<T>(sel));
  const glass = find<HTMLCanvasElement>('.train-field');
  const c = need(glass.getContext('2d', { alpha: false }));
  const card = find<HTMLDialogElement>('dialog');
  const ticket = find<HTMLButtonElement>('.train-ticket');
  const seal = need(card.querySelector('canvas'));
  const motion = find<HTMLButtonElement>('.train-motion');
  const hear = find('.train-hear');
  const guide = find('.train-guide span'),
    memory = find('em');
  const open = bindDialog(card, find('.train-card button'), signal);
  const stops = [...scene.querySelectorAll<HTMLElement>('[data-memory]')];
  const sound = need(control)(
    () => import('./train-audio'),
    0,
    signal,
    find('.train-sound'),
    hear,
    find('i'),
  );
  let active: Stop = 0,
    hidden = true,
    paused = false,
    frame = 0,
    last = 0;
  let art: Carriage | undefined, down: number | undefined;
  const running = () => !paused && !still();
  const available = () => !hidden && !signal.aborted && dialog.open && !card.open;

  function caption() {
    const entry = stops[active - 1],
      m = entry?.dataset;
    const first = entry?.toggleAttribute('data-first');
    find('.train-heading time').textContent = m?.time ?? '23:54';
    ticket.disabled = !m;
    find('.train-ticket small').textContent =
      (m ? ticket.dataset.listen : 'Yorushika') ?? '';
    const name = find('.train-ticket b');
    name.textContent = m?.title ?? ticket.dataset.seat ?? '';
    name.lang = m ? 'en' : document.documentElement.lang;
    memory.textContent = (first ? m?.memory : m?.second) ?? memory.dataset.intro ?? '';
    guide.textContent = (first ? m?.hint : m?.again) ?? guide.dataset.hint ?? '';
    hear.textContent = (m ? hear.dataset.sea : hear.dataset.rain) ?? '';
  }
  let pending = false;
  function revealed() {
    if (pending && active && available() && art?.revealed()) {
      pending = false;
      const data = progress();
      const seen = parseInt(data.slice(15), 16);
      const stopsSeen = seen | (1 << (active - 1));
      if (stopsSeen === 15) remember(4 /* Train */);
      else if (data[4 /* Train */] === '0' && seen !== stopsSeen)
        write(data.slice(0, 15) + stopsSeen.toString(16));
    }
  }
  function draw(time = 0) {
    frame = 0;
    if (!available() || !art) return;
    if (!last || time - last > 21) {
      art.draw(last ? Math.min(0.055, (time - last) / 1000) : 0);
      last = time;
      revealed();
    }
    if (running()) frame = requestAnimationFrame(draw);
  }
  function releasePointer() {
    const id = down;
    down = undefined;
    if (id !== undefined && glass.hasPointerCapture(id))
      glass.releasePointerCapture(id);
  }
  function release() {
    releasePointer();
    art?.cancel();
  }
  function cancel() {
    cancelAnimationFrame(frame);
    frame = last = 0;
    release();
  }
  function sync(value: boolean) {
    hidden = value;
    cancel();
    if (hidden) sound.stop();
    motion.disabled = still();
    motion.setAttribute('aria-pressed', String(running()));
    if (!running()) art?.finish();
    draw();
  }
  // Paused backgrounds keep their backing stores. Allow the glass to use
  // only the pixels left after those surfaces and the ticket seal.
  const backgrounds = [
    ...document.querySelectorAll<HTMLCanvasElement>(
      '#portfolio-night-canvas, #living-painting',
    ),
  ];
  const backing = new MutationObserver(resize);
  const surfaces: HTMLCanvasElement[] = [];
  function discard() {
    for (const sheet of surfaces) sheet.width = sheet.height = 1;
    surfaces.length = 0;
    art = undefined;
  }
  function resize() {
    finish(build());
  }
  function* build(opening?: AbortSignal) {
    const W = glass.clientWidth,
      H = glass.clientHeight;
    if (!W || !H) return;
    const used = backgrounds.reduce(
      (sum, canvas) => sum + canvas.width * canvas.height,
      seal.width * seal.height,
    );
    const limit = innerWidth <= 800 ? 4_000_000 : 6_000_000;
    const pixels = clamp(limit - used, 1, 2_000_000);
    const D = Math.min(2, devicePixelRatio, Math.sqrt(pixels / (W * H)));
    if (art?.view.W === W && art.view.H === H && art.view.D === D) return;
    cancel();
    discard();
    art = yield* carriage(
      c,
      { W, H, D, U: Math.min(H / 650, W / 645) },
      active,
      surfaces,
      opening,
    );
    draw();
  }
  on(motion, 'click', () => {
    paused = !paused;
    sync(hidden);
  });
  on(ticket, 'click', () => {
    const m = stops[active - 1]?.dataset;
    if (!m || !available()) return;
    cancel();
    sound.stop();
    find('.train-route time').textContent = m.time ?? '';
    find('h3').textContent = m.title ?? '';
    find('.train-card div[lang]').textContent = m.jp ?? '';
    const g = seal.getContext('2d');
    if (g) art?.mark(g);
    const urls = [
      (m.yt ?? '') + '&t=' + (m.start ?? '') + 's',
      m.ref,
      m.spotify,
      m.apple,
      m.yt,
    ];
    const cue = find('.train-card a');
    cue.textContent = m.stamp ?? '';
    cue.setAttribute('aria-label', cue.title + ' · ' + cue.textContent);
    card.querySelectorAll('a').forEach((a, i) => {
      a.href = urls[i] ?? '';
    });
    open(ticket);
  });
  on(card, 'close', () => {
    if (!card.open) sync(hidden);
  });

  function fly(circle = false) {
    if (!art) return;
    active = art.fly(running(), circle);
    pending = true;
    revealed();
    caption();
    sound.change(active);
  }
  function abandon() {
    release();
    if (!running() && available()) art?.draw();
  }
  on(glass, 'pointerdown', (e) => {
    if (!available() || !art || down !== undefined || e.button !== 0 || !e.isPrimary)
      return;
    glass.setPointerCapture(e.pointerId);
    down = e.pointerId;
    art.begin(point(glass, e, art.view));
    if (!running()) art.draw();
    sound.play(active);
  });
  function stroke(e: PointerEvent) {
    if (!art || down !== e.pointerId) return;
    art.move(point(glass, e, art.view));
    if (e.type === 'pointermove') {
      if (!running()) art.draw();
      return;
    }
    releasePointer();
    fly();
  }
  on(glass, 'pointermove', stroke);
  on(glass, 'pointerup', stroke);
  for (const type of ['pointercancel', 'lostpointercapture'] as const)
    on(glass, type, (e) => {
      if (down === e.pointerId) abandon();
    });
  on(window, 'blur', abandon);
  on(glass, 'focus', () => {
    if (!active && glass.matches(':focus-visible'))
      guide.textContent = guide.dataset.keys ?? '';
  });
  on(glass, 'blur', () => {
    if (down === undefined && art?.started()) abandon();
  });
  function restoreRain(e: KeyboardEvent) {
    if (!art || (!active && !art.started())) return;
    e.preventDefault();
    release();
    pending = false;
    active = 0;
    art.reset();
    caption();
    sound.change(0);
  }
  function key(e: KeyboardEvent) {
    if (!art) return;
    if (e.key === 'Escape') {
      restoreRain(e);
      return;
    }
    if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      art.arrow(e.key);
      if (!running()) art.draw();
      sound.play(active);
      return;
    }
    if (e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (e.repeat) return;
    if (e.key === ' ' && !art.started())
      art.begin({ x: art.view.W * 0.5, y: art.view.H * 0.5 });
    fly(e.key === 'Enter');
    sound.play(active);
  }
  on(glass, 'keydown', (e) => {
    if (available() && down === undefined && !e.altKey && !e.ctrlKey && !e.metaKey)
      key(e);
  });
  onAbort(signal, () => {
    backing.disconnect();
    cancel();
    if (card.open) card.close();
    art?.snapshot();
    discard();
    glass.width = glass.height = seal.width = seal.height = 1;
  });
  // Keep partially painted sheets private until the first draw. The visit
  // owns every sheet, even when closed between two batches.
  scene.inert = true;
  // Check the time between groups of strokes. Leave room in each frame
  // for the backdrop to paint the flying star while this scene is inert.
  const steps = build(signal);
  // Break the nested timer chain before its minimum delay kicks in.
  // Keep ordinary tasks between boosted continuations so frames can run.
  const { scheduler } = window as Window & {
    scheduler?: { yield?: () => Promise<void> };
  };
  let batches = 0;
  let deadline = 0;
  for (const decode of steps) {
    if (!decode && performance.now() < deadline) continue;
    await (decode ??
      (++batches % 5 === 0 ? scheduler?.yield?.() : undefined) ??
      new Promise<void>((resolve) => window.setTimeout(resolve, 0)));
    signal.throwIfAborted();
    if (!dialog.open) throw Error('Closed train');
    deadline = performance.now() + 2;
  }
  scene.inert = false;
  for (const canvas of backgrounds)
    backing.observe(canvas, { attributeFilter: ['width', 'height'] });
  return { sync, cancel, resize, surface: scene };
}
