// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import type { Wing, Frame, Point, Link, Reply, Arc } from '../night-field';
import {
  clamp,
  mix,
  mixPt,
  distance,
  spot,
  at,
  rot,
  curve,
  bezier,
  phase,
  pos,
} from '../night-field';
import type { Brush } from '../night-brush';
const { sin, cos, PI } = Math;
/**
 * Build flight and focus painters against the live frame and pointer.
 * The room and runway callbacks measure clearance at a point and along an arc.
 * Read still and fine at interaction time so the same painters can adapt to
 * changes in motion preference and pointer capability.
 */
export function makeFlights(
  brush: Brush,
  view: Frame,
  pointer: Point,
  room: (p: Point) => number,
  runway: (arc: Arc) => number,
  still: () => boolean,
  fine: () => boolean,
) {
  const { layerAt, dot, stroke, slash, glow, ribbon, shape } = brush;
  function focusMark(p: Point) {
    layerAt(p.x, p.y, 0, 1, 1, () => {
      brush.ink.beginPath();
      brush.ink.arc(0, 0, 21, 0, PI * 2);
      stroke('#061434', 4);
      stroke('#ffeeb9', 1.7);
    });
  }
  function glint(p: Point, warm: boolean, r: number, alpha: number, hover = 0) {
    layerAt(p.x, p.y, 0, r, alpha, () => {
      glow(0, 0, 38 + 5 * hover, warm, 0.64, true);
      const a = 0.28 * sin((still() ? 0 : view.elapsed) * 0.94);
      // Short broken filaments, like pigment laid around a bright core.
      for (let i = 0; i < 8; i++) {
        brush.ink.beginPath();
        const start = a + i * 2.38;
        const rad = 5 + i * 1.24 + hover * 1.65;
        brush.ink.ellipse(
          sin(i) * 1.4,
          cos(i) * 0.9,
          rad + 1,
          rad * 0.82,
          -0.57,
          start,
          start + 1.35 + 0.81 * cos(i * 5),
        );
        stroke(
          (warm
            ? ['#ffe6a5b8', '#efb960a6', '#e7a45c68', '#fdcb7d4c']
            : ['#d5efffda', '#9acbff98', '#78baff67', '#749ef755'])[
            Math.floor(i / 2)
          ] ?? '#e8f4ff',
          1.7 - i * 0.114,
        );
      }
      const a2 = warm ? '#ffdea2' : '#9dceff';
      dot(0.5, 0, 4.3, a2 + '74');
      dot(0, 0, 2.68, warm ? '#fff4be' : '#dcf4ff');
      dot(-0.55, -0.44, 1.48, '#fffdf1');
      dot(9, -6, 1.13, warm ? '#ffde99' : '#e8f4ff');
    });
  }
  // A single strand of paint is made of long tapered strokes with a few
  // shorter flecks of pigment. No particle simulation or persistent trails.
  function whirl(arc: Arc, space: number) {
    const a = arc.start,
      b = arc.end,
      len = distance(a, b);
    const sign =
      (arc.control.x - a.x) * (b.y - a.y) - (arc.control.y - a.y) * (b.x - a.x) > 0
        ? 1
        : -1;
    const radius = Math.min(39, len * 0.215, space * 0.76);
    if (radius < 8) return (t: number) => bezier(arc, t);
    const angle = rot(a, b),
      co = cos(angle),
      si = sin(angle);
    const point = (x: number, y: number) =>
      at(b.x + co * x - sign * si * y, b.y + si * x + sign * co * y);
    const lift = Math.min(len * 0.129, radius * 1.05);
    const split = len / (len + radius * 3.6);
    return (t: number) => {
      if (t < split) {
        const v = t / split,
          u = 1 - v;
        return point(
          -len * (u * u * u + 1.87 * u * u * v + 0.95 * u * v * v),
          -3 * lift * u * u * v + 3 * radius * 1.22 * u * v * v + radius * v * v * v,
        );
      }
      const v = (t - split) / (1 - split);
      const rad = radius * (1 - v) ** 1.22,
        turn = 6.9 * v;
      return point(rad * sin(turn), rad * cos(turn));
    };
  }
  function shine(pair: Link | null, reply: Reply | null, focus: boolean) {
    if (!pair) return;
    const a = pos(pair.a),
      b = pos(pair.b),
      where = reply?.waiting ? b : a;
    if (room(where) < 10) return;
    const hover = fine() ? phase(70 - distance(pointer, where), 0, 58) : 0;
    const lit = !!reply?.waiting;
    if (!reply?.moving) {
      glint(where, lit, lit ? 1.38 : 1.15 + hover * 0.22, 0.88 + 0.12 * hover, hover);
      if (lit) glow(a.x, a.y, 18, false, 0.64);
      if (focus) focusMark(where);
      if (!still() || !reply) return;
    }
    traceReply(a, b, reply, focus);
  }
  function traceReply(a: Point, b: Point, reply: Reply, focus: boolean) {
    const { elapsed } = view;
    const arc = curve(a, b, reply.turn * distance(a, b));
    if (distance(a, b) > 455 || runway(arc) < 4) return;
    const returning = reply.kind === 'back' || reply.kind === 'echo';
    const origin = returning ? b : a;
    const destination = returning ? a : b;
    const trace = whirl(arc, room(b));
    const u = returning ? (t: number) => trace(1 - t) : trace;
    let t = 1;
    let tail = 0;
    let body = 0.65;
    if (reply.moving) {
      t = (elapsed - reply.born) / 2.85;
      tail = phase(t, 0.51, 1);
      body = 1 - phase(t, 0.72, 1);
    }
    const head = phase(t, 0, 0.73);
    const widthHere = Math.min(8.8, Math.max(2.5, reply.r * 0.19));
    ribbon(u, tail, head, body, widthHere, returning);
    const p = u(head);
    glow(p.x, p.y, 26, returning, body);
    glint(origin, returning, 0.93, 1 - phase(t, 0.04, 0.52));
    glint(
      destination,
      !returning,
      0.93 + 0.56 * sin(PI * phase(t, 0.52, 1)),
      phase(t, 0.48, 0.74),
    );
    if (focus) focusMark(destination);
  }
  function feather(p: Point, angle: number, s: number, alpha: number) {
    layerAt(p.x, p.y, angle, s, alpha, () => {
      glow(-1, -1, 34, true, 0.32);
      const sheen = brush.ink.createLinearGradient(0, -10, 3, 8);
      for (const [t, color] of [
        [0, '#fff4bd'],
        [0.33, '#efb74c'],
        [0.53, '#ffe49b'],
        [0.6, '#c98238'],
        [1, '#904f29'],
      ] as const)
        sheen.addColorStop(t, color);
      shape(
        'M-18 8Q-11 7 -9 -1L-7 1Q-6 -7 2 -8L-1 -5Q8 -11 19 -11Q17 -5 13 -2L14 -5Q11 2 2 4L5 1Q-1 8 -12 7Z',
        sheen,
      );
      shape('M-21 11Q-3 5 18 -11', '#fff0bd', 1.25);
      for (let i = 0; i < 6; i++)
        slash(
          -9 + i * 3,
          5 - i * 1.9,
          -6 + i * 3,
          -1 - i,
          -6 + i * 3,
          -3 - i * 1.45,
          '#935627bb',
          0.75,
        );
      shape('M-12 7Q-15 7 -17 4M-11 7Q-7 10 -5 9M-1 4L5 2', '#ffde97', 0.81);
      dot(18, -10, 0.87, '#ffefc6');
    });
  }
  // Compact forked tail, curved primaries and a chestnut throat. The shoulder
  // and tip have different phases so a wing folds on the upstroke.
  function swift(p: Point, angle: number, beat: number, s: number, alpha: number) {
    layerAt(p.x, p.y, angle, s, alpha, () => {
      const wing = (phase: number, far: boolean) => {
        const arm = cos(phase),
          wrist = cos(phase - 0.68);
        const x = 4 + 3 * sin(phase),
          y = -16 * arm - 4,
          z = -25 * arm - 10 * wrist - 1;
        brush.ink.beginPath();
        brush.ink.moveTo(8, -1);
        brush.ink.quadraticCurveTo(9, y * 0.75, x, y);
        brush.ink.quadraticCurveTo(-3, y - 5 * wrist, -15, z);
        brush.ink.quadraticCurveTo(-3, y * 0.59, -8, 2);
        brush.ink.closePath();
        brush.ink.fillStyle = far ? '#304f86' : '#3f6aa5';
        brush.ink.fill();
        slash(8, -2, x + 4, y, -14, z, far ? '#7297c8' : '#c1d7e7', 1.65);
        slash(3, -2, x - 2, y, -12, z * 0.96, far ? '#42679b' : '#80aad7', 1.5);
        slash(-4, 0, -1, y * 0.51, -13, z * 0.96, '#1d355e', 2.34);
        slash(0, -2, 1, y * 0.61, -9, z * 0.86, '#95b8d9', 0.86);
      };
      brush.ink.save();
      brush.ink.scale(0.83, -0.79);
      brush.ink.rotate(0.11);
      wing(beat + 0.46, true);
      brush.ink.restore();
      shape(
        'M-4 -3L-30 -10Q-17 -2 -14 0L-31 11L-3 4Q9 7 16 1L22 0L15 -2Q10 -9 3 -5Z',
        '#1d355e',
      );
      shape('M-30 -10L-6 -3Q4 -4 9 -6Q13 -7 16 -2M-27 9L-6 3', '#90b5d8', 1.23);
      shape('M-11 2Q-3 1 11 -2L17 1Q11 8 -11 2Z', '#ece0be');
      shape('M9 0L17 0Q12 6 8 4Z', '#f1a45f');
      shape('M16 -2L22 0L16 1Z', '#eac691');
      dot(13, -2, 0.95, '#fff3bc');
      wing(beat, false);
    });
  }
  function trajectory(wing: Wing, f: Point | null) {
    const { elapsed } = view;
    const dx = f ? f.x - bezier(wing.arc, 0.62).x : 0;
    const dy = f ? f.y - bezier(wing.arc, 0.62).y : 0;
    const track = (t: number) => {
      const p = bezier(wing.arc, t);
      return at(p.x + dx, p.y + dy);
    };
    const angleAt = (t: number) => rot(track(t - 0.008), track(t + 0.008));
    const widthHere = clamp(wing.size * 0.16, 2.4, 6.4);
    const zoom = clamp(wing.size / 32, 0.55, 1.18);
    const q = track(0.62);
    const warmth = fine() ? phase(68 - distance(q, pointer), 0, 55) : 0;
    const alpha = phase(room(q), 2, 17);
    const age = elapsed - wing.born;
    const returnPath = wing.kind === 'together' || wing.kind === 'twins';
    const flying = wing.kind === 'flight';
    const time = wing.moving ? age / (returnPath ? 2.53 : 2.35) : 1;
    return {
      wing,
      track,
      angleAt,
      widthHere,
      zoom,
      q,
      warmth,
      alpha,
      age,
      returnPath,
      flying,
      time,
    };
  }
  type Passage = ReturnType<typeof trajectory>;
  function flight(wing: Wing | null, f: Point | null, focus: boolean) {
    if (!wing) return;
    const path = trajectory(wing, f);
    if (!path.alpha && !wing.moving) return;
    if (path.flying) solo(path);
    if (path.returnPath) reunion(path);
    else fallFeather(path, focus);
  }
  function solo({ wing, track, angleAt, widthHere, zoom, time }: Passage) {
    const v = phase(time, 0.14, 0.91),
      p = track(v),
      a = angleAt(v);
    const visibility =
      phase(time, 0.14, 0.28) * (1 - phase(time, 0.72, 0.91)) * phase(room(p), 2, 18);
    if (visibility > 0) {
      const flap = time * 35 + 1.55 * sin(PI * 4 * time);
      const b = spot(p, Math.min(11, wing.size * 0.24) * sin(PI * v * 2), a + PI / 2);
      ribbon(track, Math.max(0, v - 0.31), v, visibility * 0.68, widthHere, false);
      swift(
        b,
        a + 0.12 * cos(v * PI * 2),
        flap,
        zoom * (0.54 + 0.52 * sin(PI * v)),
        visibility,
      );
    }
  }
  function fallFeather(
    { track, angleAt, widthHere, zoom, flying, time, q, wing, warmth, alpha }: Passage,
    focus: boolean,
  ) {
    if (still() && room(track(0.82)) > 18) {
      ribbon(track, 0.2, 0.82, 0.44, widthHere, false);
      swift(track(0.82), angleAt(0.82), 0.47, zoom * 0.82, 0.89);
    }
    const fall = flying ? phase(time, 0.54, 1) : 1;
    const out = spot(
      q,
      (1 - fall) * Math.min(wing.size * 0.64, 23),
      -PI / 2 + sin(7 * fall) * 0.88,
    );
    const tilt = 0.13 - 0.19 * warmth + 0.68 * sin(6.28 * fall) * (1 - fall);
    feather(
      out,
      tilt,
      clamp(wing.size / 29, 0.75, 1.07) + warmth * 0.12,
      alpha * phase(fall, 0, 0.27),
    );
    if (focus) focusMark(q);
  }
  function reunion(path: Passage) {
    const { wing, q, time, alpha } = path;
    const v = phase(time, 0.04, 0.95);

    if (wing.moving)
      feather(
        spot(q, phase(time, 0, 0.3) * 13, -1.1),
        -time * 6,
        0.85 * (1 - phase(time, 0.06, 0.33)),
        alpha * (1 - phase(time, 0.06, 0.33)),
      );
    twin(path, v, 0);
    twin(path, v, 1);
  }
  function progress(i: number, v: number, moving: boolean) {
    if (!moving) return 0.46 + i * 0.19;
    return i ? 0.98 - 0.44 * sin(PI * v) + v * 0.04 : 0.06 + 0.91 * v;
  }
  function twin(
    { wing, track, angleAt, time, widthHere, age, zoom }: Passage,
    v: number,
    i: number,
  ) {
    const sign = Math.sign(wing.arc.end.x - wing.arc.start.x) || 1;
    const side = i ? 1 : -1;
    const t = progress(i, v, wing.moving);
    const p = track(t),
      ang = angleAt(t);
    const turn = wing.moving && i ? PI * (1 - phase(v, 0.37, 0.59)) * sign : 0;
    const z = spot(
      p,
      side * Math.min(21, wing.size * 0.44) * (wing.moving ? sin(PI * v) : 1),
      ang + PI / 2,
    );
    const vis =
      (wing.moving ? phase(time, 0.03, 0.21) * (1 - phase(time, 0.71, 0.95)) : 1) *
      phase(room(z), 1, 17);
    if (wing.moving) {
      const start = i * (v > 0.48 ? 0.55 : 1);
      const trace = (s: number) => mixPt(track(mix(start, t, s)), z, s * s);
      ribbon(trace, Math.max(0, v - 0.25), 1, vis * 0.53, widthHere, i === 1);
    }
    swift(
      z,
      ang + turn + side * 0.13,
      wing.moving ? age * 14 + i * 1.6 : 0.48 + i * 0.42,
      zoom * (i ? 0.79 : 0.92),
      vis,
    );
    if (wing.moving)
      glow(
        z.x,
        z.y,
        19,
        i === 0,
        phase(time, 0.65, 0.84) * (1 - phase(time, 0.84, 1)) * phase(room(z), 0, 16),
      );
  }

  return { flight, shine, focusMark };
}
