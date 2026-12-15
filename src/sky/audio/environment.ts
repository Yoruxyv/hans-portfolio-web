// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { verified } from '@/sky/core/verified';
import bird from './environment/bird.mp3?url&no-inline';
import bugs from './environment/bugs.mp3?url&no-inline';
const shared = {
  bird: [
    bird,
    'sha256-XqcbDFxxWUyRL5ZWeRkjXiovK2hWvpsHNSFqW08Cjbg=',
    1100,
    6200,
    0.04242974068663559,
  ],
  bugs: [
    bugs,
    'sha256-aZJN5DRa8CNjz7N3M5nRGNFanBJ7xLkK+R1lWo5j02w=',
    1200,
    6900,
    0.0851920319808851,
  ],
} as const;
type Recording = readonly [
  url: string,
  integrity: string,
  hp: number,
  lp: number,
  rms: number,
];
export type Source = AudioBufferSourceNode | OscillatorNode;
/**
 * Create a recording layer on a borrowed scene context.
 * @param verify - Fetch function enforcing origin, integrity and cancellation.
 * @param ctx - Scene clock and destination. The sound control closes this device.
 * @param exclusive - Scene clips added to the shared bird and insect recordings.
 * @param bass - Lower breeze filter center in Hz.
 * @param treble - Upper breeze filter center in Hz.
 * @param maxSeconds - Accept clips from nine seconds through this bound, at most stereo.
 * @param softArrival - Use the faster fade on the first weather selection.
 * @returns Mixing helpers. Call the disposer returned by run to stop scheduling,
 * abort pending loads, clear encoded and decoded caches and disconnect sources.
 */
