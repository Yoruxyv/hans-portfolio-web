// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners } from '@/shared/listen';
import type { Brush } from './night-brush';
import {
  at,
  clamp,
  spot,
  pos,
  distance,
  complete,
  travelers,
  type Point,
  type Star,
  type Environment,
  type Block,
} from './night-field';
import { openings, type Opening } from './night-openings';
import { planetLayer } from './visitors/night-planet';
import { makeCue, words, extra, starNames } from './night-controls';
import { place, painter, type Encounter, type Request } from './night-travel';
import { bindSkyInput } from './night-input';
import { remember as record } from '@/sky/core/memories';
import { cue as playCue } from '@/sky/audio/cues';
const { sin, cos, PI } = Math;
/** Coordinate traveller input and drawing against the shared encounter environment. */
export function visitors(
  env: Environment,
  brush: Brush,
  tap: (x: number, y: number) => boolean,
) {
  const {
    state,
    night,
    view,
    room,
    blocked,
    still,
    fine,
    featherSpot,
    isFree,
    updateTargets,
  } = env;
  const { pointer, signal, schedule } = night;
  const { air, blue, status } = env.controls;
  const { ink, layerAt, oval, glow, dot, diamond, stroke } = brush;
  const draw = painter(brush);
  const planet = planetLayer(night);
  const space = openings(view);
  const { best, boxFor } = space;
  const { cue, nameCue, showCue } = makeCue(signal);
  const on = listeners(signal),
    passive = { passive: true };
  const input = bindSkyInput(env, {
    tap,
    hit,
    summon: () => {
      call((queued?.i ?? last) + 1, 'called');
    },
  });
  let live: Encounter | null = null,
    queued: Request | null = null,
    last = -1,
    round = 0;
  let missed: number | null = null,
    offered: Opening | null = null,
    check = true;
  let clock = 0,
    previous = 0,
    due = 1.22,
    invite = 0,
    cueOver = false,
    overArt = false,
    cuePress = false;
  function label() {
    if (!live) return '';
    return (
      (live.i > 3 ? extra : words)[(live.i % 4) * 2 + (live.action !== null ? 1 : 0)] ??
      ''
    );
  }
  const visible = () => !!live?.drawn;
  const ready = () => !blocked() && (isFree() || visible() || !!offered);
  const focused = () => document.activeElement === cue || state.focus === air;
  const setCursor = (on: boolean) => {
    if (on === overArt) return;
    overArt = on;
    document.body.classList.toggle('sky-art-hover', on);
  };
  function hide() {
    if (!cue.hidden) cue.hidden = true;
    cueOver = cuePress = false;
  }
  on(cue, 'focus', () => {
    schedule();
  });
  on(cue, 'blur', () => {
    cuePress = false;
    schedule();
  });
  on(cue, 'pointerenter', (e) => {
    cueOver = e.pointerType !== 'touch';
    schedule();
  });
  on(cue, 'pointerleave', () => {
    cueOver = false;
    schedule();
  });
  on(cue, 'pointerdown', () => {
    cuePress = true;
  });
  on(
    document,
    'pointerup',
    () => {
      cuePress = false;
    },
    passive,
  );
  on(
    document,
    'pointercancel',
    () => {
      cuePress = false;
    },
    passive,
  );
  on(cue, 'keydown', (e) => {
    if (
      !arrow(e) &&
      ['ArrowLeft', 'ArrowRight'].includes(e.key) &&
      !live &&
      !e.altKey &&
      !e.metaKey &&
      !e.ctrlKey
    ) {
      e.preventDefault();
      call(last + (e.key === 'ArrowRight' ? 1 : -1), 'cue');
    }
  });
  on(cue, 'click', () => {
    if (blocked() || cue.hidden) return;
    if (visible()) invoke();
    else call(missed ?? (last + 1) % travelers.length, 'cue');
  });
  signal.addEventListener(
    'abort',
    () => {
      setCursor(false);
    },
    { once: true },
  );

  function clear(kind = 'skip') {
    if (!live) return;
    const i = live.i;
    planet.clear();
    live = null;
    missed = kind === 'miss' ? i : null;
    invite = clock + (kind === 'skip' ? 0 : 12);
    due = clock + (kind === 'miss' ? 27 : 43);
    night.defer();
    check = state.dirty = true;
    setCursor(false);
    if (kind === 'skip') hide();
    air.tabIndex = 0;
  }
  function dismiss() {
    queued = null;
    if (live) {
      clear();
      updateTargets();
      schedule();
    }
  }
  function remember() {
    dismiss();
    due = clock + 34;
    invite = 0;
    hide();
  }
  function quiet() {
    input.cancel();
    cuePress = false;
    if (blocked()) {
      planet.clear();
      hide();
      setCursor(false);
    }
  }
  function exposeActive() {
    if (!live) return;
    air.hidden = false;
    blue.hidden = true;
    nameCue(label());
    air.tabIndex = cue.hidden ? 0 : -1;
    if (air.getAttribute('aria-label') !== label())
      air.setAttribute('aria-label', label());
    if (live.mode === 'keys') {
      live.mode = 'called';
      if (document.activeElement !== air) air.focus({ preventScroll: true });
      else status.textContent = label();
    }
  }
  function call(i: number, mode: Request['mode']) {
    if (!ready()) return;
    if (live) clear(mode === 'cue' ? 'pass' : 'skip');
    queued = { i: (i + travelers.length) % travelers.length, mode };
    check = true;
    state.dirty = true;
    if (mode === 'keys' && !best(queued.i)) status.textContent = words[9];
    schedule();
  }
  function invoke() {
    if (!live?.drawn || blocked() || live.leaving !== null) return;
    if (live.action === null) {
      live.action = live.age;
      live.mode = 'called';
      live.resting = 0;
      exposeActive();
      status.textContent = label();
      const discovery = travelers[live.i];
      if (discovery) complete(discovery);
    } else {
      finishVisit(live);
    }
    schedule();
  }
  function finishVisit(visitor: Encounter) {
    if (travelers[visitor.i] === 'letter-to-the-stars') {
      playCue?.('letter-to-the-stars');
      record(9 /* Letter */);
    }
    if (still()) {
      clear('met');
      updateTargets();
    } else {
      visitor.leaving = visitor.age;
      exposeActive();
    }
  }
  function hit(x: number, y: number) {
    if (
      !visible() ||
      !live?.p ||
      !live.rect ||
      x < live.rect.x ||
      y < live.rect.y ||
      x > live.rect.x + live.rect.w ||
      y > live.rect.y + live.rect.h
    )
      return false;
    const size = live.scale;
    const offset = (x - live.p.x) / size,
      dy = (y - live.p.y) / size;
    const open = live.action !== null;
    switch (live.i) {
      case 0:
        return Math.abs(offset) < 92 && Math.abs(dy) < Math.max(43, 25 / size);
      case 1:
        return (
          Math.abs(offset) < (open ? Math.max(106 / size, 106) : 56) &&
          Math.abs(dy) < Math.max(34, 24 / size)
        );
      case 2:
        return (
          offset > -(open ? 46 : 154) &&
          offset < 46 &&
          Math.abs(dy) < Math.max(23 / size, open ? 46 : 36)
        );
      case 4:
        return offset > -115 && offset < 45 && Math.abs(dy) < 48;
      case 5:
        return offset > -105 && offset < 44 && Math.abs(dy) < 45;
      case 3:
        return offset > -74 && offset < 50 && Math.abs(dy) < 51;
    }
    return false;
  }
  function intercept(x: number, y: number) {
    if (hit(x, y)) {
      invoke();
      return true;
    }
    if (input.press?.caught) return true;
    if (live || queued) dismiss();
    invite = 0;
    hide();
    due = clock + 39;
    return false;
  }

  function pressArc() {
    const { press } = input;
    if (!press || still()) return;
    const q = clamp((performance.now() - press.time - 130) / 430, 0, 1);
    if (q <= 0) return;
    ink.save();
    const r = Math.min(21, room(press) - 1);
    if (r > 5) {
      ink.beginPath();
      ink.arc(press.x, press.y, r, -PI / 2, 2 * PI * q - PI / 2);
      stroke('#ffe3a0', 1.7);
      const f = spot(press, r, q * PI * 2 - PI / 2);
      glow(f.x, f.y, 11, true, 0.86);
    }
    ink.restore();
  }
  on(document, 'keydown', (e) => {
    if (
      e.defaultPrevented ||
      e.repeat ||
      !ready() ||
      e.ctrlKey ||
      e.metaKey ||
      (e.target instanceof Element &&
        e.target.closest('textarea,input,select,[contenteditable],dialog'))
    )
      return;
    if (
      e.code === 'KeyV' &&
      ((e.altKey && e.shiftKey) ||
        (!e.altKey && (e.target === air || e.target === blue)))
    ) {
      e.preventDefault();
      call((queued?.i ?? last) + 1, 'keys');
    } else if (e.key === 'Escape' && (queued || live)) {
      dismiss();
    }
  });
  function arrow(e: KeyboardEvent) {
    if (
      !visible() ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey ||
      !['ArrowRight', 'ArrowLeft'].includes(e.key)
    )
      return false;
    e.preventDefault();
    call(last + (e.key === 'ArrowRight' ? 1 : -1), e.target === cue ? 'cue' : 'keys');
    return true;
  }
  air.setAttribute('aria-keyshortcuts', 'Alt+Shift+S Alt+Shift+V');
  air.setAttribute('aria-description', words[8]);
  blue.setAttribute('aria-description', words[10]);
  function start(item: Request, rect: Opening) {
    if (item.mode === 'auto' && missed === null) round++;
    last = item.i;
    missed = null;
    live = {
      ...item,
      age: 0,
      travel: 0,
      resting: 0,
      action: null,
      leaving: null,
      p: null,
      key: rect.key,
      rect,
      drawn: true,
      arrival: 0,
      scale: rect.s,
      lean: 0,
      auto: item.mode === 'auto',
      grace: 0,
    };

    if (state.focus === blue && item.mode !== 'keys') blue.blur();
    exposeActive();
    if (item.mode === 'called') status.textContent = label();
    queued = null;
    check = false;
    invite = 0;
  }
  function park() {
    if (!live?.drawn) return;
    planet.clear();
    live.drawn = false;
    live.rect = null;
    live.lean = 0;

    hide();
    setCursor(false);
    air.tabIndex = 0;
    state.dirty = true;
  }
  function project(g: Encounter) {
    const { lanes, dy } = space;
    const old = lanes.find((l) => l.key === g.key);
    const same = old && boxFor(old, g.i);
    // A little of the original opening still in view takes precedence over
    // a newly available gap. Never chase the highest scoring gap on scroll.
    if (same && same.h > 10 && same.full >= (g.i === 1 ? 0.7 : 0.42)) {
      if (!g.drawn) {
        if (same.h < 24) return;
        g.drawn = true;
        g.arrival = 0;
        g.scale = same.s;
        exposeActive();
      }
      g.rect = same;
      return;
    }
    park();
    if (g.leaving !== null) return;
    const next = best(g.i);
    if (!next) return;
    // In a new opening, come back into view from the direction of travel.
    // Preserve the flight, wing beat, ring turn, letter and all local clocks.
    g.key = next.key;
    g.rect = next;
    g.drawn = true;
    g.arrival = 0;
    g.scale = next.s;
    g.lean = Math.sign(dy) * Math.min(17, next.h * 0.17);
    g.grace = Math.max(g.grace, 3);
    exposeActive();
  }

  // Follow a single existing star. Retain the choice as the sky drifts. In a
  // sparse opening the glimmer can lean inward to keep its tap area clear.
  let hostStar: Star | null = null;
  function pickStar(box: Opening) {
    const kept = hostStar && retainedCenter(hostStar, box);
    if (kept) return kept;
    return findHost(box);
  }
  function free(p: Point) {
    const { launchPoint, pair } = state;
    return (
      (!pair || distance(p, pos(pair.a)) > 50) &&
      (!launchPoint || distance(p, launchPoint) > 38)
    );
  }
  function fit(p: Point, box: Opening) {
    return at(
      clamp(p.x, box.x + 23, box.x + box.w - 23),
      clamp(p.y, box.y + 23, box.y + box.h - 23),
    );
  }
  function retainedCenter(star: Star, box: Opening) {
    if (!view.stars.includes(star)) return null;
    const p = pos(star);
    const center = fit(p, box);
    return distance(p, center) < 13 && free(center) ? center : null;
  }
  function findHost(box: Opening) {
    const { stars, width } = view;
    const { pair } = state;
    let chosen = null,
      bestScore = -Infinity;
    hostStar = null;
    for (const star of stars) {
      if (star === pair?.a || star === pair?.b) continue;
      const p = pos(star),
        center = fit(p, box);
      if (!free(center)) continue;
      const score =
        star.radius * 7 +
        (star.color === 0 ? 8 : 0) -
        distance(p, center) * 4 -
        Math.abs(center.x - width * 0.48) * 0.025 -
        Math.abs(center.y - box.center) * 0.09;
      if (score > bestScore) {
        bestScore = score;
        hostStar = star;
        chosen = center;
      }
    }
    return chosen;
  }
  function offer(box: Opening | null) {
    const { wing, reply, anchor } = state;
    if (
      !box ||
      wing?.moving ||
      reply?.moving ||
      view.shooting ||
      blocked() ||
      state.focus ||
      queued ||
      live ||
      anchor ||
      reply?.waiting
    ) {
      hide();
      return;
    }
    const p = pickStar(box);
    if (!p) {
      hide();
      return;
    }
    showCue(box, p, starNames[missed !== null ? 2 : last >= 0 ? 1 : 0], true);
    const near = cueOver || cuePress || document.activeElement === cue;
    const lift = still() ? 0.65 : Math.pow(0.5 + 0.5 * cos((clock - invite) * 2.4), 3);
    const beat = near ? 1 : lift;
    const radius = 7 + beat * 3 + (near ? 2 : 0);
    layerAt(p.x, p.y, 0, 1, 1, () => {
      glow(0, 0, 18 + 4 * beat, true, 0.7 + 0.26 * beat, true);
      diamond(0, 0, radius, '#ffe3a1');
      dot(0, 0, 1.85, '#fffce0');
      // Two fine strokes echo the tilt of the planet's rings.
      ink.lineCap = 'round';
      const angle = still() ? 0 : 0.16 * sin(view.elapsed * 1.4);
      const color = near ? '#ffdf8e' : clock < invite ? '#ffda89c9' : '#f8d3888a';
      for (const a of [0, PI])
        oval(
          0,
          0,
          14 + beat * 2,
          6 + beat,
          -0.4,
          color,
          near ? 1.35 : 1,
          a + 0.21 + angle,
          a + 2.48 + angle,
        );
    });
  }

  function canAppear(rapid: boolean) {
    if (
      queued ||
      still() ||
      input.press ||
      state.focus ||
      cuePress ||
      cueOver ||
      document.activeElement === cue
    )
      return false;
    const f = featherSpot();
    return clock >= due && !rapid && !(f && room(f) > 12) && !state.reply?.waiting;
  }
  function arrive(dt: number, rapid: boolean) {
    if (space.lanes.length && !rapid) clock += dt;
    if (view.shooting || state.wing?.moving || state.reply?.moving) return;
    if (!queued && !canAppear(rapid)) return;
    const item: Request = queued ?? {
      i: missed ?? [0, 1, 3, 0, 2][round % 5] ?? 0,
      mode: 'auto',
    };
    const rect = best(item.i);
    if (rect) start(item, rect);
    else if (!queued) due = clock + 0.3;
  }
  function advance(g: Encounter, dt: number, rapid: boolean) {
    const movingPage = performance.now() - space.scrollAt < 170 || view.rolling;
    const { press } = input;
    const box = g.rect;
    if (!box) return false;
    const hover = fine() && hit(pointer.x, pointer.y);
    const close =
      fine() &&
      g.p &&
      Math.abs(pointer.x - g.p.x) < 122 * g.scale + 35 &&
      Math.abs(pointer.y - g.p.y) < 78;
    const approaching =
      hover || close || focused() || cueOver || cuePress || !!press?.caught;
    setCursor(hover);
    if (approaching) g.grace = 2.7;
    else if (!movingPage) g.grace = Math.max(0, g.grace - dt);
    const answered = g.action !== null;
    if (!movingPage && !approaching && g.grace <= 0 && box.h >= 47) {
      if (!answered && !press) g.travel += dt;
      else if (answered) g.resting += dt;
    }
    g.age += dt;
    if (!rapid) g.arrival += dt;

    return hover;
  }
  function finished(g: Encounter) {
    if (g.action !== null && g.i !== 1 && g.resting > 14 && g.leaving === null)
      g.leaving = g.age;
    if (g.leaving !== null && (still() || g.age - g.leaving >= 1.55)) {
      clear('met');
      return true;
    }
    if (g.auto && g.action === null && g.travel >= 16) {
      clear('miss');
      return true;
    }
    return false;
  }
  function render(g: Encounter, box: Opening, hover: boolean, dt: number) {
    const mobilePlanet = g.i === 0 && view.width <= 800;
    // Travel stops during scrolling. Hold the bob too, while the moons keep orbiting.
    const placement = place(
      g,
      box,
      dt,
      still(),
      space.heights,
      mobilePlanet ? g.travel : g.age,
    );
    if (box.h >= 44 && (g.leaving === null || document.activeElement === cue)) {
      showCue(box, placement, label());
      air.tabIndex = -1;
    } else hide();
    const paint = () => {
      draw(g, box, placement, {
        active: hover || cueOver || focused(),
        focused: state.focus === air || cue.matches(':focus-visible'),
        paused: still(),
      });
    };
    if (mobilePlanet) {
      const context = planet.prepare(
        view.width,
        space.scroll,
        placement.drawnX,
        placement.y,
      );
      if (context) {
        brush.withInk(context, paint);
        return;
      }
    }
    planet.clear();
    paint();
  }
  function tick() {
    const dt = still() ? 0 : clamp(view.elapsed - previous, 0, 0.05);
    previous = view.elapsed;
    if (blocked()) {
      planet.clear();
      hide();
      return false;
    }
    const changed = check;
    check = false;
    if (changed) offered = best(queued?.i ?? missed ?? 0);
    const rapid = view.rolling && Math.abs(scrollY - view.scrollOffset) > 110;
    if (!live) arrive(dt, rapid);
    if (!live) return false;
    if (changed) project(live);
    if (!live.drawn || !live.rect) {
      if (live.leaving !== null) clear('met');
      return false;
    }
    if (air.hidden || !blue.hidden) exposeActive();
    const hover = advance(live, dt, rapid);
    if (finished(live)) return false;
    render(live, live.rect, hover, dt);
    return true;
  }
  function measure(blocks: Block[], ceiling: number) {
    space.measureAgain(blocks, ceiling);
    check = true;
  }
  return {
    tick,
    invite: () => {
      offer(offered);
    },
    exposeActive,
    intercept,
    remember,
    invoke,
    arrow,
    measure,
    quiet,
    pressArc,
    hide,
    visible,
  };
}
