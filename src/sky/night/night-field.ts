// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { remember } from '@/sky/core/memories';
export type Point = { x: number; y: number };
export type Arc = { start: Point; control: Point; end: Point };
export type Star = { radius: number; color: number; bright: boolean; position: Point };
export type Link = { a: Star; b: Star };
export type Frame = {
  width: number;
  height: number;
  heroBottom: number;
  elapsed: number;
  scrollOffset: number;
  rolling: boolean;
  enabled: boolean;
  stars: Star[];
  shooting: boolean;
  nextMeteor: number;
};
export type Night = {
  signal: AbortSignal;
  layer: HTMLElement;
  excluded: (target: EventTarget | null) => boolean;
  context: CanvasRenderingContext2D;
  pointer: Point & { offsetX: number; offsetY: number; inside: boolean };
  sprites: { normal: HTMLCanvasElement; bright: HTMLCanvasElement }[];
  renderedStars: (Point & { near: number })[];
  read: () => Frame;
  launchStar: (x?: number, y?: number, route?: Arc) => boolean;
  schedule: () => void;
  defer: () => void;
  readability: (x: number, y: number) => number;
  data: (name: string, value: string | number | boolean) => void;
};
export const clamp = (x: number, min: number, max: number) =>
  Math.max(min, Math.min(x, max));
export const ease = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
export const phase = (x: number, a: number, b: number) => ease((x - a) / (b - a));
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const at = (x: number, y: number) => ({ x, y });
export const spot = (p: Point, d: number, a: number) =>
  at(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const mixPt = (a: Point, b: Point, t: number) =>
  at(mix(a.x, b.x, t), mix(a.y, b.y, t));
export const rot = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
export const pos = (star: Star) => star.position;
export const curve = (a: Point, b: Point, bend: number) => ({
  start: a,
  control: spot(mixPt(a, b, 0.5), bend, rot(a, b) + Math.PI / 2),
  end: b,
});
/** Sample the quadratic arc at normalized progress t, independent of frame rate. */
export function bezier(path: Arc, t: number) {
  return mixPt(mixPt(path.start, path.control, t), mixPt(path.control, path.end, t), t);
}
export type Block = { el: Element; top: number; bottom: number };
export type Flight = { arc: Arc; size: number };
export type Wing = Flight & {
  born: number;
  moving: boolean;
  kind: 'flight' | 'feather' | 'together' | 'twins';
};
export type Reply = {
  r: number;
  turn: number;
  born: number;
  moving: boolean;
  waiting: boolean;
  kind: 'across' | 'back' | 'gold' | 'echo';
};
export type Quill = { p: Point; dx: number; dy: number; scroll: number };
export const travelers = [
  'wandering-planet',
  'letter-to-the-stars',
  'golden-comet',
  'sky-ray',
  'wind-kite',
  'lantern-jelly',
] as const;
export type Discovery = (typeof travelers)[number] | 'last-swallow' | 'answering-star';
/**
 * Dispatch the discovery and update eligible Atlas slots. The letter has its own final fold.
 */
export function complete(discovery: Discovery) {
  if (discovery === 'last-swallow') remember(6 /* Swallow */);
  else if (discovery === 'answering-star') remember(7 /* Answer */);
  else {
    const page = ([8, undefined, 10, 11, 12, 13] as const)[
      travelers.indexOf(discovery)
    ];
    if (page) remember(page);
  }
  document.dispatchEvent(
    new CustomEvent('portfolio:sky-discovery', {
      detail: Object.freeze({ discovery }),
    }),
  );
}

export type Controls = {
  air: HTMLButtonElement;
  blue: HTMLButtonElement;
  status: HTMLElement;
};
export type SkyState = {
  wing: Wing | null;
  reply: Reply | null;
  anchor: Quill | null;
  pair: Link | null;
  launchPoint: Point | null;
  focus: HTMLButtonElement | null;
  dirty: boolean;
};
export type Environment = {
  night: Night;
  view: Frame;
  state: SkyState;
  controls: Controls;
  fine: () => boolean;
  still: () => boolean;
  blocked: () => boolean;
  room: (p: Point) => number;
  isFree: () => boolean;
  featherSpot: () => Point | null;
  updateTargets: () => void;
};
export const language = document.documentElement.lang;
export const lang = language === 'zh-Hans' || language === 'id' ? language : 'en';
