// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { Brush } from '../night-brush';
import { clamp, type Night } from '../night-field';
import { context2D, sizeCanvas } from '@/sky/core/starlight';
const { sin, cos, PI } = Math;

// A phone can scroll the document between sky frames. Keep the planet in
// that same scrolling layer, with the fixed sky as a fallback if 2D fails.
/**
 * Keep the mobile planet in the scrolling layer. A null context from prepare
 * selects the fixed sky fallback. Clear releases the backing pixels.
 */
export function planetLayer({ layer, signal }: Night) {
  let canvas: HTMLCanvasElement | undefined;
  let context: CanvasRenderingContext2D | null = null;
  function clear() {
    if (!canvas?.isConnected) return;
    canvas.remove();
    canvas.width = canvas.height = 1;
  }
  signal.addEventListener('abort', clear, { once: true });

  function prepare(width: number, scroll: number, x: number, y: number) {
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'sky-planet';
      canvas.setAttribute('aria-hidden', 'true');
      context = context2D(canvas);
    }
    if (!context) return null;
    // Allow for the moons and their glows at the largest supported scale.
    const w = Math.min(width, 240);
    const h = 144;
    const left = clamp(Math.round(x - w / 2), 0, width - w);
    const top = Math.round(scroll + y - h / 2);
    const ratio = Math.min(devicePixelRatio, 1.5);
    sizeCanvas(canvas, w, h, ratio);
    canvas.style.width = `${String(w)}px`;
    canvas.style.height = `${String(h)}px`;
    canvas.style.translate = `${String(left)}px ${String(top)}px`;
    if (!canvas.isConnected) layer.after(canvas);
    context.resetTransform();
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.scale(canvas.width / w, canvas.height / h);
    context.translate(-left, scroll - top);
    return context;
  }
  return { prepare, clear };
}

