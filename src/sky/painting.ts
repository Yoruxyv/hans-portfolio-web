import { media } from '@/shared/media';
import { depthMask } from '@/shared/painting-depth';
import { paintingFragment } from './painting-shader';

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
  WebGLUniformLocation | null
>;

function afterPosterPaint(
  image: HTMLImageElement,
  signal: AbortSignal,
  launch: () => void,
) {
  let initialFrame = 0;
  let initialTask = 0;
  let initialIdle = 0;
  const afterDecode = () => {
    if (signal.aborted) return;
    // Let the decoded poster paint before optional GPU work competes with it.
    initialFrame = requestAnimationFrame(() => {
      if (typeof window.requestIdleCallback === 'function') {
        initialIdle = window.requestIdleCallback(launch, { timeout: 250 });
      } else initialTask = window.setTimeout(launch, 0);
    });
  };
  const scheduleBoot = () => {
    void image.decode().then(afterDecode, afterDecode);
  };
  if (image.complete && image.naturalWidth > 0) scheduleBoot();
  else image.addEventListener('load', scheduleBoot, { once: true, signal });
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(initialFrame);
      clearTimeout(initialTask);
      if (initialIdle) window.cancelIdleCallback(initialIdle);
    },
    { once: true },
  );
}

/**
 * Owns the painted hero surface until the page controller disposes it.
 * Keep the poster visible until the active renderer presents a frame.
 */