export function environment<K extends string>(
  verify: typeof verified,
  ctx: AudioContext,
  exclusive: Record<K, Recording>,
  bass: number,
  treble: number,
  maxSeconds: number,
  softArrival = false,
) {
  type Key = K | keyof typeof shared;
  const tracks = { ...exclusive, ...shared };
  const random = Math.random;
  const range = (lo: number, hi: number) => lo + (hi - lo) * random(),
    rate = ctx.sampleRate,
    start = ctx.currentTime;
  const sources = new Set<Source>();
  const gain = (value: number) => new GainNode(ctx, { gain: value });
  const filter = (type: BiquadFilterType, frequency: number, Q = -3) =>
    new BiquadFilterNode(ctx, { type, frequency, Q });
  const position = (pan: number) =>
    new StereoPannerNode(ctx, { pan: Math.max(-1, Math.min(1, pan)) });
  const out = filter('highpass', 68, -4),
    master = gain(0.79);
  out.connect(master).connect(ctx.destination);
  function launch(
    s: Source,
    when: number,
    until?: number | null,
    offset?: number | null,
  ) {
    sources.add(s);
    s.onended = () => {
      sources.delete(s);
      playing.delete(s);
      s.disconnect();
    };
    if ('buffer' in s) s.start(when, offset ?? 0);
    else s.start(when);
    if (until != null) s.stop(until);
  }
  function noise(seconds: number, decay = 0, delay = 0, amplitude = 1) {
    const b = ctx.createBuffer(2, Math.ceil(rate * seconds), rate);
    for (let c = 0; c < 2; c++) {
      const x = b.getChannelData(c);
      for (let j = 0; j < x.length; j++)
        x[j] =
          (random() * 2 - 1) *
          (j < rate * delay ? 0 : amplitude) *
          (decay ? Math.exp(-j / (rate * decay)) : 1);
    }
    return b;
  }
  const air = noise(3.7);
  // Continuous low, diffuse air bridges the quieter parts of the recordings.
  function breeze(hz: number, q: number, speed: number) {
    const s = new AudioBufferSourceNode(ctx, {
        buffer: air,
        loop: true,
        playbackRate: range(0.82, 1.14),
      }),
      f = filter('bandpass', hz, q),
      v = gain(0),
      breath = gain(0.9);
    for (const [r, depth] of [
      [speed, 0.38],
      [speed * 1.61, 0.23],
      [speed * 0.38, 0.18],
    ] as const) {
      const l = new OscillatorNode(ctx, { frequency: r });
      l.connect(gain(depth)).connect(breath.gain);
      launch(l, start);
    }
    s.connect(f).connect(breath).connect(v).connect(out);
    launch(s, start, null, range(0, 3));
    return v.gain;
  }
  const low = breeze(bass, 0.88, 0.104),
    high = breeze(treble, 0.83, 0.137);

  // Verified bytes are session-local. An evicted track can be decoded again.
  const encoded = new Map<Key, ArrayBuffer>();
  const cache = new Map<Key, AudioBuffer>();
  // Serialize decoding. Browser decoders cannot cancel a job already in flight.
  let settling = 0,
    busy = false,
    scene = -2;
  const pending: (() => Promise<void>)[] = [];
  const decoder = new OfflineAudioContext(2, 1, 24000);
  let weather = gain(0),
    controller = new AbortController();
  const layers: (() => void)[] = [],
    playing = new Set<Source>();
  const rise = Float32Array.from({ length: 65 }, (_, i) =>
      Math.sin((i * Math.PI) / 128),
    ),
    fall = rise.slice().reverse();
  function schedule(
    buffer: AudioBuffer,
    key: Key,
    level: number,
    speed = 1,
    cutoff = 10000,
    pan = 0,
    width = 0.16,
    events?: number[][],
    rest: [number, number] = [2, 4],
    delay = 0,
  ) {
    const [, , hp, lp, rms] = tracks[key];
    let next = ctx.currentTime + delay,
      which = Math.floor(random() * (events?.length ?? 1)),
      overlap = 0;
    layers.push(() => {
      const t = ctx.currentTime;
      if (t + 0.22 < next) return;
      const at = Math.max(t + 0.015, next),
        rate = speed * range(0.966, 1.028),
        segment = events?.[which];
      const span = segment?.[1] ?? range(0.53, 0.79) * (buffer.duration - 0.55);
      const offset = segment?.[0] ?? range(0.23, buffer.duration - span - 0.23);
      const length = span / rate;
      const fadeIn = events ? 0.23 : overlap || range(0.63, 1.05);
      overlap = events ? 0.46 : Math.min(length * 0.32, range(1.48, 2.35));
      const s = new AudioBufferSourceNode(ctx, { buffer, playbackRate: rate }),
        v = gain(0);
      s.connect(filter('highpass', hp))
        .connect(filter('lowpass', Math.min(lp, cutoff)))
        .connect(gain((level * range(0.86, 1.08)) / rms))
        .connect(position(pan + range(-width, width)))
        .connect(v)
        .connect(weather);
      v.gain.setValueCurveAtTime(rise, at, fadeIn);
      v.gain.setValueCurveAtTime(fall, at + length - overlap, overlap);
      launch(s, at, at + length, offset);
      playing.add(s);
      if (events) {
        which =
          (which + 1 + Math.floor(random() * (events.length - 1))) % events.length;
        next = at + length + range(...rest);
      } else next = at + length - overlap;
    });
  }
  function add(
    ...args: Parameters<typeof schedule> extends [AudioBuffer, ...infer Rest]
      ? Rest
      : never
  ) {
    const [key] = args;
    const { signal } = controller;
    pending.push(async () => {
      let buffer = cache.get(key);
      if (!buffer) {
        const [url, integrity, , , rms] = tracks[key];
        const deadline = AbortSignal.any([signal, AbortSignal.timeout(6500)]);
        const bytes =
          encoded.get(key) ??
          (await (await verify(url, integrity, deadline)).arrayBuffer());
        deadline.throwIfAborted();
        buffer = await decoder.decodeAudioData(bytes.slice(0));
        deadline.throwIfAborted();
        if (
          buffer.duration > maxSeconds ||
          buffer.duration < 9 ||
          buffer.numberOfChannels > 2
        )
          return;
        soften(key, buffer, rms);
        encoded.set(key, bytes);
      }
      cache.delete(key);
      cache.set(key, buffer);
      const first = cache.keys().next().value;
      if (first && cache.size > 3) cache.delete(first);
      schedule(buffer, ...args);
    });
  }
  function ready() {
    // Each field layer is optional. A failed recording must not block the next.
    busy = false;
  }
  function clear() {
    clearTimeout(settling);
    controller.abort();
    pending.length = layers.length = 0;
    weather.gain.setTargetAtTime(0, ctx.currentTime, 0.255);
    for (const s of playing) s.stop(ctx.currentTime + 1.9);
    playing.clear();
  }
  function change(
    id: number,
    arrange: (
      setAir: (a: number, b: number) => void,
      layer: typeof add,
      t: number,
    ) => void,
  ) {
    if (id === scene) return;
    const arrival = scene === -2 && softArrival;
    clear();
    controller = new AbortController();
    scene = id;
    const t = ctx.currentTime;
    weather = gain(0);
    weather.connect(out);
    weather.gain.setTargetAtTime(1, t, arrival ? 0.18 : 0.28);
    const setAir = (a: number, b: number) => {
      low.setTargetAtTime(a, t, arrival ? 0.31 : 0.48);
      high.setTargetAtTime(b, t, arrival ? 0.42 : 0.63);
    };

    // During a sweep only the settled scene acquires new buffers.
    settling = window.setTimeout(() => {
      arrange(setAir, add, t);
    }, 125);
  }
  return {
    change,
    gain,
    filter,
    position,
    launch,
    noise,
    air,
    out,
    range,
    run: (tick?: () => void) => {
      const timer = window.setInterval(() => {
        const next = !busy && pending.shift();
        if (next) {
          busy = true;
          next().then(ready, ready);
        }
        for (const play of layers) play();
        tick?.();
      }, 82);
      return () => {
        clearInterval(timer);
        clear();
        master.disconnect();
        encoded.clear();
        cache.clear();
        for (const s of sources) {
          s.onended = null;
          s.stop();
          s.disconnect();
        }
        sources.clear();
      };
    },
  };
}
function soften(key: string, b: AudioBuffer, rms: number) {
  if (key !== 'rain' && key !== 'festival') return;
  const a = b.getChannelData(0),
    z = b.getChannelData(b.numberOfChannels - 1);
  const limit = rms * (key === 'rain' ? 5 : 12),
    step = Math.exp(-1 / (0.005 * b.sampleRate));
  const peaks = new Float32Array(a.length),
    release = Math.exp(-1 / (0.024 * b.sampleRate));
  let peak = 0;
  for (let j = a.length - 1; j >= 0; j--)
    peaks[j] = peak = Math.max(peak * step, Math.abs(a[j] ?? 0), Math.abs(z[j] ?? 0));
  for (let j = 0; j < a.length; j++) {
    peak = Math.max(peaks[j] ?? 0, peak * release);
    if (peak > limit) {
      const reduce = limit / peak;
      a[j] = (a[j] ?? 0) * reduce;
      if (z !== a) z[j] = (z[j] ?? 0) * reduce;
    }
  }
}
