// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import {
  type Point,
  type Brush,
  type View,
  type Stop,
  paint,
  TAU,
  clamp,
  rng,
  grad,
  glow,
  star,
  mod,
  min,
  max,
  hypot,
  floor,
} from './train-paint';
import { coast } from './train-coast';
import { droplets, verge, wires } from './train-carriage';
import { effects, flock, trace } from './train-motion';
import { destination, zone, tapFlight, extend, loop } from './train-stroke';
interface Transition {
  art: HTMLCanvasElement;
  id: Stop;
  line: Point[];
}
function stamp(g: Brush, page: HTMLCanvasElement, id: Stop) {
  g.clearRect(0, 0, 216, 216);
  g.save();
  g.translate(108, 108);
  g.beginPath();
  g.arc(0, 0, 106, 0, TAU);
  g.clip();
  const s = min(page.width, page.height) * 0.76;
  const cx = id === 2 ? 0.44 : 0.77;
  g.drawImage(
    page,
    clamp(page.width * cx - s * 0.5, 0, page.width - s),
    page.height * 0.09,
    s,
    s,
    -108,
    -108,
    216,
    216,
  );
  g.beginPath();
  g.setLineDash([2, 6]);
  g.arc(0, 0, 95, 0, TAU);
  g.strokeStyle = '#ffecc3';
  g.lineWidth = 2.3;
  g.stroke();

  g.restore();
}

function grainPattern(c: Brush) {
  const grain = paint(173, 173),
    data = grain.createImageData(173, 173),
    r = rng(1378);
  for (let k = 0; k < data.data.length; k += 4) {
    data.data[k] = data.data[k + 1] = data.data[k + 2] = r() * 255;
    data.data[k + 3] = 255;
  }
  grain.putImageData(data, 0, 0);
  const texture = c.createPattern(grain.canvas, 'repeat');

  grain.canvas.width = 1;
  return texture ?? 'transparent';
}

function maskLine(g: Brush, pts: Point[], radius: number, U: number) {
  const start = pts[0],
    end = pts.at(-1);
  if (!start || !end) return;
  g.lineJoin = g.lineCap = 'round';
  g.beginPath();
  g.moveTo(start.x, start.y);
  for (const q of pts) g.lineTo(q.x, q.y);
  g.lineTo(end.x + 0.01, end.y);
  // Broken edges of the condensation give way to a clean line in the middle.
  for (let i = 3; i >= 0; i--) {
    g.lineWidth = radius * 2 + i * 7 * U;
    g.strokeStyle = i === 0 ? '#fff' : '#fff3';
    g.stroke();
  }
}

/**
 * Drain synchronous drawing steps for immediate hit testing. Only use this
 * outside opening recovery because yielded promises are never awaited here.
 */
