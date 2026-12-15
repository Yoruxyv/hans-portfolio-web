// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
export const { abs, min, max, sin, cos, hypot, PI } = Math;
const { exp, atan2 } = Math;
export const clamp = (n: number, lo = 0, hi = 1) => min(hi, max(lo, n));
/** Ease between distinct thresholds a and b, clamping progress outside the interval. */
export function smooth(a: number, b: number, n: number) {
  const u = clamp((n - a) / (b - a));
  return u * u * (3 - 2 * u);
}

export type Point = { x: number; y: number };
type Wake = Point & { start: number };
function hatch(side: number, blue: boolean) {
  const angle = (side * PI) / 2 - 0.6;
  return {
    x: 0,
    y: side < 0 ? 802 : 318,
    angle,
    blue,
    speed: 400,
    beat: 0,
    depth: 0,
    length: 0,
    tail: new Float64Array(32).fill(angle),
  };
}
type Koi = ReturnType<typeof hatch>;

// Keep headings unwrapped, so a turn through π never flips the tail.
function swim(
  f: Koi,
  heading: number,
  speed: number,
  dt: number,
  scale: number,
  edge: number,
) {
  const delta = heading - f.angle;
  const error = atan2(sin(delta), cos(delta));
  const response = 1 - exp(-7 * dt);
  f.speed += (speed * (1 - 0.59 * smooth(0.45, 2.2, abs(error))) - f.speed) * response;
  f.angle += clamp(error * response, -6 * dt, 6 * dt);
  const distance = f.speed * dt;
  f.x = clamp(f.x + distance * scale * cos(f.angle), -edge + 9, edge - 9);
  f.y = clamp(f.y + distance * scale * sin(f.angle), 18, 860);
  f.length = min(256, f.length + distance);
  f.beat += dt * (4.2 + f.speed / 72);
  let prior = f.angle;
  const lag = exp(-(21 + f.speed / 12) * dt);
  for (const [i, angle] of f.tail.entries()) {
    prior += clamp((angle - prior) * lag, -0.14, 0.14);
    f.tail[i] = prior;
  }
}

