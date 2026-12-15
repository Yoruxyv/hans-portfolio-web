// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';
import type { Visit } from '@/sky/experience/experience';
import { progress, write, fallback } from '@/sky/core/memories';
import { binding } from './binding';
import { cue } from '@/sky/audio/cues';

// Keep the reader’s place between openings, only in this document.
let bookmark = 0;
const figures = 'I II III IV V VI VII VIII IX X XI XII XIII XIV'.split(' ');

function find<T extends Element = HTMLElement>(
  root: ParentNode,
  selector: string,
  type?: new () => T,
): T {
  const node = root.querySelector<T>(selector);
  if (!node || (type && !(node instanceof type))) throw Error('Incomplete folio');
  return node;
}
function animate(
  book: HTMLElement,
  fold: HTMLElement,
  opening: boolean,
  backwards: boolean,
  wide: boolean,
) {
  const duration = opening ? 890 : 680;
  const options: KeyframeAnimationOptions = {
    duration,
    easing: 'cubic-bezier(.33,.07,.17,1)',
    fill: 'both',
    direction: backwards ? 'reverse' : 'normal',
  };
  fold.style.setProperty('--speed', String(duration) + 'ms');
  const motion = fold.animate(
    [
      { transform: 'rotateY(0)' },
      { transform: 'rotateY(-72deg) skewY(-2.3deg) scaleX(.97)', offset: 0.41 },
      { transform: 'rotateY(-114deg) skewY(2deg) scaleX(.97)', offset: 0.62 },
      { transform: 'rotateY(-180deg)' },
    ],
    options,
  );
  const shift =
    opening && wide
      ? book.animate(
          [{ transform: 'translateX(-25%)' }, { transform: 'translateX(0)' }],
          options,
        )
      : undefined;
  return {
    motion,
    clear() {
      motion.cancel();
      shift?.cancel();
    },
  };
}

/**
 * Open the cloned book at its cover and clear the opener's first-discovery cue.
 * The bookmark is shared within this document. Only a visible page render
 * can mark a memory read. Abort cancels the turn and closes nested dialogs.
 * @throws If required folio markup or a requested entry is missing.
 */
