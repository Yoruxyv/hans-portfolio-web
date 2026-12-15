// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { onAbort } from '@/shared/listen';
import { formFrom, guideTrace, startTrace } from './nursery-formation';
import type { Visit } from '@/sky/experience/experience';
import type { Point, Trace } from './nursery-formation';
import { dustCount, fieldPainter, makeDust, moveDust, weave } from './nursery-light';

import { passage, selectShape } from './passage';
import { pose } from '@/sky/core/celestial-shape';
import { remember } from '@/sky/core/memories';
import { cue } from '@/sky/audio/cues';
import { context2D, sizeCanvas } from '@/sky/core/starlight';

function released(spiral: boolean) {
  remember(0 /* Star */);
  if (spiral) remember(5 /* Nebula */);
}
// A released flight retains only its definitions, never the visit or canvas.
function removeDefinitions(node: HTMLElement, spiral: boolean) {
  return (completed: boolean) => {
    node.remove();
    if (completed) released(spiral);
  };
}

const middle = { x: 0.5, y: 0.5 };
const clamp = (n: number) => Math.max(0.07, Math.min(0.93, n));

/**
 * Bind the cloned dust field until visit abort. Launch from the creation's
 * viewport center. The hero owns accepted flights. Otherwise mark the opener.
 * @returns Lifecycle hooks using window resize rather than a dedicated surface.
 * @throws For missing scene markers or controls.
 */
