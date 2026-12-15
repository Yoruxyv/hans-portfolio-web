// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
// World units use a 900-unit tall window regardless of the viewport density.
const { min, max, sin, cos, hypot, pow, abs, PI: pi } = Math;
const petDuration = 1.42;
export const clamp = (v: number, a = 0, b = 1) => min(b, max(a, v));
export const mix = (a: number, b: number, u: number) => a + (b - a) * u;
/** Ease between distinct thresholds a and b, clamping progress outside the interval. */
export function smooth(a: number, b: number, x: number) {
  const u = clamp((x - a) / (b - a));
  return u * u * (3 - 2 * u);
}
export type Point = { x: number; y: number };
type Joint =
  'x' | 'y' | 'up' | 'tilt' | 'lean' | 'stretch' | 'duck' | 'pet' | 'doze' | 'dilate';
type Body = Partial<Record<Joint | `${Joint}V`, number>>;
// Positions are measured from the middle of the window. Paw, chest and
// muzzle offsets use kitten space relative to the sill. K is its display
// scale, R the half-width of the frame and W the width of the whole scene.
/** Create independent animation state for one room, isolated from previous visits. */
export function visitorMotion() {
  const lamp = { x: 0, y: 0, xV: 0, yV: 0 },
    aim = { x: 0, y: 0 },
    head = { x: 0, y: 600 };
  let W = 0,
    K = 1,
    sill = 0,
    R = 0,
    clock = 0,
    still = false;
  const cat = {
    xV: 0,
    upV: 0,
    x: 0,
    lean: 0,
    tilt: 0,
    up: 0,
    stretch: 0,
    duck: 0,
    pet: 0,
    twitch: 0,
    blink: 0,
    doze: 0,
    dilate: 0.5,
    squish: 0,
    paw: 1,
    reach: 0,
    grabX: 120,
    grabY: -120,
    tailSide: -1,
  };

  // Three damped substeps keep a sudden change of target soft even on slow frames.
  function spring(
    o: Body,
    k: Joint,
    target: number,
    rate: number,
    damping: number,
    dt: number,
  ) {
    const velocity = `${k}V` as const;
    let v = o[velocity] ?? 0,
      position = o[k] ?? 0;
    if (still) {
      o[k] = target;
      o[velocity] = 0;
      return;
    }
    for (let i = 0; i < 3; i++) {
      v += (((target - position) * rate * rate - 2 * damping * rate * v) * dt) / 3;
      position += v * dt;
    }
    o[k] = position;
    o[velocity] = v;
  }
  const rand = (a: number, b: number) => mix(a, b, Math.random());
  const fire: {
    x: number;
    y: number;
    t: number;
    dx: number;
    dy: number;
    life: number;
    burst: boolean;
  }[] = [];
  let lastMove = -40,
    petTime = -40,
    bat = -40,
    press = -40,
    played = false,
    previousBlink = -30,
    nextBlink = 2.3,
    touchingLight = false;
  function dust(burst = false) {
    if (still) return;
    for (let i = 0; i < (burst ? 11 : 1) && fire.length < 80; i++)
      fire.push({
        x: lamp.x,
        y: lamp.y,
        t: clock,
        dx: rand(-1, 1) * (burst ? 117 : 20),
        dy: rand(-1, 0.5) * (burst ? 130 : 25),
        life: rand(0.33, 0.91),
        burst,
      });
  }

  function resize(width: number) {
    W = width;
    const compact = W < 835;
    R = min(475, W * (compact ? 0.475 : 0.405));
    sill = compact ? 692 : 714;
    K = clamp(W / 482, 0.68, 1.15);
    aim.x = R * 0.43;
    aim.y = sill - 228 * K;
    lamp.x = aim.x;
    lamp.y = aim.y;
    cat.x = cat.xV = 0;
    return { R, sill, compact };
  }
  function point(q: Point, click: boolean, held: boolean) {
    if (!R) return false;
    const before = hypot(q.x - aim.x, q.y - aim.y),
      faceDist = hypot(q.x - head.x, (q.y - head.y) * 1.17) / K;
    if (!click && before < 2) return false;
    if (!played) cat.tailSide = q.x > 0 ? -1 : 1;
    played = true;
    lastMove = clock;
    aim.x = q.x;
    aim.y = q.y;
    // A tap gets a slightly wider target than a passing stroke.
    if ((click && faceDist < 111) || (held && faceDist < 103)) {
      petTime = clock;
      bat = press = -40;
      return true;
    }
    if (!click && !still) return false;
    petTime = -40;
    press = click ? clock : -40;
    if (click && clock - bat > 0.66) bat = -40;
    return false;
  }
  function step(dt: number, fixed: boolean, pressedNow: boolean) {
    still = fixed;
    if (!still) clock += dt;
    const t = clock,
      quiet = t - lastMove,
      petAge = t - petTime;
    const pet = petAge < petDuration,
      doze = played && !pressedNow && quiet > 5.1;
    const leap = t - press < 0.88;
    const { x, y } = targetLight(t, doze);
    const speed = hypot(lamp.xV, lamp.yV);
    const stretch = clamp((sill - y - 223 * K) / (160 * K));
    const reachWidth = max(12, R - 161 * K);

    let target = played ? clamp(x * 0.79, -reachWidth, reachWidth) : 0;
    if (doze || pet) target = cat.x;
    spring(cat, 'x', target, pet ? 4 : 7, 0.81, dt);
    const dx = (x - cat.x) / K,
      dy = (y - sill) / K;
    const swipe = play(dx, dy, pet, leap, speed, quiet);
    moveMoth(x, y, t, t - bat, dt);
    posture(dt, curiosity(t, y, pet, doze), dy, pet, doze, stretch, swipe);
    expression(dt, dx, petAge, quiet, leap || speed > 265);
    blink(t);
    cat.squish = clamp(-0.045 * cat.upV, -0.6, 1) + cat.pet * 0.6;
    cat.reach = swipe;
    if (!still && petAge > 0 && petAge < dt + 0.001) dust(true);

    if (rand(0, 1) < min(0.85, 0.18 + speed * 0.0015)) dust();
    return mood(pet, doze, swipe, stretch);
  }
  function targetLight(t: number, doze: boolean) {
    const x = played ? aim.x : R * (0.43 * cos(0.72 * t) + 0.17 * sin(t * 1.41));
    const y = played
      ? aim.y
      : sill - K * (226 + 49 * sin(t * 1.36) + 24 * cos(1.91 * t));
    return {
      x: clamp(doze ? cat.x - 50 * K : x, -W / 2 + 12, W / 2 - 12),
      y: clamp(doze ? sill - 28 * K : y, 22, 872),
    };
  }
  function curiosity(t: number, y: number, pet: boolean, doze: boolean) {
    if (!played) return 0.075 + 0.075 * sin(t * 1.36);
    if (doze) return 0;
    return pet ? 0.56 : mix(0.44, 1, smooth(sill, sill - 203 * K, y));
  }
  function blink(t: number) {
    if (t > nextBlink) {
      previousBlink = t;
      nextBlink = t + rand(3.3, 6.2);
    }
    const age = t - previousBlink;
    cat.blink = still ? 0 : smooth(0, 0.08, age) * (1 - smooth(0.1, 0.24, age));
    cat.twitch = pow(max(0, cos(t * 2.15)), 20) * sin(t * 23);
  }
  function posture(
    dt: number,
    awake: number,
    dy: number,
    pet: boolean,
    doze: boolean,
    stretch: number,
    swipe: number,
  ) {
    spring(cat, 'up', awake, played ? 7.6 : 4, 0.68, dt);
    spring(
      cat,
      'stretch',
      played && !doze && !pet ? stretch + swipe * 0.26 : 0,
      8,
      0.64,
      dt,
    );
    spring(cat, 'duck', !pet && dy > -38 && played && !doze ? 0.9 : 0, 8, 0.7, dt);
    spring(cat, 'pet', pet ? 1 : 0, 14, 0.9, dt);
    spring(cat, 'doze', doze ? 1 : 0, 5, 0.88, dt);
  }
  function expression(
    dt: number,
    dx: number,
    petAge: number,
    quiet: number,
    excited: boolean,
  ) {
    const t = clock,
      pet = petAge < petDuration;
    spring(
      cat,
      'lean',
      clamp(dx * 0.31, -44, 44) + (pet ? sin(4 * petAge) * 10 : 0),
      8,
      0.72,
      dt,
    );
    spring(
      cat,
      'tilt',
      clamp(dx * 0.001, -0.19, 0.19) +
        (pet ? -0.23 : quiet > 1.4 && quiet < 4 ? 0.16 : 0.04 * sin(t * 2)),
      9,
      0.73,
      dt,
    );
    spring(cat, 'dilate', excited ? 1 : 0.57 + 0.1 * sin(t * 2), 12, 0.84, dt);
  }
  function play(
    dx: number,
    dy: number,
    pet: boolean,
    leap: boolean,
    speed: number,
    quiet: number,
  ) {
    const t = clock;
    const near = abs(dx) < 228 && dy > -365 && dy < 58;
    const autoBat =
      near && played && !leap && quiet < 1.1 && speed > 91 && t - bat > 1.2;
    const deliberate = leap && t - press > (near ? 0.095 : 0.26) && bat < press;
    return reach(dx, dy, pet, !pet && (deliberate || autoBat) && t - bat > 0.73);
  }
  function reach(dx: number, dy: number, pet: boolean, swat: boolean) {
    const t = clock;
    if (swat) {
      bat = t;
      cat.paw = dx > 0 ? 1 : -1;
      cat.grabX = cat.paw * clamp(abs(dx), dy < -165 ? 114 : 68, 180);
      cat.grabY = clamp(dy, -268, -40);
    }
    const a = t - bat;
    let swipe = smooth(0, 0.255, a) * (1 - smooth(0.36, 0.86, a));
    if (still) {
      swipe = played && !pet ? 1 : 0;
      cat.paw = dx >= 0 ? 1 : -1;
      cat.grabX = cat.paw * clamp(abs(dx), 68, 171);
      cat.grabY = clamp(dy, -236, -51);
    }
    return swipe;
  }
  function moveMoth(x: number, y: number, t: number, a: number, dt: number) {
    const handX = cat.x + clamp(cat.grabX * K, -R - cat.x + K * 33, R - cat.x - K * 33);
    const handY = sill + cat.grabY * K;
    if (a < 0.06) touchingLight = hypot(handX - x, handY - y) < 154 * K;
    const bounce = a > 0.31 && a < 1.19 ? sin(pi * pow((a - 0.31) / 0.88, 0.6)) : 0;
    const offset = touchingLight ? bounce : 0;
    spring(
      lamp,
      'x',
      clamp(x + offset * cat.paw * 48 + sin(t * 4) * 3, -W / 2 + 11, W / 2 - 11),
      19,
      0.8,
      dt,
    );
    spring(lamp, 'y', max(18, y - offset * 121 + cos(t * 4.3) * 3), 19, 0.8, dt);
    // The moth skirts the approaching paw, brushes it and vaults free.
    if (!still && touchingLight && a < 0.51) {
      const contact = smooth(0.07, 0.25, a) * (1 - smooth(0.305, 0.51, a));
      lamp.x = mix(lamp.x, handX, contact);
      lamp.y = mix(lamp.y, handY - 16 * K, contact);
      if (a >= 0.29 && a - dt < 0.29) dust(true);
    }
  }
  function mood(pet: boolean, doze: boolean, swipe: number, stretch: number) {
    if (pet) return 'pet';
    if (doze) return 'doze';
    if (!played) return 'hover';
    if (swipe > 0.04) return 'bat';
    if (stretch > 0.57) return 'stretch';
    return cat.duck > 0.5 ? 'duck' : 'track';
  }
  return {
    lamp,
    aim,
    head,
    cat,
    fire,
    point,
    step,
    resize,
    get time() {
      return clock;
    },
    get window() {
      return { W, R, K, sill };
    },
  };
}
export type Visitor = ReturnType<typeof visitorMotion>;
