// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import {
  at,
  bezier,
  curve,
  distance,
  pos,
  type Arc,
  type Link,
  type Point,
  type Flight,
  type Frame,
} from './night-field';
const { cos, sin, PI } = Math;
/** Measure page obstacles for the current frame before testing flight clearance. */
export function makeRoutes(view: Frame) {
  const obstacles = document.querySelectorAll(
    '#top,.hero-proof,.section-heading,.project,#recent-work,.contribution-intro,.story-shelf,.scope-line,.archive-controls,.archive-status,.ledger,.archive-note,.archive-bottom,.profile,.about-copy,.about-interests,.collaboration-note,.closing-emblem,.closing-note h2,.closing-quote,.closing-attribution,.site-footer',
  );
  const header = document.getElementById('site-header');
  let zones: DOMRect[] = [],
    ceiling = 0;
  function measure() {
    const { height, heroBottom } = view;
    ceiling = Math.max(
      heroBottom + 28,
      (header?.getBoundingClientRect().bottom ?? 0) + 3,
    );
    zones = [];
    const blocks = [];
    for (const el of obstacles) {
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) continue;
      if (b.bottom > ceiling && b.top < height && el.id !== 'top') zones.push(b);
      // The entrance animation translates headings and cards for a few frames.
      // Keep openings at their resting coordinates even if scrolling stops mid-reveal.
      const shift =
        view.width <= 800 && el.matches('.reveal.in-view')
          ? parseFloat(getComputedStyle(el).translate.split(' ')[1] ?? '0') || 0
          : 0;
      blocks.push({ el, top: b.top - shift, bottom: b.bottom - shift });
    }

    return blocks;
  }
  function room(p: Point) {
    const { width, height } = view;
    let r = Math.min(p.x, width - p.x, p.y - ceiling, height - p.y);
    if (r <= 0) return r;
    for (const z of zones) {
      r = Math.min(
        r,
        Math.max(z.left - p.x, p.x - z.right, z.top - p.y, p.y - z.bottom) - 3,
      );
      if (r <= 0) break;
    }
    return r;
  }

  function runway(route: Arc) {
    let size = 999;
    const n = Math.ceil(distance(route.start, route.end) / 18);
    for (let i = 1; i <= n; i++) {
      const p = bezier(route, i / n);
      size = Math.min(size, room(p));
      if (size < 5) break;
    }
    return size;
  }
  // A rare glint is an existing sprite, never a new star. Pick a second real star
  // with clear air in between. Let the long, dense ledger stay quiet when necessary.

  function candidates() {
    const { stars, height } = view;
    const options = [];
    for (const s of stars) {
      const p = pos(s),
        r = room(p);
      if (r < 15) continue;
      options.push({
        s,
        weight:
          Math.min(72, r) +
          s.radius * 14 +
          (s.color === 1 ? 17 : 0) +
          (s.bright ? 14 : 0) -
          Math.abs(p.y - height * 0.45) * 0.037,
      });
    }
    options.sort((a, b) => b.weight - a.weight);

    return options;
  }
  function scorePair(x: Point, b: Link['b'], ideal: number) {
    const y = pos(b),
      len = distance(x, y);
    if (len < 78 || len > ideal * 1.5) return -Infinity;
    const r = runway(curve(x, y, 0));
    if (r < 12) return -Infinity;
    return (
      Math.min(48, room(y)) * 0.95 +
      Math.min(r, 45) * 0.72 -
      Math.abs(len - ideal) * 0.16 +
      (b.color === 0 ? 9 : 0)
    );
  }
  function choose() {
    const { width } = view;
    const options = candidates();
    let best = null,
      score = -999;
    const ideal = Math.min(width * 0.6, 285);
    for (const { s: a, weight } of options.slice(0, 9)) {
      const x = pos(a);
      for (const { s: b } of options) {
        const quality = weight + scorePair(x, b, ideal);
        if (quality > score) {
          score = quality;
          best = { a, b };
        }
      }
    }
    return best;
  }
  function replyRoute(link: Link) {
    const a = pos(link.a),
      b = pos(link.b);
    if (room(a) < 11 || room(b) < 11 || distance(a, b) > 465 || distance(a, b) < 50)
      return null;
    const length = distance(a, b);
    const turns = [-0.31, 0.31, -0.14, 0.14, 0];
    let best = null,
      score = -1;
    for (const turn of turns) {
      const arc = curve(a, b, turn * length);
      const r = runway(arc);
      if (r < 8) continue;
      const v = Math.min(r, 34) + Math.abs(turn) * 28;
      if (v > score) {
        score = v;
        best = { arc, r, turn };
      }
    }
    return best;
  }

  function* paths(from: Point, max: number, sign: number) {
    for (const angle of [0, -0.32, 0.32, -0.77, 0.77, -1.21, 1.21, -1.57, 1.57, PI]) {
      for (const amount of [1, 0.73, 0.48, 0.33]) {
        const len = max * amount;
        if (len < 76) continue;
        const to = at(from.x + sign * cos(angle) * len, from.y + sin(angle) * len);
        if (room(to) < 12) continue;
        for (const lift of [-0.27, 0.27, -0.105, 0.105, -0.037, 0.037, 0]) {
          const arc = curve(from, to, len * lift * sign);

          yield { arc, len, lift, angle };
        }
      }
    }
  }
  function takeoff(from: Point) {
    const { width, height } = view;
    if (room(from) < 6) return null;
    const max = Math.min(width < 650 ? width * 0.65 : width * 0.3, 390, height * 0.49);
    const sign = from.x > width / 2 ? -1 : 1;
    let best: Flight | null = null,
      score = -1;

    for (const { arc, len, lift, angle } of paths(from, max, sign)) {
      const size = runway(arc);
      if (size < 10 || room(bezier(arc, 0.62)) < 16) continue;
      const rank =
        len + 0.89 * Math.min(52, size) + Math.abs(lift) * 72 - Math.abs(angle) * 15;
      if (rank > score) {
        score = rank;
        best = { arc, size };
      }
    }
    return best;
  }

  function origin(pair: Link | null) {
    const { height, stars } = view;
    let best = null,
      bestScore = -1;
    for (const s of stars) {
      const p = pos(s),
        r = room(p);
      if (r < 19 || (pair && distance(pos(pair.a), p) < 58)) continue;
      const score =
        Math.min(r, 82) + s.radius * 12 - Math.abs(p.y - height * 0.48) * 0.038;
      if (score > bestScore) {
        bestScore = score;
        best = { x: p.x, y: p.y };
      }
    }
    return best ?? fallbackOrigin(pair);
  }
  function fallbackOrigin(pair: Link | null) {
    const { width } = view;
    // Sparse mobile sky can have just one star in the clear. Center the
    // keyboard launch between the two closest protected edges in that case.
    const candidates = [ceiling, ...zones.map((b) => b.bottom)];
    for (const edge of candidates) {
      for (const x of [width * 0.27, width * 0.73, width * 0.5, 29, width - 29]) {
        const y = edge + 32,
          p = at(x, y);
        if (room(p) < 19 || (pair && distance(pos(pair.a), p) < 50)) continue;
        if (takeoff(p)) return p;
      }
    }
    return null;
  }

  function clip(ink: CanvasRenderingContext2D) {
    const { width, height } = view;
    ink.beginPath();
    ink.rect(0, ceiling, width, height - ceiling);
    for (const z of zones) {
      const y = Math.max(z.top - 2, ceiling),
        bottom = Math.min(height, z.bottom + 2);
      if (bottom > y) ink.rect(z.left - 2, bottom, z.width + 4, y - bottom);
    }

    ink.clip('evenodd');
  }
  return {
    get ceiling() {
      return ceiling;
    },
    measure,
    room,
    choose,
    replyRoute,
    runway,
    takeoff,
    origin,
    clip,
    open: () => view.heroBottom <= 28 && ceiling < view.height - 70,
  };
}
