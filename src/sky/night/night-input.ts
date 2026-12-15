// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners } from '@/shared/listen';
import { distance, type Point, type Environment } from './night-field';

type Press = Point & { time: number; id: number; caught: boolean };
type Actions = {
  tap: (x: number, y: number) => boolean;
  hit: (x: number, y: number) => boolean;
  summon: () => void;
};
/** Route input through the current encounter state and host lifetime. */
export function bindSkyInput(env: Environment, actions: Actions) {
  const { night, room, blocked } = env;
  const { signal, launchStar } = night;
  const on = listeners(signal);
  const passive = { passive: true };
  let press: Press | null = null;
  let ghost: (Point & { time: number }) | null = null;
  let cancelled = false;
  const cancel = () => {
    press = null;
    cancelled = true;
  };
  const { excluded } = night;
  const selected = () => !!getSelection()?.toString().trim();
  const point = (e: MouseEvent) => ({ x: e.clientX, y: e.clientY });
  on(
    document,
    'pointerdown',
    (e) => {
      ghost = null;
      cancel();
      if (!e.isPrimary || e.button !== 0 || blocked() || excluded(e.target)) return;
      const p = point(e);
      cancelled = false;
      press = {
        ...p,
        id: e.pointerId,
        time: performance.now(),
        caught: actions.hit(p.x, p.y),
      };
    },
    passive,
  );
  on(
    document,
    'pointermove',
    (e) => {
      if (press && distance(press, point(e)) > 12) cancel();
    },
    passive,
  );
  on(window, 'scroll', cancel, passive);
  on(window, 'blur', cancel);
  on(document, 'pointercancel', cancel, passive);
  function deliver(p: Point) {
    if (!actions.tap(p.x, p.y)) launchStar(p.x, p.y);
  }
  function release(e: PointerEvent) {
    const start = press;
    press = null;
    if (
      !start ||
      start.id !== e.pointerId ||
      distance(start, point(e)) > 12 ||
      blocked() ||
      selected()
    ) {
      cancel();
      return;
    }
    if (
      e.defaultPrevented ||
      excluded(document.elementFromPoint(e.clientX, e.clientY))
    ) {
      cancel();
      return;
    }
    const time = performance.now();
    if (time - start.time >= 560) {
      cancel();
      if (room(start) >= 8 && distance(start, point(e)) <= 10) actions.summon();
    } else if (e.pointerType === 'touch') {
      // WebKit may omit the click on plain sky. Ignore only the matching compatibility event.
      ghost = { ...point(e), time };
      deliver(ghost);
    }
  }
  on(document, 'pointerup', release, passive);
  on(
    document,
    'click',
    (e) => {
      const duplicate =
        ghost && performance.now() - ghost.time < 800 && distance(ghost, point(e)) < 18;
      ghost = null;
      if (duplicate || cancelled || e.defaultPrevented || e.button !== 0 || !e.detail)
        return;
      if (!blocked() && !selected() && !excluded(e.target)) deliver(point(e));
    },
    passive,
  );
  return {
    cancel,
    get press() {
      return press;
    },
  };
}
