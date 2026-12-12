import { listeners, onAbort } from '@/shared/listen';
import atlas from '@/shared/moonkeeper.webp?url&no-inline';
import type { Visit } from './experience';
import { context2D, sizeCanvas } from './starlight';
import { verified } from './verified';
import { keeper } from './moonkeeper-motion';
import { painter } from './moonkeeper-art';

let cached: Blob | undefined;

// Retain only the verified compressed ink between visits. A late decoder
// cannot hand a bitmap belonging to one opening to a subsequent visit.
export async function prepare(signal: AbortSignal) {
  signal.throwIfAborted();
  let blob = cached;
  if (!blob) {
    const response = await verified(
      atlas,
      'sha256-95Sq0rGKRnMX6Kw3/O5cFCw8EssKHALk3QnvbCh6EdY=',
      signal,
    );
    blob = await response.blob();
  }
  const art = await createImageBitmap(blob);
  if (signal.aborted) {
    art.close();
    signal.throwIfAborted();
  }
  cached = blob;
  onAbort(signal, () => {
    art.close();
  });
  return { mount: (visit: Visit) => mount(visit, art) };
}

function mount({ scene, signal, dialog, still }: Visit, art: ImageBitmap) {
  const field = scene.querySelector('canvas');
  const toggle = scene.querySelector('button');
  const status = scene.querySelector<HTMLElement>('[role=status]');
  const c = field && context2D(field);
  const mirror = context2D(document.createElement('canvas'));
  if (!field || !c || !toggle || !status || !mirror) throw new Error('Invalid scene');
  const model = keeper();
  const { sky } = model;
  const draw = painter(c, mirror, art, sky);
  const on = listeners(signal);
  let frame = 0,
    last = 0,
    paused = false,
    suspended = true;
  let press:
    { id: number; x: number; start: number; drag: boolean; orbit: boolean } | undefined;
  const fixed = () => paused || still();
  const paint = () => {
    draw();
    scene.toggleAttribute('data-night', model.playing);
    const label = status.dataset[sky.message] ?? '';
    if (label !== status.textContent) status.textContent = label;
  };
  const tick = (now: number) => {
    if (!dialog.open || signal.aborted || document.hidden) return;
    if (!last || now - last >= 15) {
      model.step(last ? Math.min(0.055, (now - last) / 1000) : 0);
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
    const w = field.clientWidth,
      h = field.clientHeight;
    if (!w || !h) return;
    cancel();
    model.resize((900 * w) / h);
    sizeCanvas(field, w, h, Math.min(devicePixelRatio, 2, Math.sqrt(638000 / w / h)));
    if (!suspended) paint();
  };
  const coords = (e: PointerEvent) => {
    const r = field.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width - 0.5) * sky.width,
      y = ((e.clientY - r.top) * 900) / r.height;
    const zone =
      Math.hypot(x, y - 318) < sky.radius * 1.08
        ? 1
        : Math.hypot(x, (y - 802) * 1.9) < sky.radius * 1.12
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
    if (Math.abs(dx) > 8) press.drag = true;
    if (press.orbit && press.drag) model.align(press.start + dx / sky.radius);
    else if (!press.orbit && !zone) model.guide(x, y);
    action();
  });
  on(field, 'pointerup', (e) => {
    if (press?.id !== e.pointerId) return;
    const { zone } = coords(e);
    if (zone && model.playing && !press.drag) model.call(zone);
    else if (press.orbit && (!press.drag || Math.abs(sky.target) < 0.275))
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
    const i = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.key);
    if (i >= 0) arrow(i, e.shiftKey);
    else if (e.key === 'Home') model.align(0, true);
    else if (e.key === 'Enter' || e.key === ' ') {
      if (e.repeat) return;
      if (e.key === 'Enter' && model.playing) model.call();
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
    field.width = field.height = mirror.canvas.width = mirror.canvas.height = 1;
  });
  sizeCanvas(mirror.canvas, 768, 256, 1);
  return { cancel, sync, resize, surface: field };
}
