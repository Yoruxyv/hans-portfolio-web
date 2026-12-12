import { media } from '@/shared/media';
import { observeSize } from '@/shared/observe-size';
import { depthMask } from '@/shared/painting-depth';

import type { Creation } from './nursery-formation';
import { pose } from './celestial-shape';
import { sizeCanvas } from './starlight';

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
type Uniforms = Record<
  'time' | 'pointer' | 'pulse' | 'motion' | 'texel',
  WebGLUniformLocation
>;

function paintingCanvas() {
  const canvas = document.createElement('canvas');
  canvas.id = canvas.className = 'living-painting';
  canvas.setAttribute('aria-hidden', 'true');
  return canvas;
}

async function loadFragment(mask: HTMLImageElement, signal: AbortSignal) {
  const request = new AbortController();
  try {
    const source = fetch(media('painting-shader.glsl'), {
      signal: AbortSignal.any([signal, request.signal, AbortSignal.timeout(5000)]),
    }).then((response) => {
      if (!response.ok) throw new Error('Painting shader unavailable');
      return response.text();
    });
    const [fragment] = await Promise.all([source, mask.decode()]);
    return fragment;
  } finally {
    request.abort();
  }
}

function afterPosterPaint(
  image: HTMLImageElement,
  signal: AbortSignal,
  launch: () => void,
) {
  let initialFrame = 0;
  const start = () => {
    if (!signal.aborted) launch();
  };
  const afterDecode = () => {
    if (signal.aborted) return;
    // Leave a paint opportunity between decoding and optional GPU work.
    initialFrame = requestAnimationFrame(() => {
      initialFrame = requestAnimationFrame(() => {
        if (typeof requestIdleCallback === 'function')
          requestIdleCallback(start, { timeout: 250 });
        else setTimeout(start);
      });
    });
  };
  // decode() also waits for an in-progress request.
  void image.decode().then(afterDecode, afterDecode);
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(initialFrame);
    },
    { once: true },
  );
}

/**
 * Owns the painted hero surface until the page controller disposes it.
 * Keep the poster visible until the active renderer presents a frame.
 */
export function mountPainting(
  reduced: MediaQueryList,
  launchFromNight?: () => boolean,
) {
  const hero = document.getElementById('top');
  const scene = hero?.querySelector('.painted-scene');
  const surface = hero?.querySelector('.painting-surface');
  const image = hero?.querySelector('.night-painting');
  if (
    !hero ||
    !(scene instanceof HTMLElement) ||
    !surface ||
    !(image instanceof HTMLImageElement)
  )
    return;
  return createPainting(hero, scene, surface, image, reduced, launchFromNight);
}

