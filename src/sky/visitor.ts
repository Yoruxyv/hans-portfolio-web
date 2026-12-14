import { listeners, onAbort } from '@/shared/listen';
import type { Visit } from './experience';
import { illustrator } from './visitor-art';
import { remember, progress, write } from './memories';
import { visitorMotion, clamp } from './visitor-motion';

function pet() {
  const data = progress();
  if (data[3 /* Cat */] !== '0') return;
  const count = Number(data[14 /* Pets */]) + 1;
  if (count >= 3) remember(3 /* Cat */);
  else write(data.slice(0, 14) + String(count) + data.slice(15));
}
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
  let pressed: number | undefined;
  let petted = false;
  let paused = false,
    suspended = false,
    frame = 0,
    last = 0;
  const fixed = () => still() || paused;
  function request(action = false) {
    if (suspended || !dialog.open || signal.aborted) return;
    // A still pose and its live description must not wait for a throttled frame.
    if (action && fixed()) {
      cancelAnimationFrame(frame);
      tick(performance.now());
    } else if (!frame) frame = requestAnimationFrame(tick);
  }
  const tick = (now: number) => {
    frame = 0;
    if (!dialog.open || document.hidden || signal.aborted) return;
    const elapsed = now - last;
    if (last && elapsed < 15 && !fixed()) {
      request();
      return;
    }
    const state = visitor.step(
      last ? Math.min(0.055, elapsed / 1000) : 1 / 60,
      fixed(),
      pressed !== undefined,
    );
    last = now;
    const message = status.dataset[state];
    if (message && message !== status.textContent) {
      status.textContent = message;
      // Let a story beat linger through the smaller tracking movements.
      if (state === 'bat' || state === 'pet' || state === 'doze')
        scene.dataset.moment = state;
      else if (scene.dataset.moment === 'doze') delete scene.dataset.moment;
    }
    draw(fixed());
    if (!fixed()) request();
  };
  const cancel = () => {
    const id = pressed;
    pressed = undefined;
    if (id !== undefined && field.hasPointerCapture(id))
      field.releasePointerCapture(id);
  };
  const sync = (hidden: boolean) => {
    suspended = hidden;
    cancelAnimationFrame(frame);
    last = frame = 0;
    toggle.hidden = still();
    toggle.toggleAttribute('data-still', paused);
    const label = paused ? toggle.dataset.resume : toggle.dataset.pause;
    toggle.setAttribute('aria-label', label ?? '');
    if (!hidden) tick(performance.now());
  };
  const resize = () => {
    const width = field.clientWidth || 1,
      height = field.clientHeight || 1;
    const W = (900 * width) / height;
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
  on(field, 'pointerup', release);
  on(field, 'pointercancel', release);
  on(field, 'lostpointercapture', release);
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
