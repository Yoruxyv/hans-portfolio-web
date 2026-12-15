// Copyright (c) 2026 Hans Valerie (Yoruxyv)
// SPDX-License-Identifier: AGPL-3.0-only
// Original implementation only. See docs/licensing.md for exclusions.
import { listeners, onAbort } from '@/shared/listen';
import { byId } from '@/shared/by-id';
import { media } from '@/shared/media';
import { observeSize } from '@/shared/observe-size';
import { depthMaskFile } from '@/shared/painting-depth';

import { pose } from '@/sky/core/celestial-shape';
import { context2D, sizeCanvas } from '@/sky/core/starlight';

type PrepareFlight = (hero: HTMLElement) =>
  | {
      parent: Element;
      stamp: SVGSVGElement;
      body: SVGElement;
      dispose: (completed: boolean) => void;
    }
  | undefined;
/**
 * Try to launch from viewport CSS pixels. A successful launch transfers cleanup
 * of the prepared artwork to the painting even if the originating dialog closes.
 */
export type LaunchStar = (x: number, y: number, prepare?: PrepareFlight) => boolean;

type Patch = {
  x: number;
  y: number;
  rx: number;
  ry: number;
  angle: number;
  speed: number;
  phase: number;
  image: HTMLCanvasElement;
};
type Uniforms = Record<'frame' | 'pointer' | 'pulse' | 'texel', WebGLUniformLocation>;

// All initialization failures select the existing fallback renderer.
const unavailable = () => new Error('Painting unavailable');

/**
 * Load shader text alongside the supplied depth image. The renderer signal
 * and five-second timeout cancel the fetch. Image decoding can finish later,
 * so the caller must still check context ownership before using the result.
 */
async function loadShader(mask: HTMLImageElement, signal: AbortSignal) {
  const request = new AbortController();
  try {
    const source = fetch(media('painting-shader.glsl'), {
      signal: AbortSignal.any([signal, request.signal, AbortSignal.timeout(5000)]),
    }).then((response) => {
      if (!response.ok) throw unavailable();
      return response.text();
    });
    const [shaderSource] = await Promise.all([source, mask.decode()]);
    return shaderSource;
  } finally {
    request.abort();
  }
}

function afterPosterPaint(
  image: HTMLImageElement,
  signal: AbortSignal,
  launch: () => void,
) {
  const afterDecode = () => {
    if (!signal.aborted)
      requestAnimationFrame(() => {
        if (!signal.aborted) requestAnimationFrame(launch);
      });
  };
  void image.decode().then(afterDecode, afterDecode);
}

/**
 * Owns the painted hero surface until the page controller disposes it.
 * Keep the poster visible until the active renderer presents a frame.
 * @param reduced - Live system motion query shared with page startup.
 * @param syncMotion - Recheck page motion when a frame detects inactivity.
 * @param launchFromNight - Optional fallback for very short viewports.
 * @returns Controls for the page owner, or undefined without the required markup.
 */
export function mountPainting(
  reduced: MediaQueryList,
  syncMotion: () => void,
  launchFromNight?: () => boolean,
) {
  const hero = byId('top');
  const canvas = hero?.querySelector('canvas');
  const scene = canvas?.parentElement;
  const surface = scene?.firstElementChild;
  const image = surface?.querySelector('img');
  if (!hero || !scene || !surface || !image) return;
  // Install the overlay only when its controller owns the painting.
  canvas.id = canvas.className;
  surface.append(canvas);
  return createPainting(
    hero,
    scene,
    surface,
    image,
    canvas,
    reduced,
    syncMotion,
    launchFromNight,
  );
}

