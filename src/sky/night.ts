type Point = { x: number; y: number };
type Arc = { start: Point; control: Point; end: Point };
type SpritePair = { normal: HTMLCanvasElement; bright: HTMLCanvasElement };
type Starlight = Point & { near: number };
type Ripple = Point & { born: number };
type Shot = {
  points: Point[];
  born: number;
  duration: number;
  life: number;
  color: number;
};
const wrap = (value: number, size: number) => ((value % size) + size) % size;
const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));
const meteorInterval = () => 7 + Math.random() * 5;

/**
 * Owns the lower starfield frame loop and canvas resources.
 * The page controller coordinates motion and calls dispose on a real teardown.
 */
export function mountNight(reduce: MediaQueryList) {
  const layer = document.getElementById('portfolio-night');
  const canvas = document.getElementById('portfolio-night-canvas');
  if (!layer || !(canvas instanceof HTMLCanvasElement)) return;
  return createEngine(layer, canvas, reduce);
}

function createEngine(
  layer: HTMLElement,
  canvas: HTMLCanvasElement,
  reduce: MediaQueryList,
) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  let context: CanvasRenderingContext2D | null = null;
  try {
    context = canvas.getContext('2d');
  } catch {
    context = null;
  }
  let enabled = !reduce.matches;
  let dead = false;
  let width = 1,
    height = 1,
    dpr = 1;
  let heroBottom = 0;
  let hero: Element | null = null;
  const textZones: DOMRect[] = [];
  let layoutDirty = true,
    resizeDirty = true;
  let frame = 0,
    lastTimestamp = 0,
    elapsed = 0;
  let launchCount = 0,
    lastLaunch = -1000;
  let shots: Shot[] = [];
  let pressed: (Point & { time: number; scrolled: boolean }) | null = null;
  let stars: (typeof masterStars)[number][] = [];
  const sprites: SpritePair[] = [];
  const renderedStars: Starlight[] = [];
  const datasets = [layer.dataset, canvas.dataset];
  let scrollOffset = 0,
    scrollTarget = 0,
    scrollImpulse = 0,
    scrollYLast = scrollY;
  let ripples: Ripple[] = [];
  let nextMeteor = meteorInterval();
  const pointer = {
    x: 0,
    y: 0,
    inside: false,
    offsetX: 0,
    offsetY: 0,
    targetX: 0,
    targetY: 0,
  };
  const colors = ['239,212,139', '192,216,255', '244,241,220'];
  const text = document.querySelectorAll(
    '.story-shelf,.experiment-invitation,.hero-copy h1,.hero-copy p,.hero-actions,.hero-proof,.section-heading h2,.section-heading>p,.project-copy,.contribution-intro h2,.contribution-description,.contribution-total,.archive-controls,.archive-status,.archive-note,.about-copy,.profile-name,.profile-handle,.profile-location,.closing-quote,.closing-attribution,.collaboration-note,.site-footer',
  );
  const paintedScene = document.querySelector('.painted-scene');
  const heroSection = document.getElementById('top');
  const controlSelector =
    'a,button,input,select,textarea,label,summary,details,dialog,[role="button"],[role="link"],[contenteditable=""],[contenteditable="true"],[data-no-sky],#top,.project,.about-copy,.ledger,.section-heading,.contribution-intro,.scope-line,.archive-note,.archive-status,.site-header,.site-footer,p,h1,h2,h3,h4,li,dt,dd,time';
  let seed = 147203;
  function random() {
    seed += 0x6d2b79f5;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }
  const masterStars = Array.from({ length: 250 }, (_, index) => {
    const bright = index % 29 === 0;
    const depth = bright ? 2 : index % 3;
    return {
      x: random(),
      y: random(),
      depth,
      radius: bright ? 1.95 + random() * 0.25 : 0.42 + depth * 0.42 + random() * 0.37,
      alpha: bright ? 0.92 : 0.33 + depth * 0.19 + random() * 0.19,
      phase: random() * Math.PI * 2,
      frequency: (Math.PI * 2) / (7 + random() * 9),
      shimmer: bright ? 0.23 : 0.18,
      vx: (random() - 0.5) * (1.2 + depth * 0.7),
      vy: 0.18 + depth * 0.26 + random() * 0.35,
      ox: 0,
      oy: 0,
      ux: 0,
      uy: 0,
      position: { x: 0, y: 0, near: 0 },
      color: index % 5 < 2 ? 0 : index % 5 < 4 ? 1 : 2,
      bright,
    };
  });
  const constellations =
    layer.dataset.constellations
      ?.split(';')
      .map((path) =>
        path.split(',').flatMap((index) => masterStars[Number(index)] ?? []),
      ) ?? [];
  function data(name: string, value: string | boolean | number) {
    const string = String(value);
    for (const dataset of datasets)
      if (dataset[name] !== string) dataset[name] = string;
  }
  function makeSprite(color: string, glint: boolean) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const paint = sprite.getContext('2d');
    if (!paint) return null;
    const glow = paint.createRadialGradient(32, 32, 0, 32, 32, 30);
    glow.addColorStop(0, 'rgba(' + color + ',.65)');
    glow.addColorStop(0.15, 'rgba(' + color + ',.34)');
    glow.addColorStop(0.4, 'rgba(' + color + ',.07)');
    glow.addColorStop(1, 'rgba(' + color + ',0)');
    paint.fillStyle = glow;
    paint.fillRect(0, 0, 64, 64);
    if (glint) {
      paint.strokeStyle = 'rgba(' + color + ',.38)';
      paint.lineWidth = 1.1;
      paint.beginPath();
      paint.moveTo(32, 9);
      paint.lineTo(32, 55);
      paint.moveTo(13, 32);
      paint.lineTo(51, 32);
      paint.stroke();
    }
    paint.fillStyle = 'rgba(' + color + ',1)';
    paint.beginPath();
    paint.arc(32, 32, 3.7, 0, Math.PI * 2);
    paint.fill();
    return sprite;
  }
  if (context) {
    for (const color of colors) {
      const normal = makeSprite(color, false);
      const bright = makeSprite(color, true);
      if (!normal || !bright) {
        context = null;
        break;
      }
      sprites.push({ normal, bright });
    }
  }
  function canAnimate() {
    return pauseReason() === 'none';
  }
  function pauseReason() {
    if (dead) return 'disposed';
    if (!context) return 'fallback';
    if (document.hidden) return 'hidden';
    if (!enabled) return 'motion-off';
    if (reduce.matches) return 'reduced-motion';
    if (heroBottom >= height - 12) return 'hero';
    return 'none';
  }
  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    lastTimestamp = 0;
  }
  function schedule() {
    if (frame) return;
    if (!dead && !document.hidden) frame = requestAnimationFrame(tick);
  }
  function sync() {
    const reason = pauseReason();
    const running = reason === 'none';
    data('running', running);
    data('pauseReason', reason);
    if (running) schedule();
    else stop();
  }
  function resizeViewport() {
    const bounds = layer.getBoundingClientRect();
    width = Math.max(1, Math.round(bounds.width || innerWidth));
    height = Math.max(1, Math.round(bounds.height || innerHeight));
    dpr = Math.min(devicePixelRatio || 1, width < 700 ? 1.35 : 1.5);
    if (context) {
      const bufferWidth = Math.round(width * dpr);
      const bufferHeight = Math.round(height * dpr);
      if (canvas.width !== bufferWidth) canvas.width = bufferWidth;
      if (canvas.height !== bufferHeight) canvas.height = bufferHeight;
    }
    const count =
      width < 700
        ? Math.min(96, Math.max(76, Math.round((width * height) / 4400)))
        : Math.min(250, Math.max(175, Math.round((width * height) / 8500)));
    stars = masterStars.slice(0, count);
    scrollTarget = scrollOffset = scrollYLast = scrollY;
    scrollImpulse = 0;
    data('starCount', count);
    data('pixelRatio', dpr);
    resizeDirty = false;
  }
  function updateGeometry() {
    if (dead) return;
    if (resizeDirty) resizeViewport();
    hero = width <= 800 ? paintedScene : heroSection;
    const bottom = clamp(hero?.getBoundingClientRect().bottom ?? 0, 0, height + 120);
    textZones.length = 0;
    for (const node of text) {
      const box = node.getBoundingClientRect();
      if (!box.width || !box.height) continue;
      if (box.bottom > 0 && box.top < height) textZones.push(box);
    }
    if (bottom !== heroBottom) {
      heroBottom = bottom;
      layer.style.maskImage = bottom
        ? `linear-gradient(transparent ${Math.max(0, bottom - 30).toFixed(1)}px, #000 ${(bottom + 65).toFixed(1)}px)`
        : 'none';
    }
    data('heroBottom', Math.round(heroBottom));
    layoutDirty = false;
  }
  function readability(x: number, y: number) {
    let factor = 1;
    for (const box of textZones) {
      const distance =
        Math.max(box.left - x, x - box.right, box.top - y, y - box.bottom) - 5;
      if (distance <= 0) return 0.38;
      if (distance < 20) factor = Math.min(factor, 0.38 + (distance / 20) * 0.62);
    }
    return factor;
  }
  function revealAt(y: number) {
    if (heroBottom <= 0) return 1;
    return clamp((y - (heroBottom - 30)) / 95, 0, 1);
  }
  function starPosition(star: (typeof masterStars)[number]) {
    const depth = 0.18 + star.depth * 0.51;
    const parallax = scrollOffset * (0.02 + star.depth * 0.075);
    const position = star.position;
    position.x =
      wrap(star.x * width + star.vx * elapsed, width) +
      pointer.offsetX * depth +
      star.ox;
    position.y =
      wrap(star.y * height + star.vy * elapsed - parallax, height) +
      pointer.offsetY * depth +
      star.oy;
    return position;
  }
  function rippleIntensity(position: Point) {
    let pulse = 0;
    for (const wave of ripples) {
      const age = elapsed - wave.born;
      const distance = Math.hypot(position.x - wave.x, position.y - wave.y);
      pulse = Math.max(
        pulse,
        Math.exp(-Math.pow((distance - age * 260) / 38, 2)) *
          Math.max(0, 1 - age / 1.65),
      );
    }
    return pulse;
  }

  function paintStars(context: CanvasRenderingContext2D) {
    renderedStars.length = 0;
    const responsive =
      enabled && !reduce.matches && finePointer.matches && pointer.inside;
    const reach = width < 700 ? 125 : 205;
    const hiddenAbove = Math.max(0, heroBottom - 30) - 1;
    const scrollGlow = Math.abs(scrollImpulse) * 0.055;
    for (const star of stars) {
      const position = starPosition(star);
      let near = 0;
      if (responsive) {
        const distance = Math.hypot(position.x - pointer.x, position.y - pointer.y);
        near = Math.max(0, 1 - distance / reach);
        near *= near;
      }
      const size = star.radius * 16 * (1 + near * 0.45);
      // Keep the whole sprite, including its glow, around the mask boundary.
      if (position.y + size / 2 <= hiddenAbove) continue;
      const { shimmer } = star;
      const twinkle =
        1 - shimmer + Math.sin(elapsed * star.frequency + star.phase) * shimmer;
      const pulse = rippleIntensity(position);
      const sprite = sprites[star.color];
      if (!sprite) continue;
      context.globalAlpha =
        Math.min(
          1,
          star.alpha * twinkle + near * 0.55 + pulse * 0.48 + scrollGlow * star.depth,
        ) * readability(position.x, position.y);
      context.drawImage(
        star.bright ? sprite.bright : sprite.normal,
        position.x - size / 2,
        position.y - size / 2,
        size,
        size,
      );
      if (near > 0.12 && revealAt(position.y) > 0.65) {
        position.near = near;
        renderedStars.push(position);
      }
    }
    context.globalAlpha = 1;
  }
  function paintConstellation(context: CanvasRenderingContext2D) {
    const phase = ((elapsed % 13) - 2.5) / 7;
    const fade = Math.min(1, phase * 5, (1 - phase) * 4, (nextMeteor - elapsed) * 1.8);
    if (fade <= 0 || !canAnimate()) return;
    const path = constellations[Math.floor(elapsed / 13) % constellations.length];
    if (!path) return;
    const span = Math.min(width * 0.45, height * 0.29);
    let length = 0;
    let visibility = 1;
    let previous: Point | undefined;
    context.beginPath();
    for (const star of path) {
      const point = starPosition(star);
      if (previous) {
        const spanLength = Math.hypot(point.x - previous.x, point.y - previous.y);
        if (spanLength > span) return;
        length += spanLength;
        visibility = Math.min(
          visibility,
          readability((point.x + previous.x) / 2, (point.y + previous.y) / 2),
        );
      }
      context.lineTo(point.x, point.y);
      previous = point;
    }
    context.globalAlpha = fade * visibility * 0.38;
    context.strokeStyle = '#c0d8ff';
    context.lineWidth = 0.8;
    context.setLineDash([Math.min(1, phase * 2.6) * length, length]);
    context.stroke();
    context.setLineDash([]);
    context.globalAlpha = 1;
  }
  function paintPointerArcs(context: CanvasRenderingContext2D) {
    if (!enabled || reduce.matches || !pointer.inside || !finePointer.matches) return;
    renderedStars.sort((a, b) => b.near - a.near);
    const count = Math.min(6, renderedStars.length);
    let traced = 0;
    for (let index = 0; index < count - 1 && traced < 4; index++) {
      const a = renderedStars[index],
        b = renderedStars[index + 1];
      if (!a || !b) break;
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance < 17 || distance > 155) continue;
      const midX = (a.x + b.x) / 2,
        midY = (a.y + b.y) / 2;
      const bend = Math.min(17, distance * 0.18) * (traced ? -1 : 1);
      const controlX = midX - ((b.y - a.y) / distance) * bend;
      const controlY = midY + ((b.x - a.x) / distance) * bend;
      const alpha = Math.min(a.near, b.near) * 0.65 * readability(midX, midY);
      context.strokeStyle = 'rgba(229,211,155,' + alpha.toFixed(3) + ')';
      context.lineWidth = 0.85;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.quadraticCurveTo(controlX, controlY, b.x, b.y);
      context.stroke();
      traced++;
    }
    data('nearbyStars', count);
  }
  function bezier(path: Arc, t: number) {
    const k = 1 - t;
    return {
      x: k * k * path.start.x + 2 * k * t * path.control.x + t * t * path.end.x,
      y: k * k * path.start.y + 2 * k * t * path.control.y + t * t * path.end.y,
    };
  }
  function makePath(x: number, y: number, direction: number, scale: number) {
    const length =
      Math.min(width < 700 ? width * 0.46 : width * 0.28, height * 0.37, 420) * scale;
    const endX = clamp(x + direction * length, 25, width - 25);
    return {
      start: { x, y },
      control: {
        x: x + (endX - x) * 0.36,
        y: Math.max(heroBottom + 35, y - length * 0.23),
      },
      end: { x: endX, y: Math.min(height - 28, y + length * 0.39) },
    };
  }
  function scorePath(path: Arc) {
    let score = 0;
    for (let index = 0; index <= 8; index++) {
      const point = bezier(path, index / 8);
      score += readability(point.x, point.y) * revealAt(point.y);
    }
    return score;
  }
  function randomPath() {
    const minimumY = Math.max(48, heroBottom + 100);
    const available = height - 90 - minimumY;
    if (available <= 0) return;
    let best: Arc | undefined;
    let bestScore = -1;
    for (let index = 0; index < 10; index++) {
      const side = (index % 2) * 2 - 1;
      const candidate = makePath(
        width * (0.5 + side * (0.2 + Math.random() * 0.24)),
        minimumY + available * Math.random(),
        -side,
        0.67 + Math.random() * 0.33,
      );
      const score = scorePath(candidate);
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    return best;
  }
  function choosePath(x?: number, y?: number) {
    if (x === undefined || y === undefined) return randomPath();
    if (y < heroBottom) return;
    const startX = clamp(x, 30, width - 30);
    const startY = clamp(y, Math.max(48, heroBottom), height - 28);
    return makePath(startX, startY, startX > width * 0.5 ? -1 : 1, 1);
  }
  function launchStar(x?: number, y?: number) {
    if (dead || !enabled || reduce.matches || document.hidden || !context) return false;
    if (layoutDirty || resizeDirty) updateGeometry();
    const now = performance.now();
    if (now - lastLaunch < 180) return false;
    const path = choosePath(x, y);
    if (!path) return false;
    lastLaunch = now;
    const samples = Array.from({ length: 101 }, (_, index) =>
      bezier(path, index / 100),
    );
    shots.push({
      points: samples,
      born: elapsed,
      duration: 1.25,
      life: 1.8,
      color: launchCount % 3,
    });
    if (x !== undefined && y !== undefined) {
      ripples.push({ x, y, born: elapsed });
      if (ripples.length > 4) ripples.shift();
    }
    if (shots.length > (width < 700 ? 3 : 4)) shots.shift();
    launchCount++;
    data('launchCount', launchCount);
    data('activeShotCount', shots.length);
    data('lastInteraction', 'shooting-star');
    sync();
    return true;
  }
  function paintShots(context: CanvasRenderingContext2D) {
    const count = shots.length;
    while (shots[0] && elapsed - shots[0].born >= shots[0].life) shots.shift();
    if (shots.length !== count) data('activeShotCount', shots.length);
    for (const shot of shots) paintShot(context, shot);
  }
  function paintTail(
    context: CanvasRenderingContext2D,
    shot: Shot,
    headIndex: number,
    fade: number,
  ) {
    const color = colors[shot.color];
    if (!color) return;
    const start = Math.max(0, headIndex - 27);
    for (let i = start + 1; i <= headIndex; i++) {
      const a = shot.points[i - 1];
      const b = shot.points[i];
      if (!a || !b) continue;
      const strength = (i - start) / (headIndex - start);
      const readable = Math.max(0.48, readability(b.x, b.y));
      context.strokeStyle =
        'rgba(' + color + ',' + (strength * 0.85 * fade * readable).toFixed(3) + ')';
      context.lineWidth = 0.7 + strength * 0.9;
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.stroke();
    }
  }
  function paintTrace(
    context: CanvasRenderingContext2D,
    shot: Shot,
    headIndex: number,
    fade: number,
  ) {
    const color = colors[shot.color];
    const first = shot.points[0];
    if (!color || !first) return;
    // A dim complete trace makes the gesture readable; the moving tail stays brighter.
    context.lineWidth = 0.75;
    context.strokeStyle = 'rgba(' + color + ',' + (0.13 * fade).toFixed(3) + ')';
    context.beginPath();
    context.moveTo(first.x, first.y);
    for (let index = 1; index <= headIndex; index++) {
      const point = shot.points[index];
      if (point) context.lineTo(point.x, point.y);
    }
    context.stroke();
  }
  function paintShot(context: CanvasRenderingContext2D, shot: Shot) {
    const age = elapsed - shot.born;
    const headIndex = clamp(Math.floor((age / shot.duration) * 100), 1, 100);
    const fade = Math.max(
      0,
      1 - Math.max(0, age - shot.duration) / (shot.life - shot.duration),
    );
    const sprite = sprites[shot.color];
    const head = shot.points[headIndex];
    if (!sprite || !head) return;
    paintTrace(context, shot, headIndex, fade);
    paintTail(context, shot, headIndex, fade);
    const size = width < 700 ? 35 : 42;
    context.globalAlpha = fade * Math.max(0.55, readability(head.x, head.y));
    context.drawImage(sprite.bright, head.x - size / 2, head.y - size / 2, size, size);
    context.globalAlpha = 1;
  }
  function paint() {
    if (!context || dead) return;
    try {
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      if (!heroBottom && !shots.length) paintConstellation(context);
      paintStars(context);
      paintPointerArcs(context);
      paintShots(context);
      layer.classList.toggle('is-ready', true);
    } catch {
      context = null;
      layer.classList.remove('is-ready');
      sync();
    }
  }
  function moveStars(dt: number) {
    const interactive = finePointer.matches && pointer.inside;
    const damping = Math.exp(-dt * 8);
    for (const star of stars) {
      const pos = interactive && starPosition(star);
      let tx = 0,
        ty = 0;
      if (pos && revealAt(pos.y) > 0.5) {
        const dx = pointer.x - pos.x,
          dy = pointer.y - pos.y,
          d = Math.hypot(dx, dy),
          r = 205;
        if (d > 1 && d < r) {
          const force = Math.pow(1 - d / r, 2) * (10 + star.depth * 8);
          tx = (dx / d) * force;
          ty = (dy / d) * force;
        }
      }
      // Spring return with damping; bounded displacement prevents stars crossing the screen.
      star.ux += (tx - star.ox) * dt * 38;
      star.uy += (ty - star.oy) * dt * 38;
      star.ux *= damping;
      star.uy *= damping;
      star.ox = clamp(star.ox + star.ux * dt, -34, 34);
      star.oy = clamp(star.oy + star.uy * dt, -34, 34);
    }
  }
  function advanceSky(timestamp: number) {
    if (!lastTimestamp) sync();
    const dt = lastTimestamp ? Math.min((timestamp - lastTimestamp) / 1000, 0.05) : 0;
    lastTimestamp = timestamp;
    elapsed += dt;
    const smooth = 1 - Math.exp(-dt * 7);
    pointer.offsetX += (pointer.targetX - pointer.offsetX) * smooth;
    pointer.offsetY += (pointer.targetY - pointer.offsetY) * smooth;
    scrollOffset += (scrollTarget - scrollOffset) * smooth;
    scrollImpulse *= Math.exp(-dt * 4.5);
    while (ripples[0] && elapsed - ripples[0].born >= 1.65) ripples.shift();
    moveStars(dt);
    if (elapsed >= nextMeteor && !shots.length) {
      nextMeteor = elapsed + meteorInterval();
      launchStar();
    }
  }
  function tick(timestamp: number) {
    frame = 0;
    if (document.hidden) return;
    if (layoutDirty || resizeDirty) updateGeometry();
    if (!canAnimate()) {
      paint();
      sync();
      return;
    }
    if (!lastTimestamp || timestamp - lastTimestamp >= 1000 / 60 - 0.4) {
      advanceSky(timestamp);
      paint();
    }
    if (canAnimate()) schedule();
  }
  function scrollChanged() {
    const y = scrollY;
    if (enabled && !reduce.matches) {
      scrollImpulse = clamp(scrollImpulse + (y - scrollYLast) * 0.006, -2.2, 2.2);
      scrollTarget = y;
    } else {
      scrollImpulse = 0;
    }
    scrollYLast = y;
    layoutDirty = true;
    if (pressed) pressed.scrolled = true;
    schedule();
  }
  function sizeChanged() {
    resizeDirty = layoutDirty = true;
    schedule();
  }
  function pointerMoved(event: PointerEvent) {
    if (
      !enabled ||
      reduce.matches ||
      !finePointer.matches ||
      event.pointerType === 'touch'
    )
      return;
    if (event.target instanceof Node && hero?.contains(event.target)) {
      pointerLeft();
      return;
    }
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.inside = true;
    pointer.targetX = (event.clientX / width - 0.5) * -28;
    pointer.targetY = (event.clientY / height - 0.5) * -20;
    data('lastInteraction', 'pointer');
  }
  function pointerLeft() {
    pointer.inside = false;
    pointer.targetX = pointer.targetY = 0;
    data('nearbyStars', 0);
  }
  function pointerDown(event: PointerEvent) {
    pressed =
      event.button === 0 || event.pointerType === 'touch'
        ? {
            x: event.clientX,
            y: event.clientY,
            time: performance.now(),
            scrolled: false,
          }
        : null;
  }
  function clicked(event: MouseEvent) {
    const gesture = pressed;
    pressed = null;
    if (event.defaultPrevented || event.button !== 0 || event.detail === 0) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest(controlSelector)) return;
    if (
      gesture &&
      (gesture.scrolled ||
        Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > 12 ||
        performance.now() - gesture.time > 750)
    )
      return;
    const selection = window.getSelection();
    if (selection && selection.toString().trim()) return;
    launchStar(event.clientX, event.clientY);
  }
  function visibilityChanged() {
    sync();
    if (!document.hidden) {
      layoutDirty = true;
      schedule();
    }
  }
  function preferenceChanged() {
    if (reduce.matches) {
      shots = [];
      data('activeShotCount', 0);
      pointerLeft();
    }
    sync();
    schedule();
  }
  function motion(value: boolean) {
    if (enabled === value) return;
    enabled = value;
    if (!enabled) {
      shots = [];
      ripples = [];
      data('activeShotCount', 0);
      pointerLeft();
      pointer.offsetX = pointer.offsetY = 0;
      scrollImpulse = 0;
      scrollTarget = scrollOffset;
      for (const star of masterStars) {
        star.ox = star.oy = star.ux = star.uy = 0;
      }
    }
    if (enabled) scrollTarget = scrollY;
    data('lastInteraction', enabled ? 'motion-resumed' : 'motion-paused');
    if (layoutDirty || resizeDirty) updateGeometry();
    paint();
    sync();
  }
  function bind() {
    window.addEventListener('scroll', scrollChanged, { passive: true, signal });
    window.addEventListener('resize', sizeChanged, { passive: true, signal });
    document.addEventListener('pointermove', pointerMoved, { passive: true, signal });
    document.documentElement.addEventListener('pointerleave', pointerLeft, {
      passive: true,
      signal,
    });
    document.addEventListener('pointerdown', pointerDown, { passive: true, signal });
    document.addEventListener('click', clicked, { passive: true, signal });
    document.addEventListener('visibilitychange', visibilityChanged, { signal });
    reduce.addEventListener('change', preferenceChanged, { signal });
    finePointer.addEventListener('change', pointerLeft, { signal });
    const resizeObserver = new ResizeObserver(() => {
      layoutDirty = true;
      schedule();
    });
    signal.addEventListener(
      'abort',
      () => {
        resizeObserver.disconnect();
      },
      { once: true },
    );
    resizeObserver.observe(document.querySelector('.site') ?? document.body);
    updateGeometry();
    paint();
    sync();
    data('activeShotCount', 0);
    data('launchCount', 0);
    data('lastInteraction', 'ready');
  }
  const controls = {
    setMotion: motion,
    launchStar,
    dispose() {
      if (dead) return;
      dead = true;
      stop();
      shots = [];
      data('activeShotCount', 0);
      lifetime.abort();
      context = null;
      sprites.length = 0;
      canvas.width = canvas.height = 1;
      layer.classList.remove('is-ready');
      data('running', false);
      data('pauseReason', 'disposed');
    },
  };
  try {
    bind();
    return controls;
  } catch (error) {
    controls.dispose();
    throw error;
  }
}
