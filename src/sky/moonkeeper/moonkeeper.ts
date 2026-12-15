// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';
import type { Visit } from '@/sky/experience/experience';
import { context2D, pixelRatio, sizeCanvas } from '@/sky/core/starlight';
import { keeper, abs, min, hypot } from './moonkeeper-motion';
import { remember } from '@/sky/core/memories';
import { cue } from '@/sky/audio/cues';
import { painter } from './moonkeeper-art';

/**
 * Use the visit's borrowed bitmap to draw the lake and its reflection.
 * The returned surface tracks the visible field. Abort cancels input and
 * shrinks both the field and the offscreen mirror before the visit ends.
 * @throws If artwork, controls or either drawing context are unavailable.
 */
export function mount({ scene, signal, dialog, still, ink: art }: Visit) {
  if (!art) throw Error('Incomplete scene');
  const field = scene.querySelector('canvas');
  const toggle = scene.querySelector('button');
  const status = scene.querySelector<HTMLElement>('[role=status]');
  const c = field && context2D(field);
  const mirror = context2D(document.createElement('canvas'));
  if (!field || !c || !toggle || !status || !mirror) throw new Error('Moonkeeper');
  const model = keeper(() => {
    cue?.('koi', signal);
    remember(1 /* Koi */);
  });
  const { sky } = model;
  const draw = painter(c, mirror, art, sky);
  const on = listeners(signal);
  let w = 0,
    h = 0,
    density = 0,
    slow = 0,
    frame = 0,
    last = 0,
    paused = false,
    suspended = true;
  let press:
    { id: number; x: number; start: number; drag: boolean; orbit: boolean } | undefined;
  const fixed = () => paused || still();
  // Reduce drawing cost only after a run of slow frames. Keep stills sharp.
  const paint = () => {
    const pixels = slow >= 10 && !fixed() ? 340_000 : 720_000;
    sizeCanvas(field, w, h, pixelRatio(w, h, pixels, 2));
    draw();
    scene.toggleAttribute('data-night', model.playing);
    const label = status.dataset[sky.message] ?? '';
    if (label !== status.textContent) status.textContent = label;
  };
  const tick = (now: number) => {
    if (!dialog.open || signal.aborted || document.hidden) return;
    const elapsed = last ? now - last : 0;
    if (!last || elapsed >= 15) {
      if (slow < 10) slow = elapsed > 40 ? slow + 1 : 0;
      model.step(min(0.055, elapsed / 1000));
      last = now;
      paint();
    }
    frame = requestAnimationFrame(tick);
  };
  const action = () => {
    if (fixed() && !suspended) {
      model.step(0, true);
      paint();
    }
  };
  const cancel = () => {
    if (press && field.hasPointerCapture(press.id))
      field.releasePointerCapture(press.id);
    press = undefined;
  };
  const sync = (hidden: boolean) => {
    cancelAnimationFrame(frame);
    last = 0;
    suspended = hidden;
    toggle.hidden = still();
    toggle.toggleAttribute('data-still', paused);
    if (!hidden) {
      if (fixed()) paint();
      else tick(performance.now());
    }
  };
  const resize = () => {
    const width = field.clientWidth || 1;
    const height = field.clientHeight || 1;
    if (width === w && height === h && density === devicePixelRatio) return;
    w = width;
    h = height;
    density = devicePixelRatio;
    cancel();
    model.resize((900 * w) / h);
    if (!suspended) paint();
  };
  const coords = (e: PointerEvent) => {
    const r = field.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width - 0.5) * sky.width,
      y = ((e.clientY - r.top) * 900) / r.height;
    const zone =
      hypot(x, y - 318) < sky.radius * 1.08
        ? 1
        : hypot(x, (y - 802) * 1.9) < sky.radius * 1.12
          ? -1
          : 0;
    return { x, y, zone };
  };
  on(field, 'pointerdown', (e) => {
    if (!e.isPrimary || e.button || press) return;
    field.setPointerCapture(e.pointerId);
    const { x, y, zone } = coords(e);
    press = {
      id: e.pointerId,
      x,
      start: sky.orbit,
      drag: false,
      orbit: !model.playing || zone === 1,
    };
    if (!press.orbit && !zone) {
      model.guide(x, y, true);
      action();
    }
  });
  on(field, 'pointermove', (e) => {
    if (!e.isPrimary || (press && press.id !== e.pointerId)) return;
    const { x, y, zone } = coords(e);
    if (!press) {
      if (model.playing && !fixed() && !zone && e.pointerType === 'mouse')
        model.guide(x, y);
      return;
    }
    const dx = x - press.x;
    if (abs(dx) > 8) press.drag = true;
    if (press.orbit && press.drag) model.align(press.start + dx / sky.radius);
    else if (!press.orbit && !zone) model.guide(x, y);
    action();
  });
  on(field, 'pointerup', (e) => {
    if (press?.id !== e.pointerId) return;
    const { zone } = coords(e);
    if (zone && model.playing && !press.drag) model.call(zone);
    else if (press.orbit && (!press.drag || abs(sky.target) < 0.275))
      model.align(0, true);
    cancel();
    action();
  });
  const release = (e: PointerEvent) => {
    if (e.pointerId === press?.id) cancel();
  };
  on(field, 'pointercancel', release);
  on(field, 'lostpointercapture', release);
  on(window, 'blur', cancel);
  const arrow = (i: number, shift: boolean) => {
    const d = i % 2 ? 1 : -1;
    if (model.playing && !shift) {
      const { x, y } = sky.light;
      model.guide(x + (i < 2 ? 73 * d : 0), y + (i >= 2 ? 73 * d : 0), true);
    } else model.align(sky.target + (i < 2 ? d : -d) * (shift ? 0.085 : 0.2));
  };
  on(field, 'keydown', (e) => {
    const { key } = e;
    const i = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(key);
    if (i >= 0) arrow(i, e.shiftKey);
    else if (key === 'Home') model.align(0, true);
    else if (key === 'Enter' || key === ' ') {
      if (e.repeat) return;
      if (key === 'Enter' && model.playing) model.call();
      else model.toggle();
    } else return;
    e.preventDefault();
    action();
  });
  on(toggle, 'click', () => {
    paused = !paused;
    cancel();
    sync(suspended);
  });
  onAbort(signal, () => {
    cancelAnimationFrame(frame);
    cancel();
    sizeCanvas(field, 1, 1, 1);
    sizeCanvas(mirror.canvas, 1, 1, 1);
  });
  sizeCanvas(mirror.canvas, 960, 288, 1);
  return { cancel, sync, resize, surface: field };
}
