// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type * as SkyEncounters from './encounters';
import { sequence } from '@/shared/sequence';
import { listeners } from '@/shared/listen';
import { byId } from '@/shared/by-id';
import { observeSize } from '@/shared/observe-size';
import {
  makeSprite,
  colors,
  pixelRatio,
  sizeCanvas,
  context2D,
} from '@/sky/core/starlight';
type Point = { x: number; y: number };
type Arc = { start: Point; control: Point; end: Point };
type SpritePair = { normal: HTMLCanvasElement; bright: HTMLCanvasElement };
type Starlight = Point & { near: number };
type Shot = {
  path: Arc;
  ripple: boolean;
  born: number;
  color: number;
};
const wrap = (value: number, size: number) => ((value % size) + size) % size;
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
const meteorInterval = () => 7 + Math.random() * 5;

/**
 * Owns the lower starfield frame loop and canvas resources.
 * The page controller coordinates motion and calls dispose on a real teardown.
 * @param playing - Initial motion permission before visibility and layout checks.
 * @returns Page controls, or undefined when the layer or canvas is missing.
 */
export function mountNight(playing: boolean) {
  const layer = byId('portfolio-night');
  const canvas = byId('portfolio-night-canvas');
  if (!layer || !(canvas instanceof HTMLCanvasElement)) return;
  return createEngine(layer, canvas, playing);
}