/** Bind ring and planet drawing to the brush used by the active sky layer. */
export function makePlanet(brush: Brush) {
  const { layerAt, dot, slash, glow, shape, ramp, oval, diamond, halo, stamp } = brush;
  function globe() {
    const ocean = brush.ink.createRadialGradient(-16, -20, 4, 3, 3, 38);
    [
      '#fff9bd',
      '#ffd085',
      '#df8c51',
      '#987361',
      '#497fa2',
      '#213c72',
      '#152143',
    ].forEach((c, i) => {
      ocean.addColorStop(i / 6, c);
    });
    dot(0, 0, 31, ocean);
    brush.ink.save();
    brush.ink.clip();
    brush.ink.rotate(-0.32);
    const pigments = [
      '#fff4bb',
      '#ffca67',
      '#c77e47',
      '#ab4c33',
      '#fee4a2',
      '#6fbaba',
      '#204773',
      '#6ca9c7',
      '#466399',
      '#19345b',
      '#e7c689',
      '#ffcd7d',
      '#c6793d',
      '#277087',
      '#539cc1',
      '#244375',
    ];
    // Strata bend towards the equator. Broken short strokes keep the cuts tangible.
    for (const [i, pigment] of pigments.entries()) {
      const y = -34 + i * 4;
      const bend = 10 - 0.003 * y * y;
      slash(
        -35,
        y - 2,
        -4,
        y + bend * 1.7,
        35,
        y - 1,
        pigment + 'bb',
        3.5 + 1.25 * cos(i * 11),
      );
      for (let j = 0; j < 9; j++) {
        const x = -32 + ((j * 19 + i * 17) % 61);
        const end = x + 5 + 6 * (1 + sin(i * 7 + j * 23));
        const base = (k: number) =>
          y + bend * 0.82 - k * k * 0.008 + sin(i + j * 3) * 1.9;
        slash(
          x,
          base(x),
          (x + end) / 2,
          base((x + end) / 2) + 0.72,
          end,
          base(end),
          [
            pigment,
            (pigments[(i + 1) % pigments.length] ?? pigment) + 'bb',
            '#ffedb59c',
            '#7f59366e',
          ][j % 4] ?? '#ffedb5',
          0.7 + 0.91 * (1 + cos(j * 5 + i)),
        );
      }
    }
    for (let i = 0; i < 7; i++)
      oval(
        -9,
        6,
        10 - i * 1.38,
        3.9 - i * 0.51,
        0.16,
        ['#286388', '#76bec4', '#ffd988', '#d4964a', '#f7de99', '#836646', '#fff1b0'][
          i
        ] ?? '#fff1b0',
        1.24,
        i * 0.55,
        5.1 + i * 0.51,
      );
    const night = brush.ink.createRadialGradient(-20, -20, 7, -17, -18, 55);
    night.addColorStop(0, '#ffeb9d42');
    night.addColorStop(0.47, '#f4ac4500');
    night.addColorStop(0.92, '#05183ae3');
    night.addColorStop(1, '#0b2764ac');
    dot(0, 0, 33, night);
    brush.ink.restore();
    oval(0, 0, 30.5, 30.5, 0, '#96c8e0ac', 1.1, 0, PI * 2);
    oval(0, 0, 31, 31, 0, '#ffd17e', 1.6, 2.8, 5.15);
    oval(0, 0, 30, 30, 0, '#fff4c2', 1.55, 3.45, 4.6);
    oval(0, 0, 31.2, 31.2, 0, '#ffda7d76', 0.97, 4.6, 5.64);
  }
  function satellite(x: number, y: number, r: number, warm: boolean) {
    layerAt(x, y, 0, r / 6, 1, () => {
      glow(0, 0, 20, warm, 0.58);
      dot(0, 0, 6, warm ? '#8b4e33' : '#325286');
      dot(-0.95, -0.68, 5, warm ? '#e39648' : '#7eb5dd');
      shape('M-2 5Q-9 1 -4 -4 Q0 -8 5 -3 Q-3 -5 -2 5', warm ? '#fff1af' : '#fffce3');
      dot(0.7, -1.4, 1.38, warm ? '#cb7238' : '#5181b9');
      dot(-2, -3.1, 0.86, '#fffddc');
      oval(0, 0, 6, 6, 0, '#fff0b8b0', 0.7);
    });
  }
  function planet(t: number, z: number, hover: boolean) {
    halo(48, hover ? '#f5ab43' : '#7cbce1');
    const tilt = -0.345 + 0.056 * sin(0.8 * t) + 0.69 * z;
    function ring(front: boolean) {
      const start = front ? 0 : PI,
        end = start + PI;
      layerAt(0, 0, tilt, 1, 1, () => {
        const shine = ramp(
          -67,
          0,
          65,
          0,
          '#d6823b',
          '#ffeaa1',
          '#fff1bf',
          '#d59240',
          '#fff6bb',
        );
        if (front) oval(0, 4, 55, 11, 0, '#0d21449d', 7, 0.85, 2.23);
        const colors = [
          '#8b948f',
          '#9cc9d1',
          '#403b3d',
          '#cea256',
          shine,
          '#986134',
          '#ce883c',
          shine,
          '#f3c067cc',
        ];
        for (let i = 0; i < 9; i++) {
          const r = 42 + 3 * i;
          oval(
            0,
            0,
            r,
            r * (0.19 + 0.046 * z),
            0,
            colors[i] ?? shine,
            ([0.8, 1.35, 1.6, 1.7, 2.6, 1.1, 1.2, 1.36, 0.65] as const)[i],
            start,
            end,
          );
        }
        for (let k = 0; k < 27; k++) {
          const a = start + ((k * 1.37 + t * 0.43) % 2.91);
          const r = 48 + (k % 7) * 3;
          oval(
            0,
            0,
            r,
            r * (0.19 + 0.046 * z),
            0,
            k % 3 ? '#fff8bca9' : '#e5f0ff8c',
            k % 2 ? 0.81 : 1.1,
            a,
            a + 0.056 * ((k % 3) + 1),
          );
        }
      });
    }
    const orbits = [tilt, 0.33 - z * 0.81, -0.16 - 0.57 * z] as const;
    function moons(front: boolean) {
      for (const i of [0, 1, 2] as const) {
        const a = orbits[i];
        const l = ([78, 65, 48] as const)[i],
          h = ([13, 17, 18] as const)[i] + z * 4;
        const f =
          t * ([0.41, -0.59, 0.85] as const)[i] +
          ([0.29, 2.69, 2.8] as const)[i] +
          z * ([2.51, 4.27, 5.4] as const)[i];
        layerAt(0, 0, a, 1, i === 2 ? z : 1, () => {
          const start = front ? 0 : PI;
          oval(0, 0, l, h, 0, '#f9d98b', 0.35 + 0.62 * z, start, start + PI);
          if (sin(f) > 0 !== front) return;
          const x = l * cos(f),
            y = h * sin(f);
          if (z > 0) {
            oval(0, 0, l, h, 0, '#ffdb854d', 3 * z, f - 0.57, f);
            oval(0, 0, l, h, 0, '#fff2b1', 1.5 * z, f - 0.42, f);
          }
          satellite(x, y, ([6, 4.6, 3.2] as const)[i], i > 0);
        });
      }
    }
    moons(false);
    ring(false);
    stamp('sphere', 35, globe);
    ring(true);
    moons(true);
    diamond(-47, 15 + 9 * sin(-tilt * 2) - z * 36, 3.9 + 1.2 * cos(2.2 * t), '#fff4b3');
    if (z > 0.04) {
      glow(-26, -17, 29, true, z * 0.84);
      diamond(-26, -17, 8 * z, '#fff5b6');
    }
  }

  return planet;
}
