// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
/** Allocate the reusable noise source at the device sample rate. */
export function grain(ctx: AudioContext) {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const samples = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return noise;
}

/**
 * Schedule a cue using the session's context and reusable noise buffer.
 * The caller owns the output bus and fades it on cancellation.
 * @param direction - Stereo travel sign, negative for a backward page turn.
 * @param start - Absolute start time in audio-context seconds.
 * @returns Voice builders and the last scheduled source for waveform feedback.
 */
export function palette(
  ctx: AudioContext,
  bus: GainNode,
  noise: AudioBuffer,
  direction: number,
  start: number,
) {
  const random = Math.random;
  let last: AudioScheduledSourceNode | undefined;
  let finish = 0;
  function stroke(
    at: number,
    length: number,
    from: number,
    to: number,
    level: number,
    rise: number,
    left: number,
    right: number,
    q?: number,
  ) {
    const time = start + at;
    const pan = new StereoPannerNode(ctx, { pan: left * direction });
    pan.pan
      .setValueAtTime(left * direction, time)
      .linearRampToValueAtTime(right * direction, time + length);
    const envelope = new GainNode(ctx, { gain: 0 });
    envelope.connect(pan).connect(bus);
    const pitch = (param: AudioParam) =>
      param
        .setValueAtTime(from, time)
        .exponentialRampToValueAtTime(to, time + length * 0.82);
    let source: AudioScheduledSourceNode;
    if (q) {
      const sample = new AudioBufferSourceNode(ctx, { buffer: noise });
      source = sample;
      const band = new BiquadFilterNode(ctx, { type: 'bandpass', Q: q });
      pitch(band.frequency);
      source
        .connect(band)
        .connect(
          new BiquadFilterNode(ctx, {
            type: 'lowpass',
            frequency: Math.min(7400, Math.max(from, to) * 1.65),
            Q: -4,
          }),
        )
        .connect(envelope);
      sample.start(time, random() * 0.38);
      level *= Math.sqrt(1500 / Math.sqrt(from * to));
    } else {
      const tone = new OscillatorNode(ctx);
      source = tone;
      pitch(tone.frequency);
      source.connect(envelope);
      source.start(time);
    }
    source.stop(time + length);
    if (time + length > finish) {
      finish = time + length;
      last = source;
    }
    envelope.gain
      .setValueAtTime(0, time)
      .linearRampToValueAtTime(level, time + length * rise)
      .exponentialRampToValueAtTime(
        level * 0.29,
        time + length * (rise + (1 - rise) * 0.51),
      )
      .exponentialRampToValueAtTime(0.000002, time + length);
  }
  function brush(
    at: number,
    d: number,
    f: number,
    h: number,
    g: number,
    rise = 0.24,
    p = 0,
    to = p,
    q = 0.84,
  ) {
    stroke(at, d, f, h, g, rise, p, to, q);
  }
  function glow(at: number, d: number, f: number, g: number, p = 0) {
    stroke(at, d, f * 0.984, f, g, 0.26, p - 0.12, -p);
    stroke(at + 0.05 * d, d * 0.95, f * 0.995, f * 1.008, g * 0.55, 0.31, p + 0.12, -p);
    stroke(at + 0.11 * d, d * 0.89, f * 2.027, f * 2.048, g * 0.26, 0.36, p - 0.12, -p);
    stroke(
      at + 0.185 * d,
      d * 0.815,
      f * 3.107,
      f * 3.129,
      g * 0.085,
      0.4,
      p + 0.12,
      -p,
    );
  }
  function fibres(
    at: number,
    d: number,
    n: number,
    f: number,
    g: number,
    p: number,
    to: number,
  ) {
    for (let i = 0; i < n; i++) {
      const u = (i + random() * 0.7) / n,
        x = p + u * (to - p),
        fr = f * (0.67 + random() * 0.67);
      brush(
        at + u * d,
        0.028 + random() * 0.078,
        fr,
        fr * (0.34 + 0.5 * random()),
        g * (0.34 + 0.66 * Math.sin(u * Math.PI)) * (0.6 + 0.4 * random()),
        0.08,
        x,
        x,
        0.95,
      );
    }
  }
  function cloth(at: number, d: number, f: number, g: number, p: number, to: number) {
    brush(at, d, f, f * 0.42, g, 0.35, p, to);
    brush(at + d * 0.13, d * 0.79, f * 1.84, f * 0.56, g * 0.41, 0.23, p, to, 1.6);
  }
  return {
    brush,
    cloth,
    glow,
    fibres,
    stroke,
    get last() {
      return last;
    },
  };
}
export type Palette = ReturnType<typeof palette>;