export function mountPainting(reduced: MediaQueryList, launchFromNight: () => boolean) {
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
  launchFromNight: () => boolean,
) {
  const lifetime = new AbortController();
  const { signal } = lifetime;
  let canvas = document.createElement('canvas');
  canvas.className = 'living-painting';
  canvas.id = 'living-painting';
  canvas.setAttribute('aria-hidden', 'true');
  surface.appendChild(canvas);
  scene.dataset.paintingRenderer = 'static';
  canvas.dataset.motion = 'waiting';
  canvas.dataset.pointerActive = 'false';
  canvas.dataset.interactions = '0';
  canvas.dataset.renderedFrames = '0';
  canvas.dataset.activeShots = '0';

  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  let enabled = !reduced.matches;
  let visible = true;
  let ready = false;
  let lost = false;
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
  let renderer = 'static';
  let program: WebGLProgram | null = null;
  let texture: WebGLTexture | null = null;
  let depthTexture: WebGLTexture | null = null;
  let buffer: WebGLBuffer | null = null;
  let uniforms: Uniforms | null = null;
  const target = { x: 0.55, y: 0.32, active: 0 };
  const pointer = { x: 0.55, y: 0.32, active: 0 };
  const pulse = { x: 0.55, y: 0.32, started: -10, lunar: 0 };
  const meteors = new Set<HTMLElement>();

  const vertex = `
  attribute vec2 a_position;
  varying vec2 v_uv;
  void main(){
   v_uv = vec2(a_position.x * .5 + .5, .5 - a_position.y * .5);
   gl_Position = vec4(a_position, 0.0, 1.0);
  }`;

  function active() {
    return (
      !signal.aborted && enabled && !reduced.matches && visible && !document.hidden
    );
  }
  function compile(gl: WebGLRenderingContext, type: number, code: string) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Painting shader unavailable');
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
    if (!ready || lost) return;
    const width = surface.clientWidth;
    const height = surface.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio, 1.25, maxWidth / width, 1280 / height);
    const w = Math.max(1, Math.round(width * ratio));
    const h = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      if (renderer === 'webgl') gl?.viewport(0, 0, w, h);
    }
    if (!active()) draw();
  }
  function draw() {
    if (!ready || lost) return;
    if (renderer === 'webgl' && gl && uniforms) {
      gl.useProgram(program);
      gl.uniform1f(uniforms.time, time);
      gl.uniform3f(uniforms.pointer, pointer.x, pointer.y, pointer.active);
      gl.uniform4f(uniforms.pulse, pulse.x, pulse.y, pulse.started, pulse.lunar);
      gl.uniform1f(uniforms.motion, reduced.matches ? 0 : 1);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else if (context2d) {
      const w = canvas.width,
        h = canvas.height;
      context2d.setTransform(1, 0, 0, 1, 0, 0);
      context2d.globalAlpha = 1;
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
    if (!active() || !ready || lost) return;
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
    for (const meteor of meteors) meteor.remove();
    meteors.clear();
    canvas.dataset.activeShots = '0';
  }
  function sync() {
    const running = active();
    hero.dataset.artMotion = running ? 'playing' : 'paused';
    canvas.dataset.motion = !ready
      ? 'fallback'
      : running && !lost
        ? 'running'
        : 'paused';
    if (!running) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      lastFrame = 0;
      target.active = 0;
      canvas.dataset.pointerActive = 'false';
      stopMeteors();
      if (reduced.matches && ready) draw();
    } else if (ready && !lost && !raf) {
      lastFrame = 0;
      raf = requestAnimationFrame(tick);
    }
  }
  function staticFallback() {
    ready = false;
    renderer = 'static';
    canvas.hidden = true;
    scene.dataset.paintingRenderer = 'static';
    canvas.dataset.motion = 'fallback';
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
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
    const iw = Number(image.getAttribute('width')) || image.naturalWidth;
    const ih = Number(image.getAttribute('height')) || image.naturalHeight;
    const tile = document.createElement('canvas');
    tile.width = Math.ceil(rx * 2 * iw);
    tile.height = Math.ceil(ry * 2 * ih);
    const paint = tile.getContext('2d');
    if (!paint) return null;
    // Clip a scaled full image so responsive density cannot shift the source crop.
    const drawWidth = tile.width / (rx * 2);
    const drawHeight = tile.height / (ry * 2);
    paint.drawImage(
      image,
      (rx - x) * drawWidth,
      (ry - y) * drawHeight,
      drawWidth,
      drawHeight,
    );
    paint.globalCompositeOperation = 'destination-in';
    paint.save();
    paint.translate(tile.width / 2, tile.height / 2);
    paint.scale(tile.width / 2, tile.height / 2);
    const edge = paint.createRadialGradient(0, 0, 0.25, 0, 0, 1);
    edge.addColorStop(0, 'rgba(0,0,0,1)');
    edge.addColorStop(0.45, 'rgba(0,0,0,1)');
    edge.addColorStop(0.75, 'rgba(0,0,0,.6)');
    edge.addColorStop(1, 'rgba(0,0,0,0)');
    paint.fillStyle = edge;
    paint.fillRect(-1, -1, 2, 2);
    paint.restore();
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
        const replacement = document.createElement('canvas');
        replacement.className = canvas.className;
        replacement.id = canvas.id;
        replacement.setAttribute('aria-hidden', 'true');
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
      renderer = 'canvas2d';
      ready = true;
      lost = false;
      resize();
      draw();
      scene.dataset.paintingRenderer = 'canvas2d';
      sync();
    } catch {
      staticFallback();
    }
  }
  async function nextBootTask(context: WebGLRenderingContext, delay = 0) {
    await new Promise<void>((done) => {
      window.setTimeout(done, delay);
    });
    if (signal.aborted || context !== gl)
      throw new Error('Painting initialization cancelled.');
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
    context.texParameteri(
      context.TEXTURE_2D,
      context.TEXTURE_WRAP_S,
      context.CLAMP_TO_EDGE,
    );
    context.texParameteri(
      context.TEXTURE_2D,
      context.TEXTURE_WRAP_T,
      context.CLAMP_TO_EDGE,
    );
    context.texParameteri(
      context.TEXTURE_2D,
      context.TEXTURE_MIN_FILTER,
      context.LINEAR,
    );
    context.texParameteri(
      context.TEXTURE_2D,
      context.TEXTURE_MAG_FILTER,
      context.LINEAR,
    );
  }

  function uploadDepth(context: WebGLRenderingContext, image: HTMLImageElement) {
    depthTexture = requireResource(context.createTexture(), 'depth texture');
    bindTexture(context, context.TEXTURE1, depthTexture);
    context.texImage2D(
      context.TEXTURE_2D,
      0,
      context.LUMINANCE,
      context.LUMINANCE,
      context.UNSIGNED_BYTE,
      image,
    );
  }

  function uploadPainting(
    context: WebGLRenderingContext,
    linked: WebGLProgram,
    mask: HTMLImageElement,
  ) {
    context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, false);
    uploadDepth(context, mask);
    texture = requireResource(context.createTexture(), 'texture');
    bindTexture(context, context.TEXTURE0, texture);
    uploadSelectedImage(context);
    const imageUniform = requireResource(
      context.getUniformLocation(linked, 'u_image'),
      'image sampler',
    );
    const depthUniform = requireResource(
      context.getUniformLocation(linked, 'u_depth'),
      'depth sampler',
    );
    const bindings = {
      time: context.getUniformLocation(linked, 'u_time'),
      pointer: context.getUniformLocation(linked, 'u_pointer'),
      pulse: context.getUniformLocation(linked, 'u_pulse'),
      motion: context.getUniformLocation(linked, 'u_motion'),
      texel: context.getUniformLocation(linked, 'u_texel'),
    };
    if (Object.values(bindings).some((location) => location === null)) {
      throw new Error('Painting shader bindings unavailable');
    }
    context.uniform1i(imageUniform, 0);
    context.uniform1i(depthUniform, 1);
    uniforms = bindings;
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

  function updatePointerCapability() {
    target.active = 0;
    updateTexel();
    if (gl) {
      updateRenderBudget(gl);
      resize();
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
      throw new Error('Painting WebGL setup or texture upload failed');
    }
  }

  function uploadSelectedImage(context: WebGLRenderingContext) {
    context.texImage2D(
      context.TEXTURE_2D,
      0,
      context.RGB,
      context.RGB,
      context.UNSIGNED_BYTE,
      image,
    );
  }

  function refreshPainting() {
    if (!ready) return;
    try {
      if (gl) {
        uploadSelectedImage(gl);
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
      if (performance.now() >= deadline)
        throw new Error('Painting program link timed out');
      await nextBootTask(context, 16);
    }
  }

  async function initializeProgram(context: WebGLRenderingContext) {
    await nextBootTask(context);
    const vs = compile(context, context.VERTEX_SHADER, vertex);
    let fs: WebGLShader | null = null;
    try {
      // Shader compilation can block on a software GPU. Yield between each stage.
      await nextBootTask(context);
      fs = compile(context, context.FRAGMENT_SHADER, paintingFragment);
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
      stencil: false,
      premultipliedAlpha: false,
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
      await mask.decode();
      const linked = await initializeProgram(context);
      configureVertices(context, linked);
      await nextBootTask(context);
      uploadPainting(context, linked, mask);
      renderer = 'webgl';
      ready = true;
      lost = false;
      resize();
      draw();
      scene.dataset.paintingRenderer = 'webgl';
      sync();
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
  function launchStar(clientX?: number, clientY?: number) {
    if (!active()) return false;
    const art = surface.getBoundingClientRect();
    const bounds = hero.getBoundingClientRect();
    let x = clientX !== undefined ? clientX : art.left + art.width * 0.84;
    let y = clientY !== undefined ? clientY : art.top + art.height * 0.25;
    x = Math.max(bounds.left + 45, Math.min(bounds.right - 25, x));
    const headerBottom =
      document.getElementById('site-header')?.getBoundingClientRect().bottom ?? 0;
    const minimumY = Math.max(bounds.top + 100, headerBottom + 60);
    const maximumY = Math.min(bounds.bottom - 100, window.innerHeight - 90);
    if (minimumY > maximumY) return launchFromNight();
    y = Math.max(minimumY, Math.min(maximumY, y));
    const point = uvAt(x, y);
    pulseAt(point.x, Math.min(0.65, point.y));
    if (meteors.size >= 2) {
      const first = meteors.values().next().value;
      if (first) {
        first.remove();
        meteors.delete(first);
      }
    }
    const direction = x - bounds.left > bounds.width * 0.4 ? -1 : 1;
    const dx = Math.min(350, bounds.width * 0.38) * direction;
    const dy = Math.min(150, bounds.height * 0.15);
    const length = Math.min(190, bounds.width * 0.28);
    const meteor = document.createElement('span');
    meteor.className = 'painted-meteor';
    meteor.setAttribute('aria-hidden', 'true');
    meteor.style.left = `${x - bounds.left - length}px`;
    meteor.style.top = `${y - bounds.top}px`;
    meteor.style.setProperty('--meteor-length', `${length}px`);
    meteor.style.setProperty('--meteor-dx', `${dx}px`);
    meteor.style.setProperty('--meteor-dy', `${dy}px`);
    meteor.style.setProperty(
      '--meteor-angle',
      `${(Math.atan2(dy, dx) * 180) / Math.PI}deg`,
    );
    hero.appendChild(meteor);
    meteors.add(meteor);
    canvas.dataset.activeShots = String(meteors.size);
    recordInteraction('shooting-star');
    meteor.addEventListener(
      'animationend',
      () => {
        meteor.remove();
        meteors.delete(meteor);
        canvas.dataset.activeShots = String(meteors.size);
      },
      { once: true, signal },
    );
    return true;
  }

  const controls = {
    setMotion(value: boolean) {
      enabled = value;
      sync();
    },
    launchStar,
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
      stopMeteors();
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
        if (
          event.target instanceof Element &&
          event.target.closest('a,button,input,select,textarea,summary,.hero-copy')
        ) {
          target.active = 0;
          canvas.dataset.pointerActive = 'false';
          return;
        }
        const point = uvAt(event.clientX, event.clientY);
        const inside = isSky(point);
        target.active = inside ? 1 : 0;
        if (inside) {
          target.x = point.x;
          target.y = point.y;
        }
        canvas.dataset.pointerActive = String(inside);
        if (inside) canvas.dataset.lastInteraction = 'paint-flow';
      },
      { passive: true, signal },
    );
    hero.addEventListener(
      'pointerleave',
      () => {
        target.active = 0;
        canvas.dataset.pointerActive = 'false';
      },
      { passive: true, signal },
    );
    hero.addEventListener(
      'click',
      (event) => {
        if (
          !active() ||
          (event.target instanceof Element &&
            event.target.closest('a,button,input,select,textarea,summary,.hero-copy'))
        )
          return;
        const point = uvAt(event.clientX, event.clientY);
        if (isSky(point)) launchStar(event.clientX, event.clientY);
      },
      { signal },
    );
    canvas.addEventListener(
      'webglcontextlost',
      (event) => {
        if (event.currentTarget !== canvas || !gl) return;
        event.preventDefault();
        lost = true;
        boot2d();
      },
      { signal },
    );
    document.addEventListener('visibilitychange', sync, { signal });
    reduced.addEventListener('change', sync, { signal });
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
    const size = new ResizeObserver(resize);
    signal.addEventListener(
      'abort',
      () => {
        size.disconnect();
      },
      { once: true },
    );
    size.observe(surface);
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