export function finish<T>(steps: Generator<void | Promise<void>, T>) {
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

// Only the last window size survives a close, as lossless, encoded sheets.
// A late encoder writes into its own array even if the window has changed size.
let saved: { key: string; sheets: (Blob | null)[] } | undefined;

export type Carriage =
  ReturnType<typeof carriage> extends Generator<void | Promise<void>, infer T>
    ? T
    : never;
/**
 * Build a visit's glass and offscreen layers in batches.
 * @param c - Visible glass context. Resizing its backing store clears its pixels.
 * @param view - CSS dimensions and effective scale. Only an exact W, H, D
 * match can restore the stop-zero coast, foreground and rain on opening.
 * @param initial - Start at zero on open. A synchronous resize keeps the active stop.
 * @param surfaces - Caller-owned list for releasing sheets even if setup stops early.
 * @param opening - Visit signal for opening only. Await each yielded decode and
 * check cancellation before resuming. A failed decode falls back to painting.
 * @returns The generator completes with drawing and gesture controls. Call
 * snapshot before shrinking the canvases to allow reuse in this document.
 */
export function* carriage(
  c: Brush,
  view: View,
  initial: Stop,
  surfaces: HTMLCanvasElement[],
  opening?: AbortSignal,
) {
  yield;
  const { W, H, D, U } = view;
  const glass = c.canvas,
    texture = grainPattern(c);
  const key = [W, H, D].join();
  const sheets = saved?.key === key ? saved.sheets.slice() : [];

  function sheet(height = 1) {
    const g = paint(W * D, H * D * height);
    surfaces.push(g.canvas);
    return g;
  }

  // Three coasts cover the arriving, departing and preview scenes.
  // Repaint the spare sheet in place even during overlapping gestures.
  const pages = new Map<Stop, Brush>();
  let scene = initial,
    prev: Transition | undefined;
  function* layers(id: Stop) {
    const cached = pages.get(id);
    if (cached) return cached.canvas;
    let g: Brush | undefined;
    if (pages.size === 3) {
      for (const [key, value] of pages) {
        if (key === scene || key === prev?.id) continue;
        pages.delete(key);
        g = value;
        g.resetTransform();
        g.clearRect(0, 0, g.canvas.width, g.canvas.height);
        break;
      }
    }
    g ??= sheet();
    pages.set(id, g);
    return yield* coast(g, view, id);
  }
  glass.width = max(1, floor(W * D));
  glass.height = max(1, floor(H * D));

  // Resize and gesture painting stay synchronous. On a reopen, copy each
  // matching sheet back into the visit's own canvas before releasing the bitmap.
  function* restore(g: Brush, strokes: Generator<void, HTMLCanvasElement>, i: number) {
    const blob = sheets[i];
    if (opening && blob) {
      yield decode(g, blob, i);
      if (sheets[i]) return g.canvas;
    }
    return yield* strokes;
  }
  async function decode(g: Brush, blob: Blob, i: number) {
    let image: ImageBitmap | undefined;
    try {
      image = await createImageBitmap(blob);
      if (!opening?.aborted) g.drawImage(image, 0, 0);
    } catch {
      sheets[i] = null;
    } finally {
      image?.close();
    }
  }
  const skyArt = (id: Stop) => finish(layers(id));
  yield;
  const first = sheet();
  pages.set(scene, first);
  let page = yield* restore(first, coast(first, view, scene), 0),
    preview = page;
  yield;
  const strip = sheet(0.315);
  const front = yield* restore(strip, verge(strip, view), 1);
  yield;
  const drops = sheet();
  const rain = yield* restore(drops, droplets(drops, view), 2);
  yield;
  const mask = sheet();
  mask.scale(D, D);
  let t = 0,
    age = 0,
    blend = 0,
    length = 0,
    trail: Point[] = [],
    flight: Point[] = [],
    dirty = false;
  const peep = min(W, H) * 0.089;
  const ceiling = grad(c, 0, U * 5, 0, U * 39, '#fff2c300', '#fff2c31c', '#fff2c300');
  function reveal(points: Point[], radius: number, art: HTMLCanvasElement) {
    mask.clearRect(0, 0, W, H);
    maskLine(mask, points, radius, U);
    mask.globalCompositeOperation = 'source-in';
    mask.drawImage(art, 0, 0, W, H);
    mask.globalCompositeOperation = 'source-over';
  }
  function background() {
    if (prev && blend > 0) {
      c.drawImage(prev.art, 0, 0, W, H);
      effects(c, view, prev.id, blend, t);
      // Expand the visitor's actual line, even when it doubles back on itself.
      reveal(prev.line, peep + hypot(W, H) * (1 - blend) ** 1.6, page);
      c.drawImage(mask.canvas, 0, 0, W, H);
      dirty = true;
      effects(c, view, scene, clamp(1.25 - 1.9 * blend), t);
    } else {
      prev = undefined;
      c.drawImage(page, 0, 0, W, H);
      effects(c, view, scene, 1, t);
    }
  }
  function draw(dt = 0) {
    age += dt;
    t += dt;
    blend = max(0, blend - dt * 1.03);
    c.setTransform(D, 0, 0, D, 0, 0);
    background();
    if (scene === 0 || prev?.id === 0) {
      c.save();
      c.translate(0, scene === 0 ? 0 : -(1 - blend) * H * 1.2);
      c.globalAlpha = scene === 0 ? 1 : blend;
      wires(c, view, t);
      c.restore();
    }
    if (age > 6) flight.length = 0;
    else flock(c, U, scene, t, flight, age);
    const dx = mod(t * U * 98, W);
    c.drawImage(front, -dx, H * 0.685, W, H * 0.315);
    c.drawImage(front, W - dx - 0.5, H * 0.685, W + 1, H * 0.315);
    c.save();
    c.globalAlpha = 0.065;
    c.fillStyle = texture;
    c.fillRect(0, 0, W, H);
    c.restore();
    if (scene === 0 || prev?.id === 0) {
      c.save();
      c.globalAlpha = scene === 0 ? 1 : blend * blend;
      c.drawImage(rain, 0, 0, W, H);
      c.restore();
    }
    // Reflections from the ceiling lights.
    c.save();
    c.transform(1, -0.032, -0.43, 1, 0, 0);
    c.fillStyle = ceiling;
    for (let j = 0; j < 4; j++) {
      c.fillRect((j - 0.18) * W * 0.32, U * 5, W * 0.273, U * 37);
    }
    c.restore();

    const end = trail.at(-1);
    if (!end) return;
    if (dirty) {
      reveal(trail, peep, preview);
      dirty = false;
    }
    c.drawImage(mask.canvas, 0, 0, W, H);
    trace(c, U, trail, 1);
    glow(c, end.x, end.y, 36 * U, '#ffce62', 0.8);
    star(c, end.x, end.y, 14 * U, '#fffce7');
  }
  function begin(p: Point) {
    trail = [p];
    length = 0;
    dirty = true;
    preview = skyArt(zone(p, H));
  }
  function move(p: Point) {
    const d = extend(trail, p, U);
    if (d) {
      length += d;
      dirty = true;
    }
  }
  function cancel() {
    trail = [];
    preview = page;
  }
  function fly(run: boolean, circle = false) {
    if (circle)
      loop(view).forEach((p, i) => {
        if (i) move(p);
        else begin(p);
      });
    const q = trail[0];
    if (!q) return scene;
    const id = circle ? 4 : destination(trail, length, view);
    flight = length < min(W, H) * 0.09 ? tapFlight(q, view) : trail;
    age = run ? 0 : 0.31;
    if (id !== scene) {
      const next = skyArt(id);
      prev = run
        ? {
            art: page,
            id: scene,
            line: flight.filter((_, i) => i % 3 === 0 || i === flight.length - 1),
          }
        : undefined;
      blend = run ? 1 : 0;
      scene = id;
      page = next;
    }
    cancel();
    draw();
    return scene;
  }
  function arrow(key: string) {
    if (!trail.length)
      begin({
        x: 0.5 * W,
        y: (key === 'ArrowUp' ? 0.25 : key === 'ArrowDown' ? 0.77 : 0.5) * H,
      });
    const q = trail.at(-1);
    if (!q) return;
    const dx = Number(key === 'ArrowRight') - Number(key === 'ArrowLeft'),
      dy = Number(key === 'ArrowDown') - Number(key === 'ArrowUp');
    move({
      x: clamp(q.x + dx * W * 0.054, 0, W),
      y: clamp(q.y + dy * H * 0.057, 0, H),
    });
  }
  return {
    /**
     * Publish this size before releasing the surfaces. Encode only missing
     * sheets, without waiting for PNG callbacks. A quick reopen copies the
     * available slots and can repaint the rest, including an evicted coast.
     */
    snapshot() {
      saved = { key, sheets };
      [pages.get(0)?.canvas, front, rain].forEach((canvas, i) => {
        if (!sheets[i]) {
          try {
            canvas?.toBlob((blob) => {
              sheets[i] = blob;
            });
          } catch {
            // Snapshotting is optional. Teardown must always release the glass.
          }
        }
      });
    },
    draw,
    begin,
    move,
    fly,
    arrow,
    cancel,
    view,
    mark(g: Brush) {
      stamp(g, page, scene);
    },
    started: () => trail.length > 0,
    revealed: () => !prev,
    finish() {
      prev = undefined;
      blend = 0;
    },
    reset() {
      cancel();
      scene = 0;
      flight = [];
      prev = undefined;
      blend = 0;
      page = skyArt(0);
      preview = page;
      draw();
    },
  };
}
