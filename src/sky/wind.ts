import { bindDialog } from '@/browser/dialogs';
import { remember } from './memories';
import { listeners, onAbort } from '@/shared/listen';
import atlas from '@/shared/wind.webp?url&no-inline';
import type { Visit } from './experience';
import { verified } from './verified';
import { windArt } from './wind-art';
import type { soundControl } from './sound';

let cached: Blob | undefined;
export async function prepare(signal: AbortSignal) {
  signal.throwIfAborted();
  const [{ soundControl }, blob] = await Promise.all([
    import('./sound'),
    cached ??
      verified(
        atlas,
        'sha256-FfxVdTRvNIxrj+7MqIvBMfEEwApZKY6BpPILWrX/Wl0=',
        signal,
      ).then((r) => r.blob()),
  ]);
  signal.throwIfAborted();
  const ink = await createImageBitmap(blob);
  if (signal.aborted) {
    ink.close();
    signal.throwIfAborted();
  }
  cached = blob;
  onAbort(signal, () => {
    ink.close();
  });
  return { mount: (visit: Visit) => mount(visit, ink, soundControl) };
}
function mount(
  { signal, scene, dialog, still }: Visit,
  ink: ImageBitmap,
  control: typeof soundControl,
) {
  function need<T extends Element>(el: T | null): T {
    if (!el) throw Error('Incomplete scene');
    return el;
  }
  const find = (sel: string) => need(scene.querySelector<HTMLElement>(sel));
  const on = listeners(signal),
    field = find('.wind-field'),
    buttons = [...field.querySelectorAll('button')];
  const canvas = need(scene.querySelector<HTMLCanvasElement>('canvas')),
    c = canvas.getContext('2d', { alpha: false });
  if (!c) throw Error('Canvas unavailable');
  const art = windArt(c, ink, buttons),
    bells = art.bells;
  const card = need(scene.querySelector<HTMLDialogElement>('dialog')),
    sealCanvas = need(scene.querySelector<HTMLCanvasElement>('.wind-card canvas')),
    close = find('.wind-card button');
  const link = need(scene.querySelector<HTMLButtonElement>('.wind-song')),
    open = bindDialog(card, close, signal);
  const story = find('.wind-story'),
    motion = need(scene.querySelector<HTMLButtonElement>('.wind-motion'));
  const memories = [...scene.querySelectorAll<HTMLElement>('[data-memory]')];
  const sound = control(
    () => import('./wind-audio'),
    -1,
    signal,
    find('.wind-sound'),
    find('.wind-hear'),
    find('i'),
  );
  let active = -1,
    paused = false,
    hidden = true,
    frame = 0,
    last = 0;
  const fixed = () => paused || still();
  function draw(time = 0) {
    frame = 0;
    if (signal.aborted || hidden || !dialog.open || card.open) return;
    if (!last || time - last > 22) {
      art.paint(last ? Math.min(0.044, (time - last) / 1000) : 0, fixed());
      last = time;
    }
    if (!fixed()) frame = requestAnimationFrame(draw);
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
    motion.setAttribute('aria-pressed', String(!fixed()));
    draw();
  }
  function resize() {
    cancel();
    art.resize();
    draw();
  }
  on(motion, 'click', () => {
    paused = !paused;
    sync(hidden);
  });
  function play(i: number, d = 1, all = false) {
    active = all ? 5 : i;
    const memory = memories[active];
    if (!memory) return;
    const m = memory.dataset;
    for (const b of bells)
      b.button.setAttribute('aria-pressed', String(active === b.i));
    const again = memory.toggleAttribute('data-first');
    find('em').textContent = (again ? m.memory : m.again) ?? '';
    find('.wind-story span').textContent =
      (again ? (all ? story.dataset.leave : story.dataset.sweep) : m.hint) ?? '';
    link.hidden = false;
    find('b').textContent = m.title ?? '';
    art.strike(i, d, all);
    if (all) remember(2 /* Bell */);
    if (!frame) draw();
    sound.play(active, i);
  }
  on(link, 'click', () => {
    const m = memories[active]?.dataset;
    if (!m) return;
    sound.stop();
    cancel();
    find('h3').textContent = m.title ?? '';
    find('.wind-card div').textContent = m.jp ?? '';
    const seal = sealCanvas.getContext('2d');
    seal?.clearRect(0, 0, 200, 200);
    seal?.drawImage(ink, 22 + active * 144, 2394, 84, 84, 0, 0, 200, 200);
    const urls = [
      (m.yt ?? '') + '&t=' + (m.start ?? '') + 's',
      m.ref,
      m.spotify,
      m.apple,
      m.yt,
    ];
    find('.wind-card a').textContent = m.stamp ?? '';
    card.querySelectorAll('a').forEach((a, k) => {
      a.href = urls[k] ?? '';
    });
    open(link);
  });
  on(card, 'close', () => {
    if (!card.open) sync(hidden);
  });
  let pointer: number | undefined,
    x = 0,
    y = 0;
  const touched = new Set<number>();
  function release() {
    if (pointer !== undefined && field.hasPointerCapture(pointer))
      field.releasePointerCapture(pointer);
    pointer = undefined;
    touched.clear();
  }
  function touch(i: number, d: number) {
    if (touched.has(i)) return;
    touched.add(i);
    play(i, d, touched.size === 5);
  }
  function nearest(px: number, py: number) {
    let index = 0,
      best = Infinity;
    for (const b of bells) {
      const distance = Math.hypot(
        px - b.x,
        Math.max(0, b.y - b.s * 0.35 - py, py - b.y - b.s * (1.14 + 1.66 * b.len)),
      );
      if (distance < best) {
        index = b.i;
        best = distance;
      }
    }
    return index;
  }
  on(field, 'pointerdown', (e) => {
    if (pointer !== undefined || e.button !== 0) return;
    pointer = e.pointerId;
    field.setPointerCapture(pointer);
    const r = field.getBoundingClientRect();
    x = e.clientX - r.left;
    y = e.clientY - r.top;
    const i =
      e.target instanceof HTMLButtonElement ? buttons.indexOf(e.target) : nearest(x, y);
    touch(i, x < (bells[i]?.x ?? 0) ? 1 : -1);
  });
  function nudge(px: number, py: number, dx: number) {
    const b = bells[nearest(px, py)];
    if (b && !fixed() && Math.hypot(px - b.x, py - b.y) < 1.4 * b.s)
      b.v += Math.max(-0.08, Math.min(0.08, dx / 200));
  }
  function sweep(dx: number, dy: number, horizontal: boolean) {
    const steps = Math.min(70, Math.ceil(Math.hypot(dx, dy) / 12));
    for (let k = 1; k <= steps; k++) {
      const tx = x + (dx * k) / steps;
      const i = horizontal
        ? bells.reduce((a, b) => (Math.abs(tx - a.x) < Math.abs(tx - b.x) ? a : b)).i
        : nearest(tx, y + (dy * k) / steps);
      touch(i, dx < 0 ? -1 : 1);
    }
  }
  function brush(e: PointerEvent) {
    if (pointer !== undefined && e.pointerId !== pointer) return;
    const r = field.getBoundingClientRect(),
      px = e.clientX - r.left,
      py = e.clientY - r.top;
    const dx = px - x,
      dy = py - y;
    if (pointer === undefined) nudge(px, py, dx);
    else sweep(dx, dy, r.width < 0.8 * r.height && Math.abs(dx) > Math.abs(dy));
    x = px;
    y = py;
  }
  on(field, 'pointermove', brush);
  on(field, 'pointerup', brush);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    on(field, type, (e) => {
      if (e.pointerId === pointer) release();
    });
  on(window, 'blur', release);
  buttons.forEach((button, i) => {
    on(button, 'click', (e) => {
      if (!e.detail) play(i);
    });
    on(button, 'keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() === 'w') {
        if (!e.repeat) play(2, 1, true);
        return;
      }
      const j = [
        'Home',
        'End',
        'ArrowLeft',
        'ArrowUp',
        'ArrowRight',
        'ArrowDown',
      ].indexOf(e.key);
      if (j < 0) return;
      e.preventDefault();
      buttons[j < 2 ? 4 * j : (i + (j < 4 ? 4 : 1)) % 5]?.focus();
    });
  });
  onAbort(signal, () => {
    cancel();
    if (card.open) card.close();
    sealCanvas.width = sealCanvas.height = 1;
    art.release();
  });
  return { sync, resize, cancel, surface: field };
}