export function mount({ dialog, opener, launch, signal, scene, still }: Visit) {
  const defs = scene.querySelector<HTMLElement>('[data-passages]');
  const messages = scene.querySelector<HTMLElement>('[data-reward]');
  if (!defs || !messages || !scene.hasAttribute('data-nursery'))
    throw new Error('Invalid scene');
  const field = dialog.querySelector<HTMLButtonElement>('.nursery-field');
  const release = dialog.querySelector<HTMLButtonElement>('.nursery-release');
  const canvas = field?.querySelector('canvas');
  const shape = field?.querySelector('svg');
  const status = dialog.querySelector<HTMLElement>('[data-seed]');
  const reward = document.querySelector<HTMLElement>('[data-nursery-sky]');
  if (!field || !release || !canvas || !shape || !status || !reward)
    throw new Error('Invalid scene controls');
  const ctx = context2D(canvas);
  const dust = makeDust();
  let width = 1,
    height = 1,
    frame = 0,
    previous = 0;
  let pointer: number | undefined;
  let cursor: Point | undefined;
  let seed: Point | undefined;
  let trace: Trace | undefined;
  let form: ReturnType<typeof formFrom>;
  const draw = ctx && fieldPainter(ctx, dust);

  let age = 0;
  const paint = () =>
    draw?.(width, height, age, trace?.points, form ? undefined : seed, cursor);
  const place = (path?: Point[]) => {
    if (!form) return;
    const scale =
      Math.min(1.3, Math.min(width, height) / 270) * (0.8 + form.variation * 0.32);
    // Allow for the tilted belt's widest envelope and the turning spiral.
    // Even the largest variation leaves 2 × 118 × 1.12 < 270 units.
    const margin = 118 * scale;
    const fit = (position: number, size: number) =>
      Math.min(size - margin, Math.max(margin, position * size));
    const x = fit(form.center.x, width),
      y = fit(form.center.y, height);
    // Once paired, the seed is the attractor of the whole formation.
    seed = { x: x / width, y: y / height };
    shape.style.cssText = pose(x, y, form.angle, scale);
    selectShape(shape, form.kind, form.variation);
    if (path && ctx && !still()) weave(dust, form, path, scale, width, height);
  };
  const tick = (now: number) => {
    if (suspended || !dialog.open || document.hidden || still()) return;
    frame = requestAnimationFrame(tick);
    // The orbit and the core stay fluid. Only the distant dust drops to 20 Hz.
    const delta = now - (previous || now);
    if (age >= 3 && previous && delta < 49) return;
    previous = now;
    if (form) {
      age += delta / 1000;
      if (age >= 3) dust.length = dustCount;
    }
    moveDust(
      dust,
      Math.min(1.5, delta * (age && age < 1.06 ? 0.017 : 0.055)),
      width / height,
      trace?.points.at(-1) ?? seed,
      form?.turn,
      age,
    );
    paint();
  };
  const cancel = () => {
    const id = pointer;
    pointer = trace = undefined;
    if (id !== undefined) {
      cursor = undefined;
      if (field.hasPointerCapture(id)) field.releasePointerCapture(id);
    }
    delete scene.dataset.gathering;
  };
  // The first sync owns the still frame. Resizes during suspension only
  // prepare the backing store and geometry for the next visible frame.
  let suspended = true;
  const sync = (paused: boolean) => {
    suspended = paused;
    cancelAnimationFrame(frame);
    previous = 0;

    if (suspended || !dialog.open || document.hidden) return;
    if (still()) dust.length = dustCount;
    paint();
    if (!still() && ctx) frame = requestAnimationFrame(tick);
  };
  const resize = () => {
    width = Math.max(1, field.clientWidth);
    height = Math.max(1, field.clientHeight);
    const scale = Math.min(devicePixelRatio, 1000 / width, 640 / height);
    if (ctx) {
      sizeCanvas(canvas, width, height, scale);
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    }
    dust.length = dustCount;
    cancel();
    place();
    if (!suspended) paint();
  };

  const start = (point: Point) => {
    trace = startTrace(point, width / height);
    scene.dataset.gathering = '';
    paint();
  };
  const move = (point: Point) => {
    cursor = point;
    if (trace) guideTrace(trace, point);
    if (still()) paint();
  };
  const finish = () => {
    if (!trace) return;
    form = formFrom(trace, seed);
    const path = trace.points;
    cancel();
    if (form) {
      scene.dataset.creation = form.kind;
      if (form.kind === 'nebula') cue?.('spiral', signal);
      if (seed && path.length === 1) path.unshift(seed);
      cursor = undefined;
      place(path);
      status.textContent = status.dataset[form.kind] ?? '';
      release.hidden = false;
      if (field.matches(':focus-visible')) release.focus();
    } else {
      seed = path.at(-1);
      status.textContent = status.dataset.seed ?? '';
    }
    paint();
  };

  const locate = (event: PointerEvent) => {
    const box = field.getBoundingClientRect();
    return {
      x: clamp((event.clientX - box.left) / box.width),
      y: clamp((event.clientY - box.top) / box.height),
    };
  };
  field.onpointerdown = (event) => {
    if (form || pointer !== undefined || event.button) return;
    cancel();
    pointer = event.pointerId;
    field.setPointerCapture(pointer);
    start(locate(event));
  };
  field.onpointermove = field.onpointerup = (event) => {
    if (pointer !== event.pointerId) return;
    move(locate(event));
    if (event.type === 'pointerup') finish();
  };
  field.onlostpointercapture = (event) => {
    if (pointer === event.pointerId) cancel();
  };
  field.onkeydown = (event) => {
    if (form || pointer !== undefined) return;
    const key = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(event.key);
    if (key < 0) {
      if (event.repeat && event.key === 'Enter') event.preventDefault();
      return;
    }
    event.preventDefault();
    const { x, y } = cursor ?? middle;
    const step = Math.min(width, height) * (key % 2 ? 0.11 : -0.11);
    move({
      x: clamp(x + (key < 2 ? step : 0) / width),
      y: clamp(y + (key >= 2 ? step : 0) / height),
    });
  };
  field.onclick = (event) => {
    if (event.detail || form || pointer !== undefined) return;
    if (trace) finish();
    else start(cursor ?? middle);
  };

  const send = () => {
    if (!dialog.open || !form) return;
    const { kind } = form;
    const { x, y, width, height } = shape.getBoundingClientRect();
    const orbit = shape.querySelector('use')?.getAnimations()[0];
    if (orbit) shape.style.setProperty('--phase', `${-Number(orbit.currentTime)}ms`);
    const appearance = shape.style.cssText;
    dialog.close();
    queueMicrotask(() => {
      if (dialog.open || signal.aborted) return;
      // The release belongs to the sky after the Nursery closes.
      cue?.('release');
      const inFlight = launch(x + width / 2, y + height / 2, (hero) => {
        const flight = passage(hero, x + width / 2, y + height / 2, kind, appearance);
        return (
          flight && { ...flight, dispose: removeDefinitions(defs, kind === 'nebula') }
        );
      });
      if (inFlight) document.body.append(defs);
      else {
        opener.dataset.starlight = messages.dataset[kind + 'Icon'] ?? '✦';
        if (!document.hidden) released(kind === 'nebula');
      }
      reward.textContent = messages.dataset[kind] ?? '';
    });
  };
  release.addEventListener('click', send, { signal });
  // Touch browsers can suppress the synthetic click after a captured drag.
  release.addEventListener(
    'pointerup',
    (event) => {
      if (
        event.isPrimary &&
        event.pointerType === 'touch' &&
        release.contains(document.elementFromPoint(event.clientX, event.clientY))
      )
        send();
    },
    { signal },
  );

  onAbort(signal, () => {
    cancelAnimationFrame(frame);
    field.onclick =
      field.onkeydown =
      field.onpointerdown =
      field.onpointermove =
      field.onpointerup =
      field.onlostpointercapture =
        null;
    cancel();
    canvas.width = canvas.height = 1;
  });

  delete scene.dataset.creation;
  delete opener.dataset.starlight;
  status.textContent = reward.textContent = '';
  release.hidden = true;
  return { resize, sync, cancel };
}