/** Create an independent reflection model. The crossing callback records the koi. */
export function keeper(onCross?: () => void) {
  const light = { x: 0, y: 0 };
  const sky = {
    width: 0,
    radius: 111,
    scale: 1,
    time: 0,
    orbit: 1.38,
    target: 1.38,
    dark: 0,
    total: 0,
    fish: undefined as Koi | undefined,
    light,
    marks: [] as Wake[],
    message: 'right',
  };
  let side = 1,
    edge = 0,
    travel = 0,
    rate = 0;
  let born: number | undefined,
    active = 0,
    gate = 0,
    passes = 0;
  let aim: Point | undefined,
    lob: (Point & { start: number; wet: boolean }) | undefined;
  let heading = 1,
    water = 0;
  function resize(width: number) {
    const ratio = width / (sky.width || width);
    sky.width = width;
    edge = width / 2;
    sky.radius = min(111, width * 0.18);
    travel = min(3.85, edge / sky.radius - 0.76);
    sky.scale = clamp(width / 700, 0.54, 1.12);
    for (const p of [light, aim, lob, sky.fish, ...sky.marks]) if (p) p.x *= ratio;
    sky.target = clamp(sky.target, -travel, travel);
  }
  function align(value: number, animate = false) {
    rate = animate ? 2.4 : 25;
    sky.target = clamp(value, -travel, travel);
    if (value) side = Math.sign(value);
  }
  function toggle() {
    align(sky.target ? 0 : -side * 1.63, true);
  }
  function ripple(x: number, y: number) {
    if (sky.marks.length >= 4) sky.marks.shift();
    sky.marks.push({ x, y, start: sky.time });
  }
  function guide(x: number, y: number, tap = false) {
    aim = { x: clamp(x, -edge + 12, edge - 12), y: clamp(y, 24, 852) };
    active = sky.time;
    lob = undefined;
    gate = 0;
    sky.message = 'follow';
    if (tap) {
      Object.assign(light, aim);
      ripple(light.x, light.y);
    }
  }
  // A passive crossing has no completion callback.
  let crossing: typeof onCross;
  function cross() {
    const f = hatch(-gate, !sky.fish?.blue);
    sky.fish = f;
    active = sky.time;
    sky.message = (gate > 0 ? 'lake' : 'sky') + (f.blue ? 'Blue' : 'Gold');
    crossing?.();
    passes++;
    gate = 0;
    ripple(0, 802);
  }
  function call(port = passes % 2 ? -1 : 1, requested = true) {
    crossing = requested ? onCross : undefined;
    aim = lob = undefined;
    active = sky.time;
    gate = port;
  }
  function wake() {
    born = active = sky.time;
    passes = 0;
    sky.message = 'wake';
  }
  function clear() {
    sky.fish = aim = lob = undefined;
    gate = 0;
    born = undefined;
    water = 0;
    sky.message = 'gone';
  }

  // A low toss skips once on the water. A bead landing in the reflection
  // leads the keeper back through the other opening.
  function toss(f: Koi) {
    const wet = f.y > 551;
    lob = { x: f.x, y: f.y, start: sky.time, wet };
    sky.message = wet ? 'skip' : 'catch';
    aim = undefined;
  }
  function flight(throwing: NonNullable<typeof lob>) {
    const { time, scale } = sky;
    const { x, y, start, wet } = throwing;
    const u = clamp(time - start);
    light.x = clamp(x * (1 - 1.7 * u), -edge + 12, edge - 12);
    light.y =
      y + ((wet ? 790 : y + 64) - y) * u - 4 * u * (1 - u) * min(y - 14, 182 * scale);
    if (u === 1) {
      lob = undefined;
      if (wet) {
        ripple(light.x, 790);
        if (abs(light.x) < sky.radius) call(-1, false);
      }
    }
  }
  function lure(dt: number) {
    if (lob) {
      flight(lob);
      return;
    }
    const { time, scale } = sky;
    const quiet = time - active;
    if (!gate && !passes && quiet > 4.3) call(1, false);
    if (quiet > 5.6) aim = undefined;
    const alpha = 1 - exp(-dt * 15);
    const x = gate
      ? 0
      : (aim?.x ?? side * min(edge * 0.65, 300 * scale) * cos(quiet - 1.3));
    const y = gate ? (gate > 0 ? 318 : 802) : (aim?.y ?? 497 + 124 * sin(quiet * 1.87));
    light.x += (x - light.x) * alpha;
    light.y += (y - light.y) * alpha;
  }
  function chase(f: Koi, dt: number) {
    lure(dt);
    const dx = light.x - f.x,
      dy = light.y - f.y;
    const range = hypot(dx, dy) / sky.scale;
    const elapsed = sky.time - active;
    if (gate && ((range < 26 && elapsed > 0.3) || elapsed > 3.6)) {
      cross();
      return;
    }
    if (aim && range < 33 && f.length === 256) toss(f);
    const curve = gate || aim ? 0 : 1.29 * side * (1 - smooth(22, 114, range));
    const speed = clamp(range * 3, f.length < 256 ? 380 : 145, 720);
    const old = f.y;
    swim(f, atan2(dy, dx) + curve, speed, dt, sky.scale, edge);
    if ((old - 641) * (f.y - 641) < 0) ripple(f.x, 645);
  }

  // Reversing the transit arrests submersion immediately. Turn back as
  // the light fades, integrating the same speed, spine and tail phase.
  function dive(f: Koi, dt: number, distance: number) {
    const { scale } = sky;
    const back = abs(sky.target) < 0.19;
    if (!water) {
      heading = f.x > 0 ? -1 : 1;
      water = clamp(f.y + 90 * scale, 713, 818);
      aim = lob = undefined;
      gate = 0;
    }
    sky.message = back ? 'return' : 'dive';
    if (f.x * heading > edge - min(151 * scale, edge * 0.43)) heading *= -1;
    const rising = back && distance < 0.74;
    const pitch = rising ? -1.45 : clamp((834 - f.y) / 80, 0, 2);
    swim(f, atan2(pitch, heading), rising ? 355 : 325 - 205 * f.depth, dt, scale, edge);
    immerse(f, dt, back, rising, distance);
  }
  function immerse(
    f: Koi,
    dt: number,
    back: boolean,
    rising: boolean,
    distance: number,
  ) {
    const depth = f.depth;
    if (rising) f.depth = max(0, depth - dt * 1.38);
    else if (!back && (depth || f.y >= water)) f.depth += dt * 0.84;
    if (!depth && f.depth) ripple(f.x, water);
    if (depth < 0.36 && f.depth >= 0.36) ripple(f.x - 105 * heading * sky.scale, water);
    if (f.depth >= 1) clear();
    else if (rising && !f.depth && distance < 0.15) {
      water = 0;
      active = sky.time;
    }
  }

  function poseAt(distance: number) {
    if (distance > 0.15) {
      clear();
      return;
    }
    if (gate) cross();
    const f = (sky.fish ??= hatch(-1, false));
    const dir = (aim?.x ?? side) < 0 ? -1 : 1;
    light.x = aim?.x ?? dir * edge * 0.45;
    light.y = aim?.y ?? 529;
    f.x = light.x - dir * 27 * sky.scale;
    f.y = clamp(light.y, 88, 800);
    f.angle = dir > 0 ? 0.28 : PI - 0.28;
    f.tail.fill(f.angle);
    f.length = 256;
    f.beat = 2;
    f.depth = 0;
    water = 0;
  }
  function encounter(distance: number, dt: number, still: boolean) {
    if (distance < 0.055 && born === undefined) wake();
    if (born === undefined) {
      sky.message = distance > 2.03 ? 'day' : sky.orbit < 0 ? 'left' : 'right';
      return;
    }
    if (still) {
      poseAt(distance);
      return;
    }
    const f = sky.fish;
    if (!f) emerge(distance, sky.time - born);
    else if (water || (distance > 0.29 && abs(sky.target) >= 0.19))
      dive(f, dt, distance);
    else chase(f, dt);
  }
  function emerge(distance: number, age: number) {
    const u = clamp(age / 0.65);
    light.x = sky.radius * 0.78 * (1 - u);
    light.y = 240 + 562 * u * u;
    if (distance > 0.82) clear();
    else if (u === 1 || gate) {
      sky.fish = hatch(-1, false);
      ripple(0, 802);
    }
  }
  function step(dt: number, still = false) {
    sky.time += dt;
    const { time, target } = sky;
    if (still) sky.orbit = target;
    else if (!rate) sky.orbit = 1.38 - 0.245 * sin(time * 0.55);
    else sky.orbit += (target - sky.orbit) * (1 - exp(-rate * dt));
    const x = sky.orbit;
    const distance = abs(x);
    const deep = smooth(0.2, 0.026, distance);
    sky.dark =
      0.29 * smooth(1.81, 0.24, distance) +
      0.44 * smooth(0.98, 0.01, distance) +
      0.27 * deep;
    sky.total = deep;
    if (still) sky.marks.length = 0;
    encounter(distance, dt, still);
  }
  return {
    sky,
    step,
    guide,
    call,
    align,
    toggle,
    resize,
    get playing() {
      return born !== undefined && !water && abs(sky.target) < 0.19;
    },
  };
}
export type Sky = ReturnType<typeof keeper>['sky'];