function createEngine(layer: HTMLElement, canvas: HTMLCanvasElement, playing: boolean) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const on = listeners(signal);
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  let context = context2D(canvas);
  let enabled = playing;
  let width = 1,
    height = 1,
    dpr = 1;
  let heroBottom = 0;
  let hero: Element | null = null;
  const textZones: DOMRect[] = [];
  let layoutDirty = true,
    resizeDirty = true;
  let frame = 0,
    lastTimestamp = 0,
    elapsed = 0;
  let launchCount = 0,
    lastLaunch = -1000;
  const shots: Shot[] = [];
  let encounters: SkyEncounters.EncounterLayer | undefined;
  let requested = false;
  let down: PointerEvent | null = null;
  const controlSelector =
    'a,button,input,select,textarea,label,summary,details,dialog,[role=button],[role=link],[contenteditable],[data-no-sky],p,h1,h2,h3,h4,li,dt,dd,time';
  const excluded = (target: EventTarget | null) =>
    !(target instanceof Element) || !!target.closest(controlSelector);
  let stars: (typeof masterStars)[number][] = [];
  const sprites: SpritePair[] = [];
  const renderedStars: Starlight[] = [];
  const datasets = [layer.dataset, canvas.dataset];
  const passive = { passive: true };
  let scrollOffset = 0,
    scrollTarget = 0,
    scrollImpulse = 0;
  let nextMeteor = meteorInterval();
  let targetX = 0,
    targetY = 0;
  const pointer = {
    x: 0,
    y: 0,
    inside: false,
    offsetX: 0,
    offsetY: 0,
  };
  const text = document.querySelectorAll('[data-sky-text]');
  const paintedScene = document.querySelector('.painted-scene');
  const heroSection = byId('top');
  const random = sequence(147203);
  const masterStars = Array.from({ length: 250 }, (_, index) => {
    const bright = index % 29 === 0;
    const depth = bright ? 2 : index % 3;
    return {
      x: random(),
      y: random(),
      depth,
      radius: bright ? 1.95 + random() * 0.25 : 0.42 + depth * 0.42 + random() * 0.37,
      alpha: bright ? 0.92 : 0.33 + depth * 0.19 + random() * 0.19,
      phase: random() * Math.PI * 2,
      frequency: (Math.PI * 2) / (7 + random() * 9),
      shimmer: bright ? 0.23 : 0.18,
      vx: (random() - 0.5) * (1.2 + depth * 0.7),
      vy: 0.18 + depth * 0.26 + random() * 0.35,
      ox: 0,
      oy: 0,
      ux: 0,
      uy: 0,
      position: { x: 0, y: 0, near: 0 },
      color: index % 5 < 2 ? 0 : index % 5 < 4 ? 1 : 2,
      bright,
    };
  });
  function data(name: string, value: string | boolean | number) {
    const string = String(value);
    for (const dataset of datasets)
      if (dataset[name] !== string) dataset[name] = string;
  }
  if (context) {
    for (const color of colors) {
      const normal = makeSprite(color, false);
      const bright = makeSprite(color, true);
      if (!normal || !bright) {
        context = null;
        break;
      }
      sprites.push({ normal, bright });
    }
  }
  function pauseReason() {
    if (signal.aborted) return 'disposed';
    if (!context) return 'fallback';
    if (document.hidden) return 'hidden';
    if (!enabled) return 'motion-off';
    if (heroBottom >= height - 12) return 'hero';
    return 'none';
  }
  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastTimestamp = 0;
  }
  function schedule() {
    if (frame) return;
    if (!signal.aborted && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function sync() {
    const reason = pauseReason();
    const running = reason === 'none';
    data('running', running);
    data('pauseReason', reason);
    if (running) schedule();
    else stop();
  }
  function resizeViewport() {
    const bounds = layer.getBoundingClientRect();
    width = Math.max(1, Math.round(bounds.width || innerWidth));
    height = Math.max(1, Math.round(bounds.height || innerHeight));
    // Leave room for the hero, a full Nursery field and dimension rounding.
    const pixels = width <= 800 ? 2_400_000 : 3_250_000;
    dpr = pixelRatio(width, height, pixels, width < 700 ? 1.35 : 1.5);
    if (context) sizeCanvas(canvas, width, height, dpr);
    const area = width * height;
    const count =
      width < 700
        ? clamp(Math.round(area / 4400), 76, 96)
        : clamp(Math.round(area / 8500), 175, 250);
    stars = masterStars.slice(0, count);
    scrollTarget = scrollOffset = scrollY;
    scrollImpulse = 0;
    data('starCount', count);
    data('pixelRatio', dpr);
    resizeDirty = false;
  }
  // The hero needs the base starfield on phones. Defer lower-sky code until
  // the first scroll, including deep links, without starting a second clock.
  function loadEncounters() {
    if (requested || !context) return;
    if (!scrollY || heroBottom >= height - 12) return;
    requested = true;
    import('./encounters').then(attachEncounters).catch(() => {
      if (!signal.aborted) data('encounters', 'unavailable');
    });
  }
  function attachEncounters({ mountEncounters }: typeof SkyEncounters) {
    if (signal.aborted || !context) return;
    encounters = mountEncounters({
      signal,
      layer,
      excluded,
      context,
      pointer,
      sprites,
      renderedStars,
      read: () => ({
        width,
        height,
        heroBottom,
        stars,
        elapsed,
        enabled,
        scrollOffset,
        rolling: enabled && Math.abs(scrollTarget - scrollOffset) > 10,
        shooting: shots.length > 0,
        nextMeteor,
      }),
      defer: () => {
        nextMeteor = Math.max(nextMeteor, elapsed + 1.1);
      },
      launchStar,
      schedule,
      readability,
      data,
    });
    data('encounters', 'ready');
    layoutDirty = true;
    schedule();
  }
  function measureTextZones() {
    textZones.length = 0;
    for (const node of text) {
      const box = node.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      if (box.bottom > 0 && box.top < height) textZones.push(box);
    }
  }
  function measureHero() {
    hero = width <= 800 ? paintedScene : heroSection;
    const bottom = clamp(hero?.getBoundingClientRect().bottom ?? 0, 0, height + 120);
    if (bottom !== heroBottom) {
      heroBottom = bottom;
      layer.style.maskImage = bottom
        ? `linear-gradient(transparent ${Math.max(0, bottom - 30).toFixed(1)}px, #000 ${(bottom + 65).toFixed(1)}px)`
        : 'none';
    }
    data('heroBottom', Math.round(heroBottom));
  }
  function updateGeometry() {
    if (signal.aborted) return;
    if (resizeDirty) resizeViewport();
    measureTextZones();
    measureHero();
    layoutDirty = false;
    loadEncounters();
    encounters?.measure();
  }
  function readability(x: number, y: number) {
    let factor = 1;
    for (const box of textZones) {
      const distance =
        Math.max(box.left - x, x - box.right, box.top - y, y - box.bottom) - 5;
      if (distance <= 0) return 0.38;
      if (distance < 20) factor = Math.min(factor, 0.38 + (distance / 20) * 0.62);
    }
    return factor;
  }
  function revealAt(y: number) {
    if (heroBottom <= 0) return 1;
    return clamp((y - (heroBottom - 30)) / 95, 0, 1);
  }
  function starPosition(star: (typeof masterStars)[number]) {
    const depth = 0.18 + star.depth * 0.51;
    const parallax = scrollOffset * (0.02 + star.depth * 0.075);
    const position = star.position;
    position.x =
      wrap(star.x * width + star.vx * elapsed, width) +
      pointer.offsetX * depth +
      star.ox;
    position.y =
      wrap(star.y * height + star.vy * elapsed - parallax, height) +
      pointer.offsetY * depth +
      star.oy;
    return position;
  }
  function rippleIntensity(position: Point) {
    let pulse = 0;
    for (const shot of shots) {
      if (!shot.ripple) continue;
      const wave = shot.path.start;
      const age = elapsed - shot.born;
      const distance = Math.hypot(position.x - wave.x, position.y - wave.y);
      pulse = Math.max(
        pulse,
        Math.exp(-Math.pow((distance - age * 260) / 38, 2)) *
          Math.max(0, 1 - age / 1.65),
      );
    }
    return pulse;
  }

  function paintStars(context: CanvasRenderingContext2D) {
    renderedStars.length = 0;
    const hiddenAbove = Math.max(0, heroBottom - 30) - 1;
    const scrollGlow = Math.abs(scrollImpulse) * 0.055;
    for (const star of stars) {
      const position = starPosition(star);
      const near = position.near;
      const size = star.radius * 16 * (1 + near * 0.45);
      // Keep the whole sprite, including its glow, around the mask boundary.
      if (position.y + size / 2 <= hiddenAbove) continue;
      const { shimmer } = star;
      const twinkle =
        1 - shimmer + Math.sin(elapsed * star.frequency + star.phase) * shimmer;
      const pulse = rippleIntensity(position);
      const sprite = sprites[star.color];
      if (!sprite) continue;
      context.globalAlpha =
        Math.min(
          1,
          star.alpha * twinkle + near * 0.55 + pulse * 0.48 + scrollGlow * star.depth,
        ) * readability(position.x, position.y);
      context.drawImage(
        star.bright ? sprite.bright : sprite.normal,
        position.x - size / 2,
        position.y - size / 2,
        size,
        size,
      );
      if (near > 0.12 && revealAt(position.y) > 0.65) {
        renderedStars.push(position);
      }
    }
    context.globalAlpha = 1;
  }
  function bezier(path: Arc, t: number) {
    const k = 1 - t;
    return {
      x: k * k * path.start.x + 2 * k * t * path.control.x + t * t * path.end.x,
      y: k * k * path.start.y + 2 * k * t * path.control.y + t * t * path.end.y,
    };
  }
  function makePath(x: number, y: number, direction: number, scale: number) {
    const length =
      Math.min(width < 700 ? width * 0.46 : width * 0.28, height * 0.37, 420) * scale;
    const endX = clamp(x + direction * length, 25, width - 25);
    return {
      start: { x, y },
      control: {
        x: x + (endX - x) * 0.36,
        y: Math.max(heroBottom + 35, y - length * 0.23),
      },
      end: { x: endX, y: Math.min(height - 28, y + length * 0.39) },
    };
  }
  function scorePath(path: Arc) {
    let score = 0;
    for (let index = 0; index <= 8; index++) {
      const point = bezier(path, index / 8);
      score += readability(point.x, point.y) * revealAt(point.y);
    }
    return score;
  }
  function randomPath() {
    const minimumY = Math.max(48, heroBottom + 100);
    const available = height - 90 - minimumY;
    if (available <= 0) return;
    let best: Arc | undefined;
    let bestScore = -1;
    for (let index = 0; index < 10; index++) {
      const side = (index % 2) * 2 - 1;
      const candidate = makePath(
        width * (0.5 + side * (0.2 + Math.random() * 0.24)),
        minimumY + available * Math.random(),
        -side,
        0.67 + Math.random() * 0.33,
      );
      const score = scorePath(candidate);
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    return best;
  }
  function choosePath(x?: number, y?: number) {
    if (x === undefined || y === undefined) return randomPath();
    if (y < heroBottom) return;
    const startX = clamp(x, 30, width - 30);
    const startY = clamp(y, Math.max(48, heroBottom), height - 28);
    return makePath(startX, startY, startX > width * 0.5 ? -1 : 1, 1);
  }
  function launchStar(x?: number, y?: number, route?: Arc) {
    if (signal.aborted || !enabled || document.hidden || !context) return false;
    if (layoutDirty) updateGeometry();
    const now = performance.now();
    if (now - lastLaunch < 180) return false;
    const path = route ?? choosePath(x, y);
    if (!path) return false;
    lastLaunch = now;
    shots.push({
      path,
      ripple: x !== undefined,
      born: elapsed,
      color: launchCount % 3,
    });

    if (shots.length > (width < 700 ? 3 : 4)) shots.shift();
    launchCount++;
    data('launchCount', launchCount);
    data('activeShotCount', shots.length);
    data('lastInteraction', 'shooting-star');
    sync();
    return true;
  }
  function paintShots(context: CanvasRenderingContext2D) {
    const count = shots.length;
    while (shots[0] && elapsed - shots[0].born >= 1.8) shots.shift();
    if (shots.length !== count) data('activeShotCount', shots.length);
    for (const shot of shots) paintShot(context, shot);
  }
  function paintShot(context: CanvasRenderingContext2D, shot: Shot) {
    const age = elapsed - shot.born;
    const end = clamp(age / 1.25, 0.01, 1);
    const start = Math.max(0, end - 0.27);
    const fade = Math.min(1, (1.8 - age) / 0.55);
    const sprite = sprites[shot.color];
    const color = colors[shot.color];
    if (!color || !sprite) return;
    const tail = bezier(shot.path, start);
    const head = bezier(shot.path, end);
    // A quadratic's midpoint fixes the control point for any subarc. Draw
    // the exact curve and avoid allocating 101 samples on every launch.
    const traceShot = (from: Point, t: number) => {
      const mid = bezier(shot.path, (t + end) / 2);
      context.beginPath();
      context.moveTo(from.x, from.y);
      context.quadraticCurveTo(
        2 * mid.x - (from.x + head.x) / 2,
        2 * mid.y - (from.y + head.y) / 2,
        head.x,
        head.y,
      );
      context.stroke();
    };
    const alpha = fade * Math.max(0.48, readability(head.x, head.y));
    context.strokeStyle = `rgba(${color},${0.13 * fade})`;
    context.lineWidth = 0.75;
    traceShot(shot.path.start, 0);
    const glow = context.createLinearGradient(tail.x, tail.y, head.x, head.y);
    glow.addColorStop(0, 'transparent');
    glow.addColorStop(1, `rgba(${color},${alpha * 0.85})`);
    context.strokeStyle = glow;
    context.lineWidth = 1.5;
    traceShot(tail, start);
    const size = width < 700 ? 35 : 42;
    context.globalAlpha = alpha;
    context.drawImage(sprite.bright, head.x - size / 2, head.y - size / 2, size, size);
    context.globalAlpha = 1;
  }
  function paint() {
    if (!context || signal.aborted) return;
    try {
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      paintStars(context);
      encounters?.links();
      paintShots(context);
      encounters?.paint();
      layer.classList.toggle('is-ready', true);
    } catch {
      encounters?.dispose();
      context = null;
      layer.classList.remove('is-ready');
      sync();
    }
  }
  function moveStars(dt: number) {
    const interactive = finePointer.matches && pointer.inside;
    const damping = Math.exp(-dt * 8);
    for (const star of stars) {
      const pos = interactive && starPosition(star);
      let tx = 0,
        ty = 0;
      star.position.near = 0;
      if (pos && revealAt(pos.y) > 0.5) {
        const dx = pointer.x - pos.x,
          dy = pointer.y - pos.y,
          d = Math.hypot(dx, dy),
          r = 205;
        if (d > 1 && d < r) {
          pos.near = Math.max(0, 1 - d / (width < 700 ? 125 : r)) ** 2;
          const force = (1 - d / r) ** 2 * (10 + star.depth * 8);
          tx = (dx / d) * force;
          ty = (dy / d) * force;
        }
      }
      // Spring return with damping; bounded displacement prevents stars crossing the screen.
      star.ux += (tx - star.ox) * dt * 38;
      star.uy += (ty - star.oy) * dt * 38;
      star.ux *= damping;
      star.uy *= damping;
      star.ox = clamp(star.ox + star.ux * dt, -34, 34);
      star.oy = clamp(star.oy + star.uy * dt, -34, 34);
    }
  }
  function advanceSky(timestamp: number) {
    if (!lastTimestamp) sync();
    const dt = lastTimestamp ? Math.min((timestamp - lastTimestamp) / 1000, 0.05) : 0;
    lastTimestamp = timestamp;
    elapsed += dt;
    const smooth = 1 - Math.exp(-dt * 7);
    pointer.offsetX += (targetX - pointer.offsetX) * smooth;
    pointer.offsetY += (targetY - pointer.offsetY) * smooth;
    scrollOffset += (scrollTarget - scrollOffset) * smooth;
    scrollImpulse *= Math.exp(-dt * 4.5);
    moveStars(dt);
    if (elapsed >= nextMeteor) tryMeteor();
  }
  function tryMeteor() {
    if (shots.length || encounters?.busy()) return;
    nextMeteor = elapsed + meteorInterval();
    launchStar();
  }
  function tick(timestamp: number) {
    frame = 0;
    if (document.hidden) return;
    if (layoutDirty) updateGeometry();
    if (pauseReason() !== 'none') {
      paint();
      sync();
      return;
    }
    if (!lastTimestamp || timestamp - lastTimestamp >= 1000 / 60 - 0.4) {
      advanceSky(timestamp);
      paint();
    }
    schedule();
  }
  function scrollChanged() {
    down = null;
    const y = scrollY;
    if (enabled) {
      scrollImpulse = clamp(scrollImpulse + (y - scrollTarget) * 0.006, -2.2, 2.2);
      scrollTarget = y;
    } else {
      scrollImpulse = 0;
    }
    layoutDirty = true;
    schedule();
  }
  function sizeChanged() {
    resizeDirty = layoutDirty = true;
    schedule();
  }
  function pointerMoved(event: PointerEvent) {
    if (!enabled || !finePointer.matches || event.pointerType === 'touch') return;
    if (event.target instanceof Node && hero?.contains(event.target)) {
      pointerLeft();
      return;
    }
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.inside = true;
    targetX = (event.clientX / width - 0.5) * -28;
    targetY = (event.clientY / height - 0.5) * -20;
    data('lastInteraction', 'pointer');
  }
  function pointerLeft() {
    pointer.inside = false;
    targetX = targetY = 0;
    data('nearbyStars', 0);
  }
  // Keep the original shooting star available above the first scroll and
  // if the optional artwork cannot be downloaded.
  function fallbackClick(e: MouseEvent) {
    const start = down;
    down = null;
    if (!start || encounters) return;
    if (excluded(e.target) || !isTap(start, e)) return;
    if (getSelection()?.toString().trim()) return;
    launchStar(e.clientX, e.clientY);
  }
  function isTap(start: PointerEvent, end: MouseEvent) {
    if (!end.detail || end.defaultPrevented) return false;
    return (
      end.timeStamp - start.timeStamp <= 750 &&
      Math.hypot(start.clientX - end.clientX, start.clientY - end.clientY) <= 12
    );
  }
  function visibilityChanged() {
    sync();
    if (!document.hidden) {
      layoutDirty = true;
      schedule();
    }
  }
  function motion(value: boolean) {
    if (enabled === value) return;
    enabled = value;
    if (!enabled) {
      encounters?.finish();
      shots.length = 0;
      data('activeShotCount', 0);
      pointerLeft();
      pointer.offsetX = pointer.offsetY = 0;
      scrollImpulse = 0;
      scrollTarget = scrollOffset;
      for (const star of masterStars) {
        star.position.near = star.ox = star.oy = star.ux = star.uy = 0;
      }
    }
    if (enabled) scrollTarget = scrollY;
    data('lastInteraction', enabled ? 'motion-resumed' : 'motion-paused');
    sync();
    schedule();
  }
  function bind() {
    on(window, 'scroll', scrollChanged, passive);
    on(window, 'resize', sizeChanged, passive);
    on(document, 'pointermove', pointerMoved, passive);
    on(
      document,
      'pointerdown',
      (e) => {
        down =
          !encounters && e.isPrimary && !e.button && !excluded(e.target) ? e : null;
      },
      passive,
    );
    on(
      document,
      'pointercancel',
      () => {
        down = null;
      },
      passive,
    );
    on(document, 'click', fallbackClick, passive);
    on(document.documentElement, 'pointerleave', pointerLeft, passive);
    on(document, 'visibilitychange', visibilityChanged);
    on(finePointer, 'change', pointerLeft);
    observeSize(
      document.querySelector('.site') ?? document.body,
      () => {
        layoutDirty = true;
        schedule();
      },
      signal,
    );
    data('activeShotCount', 0);
    data('launchCount', 0);
    data('lastInteraction', 'ready');
  }
  const controls = {
    setMotion: motion,
    launchStar,
    send: () => encounters?.send() ?? launchStar(),
    dispose() {
      if (signal.aborted) return;
      lifetime.abort();
      stop();
      shots.length = 0;
      data('activeShotCount', 0);
      context = null;
      sprites.length = 0;
      canvas.width = canvas.height = 1;
      layer.classList.remove('is-ready');
      data('running', false);
      data('pauseReason', 'disposed');
    },
  };
  try {
    bind();
    return controls;
  } catch (error) {
    controls.dispose();
    throw error;
  }
}
