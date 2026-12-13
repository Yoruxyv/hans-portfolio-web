import { verified } from './verified';
import { tracks } from './wind-recordings';
type Source = AudioBufferSourceNode | OscillatorNode;
interface Note {
  v: GainNode;
  nodes: Source[];
  end: number;
}
type Key = keyof typeof tracks;
export function mix(ctx: AudioContext) {
  const random = Math.random;
  const range = (lo: number, hi: number) => lo + (hi - lo) * random(),
    rate = ctx.sampleRate,
    start = ctx.currentTime;
  const sources = new Set<Source>(),
    chimes: Note[] = [];
  let lastGlass = -20,
    quietStrike = 0;
  function gain(level: number) {
    const v = ctx.createGain();
    v.gain.value = level;
    return v;
  }
  function filter(type: BiquadFilterType, hz: number, q = -3) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    return f;
  }
  function position(x: number) {
    const node = ctx.createStereoPanner();
    node.pan.value = Math.max(-1, Math.min(1, x));
    return node;
  }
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
      s.disconnect();
    };
    if (offset == null || !('buffer' in s)) s.start(when);
    else s.start(when, offset);
    if (until != null) s.stop(until);
  }
  function noise(seconds: number, decay = 0) {
    const b = ctx.createBuffer(2, Math.ceil(rate * seconds), rate);
    for (let c = 0; c < 2; c++) {
      const x = b.getChannelData(c);
      for (let j = 0; j < x.length; j++)
        x[j] = (random() * 2 - 1) * (decay ? Math.exp(-j / (rate * decay)) : 1);
    }
    return b;
  }
  const air = noise(3.7);
  // Continuous low, diffuse air bridges the quieter parts of the recordings.
  function breeze(hz: number, q: number, speed: number) {
    const s = ctx.createBufferSource(),
      f = filter('bandpass', hz, q),
      v = gain(0),
      breath = gain(0.9);
    s.buffer = air;
    s.loop = true;
    s.playbackRate.value = range(0.82, 1.14);
    for (const [r, depth] of [
      [speed, 0.38],
      [speed * 1.61, 0.23],
      [speed * 0.38, 0.18],
    ] as const) {
      const l = ctx.createOscillator();
      l.frequency.value = r;
      l.connect(gain(depth)).connect(breath.gain);
      launch(l, start);
    }
    s.connect(f).connect(breath).connect(v).connect(out);
    launch(s, start, null, range(0, 3));
    return v.gain;
  }
  const low = breeze(238, 0.88, 0.104),
    high = breeze(905, 0.83, 0.137);
  // The clapper excites pairs of slightly split rim modes. Upper modes
  // disappear first. A diffuse return puts the glass under the eaves.
  const returnBus = filter('lowpass', 4900);
  {
    const ir = noise(0.48, 0.068);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < d.length; i++)
        d[i] = (d[i] ?? 0) * (i < rate * 0.016 ? 0 : 0.012);
      for (const [time, a] of [
        [0.019, 0.36],
        [0.036, -0.26],
        [0.058, 0.16],
        [0.084, -0.12],
      ] as const)
        d[Math.floor(rate * (time + range(-0.002, 0.002)))] = a;
    }
    const room = ctx.createConvolver();
    room.normalize = false;
    room.buffer = ir;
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
  function bell(hz: number, pan: number, force = 1, at = ctx.currentTime) {
    const t = Math.max(ctx.currentTime, at),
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
    const tap = ctx.createBufferSource();
    tap.buffer = air;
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
      const s = ctx.createOscillator();
      s.frequency.value = freq;
      excite(s, s, a, tail > 1.5 ? 0.0034 : 0.0015, tail);
    }
  }
  // Only seven verified files can enter this session. Retain their compressed
  // bytes to avoid another transfer after the PCM cache evicts a recording.
  const encoded = new Map<Key, ArrayBuffer>();
  const cache = new Map<Key, AudioBuffer>();
  // Serialize decoding. Browser decoders cannot cancel a job already in flight.
  let work = Promise.resolve(),
    scene = -2,
    nextChime = 0;
  const decoder = new OfflineAudioContext(2, 1, 24000);
  let weather = gain(0),
    controller = new AbortController();
  const layers = new Set<() => void>(),
    playing = new Set<AudioBufferSourceNode>();
  const rise = Float32Array.from({ length: 65 }, (_, i) =>
      Math.sin((i * Math.PI) / 128),
    ),
    fall = rise.slice().reverse();
  function schedule(
    key: Key,
    buffer: AudioBuffer,
    level: number,
    speed: number,
    cutoff: number,
    pan: number,
    width: number,
    events: number[][] | undefined,
    rest: number[],
    delay: number,
  ) {
    const { hp, lp, rms } = tracks[key];
    let next = ctx.currentTime + delay,
      which = Math.floor(random() * (events?.length ?? 1)),
      overlap = 0;
    layers.add(() => {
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
      const s = ctx.createBufferSource(),
        v = gain(0);
      s.buffer = buffer;
      s.playbackRate.value = rate;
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
      s.addEventListener(
        'ended',
        () => {
          playing.delete(s);
        },
        { once: true },
      );
      if (events) {
        which =
          (which + 1 + Math.floor(random() * (events.length - 1))) % events.length;
        next = at + length + range(rest[0] ?? 2, rest[1] ?? 4);
      } else next = at + length - overlap;
    });
  }
  function layer(
    key: Key,
    level: number,
    speed = 1,
    cutoff = 10000,
    pan = 0,
    width = 0.16,
    events?: number[][],
    rest: number[] = [],
    delay = 0,
  ) {
    const { signal } = controller;
    work = work
      .then(async () => {
        signal.throwIfAborted();
        let buffer = cache.get(key);
        if (!buffer) {
          const { url, integrity } = tracks[key];
          const timeout = new AbortController();
          const abort = () => {
            timeout.abort();
          };
          const timer = window.setTimeout(abort, 6500);
          signal.addEventListener('abort', abort, { once: true });
          try {
            const bytes =
              encoded.get(key) ??
              (await (await verified(url, integrity, timeout.signal)).arrayBuffer());
            timeout.signal.throwIfAborted();
            buffer = await decoder.decodeAudioData(bytes.slice(0));
            timeout.signal.throwIfAborted();
            if (
              buffer.duration > 18 ||
              buffer.duration < 9 ||
              buffer.numberOfChannels > 2
            )
              return;
            soften(key, buffer);
            encoded.set(key, bytes);
          } finally {
            clearTimeout(timer);
            signal.removeEventListener('abort', abort);
          }
        }
        cache.delete(key);
        cache.set(key, buffer);
        const first = cache.keys().next().value;
        if (first && cache.size > 3) cache.delete(first);
        schedule(key, buffer, level, speed, cutoff, pan, width, events, rest, delay);
      })
      .catch(() => {
        /* Each field layer is optional. Glass and air remain playable. */
      });
  }
  function clear() {
    controller.abort();
    layers.clear();
    weather.gain.setTargetAtTime(0, ctx.currentTime, 0.255);
    for (const s of playing) s.stop(ctx.currentTime + 1.9);
    playing.clear();
  }
  function change(id: number) {
    clear();
    controller = new AbortController();
    scene = id;
    const t = ctx.currentTime;
    weather = gain(0);
    weather.connect(out);
    weather.gain.setTargetAtTime(1, t, 0.28);
    const setAir = (a: number, b: number) => {
      low.setTargetAtTime(a, t, 0.48);
      high.setTargetAtTime(b, t, 0.63);
    };
    const bird = [
      [0.28, 3.64],
      [8.28, 4.18],
    ];
    // A sweep can pass four other scenes before settling. Do not fetch their weather.
    const timer = window.setTimeout(() => {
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
    }, 125);
    controller.signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
      },
      { once: true },
    );
  }
  const timer = window.setInterval(() => {
    for (const tick of layers) tick();
    if (scene === -1 && nextChime && ctx.currentTime >= nextChime) {
      bell(range(1090, 1410), range(-0.67, 0.67), 0.064);
      nextChime = ctx.currentTime + range(11, 23);
    }
  }, 82);
  return {
    play(id: number, i: number) {
      if (scene !== id) change(id);
      const hz = [1476, 1008, 1228, 1716, 866][i];
      if (hz) bell(hz, (i - 2) * 0.255);
    },
    stop() {
      clearInterval(timer);
      clear();
      master.disconnect();
      encoded.clear();
      cache.clear();
      chimes.length = 0;
      for (const s of sources) {
        s.onended = null;
        s.stop();
        s.disconnect();
      }
      sources.clear();
    },
  };
}
function soften(key: Key, b: AudioBuffer) {
  if (key !== 'rain' && key !== 'festival') return;
  const a = b.getChannelData(0),
    z = b.getChannelData(b.numberOfChannels - 1);
  const limit = tracks[key].rms * (key === 'rain' ? 5 : 12),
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
