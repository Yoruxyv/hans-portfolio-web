import { bindDialog } from '@/browser/dialogs';
import { listeners, onAbort } from '@/shared/listen';
import type { Visit } from './experience';
import type { soundControl } from './sound';
import { carriage } from './train-art';
import { remember, progress, write } from './memories';
import { clamp, type Stop, type View } from './train-paint';

export async function prepare(signal: AbortSignal) {
  signal.throwIfAborted();
  const { soundControl } = await import('./sound');
  return { mount: (visit: Visit) => mount(visit, soundControl) };
}
function need<T extends Element>(el: T | null) {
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

function mount({ signal, scene, dialog, still }: Visit, control: typeof soundControl) {
  const on = listeners(signal);
  const find = (sel: string) => need(scene.querySelector<HTMLElement>(sel));
  const glass = need(scene.querySelector<HTMLCanvasElement>('.train-field'));
  const context = glass.getContext('2d', { alpha: false });
  if (!context) throw Error('Canvas unavailable');
  const c = context;
  const card = need(scene.querySelector('dialog'));
  const ticket = need(scene.querySelector<HTMLButtonElement>('.train-ticket'));
  const seal = need(card.querySelector('canvas'));
  const motion = need(scene.querySelector<HTMLButtonElement>('.train-motion'));
  const hear = find('.train-hear');
  const guide = find('.train-guide span'),
    memory = find('em');
  const open = bindDialog(card, find('.train-card button'), signal);
  const stops = [...scene.querySelectorAll<HTMLElement>('[data-memory]')];
  const sound = control(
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
  let art: ReturnType<typeof carriage> | undefined, down: number | undefined;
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
  function release() {
    const id = down;
    down = undefined;
    if (id !== undefined && glass.hasPointerCapture(id))
      glass.releasePointerCapture(id);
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
  for (const canvas of backgrounds)
    backing.observe(canvas, { attributeFilter: ['width', 'height'] });
  function resize() {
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
    art?.release();
    art = carriage(c, { W, H, D, U: Math.min(H / 650, W / 645) }, active);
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
  on(glass, 'pointermove', (e) => {
    if (!art || down !== e.pointerId) return;
    art.move(point(glass, e, art.view));
    if (!running()) art.draw();
  });
  on(glass, 'pointerup', (e) => {
    if (!art || down !== e.pointerId) return;
    art.move(point(glass, e, art.view));
    down = undefined;
    if (glass.hasPointerCapture(e.pointerId)) glass.releasePointerCapture(e.pointerId);
    fly();
  });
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
    art?.release();
    art = undefined;
    glass.width = glass.height = seal.width = seal.height = 1;
  });
  return { sync, cancel, resize, surface: scene };
}
