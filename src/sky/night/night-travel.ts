// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { Brush } from './night-brush';
import { at, clamp, phase, mix, lang, type Point } from './night-field';
import type { Opening } from './night-openings';
import { makePlanet } from './visitors/night-planet';
import { makeLetter } from './visitors/night-letter';
import { makeComet } from './visitors/night-comet';
import { makeRay } from './visitors/night-ray';
import { makeKite } from './visitors/night-kite';
import { makeJelly } from './visitors/night-jelly';
export type Request = { i: number; mode: 'auto' | 'called' | 'cue' | 'keys' };
export type Encounter = Request & {
  age: number;
  travel: number;
  resting: number;
  action: number | null;
  leaving: number | null;
  p: Point | null;
  key: Element;
  rect: Opening | null;
  drawn: boolean;
  arrival: number;
  scale: number;
  lean: number;
  auto: boolean;
  grace: number;
};
const { PI, sin } = Math;
function horizontal(g: Encounter, box: Opening, answered: boolean, u: number) {
  // Preserve the approved travel range on narrow screens. Artwork stays at its
  // approved proportions. The letter has a separate minimum readable width.
  const s = Math.min(g.scale, g.i === 0 ? (box.w - 139) / 169 : 1.23);
  const span = ([87, 59, 55, 53, 50, 52][g.i] ?? 87) * s;
  const tail = ([87, 107, 151, 105, 104, 102][g.i] ?? 87) * s;
  const endMargin = answered ? 97 : 132;
  const pad = answered && g.i === 1 ? Math.max(101, 102 * s) : span;
  const begin = box.x + Math.min(tail, box.w * 0.5);
  const end = Math.max(begin, box.x + box.w - span - 139);
  const progress = g.auto ? 0.12 + 0.87 * u : 0.32 + 0.57 * u;
  const tx = mix(begin, end, progress);
  const target = clamp(
    tx,
    box.x + pad,
    Math.max(box.x + pad, box.x + box.w - pad - endMargin - 6),
  );
  return { target, s };
}
function departure(g: Encounter, paused: boolean) {
  if (g.leaving === null) return 0;
  return paused ? 1 : phase(g.age - g.leaving, 0, 1.55);
}
/**
 * Update the encounter's scale, lean and position inside the current opening.
 * @param dt - Elapsed seconds used for smoothing. Paused placement snaps to target.
 * @param heights - Unscaled artwork heights indexed by traveller.
 * @param bobTime - Motion clock in seconds, using travel time for the mobile planet.
 * @returns Drawing position and opacity. Departure can offset drawnX from the
 * stored position used for the next update.
 */
export function place(
  g: Encounter,
  box: Opening,
  dt: number,
  paused: boolean,
  heights: number[],
  bobTime: number,
) {
  const answered = g.action !== null;
  const replyAge = g.action === null ? 0 : paused ? 3 : g.age - g.action;
  const bye = departure(g, paused);
  const u = g.auto ? clamp(g.travel / 16, 0, 1) : 1 - Math.exp(-g.travel / 10);
  const motion = paused ? 1 : 1 - Math.exp(-dt * 10);
  g.scale = mix(g.scale, box.s, motion);
  g.lean *= 1 - motion;
  const { target, s } = horizontal(g, box, answered, u);
  const amp = Math.max(0, Math.min((box.h - (heights[g.i] ?? 97) * s) * 0.43, 21));
  const lift = answered ? 1 - phase(replyAge, 0, 0.65) : 1;
  const y =
    box.center + g.lean + (paused ? 0 : amp * sin(bobTime * 0.84 + g.i * 0.81) * lift);
  const x = !g.p || paused ? target : mix(g.p.x, target, motion);
  const drawnX = x + bye * Math.min(box.w * 0.31, 240);
  g.p = at(x, y);
  const edge = phase(box.h, 10, Math.min(46, box.full * (heights[g.i] ?? 97)));
  const fade = g.auto && !answered ? 1 - phase(u, 0.928, 1) : 1;
  const arrival = paused ? 1 : phase(g.arrival, 0, g.age < 1 ? 0.54 : 0.38);
  const alpha = arrival * edge * fade * (1 - phase(bye, 0.31, 0.99));

  return { x, y, drawnX, s, alpha, replyAge, bye, answered };
}
/** Bind the ordered traveller renderers to the host brush for reuse across frames. */
export function painter(brush: Brush) {
  const { stroke, layerAt } = brush;
  const art = [
    makePlanet(brush),
    makeLetter(brush, lang),
    makeComet(brush),
    makeRay(brush),
    makeKite(brush),
    makeJelly(brush),
  ];
  return (
    g: Encounter,
    box: Opening,
    placement: ReturnType<typeof place>,
    mode: { active: boolean; focused: boolean; paused: boolean },
  ) => {
    const { drawnX, y, s, alpha, replyAge, bye, answered } = placement;
    const paused = mode.paused;
    if (alpha < 0.002) return;
    const { ink } = brush;
    ink.save();
    ink.beginPath();
    ink.rect(box.x, box.y, box.w, box.h);
    ink.clip();
    ink.lineJoin = 'round';
    ink.lineCap = 'round';
    layerAt(drawnX, y, 0, s, alpha, () => {
      const reveal =
        (paused ? +answered : phase(replyAge, 0, g.i === 2 ? 1.5 : 1.12)) *
        (1 - phase(bye, 0, 0.39));
      const time = paused ? 0 : g.age;
      art[g.i]?.(time, reveal, mode.active, s);
      if (mode.focused) {
        const rx = [
            89,
            answered ? Math.max(105, 105 / s) : 54,
            answered ? 48 : 32,
            64,
            48,
            62,
          ][g.i],
          ry = [44, 34, answered ? 46 : 31, 50, 47, 43][g.i];
        ink.beginPath();
        ink.ellipse(0, 0, rx ?? 64, ry ?? 44, 0, 0, PI * 2);
        stroke('#051430', 3.6);
        stroke('#fff2b8', 1.5);
      }
    });
    ink.restore();
  };
}
