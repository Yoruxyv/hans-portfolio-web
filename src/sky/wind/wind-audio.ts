// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { verified } from '@/sky/core/verified';
import { tracks } from './wind-recordings';
import type { environment, Source } from '@/sky/audio/environment';
interface Note {
  v: GainNode;
  nodes: Source[];
  end: number;
}

/** Create the bell and weather mix on the scene device using verified clips. */
export function mix(
  ctx: AudioContext,
  create: typeof environment,
  verify: typeof verified,
) {
  const { gain, filter, position, launch, noise, air, out, range, change, run } =
    create(verify, ctx, tracks, 238, 905, 18);
  const rate = ctx.sampleRate;
  const chimes: Note[] = [];
  let nextChime = Infinity;
  let lastGlass = -20,
    quietStrike = 0;
  // The clapper excites pairs of slightly split rim modes. Upper modes
  // disappear first. A diffuse return puts the glass under the eaves.
  const returnBus = filter('lowpass', 4900);
  {
    const ir = noise(0.48, 0.068, 0.016, 0.012);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (const [time, a] of [
        [0.019, 0.36],
        [0.036, -0.26],
        [0.058, 0.16],
        [0.084, -0.12],
      ] as const)
        d[Math.floor(rate * (time + range(-0.002, 0.002)))] = a;
    }
    const room = new ConvolverNode(ctx, { buffer: ir, disableNormalization: true });
    returnBus.connect(room).connect(gain(0.36)).connect(out);
  }
  function makeRoomForChime(t: number) {
    while ((chimes[0]?.end ?? Infinity) < t) chimes.shift();
    if (chimes.length < 10) return;
    const oldest = chimes.shift();
    if (!oldest) return;
    oldest.v.gain.setTargetAtTime(0, t, 0.009);
    for (const s of oldest.nodes) s.stop(t + 0.065);
  }
  function bell(hz: number, pan: number, force = 1) {
    const t = ctx.currentTime,
      f = hz * range(0.9993, 1.0007),
      gap = t - lastGlass;
    lastGlass = t;
    quietStrike = 1 + quietStrike * Math.exp(-Math.max(0, gap) / 0.135);
    const level =
      (force * range(0.93, 1.02) * Math.pow(1150 / f, 0.38)) / Math.sqrt(quietStrike);
    const v = gain(level),
      p = position(pan * 0.89);
    v.connect(p).connect(out);
    v.connect(returnBus);
    makeRoomForChime(t);
    const note: Note = { v, nodes: [], end: t + 3.55 };
    chimes.push(note);
    const bright = range(0.73, 1.08),
      split = range(1.35, 3.05);
    function excite(
      s: Source,
      target: AudioNode,
      a: number,
      attack: number,
      decay: number,
    ) {
      const e = gain(0);
      e.gain.setValueAtTime(0, t);
      e.gain.linearRampToValueAtTime(a, t + attack);
      e.gain.exponentialRampToValueAtTime(0.000002, t + decay);
      target.connect(e).connect(v);
      note.nodes.push(s);
      launch(s, t, t + decay + 0.003, 'buffer' in s ? range(0, 3) : null);
    }
    const tap = new AudioBufferSourceNode(ctx, { buffer: air });
    excite(
      tap,
      tap.connect(filter('bandpass', 2450, 0.77)),
      0.049 * bright,
      0.0009,
      0.051,
    );
    for (const [freq, a, tail] of [
      [f, 0.046, 3.35],
      [f + split, 0.017, 2.62],
      [f * 2.69, 0.011 * bright, 1.19],
      [f * 2.69 + 6.2, 0.005 * bright, 0.91],
      [f * 4.96, 0.004 * bright, 0.41],
      [f * 1.57, 0.007, 0.082],
    ] as const) {
      if (freq > Math.min(8200, rate * 0.44)) continue;
      const s = new OscillatorNode(ctx, { frequency: freq });
      excite(s, s, a, tail > 1.5 ? 0.0034 : 0.0015, tail);
    }
  }

  const stop = run(() => {
    if (ctx.currentTime >= nextChime) {
      bell(range(1090, 1410), range(-0.67, 0.67), 0.064);
      nextChime = ctx.currentTime + range(11, 23);
    }
  });
  return {
    play(id: number, i: number) {
      if (id !== -1) nextChime = Infinity;
      change(id, (setAir, layer, t) => {
        const bird = [
          [0.28, 3.64],
          [8.28, 4.18],
        ];
        switch (id) {
          case -1:
            setAir(0.063, 0.011);
            layer('grove', 0.004, 0.91, 3400);
            nextChime = t + range(1.9, 3.2);
            break;
          case 0:
            setAir(0.047, 0.008);
            layer('grove', 0.0046, 1.01, 4800);
            layer(
              'bird',
              0.00245,
              1.025,
              5250,
              0.07,
              0.58,
              bird,
              [8.3, 16.6],
              range(1.4, 2.9),
            );
            break;
          case 1:
            setAir(0.049, 0.017);
            layer('rain', 0.0102, 1, 7900);
            break;
          case 2:
            setAir(0.051, 0.006);
            layer('bugs', 0.0033, 0.996, 6200);
            layer(
              'festival',
              0.0047,
              0.94,
              1750,
              0,
              0.49,
              [
                [1.6, 2.38],
                [4.06, 2.53],
                [6.95, 2.28],
                [9.48, 2.39],
                [12.9, 1.83],
              ],
              [1.4, 5.6],
              1.52,
            );
            break;
          case 3:
            setAir(0.095, 0.015);
            layer('grove', 0.0084, 1.05, 7150, -0.12, 0.28);
            layer(
              'dry',
              0.0056,
              1.02,
              7900,
              0.08,
              0.58,
              [
                [0.28, 3.86],
                [4.1, 3.65],
                [1.66, 4.29],
              ],
              [2.5, 6.1],
              0.85,
            );
            break;
          case 4:
            setAir(0.014, 0.00096);
            break;
          case 5:
            setAir(0.041, 0.003);
            layer('summer', 0.0038, 0.954, 6250, 0.15, 0.24);
            layer('grove', 0.0029, 0.86, 2050, -0.26, 0.13);
            break;
        }
      });
      const hz = [1476, 1008, 1228, 1716, 866][i];
      if (hz) bell(hz, (i - 2) * 0.255);
    },

    stop,
  };
}
