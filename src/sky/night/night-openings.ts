// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { mix, phase, type Frame, type Block } from './night-field';
type Lane = { key: Element; owner: number; a: number; b: number };
export type Opening = {
  key: Element;
  owner: number;
  x: number;
  w: number;
  y: number;
  h: number;
  top: number;
  base: number;
  s: number;
  full: number;
  center: number;
};
/** Track candidate gaps between content blocks as the viewport scrolls. */
export function openings(view: Frame) {
  let lanes: Lane[] = [],
    dy = 0,
    scrollAt = 0,
    prevScroll = scrollY,
    ceiling = 0;
  function sectionOf(el: Element) {
    if (el.closest('#projects')) return 0;
    if (el.closest('#contributions')) return 1;
    if (el.closest('#about')) return 2;
    return 3;
  }
  // Horizontal openings are identified by the block below, in page coordinates.
  // Keep the whole gap even at the viewport edges. This makes reverse travel
  // follow the same path, including across the sticky header and hero boundary.
  function measureAgain(blocks: Block[], edge: number) {
    ceiling = edge;
    const y = scrollY;
    dy = y - prevScroll;
    if (dy) scrollAt = performance.now();
    prevScroll = y;
    const routes = [];
    let bottom = 0;
    blocks.sort((a, b) => a.top - b.top);
    for (const b of blocks) {
      if (
        b.top - bottom >= 54 &&
        bottom > 0 &&
        b.top >= ceiling - 8 &&
        bottom <= view.height + 8
      ) {
        routes.push({
          key: b.el,
          owner: sectionOf(b.el),
          a: bottom + 3 + y,
          b: b.top - 3 + y,
        });
      }
      bottom = Math.max(bottom, b.bottom);
    }
    lanes = routes;
  }
  const heights = [97, 73, 96, 106, 100, 94];
  // A route can enter at either edge. Bias its center towards usable sky and
  // let it tuck behind the edge when the remaining gap becomes too small.
  function boxFor(l: Lane, i: number) {
    const { heroBottom, height, width } = view;
    const edge = Math.max(ceiling, heroBottom + 67);
    const top = l.a - prevScroll,
      base = l.b - prevScroll;
    const y = Math.max(edge, top),
      end = Math.min(height - 3, base);
    const h = end - y,
      w = width - 12;
    if (h <= 0 || w < (i === 1 ? 249 : 214)) return null;
    const full = Math.min(
      1.21,
      (base - top - 1) / (heights[i] ?? 97),
      (w - 10) / ([211, 220, 228, 209, 217, 223][i] ?? 211),
    );
    const s = Math.min(full, Math.max(full * 0.76, (h - 1) / (heights[i] ?? 97)));
    const center = mix(
      (base + top) * 0.5,
      (end + y) * 0.5,
      phase(h, 15, Math.min(59, full * (heights[i] ?? 97))),
    );
    return { key: l.key, owner: l.owner, x: 6, w, y, h, top, base, s, full, center };
  }
  function best(i: number) {
    const { height } = view;
    let top = null,
      rank = -Infinity;
    for (const l of lanes) {
      const r = boxFor(l, i);
      if (
        !r ||
        r.h < Math.max(48, (heights[i] ?? 97) * 0.5) ||
        r.h < r.full * (heights[i] ?? 97) * 0.76
      )
        continue;
      if (i === 1 && r.s < 0.72) continue;
      const score = r.s * 100 - Math.abs(r.center - height * 0.42) * 0.044;
      if (score > rank) {
        rank = score;
        top = r;
      }
    }
    return top;
  }

  return {
    measureAgain,
    best,
    boxFor,
    get lanes() {
      return lanes;
    },
    get scroll() {
      return prevScroll;
    },
    get dy() {
      return dy;
    },
    get scrollAt() {
      return scrollAt;
    },
    heights,
  };
}
