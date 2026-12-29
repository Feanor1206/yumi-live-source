'use client';

import { useEffect, useRef } from 'react';

const IMAGE = '/images/tanna-coast.webp';

const vertex = `
attribute vec2 position;
varying vec2 screenUv;
void main() {
  screenUv = vec2(position.x, -position.y) * .5 + .5;
  gl_Position = vec4(position, 0., 1.);
}`;

const fragment = `
precision highp float;
varying vec2 screenUv;
uniform sampler2D painting;
uniform vec4 crop;
uniform float seconds;

// These points trace the wet edge and headland of this particular print.
float waterline(float x) {
  if (x < 300.) return mix(710., 651., x/300.);
  if (x < 600.) return mix(651., 596., (x-300.)/300.);
  if (x < 900.) return mix(596., 556., (x-600.)/300.);
  if (x < 1200.) return mix(556., 519., (x-900.)/300.);
  if (x < 1500.) return mix(519., 487., (x-1200.)/300.);
  if (x < 1800.) return mix(487., 459., (x-1500.)/300.);
  return mix(459., 435., (x-1800.)/372.);
}
float band(float x, float spread) {
  float d = x / spread;
  return exp(-d * d);
}
void main() {
  vec2 uv = crop.xy + screenUv * crop.zw;
  vec2 size = vec2(2172., 724.);
  vec2 xy = uv * size;
  float x = xy.x, y = xy.y;
  float shore = waterline(x);
  float headland = 365. + 72. * smoothstep(1110., 2100., x);
  float sea = smoothstep(headland + 10., headland + 23., y)
    * (1. - smoothstep(shore + 7., shore + 23., y));
  float onset = smoothstep(0., .7, seconds);
  // Offshore swell approaches, shoals and loses its speed at the black sand.
  // Warp the engraved ink already in the picture; no added strokes or glow.
  float phase = fract(seconds / 7.65 - x / 12500.);
  float push = smoothstep(.07, .44, phase) * (1. - smoothstep(.48, .98, phase));
  float t = seconds * 1.12;
  float crest = 474. - .021 * x + 5.0 * sin(x / 136.);
  float face = band(y-crest, 23.) * (1.-smoothstep(1740.,2120.,x));
  float wash = band(y-shore+3., 22.);
  float depth = smoothstep(headland + 20., headland + 93., y);
  float drift = (.8 + 1.9 * depth) * sin(.039 * y - 1.19 * t + .008 * x);
  float spread = 2. * sin(.005 * x - .51 * t) + .65 * sin(.02 * x + .9 * t);
  vec2 flow = vec2(
    drift + face * (3.4 * sin(t - x*.008)) - wash * 3.3*push,
    .35 * drift + face * (5.5 * sin(t - x*.006) + 6.*push) + wash * (10.5*push + spread)
  );
  vec3 ink = texture2D(painting, uv - flow * (sea * onset) / size).rgb;
  gl_FragColor = vec4(ink, sea);
}`;

function makeSurface(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const program = gl.createProgram();
  if (!program) return null;
  const compile = (type: number, text: string) => {
    const shader = gl.createShader(type);
    if (!shader) return false;
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    const ok = gl.getShaderParameter(shader, gl.COMPILE_STATUS);
    if (ok) gl.attachShader(program, shader);
    gl.deleteShader(shader);
    return ok;
  };
  if (!compile(gl.VERTEX_SHADER, vertex) || !compile(gl.FRAGMENT_SHADER, fragment)) {
    gl.deleteProgram(program); return null;
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); return null; }
  const buffer = gl.createBuffer(), texture = gl.createTexture();
  if (!buffer || !texture) {
    gl.deleteBuffer(buffer); gl.deleteTexture(texture); gl.deleteProgram(program); return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  const fitted = gl.getUniformLocation(program, 'crop'), seconds = gl.getUniformLocation(program, 'seconds');
  return {
    size(w: number, h: number) {
      const scale = Math.min(window.devicePixelRatio || 1, 1.2, 1500 / w);
      canvas.width = Math.max(1, Math.round(w * scale)); canvas.height = Math.max(1, Math.round(h * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      const aspect = w / h;
      const cw = Math.min(1, aspect / 3), ch = Math.min(1, 3 / aspect);
      gl.uniform4f(fitted, 1 - cw, (1 - ch) / 2, cw, ch);
    },
    draw(t: number) { gl.uniform1f(seconds, t); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); },
    release() { gl.deleteTexture(texture); gl.deleteBuffer(buffer); gl.deleteProgram(program); },
  };
}

export function TannaTide() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, plate = canvas?.closest<HTMLElement>('[data-tanna-plate]');
    const control = plate?.querySelector<HTMLInputElement>('.tanna-motion-switch');
    if (!canvas || !plate || !control) return;

    const preference = window.matchMedia('(prefers-reduced-motion: no-preference) and (forced-colors: none)');
    let visible = typeof IntersectionObserver === 'undefined', disposed = false, unavailable = false;
    let rendering: ReturnType<typeof makeSurface> = null;
    let frames = 0, seconds = 0, previous = 0, painted = -100;
    const source = new Image();
    const resize = () => {
      const { width, height } = canvas.getBoundingClientRect();
      if (rendering && width > 0 && height > 0) { rendering.size(width, height); rendering.draw(seconds); }
    };
    const animate = (now: number) => {
      if (previous) seconds += Math.min(60, now - previous) / 1000;
      previous = now;
      if (now - painted >= 28) { rendering?.draw(seconds); painted = now; }
      frames = window.requestAnimationFrame(animate);
    };
    const sync = () => {
      window.cancelAnimationFrame(frames); frames = 0; previous = 0;
      if (!preference.matches || unavailable) { delete plate.dataset.tideReady; return; }
      if (!visible || document.hidden) return;
      if (!rendering) {
        if (!source.getAttribute('src')) { source.src = IMAGE; return; }
        if (!source.complete || !source.naturalWidth) return;
        rendering = makeSurface(canvas, source);
        if (!rendering) { unavailable = true; return; }
        resize();
      }
      plate.dataset.tideReady = '';
      if (control.checked) frames = window.requestAnimationFrame(animate);
    };
    const lost = () => {
      unavailable = true; rendering = null;
      window.cancelAnimationFrame(frames);
      delete plate.dataset.tideReady;
    };
    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting; sync();
    }, { rootMargin: '20px', threshold: 0 });
    const geometry = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize);
    source.onload = () => { if (!disposed) sync(); };
    observer?.observe(plate); geometry?.observe(plate);
    canvas.addEventListener('webglcontextlost', lost);
    control.addEventListener('change', sync); preference.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('resize', resize);
    sync();
    return () => {
      disposed = true; source.onload = null; window.cancelAnimationFrame(frames);
      observer?.disconnect(); geometry?.disconnect(); rendering?.release();
      canvas.removeEventListener('webglcontextlost', lost);
      control.removeEventListener('change', sync); preference.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync); window.removeEventListener('resize', resize);
      delete plate.dataset.tideReady;
    };
  }, []);
  return <canvas ref={ref} className="tanna-tide" aria-hidden="true" width={1} height={1} />;
}
