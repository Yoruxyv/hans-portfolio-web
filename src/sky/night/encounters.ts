// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners } from '@/shared/listen';
import {
  at,
  curve,
  distance,
  pos,
  bezier,
  complete,
  type Flight,
  type Point,
  type SkyState,
  type Night,
} from './night-field';
import { makeBrush } from './night-brush';
import { makeRoutes } from './night-routes';
import { makeFlights } from './visitors/night-swallow';
import { visitors } from './night-visitors';
import { makeControls, labels } from './night-controls';
import { drawLinks } from './night-links';
export type EncounterLayer = ReturnType<typeof mountEncounters>;
/** Attach interactions to the existing starfield clock. Dispose with the host. */
export function mountEncounters(host: Night) {
  const lifetime = new AbortController();
  const dispose = () => {
    lifetime.abort();
  };
  host.signal.addEventListener('abort', dispose, { once: true });
  try {
    return createEncounters({ ...host, signal: lifetime.signal }, dispose);
  } catch (error) {
    dispose();
    throw error;
  }
}
function createEncounters(night: Night, dispose: () => void) {
  const { signal, context: ink, schedule, pointer, launchStar } = night;
  const view = night.read();
  const routes = makeRoutes(view);
  const { room, runway, choose, takeoff, replyRoute, origin, open: isFree } = routes;
  const controls = makeControls(night);
  const { air, blue, status } = controls;
  const brush = makeBrush(night);
  const on = listeners(signal);
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const contrast = matchMedia('(forced-colors: active)');
  const still = () => !view.enabled || contrast.matches;
  const fine = () => view.enabled && finePointer.matches && pointer.inside;
  const blocked = () =>
    document.hidden ||
    signal.aborted ||
    document.body.classList.contains('studio-open');
  const available = () => !blocked() && isFree();
  const { flight, shine, focusMark } = makeFlights(
    brush,
    view,
    pointer,
    room,
    runway,
    still,
    fine,
  );
  const state: SkyState = {
    wing: null,
    reply: null,
    anchor: null,
    pair: null,
    launchPoint: null,
    focus: null,
    dirty: true,
  };
  const guests = visitors(
    {
      night,
      controls,
      state,
      view,
      fine,
      still,
      room,
      isFree,
      blocked,
      featherSpot,
      updateTargets,
    },
    brush,
    touch,
  );
  const busy = (): boolean =>
    !!state.wing?.moving || !!state.reply?.moving || guests.visible();
  const expose = (el: HTMLElement, i: number) => {
    const text = labels[i] ?? '';
    if (el.getAttribute('aria-label') !== text) el.setAttribute('aria-label', text);
  };
  const announce = (i: number) => {
    if (!blocked()) status.textContent = labels[i] ?? '';
  };
  function unavailable() {
    air.hidden = blue.hidden = true;
    state.focus = null;
  }
  function featherSpot() {
    const { anchor } = state;
    if (!anchor) return null;
    return at(
      anchor.p.x + 0.32 * (pointer.offsetX - anchor.dx),
      anchor.p.y +
        0.32 * (pointer.offsetY - anchor.dy) -
        0.095 * (view.scrollOffset - anchor.scroll),
    );
  }
  let searchAfter = 0;
  function measure() {
    const { width, height } = view;
    Object.assign(view, night.read());
    guests.measure(routes.measure(), routes.ceiling);
    if (width !== view.width || Math.abs(height - view.height) > 155)
      state.wing = state.reply = state.anchor = state.pair = null;
    state.dirty = true;
  }
  function updateTargets() {
    if (!isFree()) {
      unavailable();
      return;
    }
    if (guests.visible()) {
      guests.exposeActive();
      return;
    }
    const p = featherSpot();
    const featherReady = !!p && room(p) >= 13;
    const dest = state.pair && pos(state.reply?.waiting ? state.pair.b : state.pair.a);
    const starlit =
      dest && room(dest) >= 12 && (!featherReady || distance(p, dest) > 49);
    if (!state.launchPoint || room(state.launchPoint) < 16)
      state.launchPoint = origin(state.pair);
    air.hidden = !(featherReady || state.launchPoint);
    blue.hidden = !starlit;
    expose(air, featherReady ? 1 : 0);
    expose(blue, state.reply?.waiting ? 3 : 2);
    if (state.focus?.hidden) state.focus = null;
  }
  function settleFlight() {
    if (!state.wing) return;
    if (state.wing.kind === 'flight') {
      state.wing.kind = 'feather';
      state.wing.moving = false;
      announce(4);
    } else if (state.wing.kind === 'together') {
      state.anchor = null;
      if (still()) {
        state.wing.kind = 'twins';
        state.wing.moving = false;
      } else state.wing = null;
      announce(5);
      complete('last-swallow');
    }
  }
  function settleLight() {
    if (!state.reply) return;
    if (state.reply.kind === 'across') {
      state.reply.kind = 'gold';
      state.reply.moving = false;
      state.reply.waiting = true;
      announce(6);
    } else if (state.reply.kind === 'back') {
      if (still()) {
        state.reply.kind = 'echo';
        state.reply.moving = false;
        state.reply.waiting = false;
      } else state.reply = null;
      announce(7);
      complete('answering-star');
    }
  }
  function finish() {
    guests.quiet();
    if (state.wing?.moving) settleFlight();
    if (state.reply?.moving) settleLight();
    state.dirty = true;
  }
  function carry(route: Flight) {
    if (busy()) return;
    const p = bezier(route.arc, 0.62);
    state.anchor = {
      p,
      dx: pointer.offsetX,
      dy: pointer.offsetY,
      scroll: view.scrollOffset,
    };
    state.wing = { ...route, kind: 'flight', born: view.elapsed, moving: true };
    if (still()) settleFlight();
    updateTargets();
    schedule();
  }
  function sendAt(p: Point) {
    if (!available() || busy()) return false;
    const rest = featherSpot();
    if (rest && room(rest) >= 13) return false;
    const route = takeoff(p);
    if (!route) return false;
    if (still() || launchStar(p.x, p.y, route.arc)) carry(route);
    return true;
  }
  function release() {
    if (!available() || busy() || state.wing?.kind !== 'feather') return;
    state.wing.kind = 'together';
    state.wing.moving = true;
    state.wing.born = view.elapsed;
    if (still()) settleFlight();
    updateTargets();
    schedule();
  }
  function answer() {
    if (!available() || !state.pair || busy()) return;
    const link = replyRoute(state.pair);
    if (!link) {
      state.pair = null;
      state.reply = null;
      state.dirty = true;
      schedule();
      return;
    }
    const returning = !!state.reply?.waiting;
    state.reply = {
      ...link,
      kind: returning ? 'back' : 'across',
      born: view.elapsed,
      moving: true,
      waiting: returning,
    };
    if (still()) settleLight();
    updateTargets();
    schedule();
  }
  function send() {
    guests.remember();
    if (!blocked() && isFree()) {
      const p =
        state.focus === air && state.launchPoint
          ? state.launchPoint
          : origin(state.pair);
      if (p && sendAt(p)) return true;
    }
    return launchStar();
  }
  function touch(x: number, y: number) {
    if (blocked() || room(at(x, y)) < 0) return false;
    if (guests.intercept(x, y)) return true;
    if (!available()) return false;
    const p = at(x, y),
      quill = featherSpot();
    if (quill && room(quill) >= 13 && distance(p, quill) < 29) {
      release();
      return true;
    }
    if (
      state.pair &&
      !blue.hidden &&
      distance(p, pos(state.reply?.waiting ? state.pair.b : state.pair.a)) < 25
    ) {
      answer();
      return true;
    }
    return sendAt(p);
  }
  on(air, 'click', () => {
    if (guests.visible()) {
      guests.invoke();
      return;
    }
    if (!available() || busy()) return;
    const f = featherSpot();
    if (f && room(f) >= 13) release();
    else send();
  });
  on(blue, 'click', answer);
  for (const el of [air, blue]) {
    on(el, 'focus', () => {
      state.focus = el;
      schedule();
    });
    on(el, 'blur', () => {
      if (state.focus === el) state.focus = null;
      schedule();
    });
    on(el, 'keydown', (e) => {
      if (guests.arrow(e)) return;
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const other = el === blue ? air : blue;
        if (!other.hidden) {
          e.preventDefault();
          other.focus({ preventScroll: true });
        }
      }
    });
  }
  on(document, 'keydown', (e) => {
    if (
      e.defaultPrevented ||
      !e.altKey ||
      !e.shiftKey ||
      e.metaKey ||
      e.ctrlKey ||
      e.repeat ||
      e.code !== 'KeyS' ||
      !available()
    )
      return;
    if (
      e.target instanceof Element &&
      e.target.closest('textarea,input,select,[contenteditable],dialog')
    )
      return;
    guests.remember();
    const dest = air.hidden ? blue : air;
    if (!dest.hidden) {
      e.preventDefault();
      dest.focus({ preventScroll: true });
    }
  });
  on(contrast, 'change', () => {
    finish();
    schedule();
  });

  function settle() {
    const { wing, reply } = state;
    if (
      wing?.moving &&
      view.elapsed - wing.born > (wing.kind === 'flight' ? 2.35 : 2.53)
    ) {
      settleFlight();
      state.dirty = true;
    }
    if (reply?.moving && view.elapsed - reply.born > 2.85) {
      settleLight();
      state.dirty = true;
    }
    if (!still() && (wing?.kind === 'twins' || reply?.kind === 'echo')) {
      if (wing?.kind === 'twins') state.wing = null;
      if (reply?.kind === 'echo') state.reply = null;
      state.dirty = true;
    }
  }
  function refresh() {
    const { pair, reply } = state;
    if (!state.dirty && view.elapsed < searchAfter) return;
    const invalid =
      !pair ||
      room(pos(pair.a)) < 14 ||
      room(pos(pair.b)) < 14 ||
      distance(pos(pair.a), pos(pair.b)) > 437 ||
      runway(curve(pos(pair.a), pos(pair.b), 0)) < 6;
    if (invalid && !reply?.moving) {
      state.pair = view.rolling ? null : choose();
      state.reply = null;
    }
    if (view.rolling) {
      unavailable();
      state.dirty = true;
      return;
    }
    if (!state.focus && state.dirty) state.launchPoint = null;
    state.dirty = false;
    searchAfter = view.elapsed + (state.pair ? 1.35 : 2.8);
    updateTargets();
  }
  function draw() {
    const { wing, reply, focus, pair, launchPoint } = state;
    if (!pair && !wing && !focus) return;
    ink.save();
    ink.lineCap = 'round';
    ink.lineJoin = 'round';
    if (wing?.moving || reply?.moving || (still() && (wing || reply))) routes.clip(ink);
    if (!blue.hidden && !view.rolling && (!wing?.moving || focus === blue))
      shine(pair, reply, focus === blue);
    const feather = featherSpot();
    flight(wing, feather, focus === air);
    if (focus === air && launchPoint && (!feather || room(feather) < 13)) {
      brush.glow(launchPoint.x, launchPoint.y, 22, true, 1);
      focusMark(launchPoint);
    }
    ink.restore();
  }
  function paint() {
    Object.assign(view, night.read());
    settle();
    if (!view.rolling) guests.pressArc();
    if (guests.tick()) return;
    if (!isFree()) {
      guests.invite();
      unavailable();
      return;
    }
    refresh();
    guests.invite();
    draw();
  }
  function links() {
    if (!busy()) drawLinks(night);
  }
  return { paint, measure, send, busy, finish, dispose, links };
}