export function mount({ scene, dialog, opener, signal, still }: Visit) {
  opener.classList.remove('first');
  const on = listeners(signal);
  const el = (name: string) => find(scene, '.fa-' + name);
  const btn = (name: string) => find(scene, '.fa-' + name, HTMLButtonElement);
  const list = find<HTMLDialogElement>(scene, '.fa-list');
  const confirm = find<HTMLDialogElement>(scene, '.fa-confirm');
  const { content } = find<HTMLTemplateElement>(scene, 'template');
  const entries = [...list.querySelectorAll<HTMLButtonElement>('[data-icon]')];
  const book = el('book'),
    cover = btn('open'),
    begin = btn('begin'),
    index = btn('index'),
    prev = btn('prev'),
    next = btn('next'),
    note = el('note');
  const mobile = matchMedia('(max-width:799px)');
  const labels = [scene.dataset.empty, scene.dataset.new, scene.dataset.read];
  let current = -1,
    moving: ReturnType<typeof animate> | undefined;
  let start: Touch | undefined;
  el('defs').insertAdjacentHTML('beforeend', binding);
  let pages = progress();
  const state = (i: number) => Number(pages[i]);
  const available = (i: number) => i !== 5 || !!state(0);
  if (!available(bookmark)) bookmark = 0;
  const neighbor = (step: number) =>
    current < 0 ? bookmark : current + step * (available(current + step) ? 1 : 2);
  function leaf(i: number, left = false) {
    const page = find(content, i < 0 ? '.fa-front' : '.fa-leaf').cloneNode(true);
    if (!(page instanceof HTMLElement)) throw Error('Incomplete folio');
    if (i < 0) return page;
    const entry = entries[i];
    if (!entry) throw Error('Missing page');
    const data = entry.dataset;
    const text = (selector: string, value: string | undefined) => {
      find(page, selector).textContent = value ?? '';
    };
    const level = state(i);
    page.classList.toggle('locked', !level);
    if (left) {
      page.classList.add('left');
      find(page, 'section').remove();
      find(page, 'svg').setAttribute('viewBox', '120 92 600 714');
    } else {
      if (mobile.matches)
        find(page, '.fa-paper use:last-child').setAttribute(
          'transform',
          'translate(320 41) scale(.75 .62)',
        );
      const first = find(entry, 'span').textContent,
        last = find(entry, 'i').textContent;
      const longest = Math.max(first.length, last.length);
      page.style.setProperty('--size', String(Math.min(13, 135 / longest)) + 'cqw');
      text('.fa-title span', first);
      text('.fa-title i', last);
      text('.fa-status', labels[level]);
      text('.fa-text', level ? data.prose : data.clue);
      text('.fa-number', figures[i]);
    }
    if (left || mobile.matches) {
      find(page, '.fa-icon use').setAttribute('href', '#fa-' + (data.icon ?? ''));
      text('small span', figures[i]);
      text('figcaption i', data.name);
    } else find(page, 'figure').remove();
    return page;
  }
  function controls() {
    const shut = current < 0;
    cover.hidden = begin.hidden = !shut;
    prev.hidden = index.hidden = next.hidden = shut;
    next.disabled = current === entries.length - 1;
    let stars = '';
    entries.forEach((entry, i) => {
      entry.hidden = !available(i);
      const level = state(i);
      entry.toggleAttribute('aria-current', i === current);
      if (i === current) entry.setAttribute('aria-current', 'page');
      const mark = ['○', '✧', '✦'][level] ?? '○';
      find(entry, 'b').textContent = mark;
      find(entry, 'small').textContent = ', ' + (labels[level] ?? '');
      if (!entry.hidden) stars += i === current ? '◉' : mark;
    });
    find(index, 'span').textContent = stars;
  }
  function render() {
    pages = progress();
    book.classList.toggle('closed', current < 0);
    book.classList.remove('hinging');
    book.replaceChildren();
    if (current >= 0 && !mobile.matches) book.append(leaf(current, true));
    book.append(leaf(current));
    controls();
    const entry = entries[current];
    el('spoken').textContent = entry
      ? [
          entry.dataset.name,
          entry.textContent,
          find(book, '.fa-text').textContent,
        ].join('. ')
      : '';
    if (
      entry &&
      !document.hidden &&
      dialog.open &&
      !list.open &&
      state(current) === 1
    ) {
      book.firstElementChild?.classList.add('fresh');
      pages = pages.slice(0, current) + '2' + pages.slice(current + 1);
      write(pages);
    }
  }
  /**
   * Stage both sides of the fold without marking the destination as read.
   * The cover precedes page zero and has index -1.
   */
  function startTurn(to: number) {
    const a = Math.min(current, to),
      b = Math.max(current, to),
      wide = !mobile.matches;
    book.classList.remove('closed');
    book.classList.toggle('hinging', a < 0);
    book.replaceChildren(leaf(b));
    if (wide && a >= 0) book.prepend(leaf(a, true));
    const fold = document.createElement('div');
    fold.className = 'fa-turn';
    fold.append(leaf(a));
    if (wide) {
      const back = leaf(b, true);
      back.classList.add('fa-back');
      fold.append(back);
    }
    book.append(fold);
    return animate(book, fold, a < 0, current === b, wide);
  }
  const active = () => !signal.aborted && dialog.open;
  function soundTurn(to: number) {
    if (to < 0) return;
    if (current < 0) cue?.('cover', signal);
    else cue?.(to > current ? 'next' : 'back', signal);
  }
  async function turn(to: number) {
    if (moving || to === current || to < -1 || to >= entries.length || !dialog.open)
      return;
    soundTurn(to);
    if (!still()) {
      moving = startTurn(to);
      const finished = await moving.motion.finished.catch(() => undefined);
      moving.clear();
      moving = undefined;
      if (!finished) {
        if (active()) render();
        return;
      }
    }
    if (!active()) return;
    const opening = current === -1;
    current = to;
    if (to >= 0) bookmark = to;
    render();
    if (to < 0) cover.focus();
    else if (opening || next.disabled) index.focus();
  }
  const go = (n: number) => {
    turn(n).catch(() => {
      dialog.close();
    });
  };
  const forward = () => {
    go(neighbor(1));
  };
  const backward = () => {
    if (current >= 0) go(neighbor(-1));
  };
  for (const button of [cover, begin, next]) on(button, 'click', forward);
  on(prev, 'click', backward);
  on(index, 'click', () => {
    if (moving) return;
    pages = progress();
    controls();
    note.textContent =
      (fallback !== undefined ? note.dataset.temporary : note.dataset.local) ?? '';
    list.showModal();
  });
  on(btn('back'), 'click', () => {
    list.close();
  });
  entries.forEach((entry, i) => {
    on(entry, 'click', () => {
      list.close();
      go(i);
    });
  });
  on(btn('reset'), 'click', () => {
    confirm.showModal();
  });
  on(btn('cancel'), 'click', () => {
    confirm.close();
  });
  on(btn('erase'), 'click', () => {
    write();
    note.textContent =
      (fallback !== undefined ? note.dataset.temporary : note.dataset.done) ?? '';
    confirm.close();
    current = -1;
    bookmark = 0;
    render();
  });
  on(list, 'close', () => {
    if (current < 0 && dialog.open) cover.focus();
  });
  on(dialog, 'keydown', (e) => {
    if (list.open || e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key;
    if (key === 'ArrowLeft') backward();
    else if (key === 'ArrowRight') forward();
    else if (key === 'Home') go(0);
    else if (key === 'End') go(entries.length - 1);
    else return;
    e.preventDefault();
  });
  const stage = el('stage');
  on(
    stage,
    'touchstart',
    (e) => {
      start = e.touches.length === 1 ? e.touches[0] : undefined;
    },
    { passive: true },
  );
  on(
    stage,
    'touchend',
    (e) => {
      const p = e.changedTouches[0];
      if (!start || !p) return;
      const x = p.clientX - start.clientX,
        y = p.clientY - start.clientY;
      start = undefined;
      if (Math.abs(x) > Math.max(45, 1.4 * Math.abs(y))) {
        e.preventDefault();
        if (x < 0) forward();
        else backward();
      }
    },
    { passive: false },
  );
  on(stage, 'click', (e) => {
    if (current < 0 || (e.target instanceof Node && cover.contains(e.target))) return;
    const box = stage.getBoundingClientRect(),
      x = (e.clientX - box.left) / box.width;
    if (x < 0.12) backward();
    if (x > 0.88) forward();
  });
  const cancel = () => {
    start = undefined;
    moving?.motion.cancel();
  };
  on(stage, 'touchcancel', cancel);
  on(window, 'storage', () => {
    if (!moving) {
      pages = progress();
      if (!available(current)) current = 0;
      if (!available(bookmark)) bookmark = 0;
      render();
    }
  });
  on(mobile, 'change', () => {
    if (!moving) render();
  });
  onAbort(signal, () => {
    cancel();
    confirm.close();
    list.close();
  });
  render();
  cover.focus({ preventScroll: true });
  return {
    cancel,
    resize() {},
    sync(hidden: boolean) {
      if (still()) cancel();
      if (!hidden && !moving && current >= 0 && state(current) === 1) render();
    },
  };
}
