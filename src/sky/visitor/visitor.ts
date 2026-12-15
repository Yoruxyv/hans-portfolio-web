// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';
import type { Visit } from '@/sky/experience/experience';
import { illustrator } from './visitor-art';
import { remember, progress, write } from '@/sky/core/memories';
import { cue } from '@/sky/audio/cues';
import { visitorMotion, clamp } from './visitor-motion';

/**
 * Bind the cloned room to one kitten motion model and count accepted strokes.
 * @throws If the required SVG or controls are absent.
 */
export function mount({ scene, signal, dialog, still }: Visit) {
  const field = scene.querySelector<HTMLElement>('.visitor-field');
  const room = scene.querySelector('svg');
  const status = scene.querySelector<HTMLElement>('[role=status]');
  const toggle = scene.querySelector('button');
  const art = field?.querySelector('svg');
  if (!field || !room || !toggle || !status || !art)
    throw new Error('Window unavailable');
  const visitor = visitorMotion();
  const draw = illustrator(art, visitor);
  const on = listeners(signal);
  function pet() {
    cue?.('kitten', signal);
    const data = progress();
    if (data[3 /* Cat */] !== '0') return;
    const count = Number(data[14 /* Pets */]) + 1;
    if (count >= 3) remember(3 /* Cat */);
    else write(data.slice(0, 14) + String(count) + data.slice(15));
  }
  let pressed: number | undefined;
  let petted = false;
  let paused = false,
    suspended = false,
    frame = 0,
    last = 0;
  const fixed = () => still() || paused;
  const inactive = () => suspended || document.hidden || !dialog.open || signal.aborted;
  function request(action = false) {
    if (inactive()) return;
    // A still pose and its live description must not wait for a throttled frame.
    if (action && fixed()) {
      cancelAnimationFrame(frame);
      tick(performance.now());
    } else if (!frame) frame = requestAnimationFrame(tick);
  }
  const tick = (now: number) => {
    frame = 0;
    if (inactive()) return;
    const elapsed = now - last;
    const stillFrame = fixed();
    if (last && elapsed < 15 && !stillFrame) {
      request();
      return;
    }
    const state = visitor.step(
      last ? Math.min(0.055, elapsed / 1000) : 1 / 60,
      stillFrame,
      pressed !== undefined,
    );
    last = now;
    const message = status.dataset[state];
    if (message && message !== status.textContent) {
      status.textContent = message;
      // Let a story beat linger through the smaller tracking movements.
      if (['bat', 'pet', 'doze'].includes(state)) scene.dataset.moment = state;
      else if (scene.dataset.moment === 'doze') delete scene.dataset.moment;
    }
    draw(stillFrame);
    if (!stillFrame) request();
  };
  const cancel = () => {
    if (pressed !== undefined && field.hasPointerCapture(pressed))
      field.releasePointerCapture(pressed);
    pressed = undefined;
  };
  const sync = (hidden: boolean) => {
    suspended = hidden;
    cancelAnimationFrame(frame);
    last = frame = 0;
    toggle.hidden = still();
    toggle.toggleAttribute('data-still', paused);
    toggle.ariaLabel = toggle.dataset[paused ? 'resume' : 'pause'] ?? '';
    if (!hidden) tick(performance.now());
  };
  const resize = () => {
    const W = (900 * (field.clientWidth || 1)) / (field.clientHeight || 1);
    if (W === visitor.window.W) return;
    cancel();
    const { R, sill, compact } = visitor.resize(W);
    const view = `${-W / 2} 0 ${W} 900`;
    art.setAttribute('viewBox', view);
    room.toggleAttribute('data-compact', compact);
    room.setAttribute('viewBox', view);
    const place = (id: string, x: number, y: number, sx: number, sy: number) => {
      room
        .getElementById('mv-' + id)
        .setAttribute('transform', `translate(${x} ${y}) scale(${sx} ${sy})`);
    };
    place('frame', 0, sill, R / 475, (sill - (compact ? 105 : 72)) / 642);
    place('ivy0', -R, 0, -1, 1);
    place('ivy1', R, 0, 1, 1);
    request();
  };
  const point = (e: PointerEvent) => {
    if (!e.isPrimary) return;
    const down = e.type === 'pointerdown';
    if (down) {
      if (e.button !== 0) return;
      pressed = e.pointerId;
      petted = false;
      field.setPointerCapture(pressed);
    } else if (e.pointerType === 'touch' && pressed !== e.pointerId) return;
    const rect = field.getBoundingClientRect();
    if (
      visitor.point(
        {
          x: ((e.clientX - rect.left) / rect.width - 0.5) * visitor.window.W,
          y: ((e.clientY - rect.top) / rect.height) * 900,
        },
        down,
        pressed !== undefined,
      ) &&
      !petted &&
      pressed === e.pointerId
    ) {
      petted = true;
      pet();
    }
    request(down);
  };
  const release = (e: PointerEvent) => {
    if (e.pointerId === pressed) cancel();
  };
  on(field, 'pointerdown', point);
  on(field, 'pointermove', point);
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    on(field, end, release);
  on(window, 'blur', cancel);
  on(field, 'keydown', (event) => {
    const { key } = event;
    const { head, aim } = visitor;
    const width = visitor.window.W / 2 - 15;
    const index = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(key);
    if (index >= 0) {
      const d = index % 2 ? 1 : -1;
      visitor.point(
        {
          x: clamp(aim.x + (index < 2 ? d * 70 : 0), -width, width),
          y: clamp(aim.y + (index >= 2 ? d * 61 : 0), 14, 879),
        },
        false,
        false,
      );
    } else if (key === ' ' || key === 'Enter') {
      if (visitor.point(key === 'Enter' ? head : aim, true, false) && !event.repeat)
        pet();
    } else return;
    event.preventDefault();
    request(true);
  });
  on(toggle, 'click', () => {
    paused = !paused;
    cancel();
    sync(suspended);
  });
  onAbort(signal, () => {
    cancelAnimationFrame(frame);
    cancel();
  });
  return { cancel, sync, resize, surface: field };
}
