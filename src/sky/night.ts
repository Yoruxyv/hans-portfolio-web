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
    context = canvas.getContext('2d', { alpha: true });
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
  let textZones: { left: number; top: number; right: number; bottom: number }[] = [];
  let layoutDirty = true,
    resizeDirty = true;
  let frame = 0,
    lastTimestamp = 0,
    elapsed = 0;
  let eventFrame = 0,
    launchCount = 0,
    lastLaunch = -1000;
  let shots: Shot[] = [];
  let pressed: (Point & { time: number; scrolled: boolean }) | null = null;
  let stars: (typeof masterStars)[number][] = [];
  const sprites = new Map<number, SpritePair>();
  const renderedStars: Starlight[] = [];
  let scrollOffset = 0,
    scrollTarget = 0,
    scrollImpulse = 0,
    scrollYLast = window.scrollY;
  let ripples: Ripple[] = [];
  let nextMeteor = 22;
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
  const textSelector =
    '.story-shelf,.experiment-invitation,.hero-copy h1,.hero-copy p,.hero-actions,.hero-proof,.section-heading h2,.section-heading>p,.project-copy,.contribution-intro h2,.contribution-description,.contribution-total,.archive-controls,.archive-status,.archive-note,.about-copy,.profile-name,.profile-handle,.profile-location,.closing-quote,.closing-attribution,.collaboration-note,.site-footer';
  const controlSelector =
    'a,button,input,select,textarea,label,summary,details,dialog,[role="button"],[role="link"],[contenteditable=""],[contenteditable="true"],[data-no-sky],#top,.project-copy,.about-copy,.ledger,.section-heading,.contribution-intro,.scope-line,.archive-note,.archive-status,.site-header,.site-footer,p,h1,h2,h3,h4,li,dt,dd,time';
  let seed = 147203;
  function random() {
    seed += 0x6d2b79f5;
    let value = seed;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }
  const masterStars = Array.from({ length: 250 }, (_, index) => {
    const depth = index % 3;
    const bright = index % 29 === 0;
    return {
      x: random(),
      y: random(),
      depth,
      radius: bright ? 1.95 + random() * 0.25 : 0.57 + depth * 0.27 + random() * 0.37,
      alpha: bright ? 0.92 : 0.42 + depth * 0.1 + random() * 0.19,
      phase: random() * Math.PI * 2,
      period: 7 + random() * 9,
      shimmer: bright ? 0.23 : 0.18,
      vx: (random() - 0.5) * (1.2 + depth * 0.7),
      vy: 0.18 + depth * 0.26 + random() * 0.35,
      ox: 0,
      oy: 0,
      ux: 0,
      uy: 0,
      color: index % 5 < 2 ? 0 : index % 5 < 4 ? 1 : 2,
      bright,
    };
  });
  function constellationStar(index: number) {
    const star = masterStars[index];
    if (!star) throw new RangeError('Missing constellation star');
    return star;
  }
  // Three nearby stars at the same parallax depth, with no added sprites.
  const left = constellationStar(6);
  const middle = constellationStar(51);
  const right = constellationStar(36);
  function data(name: string, value: string | boolean | number) {
    const string = String(value);
    if (layer.dataset[name] !== string) layer.dataset[name] = string;
    if (canvas.dataset[name] !== string) canvas.dataset[name] = string;
  }
  function makeSprite(color: string, glint: boolean) {
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 64;
    const paint = sprite.getContext('2d', { alpha: true });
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
    for (const [index, color] of colors.entries()) {
      const normal = makeSprite(color, false);
      const bright = makeSprite(color, true);
      if (!normal || !bright) {
        context = null;
        break;
      }
      sprites.set(index, { normal, bright });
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
    if (frame) window.cancelAnimationFrame(frame);
    frame = 0;
    lastTimestamp = 0;
  }
  function sync() {
    const reason = pauseReason();
    const running = reason === 'none';
    data('running', running);
    data('pauseReason', reason);
    if (running) {
      if (!frame) frame = window.requestAnimationFrame(tick);
    } else stop();
  }
  function updateGeometry() {
    if (dead) return;
    if (resizeDirty) {
      const bounds = layer.getBoundingClientRect();
      width = Math.max(1, Math.round(bounds.width || window.innerWidth));
      height = Math.max(1, Math.round(bounds.height || window.innerHeight));
      dpr = Math.min(window.devicePixelRatio || 1, width < 700 ? 1.35 : 1.5);
      if (context) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      const count =
        width < 700
          ? Math.min(96, Math.max(76, Math.round((width * height) / 4400)))
          : Math.min(250, Math.max(175, Math.round((width * height) / 8500)));
      stars = masterStars.slice(0, count);
      scrollTarget = scrollOffset = window.scrollY;
      scrollYLast = window.scrollY;
      scrollImpulse = 0;
      data('starCount', count);
      data('pixelRatio', dpr);
      resizeDirty = false;
    }
    hero =
      width <= 800
        ? document.querySelector('.painted-scene')
        : document.getElementById('top');
    heroBottom = hero
      ? Math.max(0, Math.min(height + 120, hero.getBoundingClientRect().bottom))
      : 0;
    if (heroBottom <= 0) {
      layer.style.maskImage = 'none';
    } else {
      const start = Math.max(0, heroBottom - 30);
      const end = heroBottom + 65;
      const mask =
        'linear-gradient(to bottom, transparent 0px, transparent ' +
        start.toFixed(1) +
        'px, #000 ' +
        end.toFixed(1) +
        'px, #000 100%)';
      layer.style.maskImage = mask;
    }
    textZones = Array.from(document.querySelectorAll(textSelector))
      .map((node) => node.getBoundingClientRect())
      .filter((box) => box.width && box.height && box.bottom > 0 && box.top < height)
      .map((box) => ({
        left: box.left - 5,
        top: box.top - 5,
        right: box.right + 5,
        bottom: box.bottom + 5,
      }));
    data('heroBottom', Math.round(heroBottom));
    layoutDirty = false;
  }
  function readability(x: number, y: number) {
    let factor = 1;
    for (const box of textZones) {
      const dx = Math.max(box.left - x, 0, x - box.right);
      const dy = Math.max(box.top - y, 0, y - box.bottom);
      if (!dx && !dy) return 0.38;
      const distance = Math.max(dx, dy);
      if (distance < 20) factor = Math.min(factor, 0.38 + (distance / 20) * 0.62);
    }
    return factor;
  }
  function revealAt(y: number) {
    if (heroBottom <= 0) return 1;
    return Math.max(0, Math.min(1, (y - (heroBottom - 30)) / 95));
  }
  function starPosition(star: (typeof masterStars)[number]) {
    const depth = 0.32 + star.depth * 0.34;
    const parallax = scrollOffset * (0.035 + star.depth * 0.055);
    return {
      x:
        ((((star.x * width + star.vx * elapsed) % width) + width) % width) +
        pointer.offsetX * depth +
        star.ox,
      y:
        ((((star.y * height + star.vy * elapsed - parallax) % height) + height) %
          height) +
        pointer.offsetY * depth +
        star.oy,
    };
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
        1 -
        shimmer +
        Math.sin((elapsed * Math.PI * 2) / star.period + star.phase) * shimmer;
      const pulse = rippleIntensity(position);
      const sprite = sprites.get(star.color);
      if (!sprite) continue;
      context.globalAlpha =
        Math.min(
          1,
          star.alpha * twinkle +
            near * 0.55 +
            pulse * 0.48 +
            Math.abs(scrollImpulse) * 0.055 * star.depth,
        ) * readability(position.x, position.y);
      context.drawImage(
        star.bright ? sprite.bright : sprite.normal,
        position.x - size / 2,
        position.y - size / 2,
        size,
        size,
      );
      if (near > 0.12 && revealAt(position.y) > 0.65)
        renderedStars.push({ x: position.x, y: position.y, near });
    }
    context.globalAlpha = 1;
  }
  function paintConstellation(context: CanvasRenderingContext2D) {
    const phase = ((elapsed % 48) - 10) / 5;
    const fade = Math.min(1, phase * 4, (1 - phase) * 4);
    if (fade <= 0) return;
    if (heroBottom > 0) return;
    if (shots.length) return;
    if (!canAnimate()) return;
    const a = starPosition(left);
    const b = starPosition(middle);
    const c = starPosition(right);
    const span = Math.max(
      Math.hypot(a.x - b.x, a.y - b.y),
      Math.hypot(b.x - c.x, b.y - c.y),
    );
    if (span > Math.min(width, height) * 0.27) return;
    context.globalAlpha =
      fade *
      Math.min(readability(a.x, a.y), readability(b.x, b.y), readability(c.x, c.y));
    context.strokeStyle = 'rgba(192,216,255,.22)';
    context.lineWidth = 0.75;
    context.beginPath();
    context.moveTo(a.x, a.y);
    context.lineTo(b.x, b.y);
    context.lineTo(c.x, c.y);
    context.stroke();
    context.globalAlpha = 1;
  }
  function paintPointerArcs(context: CanvasRenderingContext2D) {
    if (!enabled || reduce.matches || !pointer.inside || !finePointer.matches) return;
    const nearest = renderedStars.sort((a, b) => b.near - a.near).slice(0, 6);
    let traced = 0;
    for (let index = 0; index < nearest.length - 1 && traced < 4; index++) {
      const a = nearest[index],
        b = nearest[index + 1];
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
    data('nearbyStars', nearest.length);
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
    const endX = Math.max(25, Math.min(width - 25, x + direction * length));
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
  function choosePath(x?: number, y?: number) {
    const minimumY = Math.max(48, heroBottom + 100);
    const maximumY = height - 90;
    if (minimumY >= maximumY) return null;
    if (x !== undefined && y !== undefined) {
      const startX = Math.max(30, Math.min(width - 30, x));
      const startY = Math.max(minimumY, Math.min(maximumY, y));
      return makePath(startX, startY, startX > width * 0.5 ? -1 : 1, 1);
    }
    const candidates = [];
    const fractions = [0.1, 0.28, 0.46, 0.64, 0.82];
    for (const fraction of fractions) {
      const startY = minimumY + (maximumY - minimumY) * fraction;
      candidates.push(makePath(width * 0.87, startY, -1, 1));
      candidates.push(makePath(width * 0.13, startY, 1, 0.85));
      candidates.push(makePath(width * 0.68, startY, -1, 0.78));
    }
    // Include narrow edge arcs for pages whose central content fills the screen.
    for (const side of [-1, 1]) {
      const edgeX = side > 0 ? width - 23 : 23;
      candidates.push({
        start: { x: edgeX, y: minimumY + 18 },
        control: {
          x: edgeX - side * Math.min(95, width * 0.13),
          y: minimumY + (maximumY - minimumY) * 0.4,
        },
        end: { x: edgeX - side * 12, y: Math.min(height - 35, minimumY + 250) },
      });
    }
    return candidates.reduce((best, candidate) =>
      scorePath(candidate) > scorePath(best) ? candidate : best,
    );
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
    const retained = shots.filter((shot) => elapsed - shot.born < shot.life);
    if (retained.length !== shots.length) {
      shots = retained;
      data('activeShotCount', shots.length);
    }
    for (const shot of shots) {
      const age = elapsed - shot.born;
      const progress = Math.min(1, age / shot.duration);
      const headIndex = Math.max(1, Math.floor(progress * 100));
      const tailStart = Math.max(0, headIndex - 27);
      const finalFade =
        age > shot.duration
          ? Math.max(0, 1 - (age - shot.duration) / (shot.life - shot.duration))
          : 1;
      const color = colors[shot.color];
      const sprite = sprites.get(shot.color);
      const first = shot.points[0];
      const head = shot.points[headIndex];
      if (!color || !sprite || !first || !head) continue;
      // A dim complete trace makes the gesture readable; the moving tail stays brighter.
      context.lineWidth = 0.75;
      context.strokeStyle = 'rgba(' + color + ',' + (0.13 * finalFade).toFixed(3) + ')';
      context.beginPath();
      context.moveTo(first.x, first.y);
      for (const point of shot.points.slice(1, headIndex + 1))
        context.lineTo(point.x, point.y);
      context.stroke();
      for (let i = tailStart + 1; i <= headIndex; i++) {
        const a = shot.points[i - 1],
          b = shot.points[i];
        if (!a || !b) continue;
        const strength = (i - tailStart) / Math.max(1, headIndex - tailStart);
        const readable = Math.max(0.48, readability(b.x, b.y));
        context.strokeStyle =
          'rgba(' +
          color +
          ',' +
          (strength * 0.85 * finalFade * readable).toFixed(3) +
          ')';
        context.lineWidth = 0.7 + strength * 0.9;
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.lineTo(b.x, b.y);
        context.stroke();
      }
      const size = width < 700 ? 35 : 42;
      context.globalAlpha = finalFade * Math.max(0.55, readability(head.x, head.y));
      context.drawImage(
        sprite.bright,
        head.x - size / 2,
        head.y - size / 2,
        size,
        size,
      );
      context.globalAlpha = 1;
    }
  }
  function paint() {
    if (!context || dead) return;
    try {
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      paintConstellation(context);
      paintStars(context);
      paintPointerArcs(context);
      paintShots(context);
      layer.classList.add('is-ready');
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
      star.ox = Math.max(-34, Math.min(34, star.ox + star.ux * dt));
      star.oy = Math.max(-34, Math.min(34, star.oy + star.uy * dt));
    }
  }
  function tick(timestamp: number) {
    frame = 0;
    if (layoutDirty || resizeDirty) updateGeometry();
    if (!canAnimate()) {
      paint();
      sync();
      return;
    }
    if (lastTimestamp && timestamp - lastTimestamp < 1000 / 60 - 0.4) {
      frame = window.requestAnimationFrame(tick);
      return;
    }
    const dt = lastTimestamp ? Math.min((timestamp - lastTimestamp) / 1000, 0.05) : 0;
    lastTimestamp = timestamp;
    elapsed += dt;
    const smooth = 1 - Math.exp(-dt * 7);
    pointer.offsetX += (pointer.targetX - pointer.offsetX) * smooth;
    pointer.offsetY += (pointer.targetY - pointer.offsetY) * smooth;
    scrollOffset += (scrollTarget - scrollOffset) * (1 - Math.exp(-dt * 9));
    scrollImpulse *= Math.exp(-dt * 4.5);
    ripples = ripples.filter((wave) => elapsed - wave.born < 1.65);
    moveStars(dt);
    if (elapsed >= nextMeteor) {
      nextMeteor = elapsed + 34 + random() * 22;
      if (!shots.length) launchStar();
    }
    paint();
    if (canAnimate() && !frame) frame = window.requestAnimationFrame(tick);
  }
  function redrawFromEvent() {
    if (dead || document.hidden) return;
    if (frame || eventFrame) return;
    eventFrame = window.requestAnimationFrame(() => {
      eventFrame = 0;
      if (layoutDirty || resizeDirty) updateGeometry();
      paint();
      sync();
    });
  }
  function scrollChanged() {
    const y = window.scrollY;
    if (enabled && !reduce.matches) {
      scrollImpulse = Math.max(
        -2.2,
        Math.min(2.2, scrollImpulse + (y - scrollYLast) * 0.006),
      );
      scrollTarget = y;
    } else {
      scrollImpulse = 0;
    }
    scrollYLast = y;
    layoutDirty = true;
    if (pressed) pressed.scrolled = true;
    redrawFromEvent();
  }
  function sizeChanged() {
    resizeDirty = layoutDirty = true;
    redrawFromEvent();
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
    if (event.defaultPrevented || event.button !== 0 || event.detail === 0) return;
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest(controlSelector)) return;
    if (
      pressed &&
      (pressed.scrolled ||
        Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 12 ||
        performance.now() - pressed.time > 750)
    )
      return;
    const selection = window.getSelection();
    if (selection && selection.toString().trim()) return;
    launchStar(event.clientX, event.clientY);
    pressed = null;
  }
  function visibilityChanged() {
    if (document.hidden) {
      stop();
      if (eventFrame) window.cancelAnimationFrame(eventFrame);
      eventFrame = 0;
    } else {
      layoutDirty = true;
      redrawFromEvent();
    }
    sync();
  }
  function preferenceChanged() {
    if (reduce.matches) {
      shots = [];
      data('activeShotCount', 0);
      pointerLeft();
    }
    redrawFromEvent();
    sync();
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
    if (enabled) scrollTarget = window.scrollY;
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
      redrawFromEvent();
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
      if (eventFrame) window.cancelAnimationFrame(eventFrame);
      eventFrame = 0;
      shots = [];
      data('activeShotCount', 0);
      lifetime.abort();
      context = null;
      sprites.clear();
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