function createPainting(
  hero: HTMLElement,
  scene: HTMLElement,
  surface: Element,
  image: HTMLImageElement,
  canvas: HTMLCanvasElement,
  reduced: MediaQueryList,
  syncMotion: () => void,
  launchFromNight?: () => boolean,
) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const on = listeners(signal);
  const village = byId('village');
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  let enabled = !reduced.matches;
  let visible = !('IntersectionObserver' in window);
  let started = false;
  const clone = () => {
    const node = canvas.cloneNode();
    if (!(node instanceof HTMLCanvasElement)) throw unavailable();
    return node;
  };

  const canPause = !reduced.matches || !!context2D(clone());
  let ready = false;
  let raf = 0;
  let lastFrame = 0;
  let time = 0;
  let lastReport = -1;
  let drawnFrames = 0;
  let interactions = 0;
  let maxWidth = 1600;
  let fps = 30;
  let gl: WebGLRenderingContext | null = null;
  let context2d: CanvasRenderingContext2D | null = null;
  let patches: Patch[] = [];
  let program: WebGLProgram | null = null;
  let texture: WebGLTexture | null = null;
  let depthTexture: WebGLTexture | null = null;
  let buffer: WebGLBuffer | null = null;
  let uniforms: Uniforms | null = null;
  const target = { x: 0.55, y: 0.32, active: 0 };
  const pointer = { ...target };
  const pulse = { x: 0.55, y: 0.32, started: -10, lunar: 0 };
  // The hero owns both conventional meteors and Nursery flights.
  const shots = new Set<() => void>();

  function active() {
    return (
      !signal.aborted && enabled && !reduced.matches && visible && !document.hidden
    );
  }
  function compile(gl: WebGLRenderingContext, type: number, code: string) {
    const shader = requireResource(gl.createShader(type));
    try {
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      return shader;
    } catch (error) {
      gl.deleteShader(shader);
      throw error;
    }
  }
  function resize() {
    if (!ready) return;
    const width = surface.clientWidth;
    const height = surface.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, 1.25, maxWidth / width, 1280 / height);
    sizeCanvas(canvas, width, height, ratio);
    gl?.viewport(0, 0, canvas.width, canvas.height);
  }
  function steer(distance: number, limit: number) {
    return pointer.active * Math.max(-limit, Math.min(limit, distance));
  }
  function updateParallax(context: WebGLRenderingContext, frame: WebGLUniformLocation) {
    const motion = reduced.matches ? 0 : 1;
    const scale = motion * (fine.matches ? 1.05 : 0.68);
    const x =
      scale * (Math.sin(time * 0.46) * 0.007 + steer((pointer.x - 0.5) * 0.03, 0.012));
    const y =
      scale *
      (Math.cos(time * 0.34) * 0.0018 + steer((pointer.y - 0.36) * 0.023, 0.006));
    context.uniform4f(frame, x, y, motion, time);
    // Invert the shader's offset at the village plateau. The belfry is
    // within five levels of this depth, also below the sky flow mask.
    const shift = (0.24 - 143 / 255) * 100;
    if (village) village.style.translate = `${x * shift}% ${y * shift}%`;
  }
  function draw() {
    if (!ready || document.hidden) return;
    if (gl && uniforms) {
      gl.uniform3f(uniforms.pointer, pointer.x, pointer.y, pointer.active);
      gl.uniform4f(uniforms.pulse, pulse.x, pulse.y, pulse.started, pulse.lunar);
      updateParallax(gl, uniforms.frame);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else if (context2d) {
      const w = canvas.width,
        h = canvas.height;
      context2d.drawImage(image, 0, 0, w, h);
      if (!reduced.matches) drawPatches(context2d, w, h);
    }
    reportFrame();
  }
  function reportFrame() {
    drawnFrames++;
    const second = Math.floor(time);
    if (second === lastReport) return;
    lastReport = second;
    canvas.dataset.renderedFrames = String(drawnFrames);
    canvas.dataset.skyTime = time.toFixed(2);
  }
  function drawPatches(context2d: CanvasRenderingContext2D, w: number, h: number) {
    for (const patch of patches) {
      const dx = (pointer.x - patch.x) * 1.253;
      const dy = pointer.y - patch.y;
      const nearby = Math.exp(-(dx * dx + dy * dy) * 34) * pointer.active;
      const pulseDistance = Math.hypot((pulse.x - patch.x) * 1.253, pulse.y - patch.y);
      const age = time - pulse.started;
      const ripple =
        age >= 0 && age < 3.3
          ? Math.sin(age * 4.4) * Math.exp(-age * 1.25 - pulseDistance * 5)
          : 0;
      const angle =
        Math.sin(time * patch.speed + patch.phase) * patch.angle +
        nearby * (dx + dy) * 0.2 +
        ripple * 0.017;
      const scale = 1 + nearby * 0.012 + Math.sin(time * 0.27 + patch.phase) * 0.0015;
      context2d.save();
      context2d.translate(patch.x * w, patch.y * h);
      context2d.rotate(angle);
      context2d.scale(scale, scale);
      context2d.drawImage(
        patch.image,
        -patch.rx * w,
        -patch.ry * h,
        patch.rx * w * 2,
        patch.ry * h * 2,
      );
      context2d.restore();
    }
  }
  function tick(now: number) {
    raf = 0;
    if (!active() || !ready) {
      // A frame can see the preference before the media change listener runs.
      syncMotion();
      return;
    }
    const interval = 1000 / (target.active > 0 ? fps * 1.5 : fps);
    if (!lastFrame || now - lastFrame >= interval - 0.4) {
      const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.08) : 1 / 30;
      lastFrame = now;
      time += dt;
      const smoothing = 1 - Math.exp(-dt * 7);
      pointer.x += (target.x - pointer.x) * smoothing;
      pointer.y += (target.y - pointer.y) * smoothing;
      pointer.active += (target.active - pointer.active) * smoothing;
      draw();
    }
    raf = requestAnimationFrame(tick);
  }
  function stopMeteors() {
    for (const remove of shots) remove();
  }
  function startRenderer() {
    if (!active()) {
      started = false;
      return;
    }
    boot().catch(() => {
      if (!signal.aborted) boot2d();
    });
  }

  function motionState(running: boolean) {
    if (!ready) {
      if (!canPause || canvas.hidden) return 'fallback';
      if (running) return 'waiting';
    }
    return running ? 'running' : 'paused';
  }

  function stopFrames() {
    cancelAnimationFrame(raf);
    raf = 0;
    lastFrame = 0;
  }
  function pause() {
    stopFrames();
    clearPointer();
    stopMeteors();
    if (reduced.matches) draw();
  }

  function sync() {
    const running = active();
    hero.dataset.artMotion = running ? 'playing' : 'paused';
    canvas.dataset.motion = motionState(running);
    if (!running) {
      pause();
      return;
    }
    if (!started) {
      started = true;
      afterPosterPaint(image, signal, startRenderer);
    }
    if (ready && !raf) raf = requestAnimationFrame(tick);
  }
  function staticFallback() {
    ready = false;
    stopMeteors();
    canvas.hidden = true;
    scene.dataset.paintingRenderer = 'static';
    canvas.dataset.motion = 'fallback';
    stopFrames();
  }
  function present(renderer: 'webgl' | 'canvas2d') {
    ready = true;
    resize();
    draw();
    scene.dataset.paintingRenderer = renderer;
    sync();
  }
  function makePatch(
    x: number,
    y: number,
    rx: number,
    ry: number,
    angle: number,
    speed: number,
    phase: number,
  ) {
    const tile = document.createElement('canvas');
    const width = sourceWidth();
    tile.width = Math.ceil(rx * 2 * width);
    tile.height = Math.ceil((ry * 2 * width * 1500) / 1879);
    const paint = tile.getContext('2d');
    if (!paint) return null;
    // Clip a scaled full image so responsive density cannot shift the source crop.
    paint.setTransform(
      tile.width / 2,
      0,
      0,
      tile.height / 2,
      tile.width / 2,
      tile.height / 2,
    );
    paint.drawImage(image, -x / rx, -y / ry, 1 / rx, 1 / ry);
    paint.globalCompositeOperation = 'destination-in';
    const edge = paint.createRadialGradient(0, 0, 0.25, 0, 0, 1);
    edge.addColorStop(0.45, '#000');
    edge.addColorStop(0.75, '#0009');
    edge.addColorStop(1, 'transparent');
    paint.fillStyle = edge;
    paint.fillRect(-1, -1, 2, 2);
    return { x, y, rx, ry, angle, speed, phase, image: tile };
  }
  function releaseWebGL() {
    village?.style.removeProperty('translate');
    if (gl) {
      gl.useProgram(null);
      gl.deleteTexture(texture);
      gl.deleteTexture(depthTexture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    }
    gl = null;
    maxWidth = 1600;
    fps = 30;
    program = texture = depthTexture = buffer = uniforms = null;
  }
  function makePatches() {
    return [
      makePatch(0.48, 0.355, 0.195, 0.205, 0.022, 0.28, 0),
      makePatch(0.675, 0.485, 0.125, 0.125, -0.031, 0.33, 1.7),
    ].filter((patch) => patch !== null);
  }
  function boot2d() {
    releaseWebGL();
    stopFrames();
    ready = false;
    try {
      context2d = canvas.getContext('2d', { alpha: false });
      if (!context2d) {
        const replacement = clone();
        canvas.replaceWith(replacement);
        canvas = replacement;
        context2d = canvas.getContext('2d', { alpha: false });
      }
      if (!context2d) {
        staticFallback();
        return;
      }
      patches = makePatches();
      present('canvas2d');
    } catch {
      staticFallback();
    }
  }
  /**
   * Yield for delay milliseconds and reject if teardown or fallback retired this context.
   */
  async function nextBootTask(context: WebGLRenderingContext, delay = 0) {
    await new Promise<void>((done) => {
      window.setTimeout(done, delay);
    });
    if (signal.aborted || context !== gl) throw unavailable();
  }

  // WebGL may return null on resource exhaustion despite the DOM declaration.
  function requireResource<T>(resource: T | null): T {
    if (resource === null) throw unavailable();
    return resource;
  }

  function configureVertices(context: WebGLRenderingContext, linked: WebGLProgram) {
    context.useProgram(linked);
    buffer = requireResource(context.createBuffer());
    context.bindBuffer(context.ARRAY_BUFFER, buffer);
    context.bufferData(
      context.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      context.STATIC_DRAW,
    );
    const position = context.getAttribLocation(linked, 'a_position');
    if (position < 0) throw unavailable();
    context.enableVertexAttribArray(position);
    context.vertexAttribPointer(position, 2, context.FLOAT, false, 0, 0);
  }

  function bindTexture(
    context: WebGLRenderingContext,
    unit: number,
    imageTexture: WebGLTexture,
  ) {
    context.activeTexture(unit);
    context.bindTexture(context.TEXTURE_2D, imageTexture);
    for (const axis of [context.TEXTURE_WRAP_S, context.TEXTURE_WRAP_T])
      context.texParameteri(context.TEXTURE_2D, axis, context.CLAMP_TO_EDGE);
    for (const filter of [context.TEXTURE_MIN_FILTER, context.TEXTURE_MAG_FILTER])
      context.texParameteri(context.TEXTURE_2D, filter, context.LINEAR);
  }

  function uploadTexture(
    context: WebGLRenderingContext,
    format: number,
    source: HTMLImageElement,
  ) {
    context.texImage2D(
      context.TEXTURE_2D,
      0,
      format,
      format,
      context.UNSIGNED_BYTE,
      source,
    );
  }

  function uploadPainting(
    context: WebGLRenderingContext,
    linked: WebGLProgram,
    mask: HTMLImageElement,
  ) {
    // This canvas owns a fresh WebGL context. Its default unpack origin is top-left.
    depthTexture = requireResource(context.createTexture());
    bindTexture(context, context.TEXTURE1, depthTexture);
    uploadTexture(context, context.LUMINANCE, mask);
    texture = requireResource(context.createTexture());
    bindTexture(context, context.TEXTURE0, texture);
    uploadTexture(context, context.RGB, image);
    const uniform = (name: string) =>
      requireResource(context.getUniformLocation(linked, name));
    context.uniform1i(uniform('u_image'), 0);
    context.uniform1i(uniform('u_depth'), 1);
    uniforms = {
      frame: uniform('u_frame'),
      pointer: uniform('u_pointer'),
      pulse: uniform('u_pulse'),
      texel: uniform('u_texel'),
    };
    updateTexel();
    verifyWebGL(context);
  }

  function sourceWidth() {
    return Number(/-(\d+)\.avif$/.exec(image.currentSrc)?.[1]) || image.naturalWidth;
  }
  function updateTexel() {
    if (!gl || !uniforms) return;
    const width = sourceWidth();
    if (width) gl.uniform2f(uniforms.texel, 1 / width, 1879 / 1500 / width);
  }

  function clearPointer() {
    target.active = 0;
    canvas.dataset.pointerActive = 'false';
  }
  function updatePointerCapability() {
    clearPointer();
    if (gl) {
      updateRenderBudget(gl);
      resize();
      if (!active()) draw();
    }
  }

  function updateRenderBudget(context: WebGLRenderingContext) {
    const info = context.getExtension('WEBGL_debug_renderer_info');
    // Software rasterizers compete for CPU time with the rest of the page.
    if (
      info &&
      /swiftshader|llvmpipe|softpipe|software rasterizer|basic render driver/i.test(
        String(context.getParameter(info.UNMASKED_RENDERER_WEBGL)),
      )
    ) {
      maxWidth = fine.matches ? 640 : 384;
      fps = 20;
      return true;
    }
    return false;
  }

  function verifyWebGL(context: WebGLRenderingContext) {
    if (context.isContextLost() || context.getError() !== context.NO_ERROR) {
      throw unavailable();
    }
  }

  function refreshPainting() {
    if (!ready) return;
    try {
      if (gl) {
        uploadTexture(gl, gl.RGB, image);
        updateTexel();
        verifyWebGL(gl);
      } else patches = makePatches();
      draw();
    } catch {
      if (gl) boot2d();
      else staticFallback();
    }
  }

  async function waitForLink(context: WebGLRenderingContext, linked: WebGLProgram) {
    const parallel = context.getExtension('KHR_parallel_shader_compile');
    if (!parallel) return;

    // Poll asynchronously so the poster stays available while the GPU links the program.
    const deadline = performance.now() + 4_000;
    while (!context.getProgramParameter(linked, parallel.COMPLETION_STATUS_KHR)) {
      if (performance.now() >= deadline) throw unavailable();
      await nextBootTask(context, 16);
    }
  }

  async function initializeProgram(
    context: WebGLRenderingContext,
    shaderSource: string,
  ) {
    await nextBootTask(context);
    const vs = compile(
      context,
      context.VERTEX_SHADER,
      '#define VERTEX\n' + shaderSource,
    );
    let fs: WebGLShader | null = null;
    try {
      // Shader compilation can block on a software GPU. Yield between each stage.
      await nextBootTask(context);
      fs = compile(context, context.FRAGMENT_SHADER, shaderSource);
      const linked = requireResource(context.createProgram());
      program = linked;
      context.attachShader(linked, vs);
      context.attachShader(linked, fs);
      context.linkProgram(linked);
      await nextBootTask(context);
      await waitForLink(context, linked);
      if (!context.getProgramParameter(linked, context.LINK_STATUS)) {
        throw unavailable();
      }
      return linked;
    } finally {
      context.deleteShader(vs);
      context.deleteShader(fs);
    }
  }

  async function boot() {
    const context = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: 'low-power',
    });
    if (!context) {
      boot2d();
      return;
    }
    gl = context;
    try {
      if (updateRenderBudget(context) && !fine.matches) {
        boot2d();
        return;
      }
      const mask = new Image();
      mask.src = media(depthMaskFile);
      const shaderSource = await loadShader(mask, signal);
      const linked = await initializeProgram(context, shaderSource);
      configureVertices(context, linked);
      await nextBootTask(context);
      uploadPainting(context, linked, mask);
      present('webgl');
    } catch {
      if (!signal.aborted && context === gl) boot2d();
    }
  }
  // Hit targets follow the displayed painting even when the GPU buffer is downscaled.
  function uvAt(clientX: number, clientY: number) {
    const box = surface.getBoundingClientRect();
    return { x: (clientX - box.left) / box.width, y: (clientY - box.top) / box.height };
  }
  function skyPoint(event: MouseEvent) {
    if (
      event.target instanceof Element &&
      event.target.closest('a,button,input,select,textarea,summary,.hero-copy')
    )
      return;
    const point = uvAt(event.clientX, event.clientY);
    const insideX = point.x > 0.02 && point.x < 0.98;
    const insideY = point.y > 0.025 && point.y < 0.7;
    return insideX && insideY ? point : undefined;
  }
  function recordInteraction(kind: string) {
    interactions++;
    canvas.dataset.interactions = String(interactions);
    canvas.dataset.lastInteraction = kind;
  }
  function pulseAt(x: number, y: number, lunar = 0) {
    if (!active()) return;
    pulse.x = x;
    pulse.y = y;
    pulse.started = time;
    pulse.lunar = lunar;
  }
  function meteor(x: number, y: number) {
    const template = document.querySelector<HTMLTemplateElement>('#release-meteor');
    const stamp = template?.content.firstElementChild?.cloneNode(true);
    if (!(stamp instanceof SVGSVGElement)) return;
    const box = hero.getBoundingClientRect();
    const side = x < box.left + box.width / 2 ? 1 : -1;
    stamp.style.cssText =
      pose(
        x - box.left,
        Math.min(y, innerHeight - 65) - box.top,
        side > 0 ? 0.36 : 2.78,
        0.73,
      ) + `;--flight-side:${side}`;

    return { stamp, body: stamp, parent: hero, dispose: undefined };
  }
  function launchStar(x: number, y: number, prepare?: PrepareFlight) {
    if (prepare) {
      // A keyboard release may precede the first intersection or dialog observer.
      if (signal.aborted || document.hidden) return false;
      return playFlight(x, y, prepare(hero));
    }
    if (!active()) return false;
    if (innerHeight < 250) return launchFromNight?.() ?? false;
    if (!playFlight(x, y, meteor(x, y))) return false;
    recordInteraction('shooting-star');
    return true;
  }
  /**
   * Attach prepared artwork from a viewport origin in CSS pixels. The painting
   * owns disposal on completion, eviction or cancellation. Missing artwork returns false.
   */
  function playFlight(
    x: number,
    y: number,
    flight: ReturnType<PrepareFlight> | ReturnType<typeof meteor>,
  ) {
    if (!flight) return false;
    const { stamp, body, parent, dispose } = flight;
    const point = uvAt(x, y);
    if (shots.size >= 2) {
      const [oldest] = shots;
      oldest?.();
    }
    // A cancelled CSS animation may never dispatch animationend.
    const timer = window.setTimeout(remove, 7500);
    function remove(completed = false) {
      if (!shots.delete(remove)) return;
      clearTimeout(timer);
      stamp.remove();
      dispose?.(completed);
    }
    const finish = (event: AnimationEvent) => {
      if (event.target === body) remove(event.type === 'animationend');
    };
    stamp.addEventListener('animationend', finish);
    stamp.addEventListener('animationcancel', finish);
    shots.add(remove);
    parent.append(stamp);
    pulseAt(point.x, Math.min(0.65, point.y));
    return true;
  }

  const controls = {
    launchStar,
    setMotion(value: boolean) {
      enabled = value;
      sync();
    },
    stir(x = 0.55, y = 0.34) {
      if (active()) {
        pulseAt(x, y, 1);
        recordInteraction('paint-ripple');
      }
    },
    dispose() {
      if (signal.aborted) return;
      lifetime.abort();
      staticFallback();
      releaseWebGL();
      context2d = null;
      patches = [];
      canvas.remove();
    },
  };
  function bind() {
    on(
      hero,
      'pointermove',
      (event) => {
        if (!active() || !fine.matches || event.pointerType === 'touch') return;
        const point = skyPoint(event);
        target.active = point ? 1 : 0;
        canvas.dataset.pointerActive = String(Boolean(point));
        if (point) {
          Object.assign(target, point);
          canvas.dataset.lastInteraction = 'paint-flow';
        }
      },
      { passive: true },
    );
    on(hero, 'pointerleave', clearPointer);
    on(hero, 'click', (event) => {
      if (active() && skyPoint(event)) launchStar(event.clientX, event.clientY);
    });
    on(canvas, 'webglcontextlost', (event) => {
      if (event.currentTarget !== canvas || !gl) return;
      event.preventDefault();
      boot2d();
    });
    on(document, 'visibilitychange', sync);
    on(fine, 'change', updatePointerCapability);
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(
        ([entry]) => {
          visible = entry?.isIntersecting ?? false;
          sync();
        },
        { rootMargin: '-86px 0px 0px' },
      );
      onAbort(signal, () => {
        observer.disconnect();
      });
      observer.observe(scene);
    }
    observeSize(
      surface,
      () => {
        resize();
        if (!active()) draw();
      },
      signal,
    );
    on(image, 'load', refreshPainting);
  }

  try {
    bind();
    return controls;
  } catch (error) {
    controls.dispose();
    throw error;
  }
}