function createPainting(
  hero: HTMLElement,
  scene: HTMLElement,
  surface: Element,
  image: HTMLImageElement,
  reduced: MediaQueryList,
  launchFromNight?: () => boolean,
) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let canvas = paintingCanvas();
  surface.appendChild(canvas);
  scene.dataset.paintingRenderer = 'static';
  canvas.dataset.motion = 'waiting';
  canvas.dataset.pointerActive = 'false';
  canvas.dataset.interactions = '0';
  canvas.dataset.renderedFrames = '0';

  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  let enabled = !reduced.matches;
  let visible = true;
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
  const shots = hero.getElementsByClassName('sky-flight');

  const vertex = `
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main(){
   v_uv = .5 + a_position * vec2(.5,-.5);
   gl_Position = vec4(a_position, 0.0, 1.0);
  }`;

  function active() {
    return (
      !signal.aborted && enabled && !reduced.matches && visible && !document.hidden
    );
  }
  function compile(gl: WebGLRenderingContext, type: number, code: string) {
    const shader = requireResource(gl.createShader(type), 'shader');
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
  function draw() {
    if (!ready) return;
    if (gl && uniforms) {
      gl.uniform1f(uniforms.time, time);
      gl.uniform3f(uniforms.pointer, pointer.x, pointer.y, pointer.active);
      gl.uniform4f(uniforms.pulse, pulse.x, pulse.y, pulse.started, pulse.lunar);
      gl.uniform1f(uniforms.motion, reduced.matches ? 0 : 1);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else if (context2d) {
      const w = canvas.width,
        h = canvas.height;
      context2d.drawImage(image, 0, 0, w, h);
      if (!reduced.matches) drawPatches(context2d, w, h);
    }
    drawnFrames++;
    if (Math.floor(time) !== lastReport) {
      lastReport = Math.floor(time);
      canvas.dataset.renderedFrames = String(drawnFrames);
      canvas.dataset.skyTime = time.toFixed(2);
    }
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
    if (!active() || !ready) return;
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
    while (shots[0]) shots[0].remove();
  }
  function sync() {
    const running = active();
    hero.dataset.artMotion = running ? 'playing' : 'paused';
    canvas.dataset.motion = !ready ? 'fallback' : running ? 'running' : 'paused';
    if (!running) {
      cancelAnimationFrame(raf);
      raf = 0;
      lastFrame = 0;
      clearPointer();
      stopMeteors();
      if (reduced.matches && ready) draw();
    } else if (ready && !raf) {
      lastFrame = 0;
      raf = requestAnimationFrame(tick);
    }
  }
  function staticFallback() {
    ready = false;
    stopMeteors();
    canvas.hidden = true;
    scene.dataset.paintingRenderer = 'static';
    canvas.dataset.motion = 'fallback';
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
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
    tile.width = Math.ceil(rx * 2 * 1879);
    tile.height = Math.ceil(ry * 2 * 1500);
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
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    lastFrame = 0;
    ready = false;
    try {
      context2d = canvas.getContext('2d', { alpha: false });
      if (!context2d) {
        const replacement = paintingCanvas();
        Object.assign(replacement.dataset, canvas.dataset);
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
  async function nextBootTask(context: WebGLRenderingContext, delay = 0) {
    await new Promise<void>((done) => {
      window.setTimeout(done, delay);
    });
    if (signal.aborted || context !== gl) throw new Error('Painting setup cancelled');
  }

  // WebGL may return null on resource exhaustion despite the DOM declaration.
  function requireResource<T>(resource: T | null, name: string): T {
    if (resource === null) throw new Error('Painting ' + name + ' unavailable');
    return resource;
  }

  function configureVertices(context: WebGLRenderingContext, linked: WebGLProgram) {
    context.useProgram(linked);
    buffer = requireResource(context.createBuffer(), 'vertex buffer');
    context.bindBuffer(context.ARRAY_BUFFER, buffer);
    context.bufferData(
      context.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      context.STATIC_DRAW,
    );
    const position = context.getAttribLocation(linked, 'a_position');
    if (position < 0) throw new Error('Painting vertex binding unavailable');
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
    context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, false);
    depthTexture = requireResource(context.createTexture(), 'depth texture');
    bindTexture(context, context.TEXTURE1, depthTexture);
    uploadTexture(context, context.LUMINANCE, mask);
    texture = requireResource(context.createTexture(), 'texture');
    bindTexture(context, context.TEXTURE0, texture);
    uploadTexture(context, context.RGB, image);
    const uniform = (name: string) =>
      requireResource(context.getUniformLocation(linked, name), name);
    context.uniform1i(uniform('u_image'), 0);
    context.uniform1i(uniform('u_depth'), 1);
    uniforms = {
      time: uniform('u_time'),
      pointer: uniform('u_pointer'),
      pulse: uniform('u_pulse'),
      motion: uniform('u_motion'),
      texel: uniform('u_texel'),
    };
    updateTexel();
    verifyWebGL(context);
  }

  function updateTexel() {
    if (!gl || !uniforms) return;
    const width =
      Number(/-(\d+)\.avif$/.exec(image.currentSrc)?.[1]) || image.naturalWidth;
    if (width)
      gl.uniform3f(
        uniforms.texel,
        1 / width,
        1879 / 1500 / width,
        fine.matches ? 1.05 : 0.68,
      );
  }

  function clearPointer() {
    target.active = 0;
    canvas.dataset.pointerActive = 'false';
  }
  function updatePointerCapability() {
    clearPointer();
    updateTexel();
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
      throw new Error('WebGL upload failed');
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
      if (performance.now() >= deadline) throw new Error('Shader link timed out');
      await nextBootTask(context, 16);
    }
  }

  async function initializeProgram(context: WebGLRenderingContext, fragment: string) {
    await nextBootTask(context);
    const vs = compile(context, context.VERTEX_SHADER, vertex);
    let fs: WebGLShader | null = null;
    try {
      // Shader compilation can block on a software GPU. Yield between each stage.
      await nextBootTask(context);
      fs = compile(context, context.FRAGMENT_SHADER, fragment);
      const linked = requireResource(context.createProgram(), 'program');
      program = linked;
      context.attachShader(linked, vs);
      context.attachShader(linked, fs);
      context.linkProgram(linked);
      await nextBootTask(context);
      await waitForLink(context, linked);
      if (!context.getProgramParameter(linked, context.LINK_STATUS)) {
        throw new Error('Painting program unavailable');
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
      mask.src = media(depthMask.file);
      const fragment = await loadFragment(mask, signal);
      const linked = await initializeProgram(context, fragment);
      configureVertices(context, linked);
      await nextBootTask(context);
      uploadPainting(context, linked, mask);
      present('webgl');
    } catch {
      if (!signal.aborted && context === gl) boot2d();
    }
  }
  function uvAt(clientX: number, clientY: number) {
    const box = surface.getBoundingClientRect();
    return { x: (clientX - box.left) / box.width, y: (clientY - box.top) / box.height };
  }
  function isSky(point: { x: number; y: number }) {
    return point.x > 0.02 && point.x < 0.98 && point.y > 0.025 && point.y < 0.7;
  }
  function skyPoint(event: MouseEvent) {
    if (
      event.target instanceof Element &&
      event.target.closest('a,button,input,select,textarea,summary,.hero-copy')
    )
      return;
    const point = uvAt(event.clientX, event.clientY);
    return isSky(point) ? point : undefined;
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
  function launchStar(x: number, y: number, kind?: Creation, appearance = '') {
    if (!active()) return false;
    if (!kind && innerHeight < 250) return launchFromNight?.() ?? false;
    const template = document.querySelector<HTMLTemplateElement>(
      '#release-' + (kind ?? 'meteor'),
    );
    const stamp = template?.content.firstElementChild?.cloneNode(true);
    if (!(stamp instanceof SVGSVGElement)) return false;
    const parent = kind ? hero.querySelector('.painting-map') : hero;
    const body = kind ? stamp.querySelector<SVGGElement>('.painted-creation') : stamp;
    if (!parent || !body) return false;
    const box = parent.getBoundingClientRect();
    if (kind) {
      // Match the preview in screen space, then let the painting carry it.
      const view = stamp.viewBox.baseVal;
      const ratio = box.width / view.width;
      const top = box.top - view.y * ratio;
      // Leave room for the header on shallow screens. Scale about the window.
      const scale = Math.min(ratio, Math.max(0.15, (top - 96) / 900));
      stamp.style.scale = String(scale / ratio);
      body.style.cssText =
        appearance +
        `;--unit:${1 / scale};--from:${(x - box.left + view.x * ratio) / scale}px ${(y - top) / scale}px`;
    } else {
      const side = x < box.left + box.width / 2 ? 1 : -1;
      stamp.style.cssText =
        pose(
          x - box.left,
          Math.min(y, innerHeight - 65) - box.top,
          side > 0 ? 0.36 : 2.78,
          0.73,
        ) + `;--flight-side:${side}`;
    }
    if (shots.length >= 2) shots[0]?.remove();
    stamp.onanimationend = (event) => {
      if (event.target === body) stamp.remove();
    };
    parent.append(stamp);
    const point = uvAt(x, y);
    pulseAt(point.x, Math.min(0.65, point.y));
    if (!kind) recordInteraction('shooting-star');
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
    hero.addEventListener(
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
      { passive: true, signal },
    );
    hero.addEventListener('pointerleave', clearPointer, { signal });
    hero.addEventListener(
      'click',
      (event) => {
        if (active() && skyPoint(event)) launchStar(event.clientX, event.clientY);
      },
      { signal },
    );
    canvas.addEventListener(
      'webglcontextlost',
      (event) => {
        if (event.currentTarget !== canvas || !gl) return;
        event.preventDefault();
        boot2d();
      },
      { signal },
    );
    document.addEventListener('visibilitychange', sync, { signal });
    fine.addEventListener('change', updatePointerCapability, { signal });
    if ('IntersectionObserver' in window) {
      const observer = new IntersectionObserver(([entry]) => {
        visible = entry?.isIntersecting ?? false;
        sync();
      });
      signal.addEventListener(
        'abort',
        () => {
          observer.disconnect();
        },
        { once: true },
      );
      observer.observe(hero);
    }
    observeSize(
      surface,
      () => {
        resize();
        if (!active()) draw();
      },
      signal,
    );
    afterPosterPaint(image, signal, () => {
      boot().catch(() => {
        if (!signal.aborted) boot2d();
      });
    });
    image.addEventListener('load', refreshPainting, { signal });
  }

  try {
    bind();
    return controls;
  } catch (error) {
    controls.dispose();
    throw error;
  }
}
