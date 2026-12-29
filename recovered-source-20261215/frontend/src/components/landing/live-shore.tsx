'use client';

import { useEffect, useRef } from 'react';

const WIDTH = 1440;
const HEIGHT = 340;
const intervals = [8.4, 7.05, 10.25, 8.9];
const heights = [1, .74, 1.09, .88];
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const tune = (x: number, a: number, b: number) => smooth((x - a) / (b - a));
const noise = (i: number) => ((Math.sin(i * 127.1 + 37.7) * 43758.5453123) % 1 + 1) % 1;
const sand = (x: number) => 263 + 14 * Math.sin(x / 327 - .65) + 6 * Math.sin(x / 137 + .72);

type G = CanvasRenderingContext2D;
function palette(g: G, y: number, h: number, stops: [number, string][]) {
  const brush = g.createLinearGradient(0, y, 0, y + h);
  for (const [at, color] of stops) brush.addColorStop(at, color);
  return brush;
}
function trace(g: G, first: number, last: number, stride: number, f: (x: number) => number) {
  g.moveTo(first, f(first));
  for (let x = first + stride; x < last; x += stride) g.lineTo(x, f(x));
  g.lineTo(last, f(last));
}

function shore(g: G, t: number) {
  let elapsed = (t + 1.47) % 34.6;
  let shot = 0;
  while (shot < 3 && elapsed >= intervals[shot]) elapsed -= intervals[shot++];
  const p = elapsed / intervals[shot], power = heights[shot];
  const build = tune(p, 0, .31);
  const collapse = tune(p, .32, .54);
  const height = (8 + 62 * build) * (1 - .91 * collapse) * power;
  const center = 1050 - 210 * tune(p, .03, .61) - 38 * (1 - power);
  const impact = tune(p, .30, .45);
  const rush = tune(p, .37, .58);
  const retreat = tune(p, .59, .98);
  const surge = rush * (1 - retreat);
  const turbulence = t * .86;
  const breaker = (x: number) => {
    const edge = (x - center) / (178 + 90 * collapse);
    return 180 + (x - 700) * .021 - height * Math.exp(-edge * edge)
      + Math.sin(x * .021 + turbulence) * (2 + collapse * 2);
  };
  const contact = (x: number) => sand(x) - 13 + 58 * surge * power
    + (4 + 5 * surge) * Math.sin(x * .011 - turbulence)
    + (1.6 + 2 * surge) * Math.sin(x * .033 + turbulence * .7);
  const lace = tune(p, .26, .43) * (1 - tune(p, .58, 1));
  const foamColor = '#fff9dc';

  g.clearRect(0, 0, WIDTH, HEIGHT);
  // The wet mark advances with the wash and drains more slowly than the edge.
  g.beginPath();
  trace(g, -10, 1450, 11, x => contact(x) + 6 + 9 * surge + 7 * retreat);
  g.lineTo(1450, 205); g.lineTo(-10, 205); g.closePath();
  g.fillStyle = palette(g, 209, 102, [[0, '#33696a00'], [.53, '#97795831'], [1, '#b479514a']]); g.fill();

  g.beginPath();
  trace(g, -12, 1452, 9, contact);
  g.lineTo(1452, 134); g.lineTo(-12, 134); g.closePath();
  g.fillStyle = palette(g, 132, 155, [[0, '#207c7b00'], [.25, '#267e7d7e'], [.56, '#3faba1'], [.84, '#85c5adb8'], [1, '#a9d8bd']]); g.fill();

  g.save();
  g.globalAlpha = tune(p, 0, .14) * (1 - tune(p, .43, .66));
  g.beginPath();
  trace(g, -16, 1456, 9, breaker);
  g.lineTo(1456, 217);
  g.bezierCurveTo(1000, 247, 432, 239, -16, 216); g.closePath();
  g.fillStyle = palette(g, breaker(center), 120, [[0, '#84d9bd'], [.20, '#3dac9d'], [.50, '#206b73'], [.9, '#3faba162'], [1, '#4fae9d00']]); g.fill();
  g.save(); g.clip();
  g.lineCap = 'round';
  for (let i = 0; i < 32; i++) {
    const x = 432 + i * 36 + 12 * noise(i);
    const y = breaker(x) + 3 + 9 * noise(2 * i + 11);
    const curl = 14 + height * .47;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + curl, y + 5, x + curl + 18, y + 15 + 15 * noise(i + 21));
    g.lineWidth = 1 + 1.3 * noise(i + 41);
    g.strokeStyle = i % 3 ? '#ccf5d566' : '#094f5b63'; g.stroke();
  }
  g.restore();

  const lipY = breaker(center);
  const hook = height * (.22 + .47 * tune(p, .20, .42));
  const cap = (x: number) => breaker(x) - 2 + 2.3 * Math.sin(x / 10 + turbulence * 2);
  g.beginPath();
  trace(g, center - 135, center + 166, 6, cap);
  for (let x = center + 166; x >= center - 135; x -= 7) g.lineTo(x, cap(x) + 2 + 7 * Math.exp(-(((x - center) / 90) ** 2)));
  g.closePath();
  g.fillStyle = foamColor; g.fill();
  g.beginPath();
  g.moveTo(center + 47, lipY + 4);
  g.bezierCurveTo(center + 5, lipY - 9, center - 28, lipY - 12, center - 51 - .4 * hook, lipY + 5);
  g.bezierCurveTo(center - 66 - hook, lipY + 17, center - 63 - hook, lipY + 22 + hook, center - 43 - hook, lipY + 23 + .93 * hook);
  g.bezierCurveTo(center - 48 - hook, lipY + 16 + .65 * hook, center - 22, lipY + 7, center + 18, lipY + 15);
  g.quadraticCurveTo(center + 27, lipY + 10, center + 47, lipY + 4);
  g.fillStyle = '#fffdeb'; g.fill();
  g.restore();

  for (let i = 0; i < 105; i++) {
    const r = noise(i * 5 + 6), z = noise(i * 11 + 20);
    const x = (17 * i + 112 * r + t * (3 + 7 * z)) % 1510 - 38;
    const floor = contact(x), top = 171 + 10 * z;
    const y = top + (floor - top - 5) * z;
    const width = (8 + 37 * r) * (.55 + z);
    g.globalAlpha = (.10 + .09 * surge) * (.55 + r);
    g.strokeStyle = i % 4 ? '#e2f5c9' : '#0b505d';
    g.lineWidth = .8 + z * 1.8;
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + width * .39, y - 1.7 - 2 * z, x + width, y + 1.4);
    g.stroke();
  }
  for (let i = 0; i < 57; i++) {
    const r = noise(i + 80), z = noise(i * 3 + 34);
    const x = 22 + i * 24.5 + 41 * r - (1 - z) * 27 * surge;
    const y = contact(x) - 5 - (9 + 43 * surge) * z;
    const width = (5 + 21 * r + 24 * surge * r) * (.81 + .23 * z);
    const thick = 1 + 2.6 * z + 6 * surge * r;
    const vicinity = Math.exp(-(((x - (center - 40)) / 330) ** 2));
    g.globalAlpha = (.13 + lace * (.23 + .6 * vicinity)) * (.45 + .55 * r);
    g.fillStyle = '#fff9df'; g.beginPath();
    g.moveTo(x - width * .35, y);
    g.quadraticCurveTo(x - width * .16, y - thick, x + width * .14, y - thick * .57);
    g.quadraticCurveTo(x + width * .42, y - thick * 1.15, x + width * .61, y - thick * .12);
    g.quadraticCurveTo(x + width * .26, y + thick * .2, x + width * .08, y + thick * .51);
    g.quadraticCurveTo(x - width * .25, y + thick * .43, x - width * .35, y); g.fill();
  }

  const spread = tune(p, .39, .68);
  const surgeCenter = center - 77 - spread * 68;
  const shoreFoam = (x: number) => (5 + 25 * lace * Math.exp(-(((x - surgeCenter) / (190 + spread * 510)) ** 2)))
    * (.6 + .4 * Math.sin(x * .039 - turbulence * 2));
  g.globalAlpha = .54 * lace;
  g.fillStyle = '#fff9df';
  g.beginPath();
  trace(g, -5, 1445, 6, x => contact(x) - 2 - shoreFoam(x));
  for (let x = 1445; x >= -5; x -= 6) g.lineTo(x, contact(x) - 2 - .19 * shoreFoam(x));
  g.closePath();
  for (let i = 0; i < 85; i++) {
    const x = 17 * i + 23 * noise(i * 3 + 9), thick = shoreFoam(x);
    const y = contact(x) - 2 - thick * (.28 + .48 * noise(i + 18));
    const rx = 2.8 + 7 * noise(i), ry = Math.max(.4, thick * (.08 + .15 * noise(i + 7)));
    g.moveTo(x + rx, y); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  }
  g.fill('evenodd');
  g.globalAlpha = .64 + lace * .3;
  g.beginPath();
  trace(g, -12, 1452, 7, x => contact(x) - 1.5);
  g.strokeStyle = foamColor; g.lineWidth = 1.7 + lace * 2.2; g.stroke();
  for (let i = 0; i < 93; i++) {
    const r = noise(i + 2), x = (17 * i + 67 * r + 19 * spread * (r - .4)) % 1458 - 9;
    const local = noise(i * 3 + 82);
    const offset = 3 + local * (18 + 29 * surge);
    const y = contact(x) - offset;
    const w = (5 + 36 * r) * (.66 + .58 * surge);
    g.globalAlpha = (.11 + .47 * lace + .21 * surge) * (.37 + .63 * noise(i + 42));
    g.beginPath(); g.moveTo(x, y);
    g.bezierCurveTo(x + w * .34, y - 1 - local * 4, x + w * .52, y + local * 3, x + w, y + 1 + Math.sin(x) * 1.4);
    g.strokeStyle = i % 8 ? foamColor : '#d6ffec';
    g.lineWidth = .7 + 2.3 * local; g.stroke();
  }
  g.fillStyle = '#fffdf0';
  for (let i = 0; i < 40; i++) {
    const launch = .306 + .123 * noise(i + 6), age = (p - launch) * intervals[shot];
    if (age <= 0 || age > .79) continue;
    const r = noise(i * 2 + 1), side = noise(i * 3 + 31);
    const bias = 18 + 101 * r;
    const y = 127 + 72 * side - (25 + 89 * r) * age + 119 * age * age;
    const x = 928 - bias - age * (32 + 112 * side);
    g.globalAlpha = impact * Math.pow(1 - age / .79, 1.45) * .9;
    g.beginPath(); g.ellipse(x, y, .75 + r * 2.5, .65 + side * 1.2, -.4, 0, Math.PI * 2); g.fill();
  }
  g.globalAlpha = 1;
}

export function LiveShore() {
  const surface = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = surface.current, outer = canvas?.closest<HTMLElement>('[data-shoreline]');
    const control = outer?.querySelector<HTMLInputElement>('[data-wave-pause]');
    const brush = canvas?.getContext('2d');
    if (!canvas || !outer || !control || !brush) return;
    const media = window.matchMedia('(prefers-reduced-motion: no-preference) and (forced-colors: none)');
    let frame = 0, t = 0, last = 0, drawn = -100, inView = true, ready = false;
    let rect = { width: 0, height: 0 };
    const sizing = () => {
      const box = canvas.getBoundingClientRect();
      rect = { width: Math.min(1440, Math.round(box.width * 1.15)), height: Math.min(425, Math.round(box.height * 1.15)) };
      if (!rect.width || !rect.height) return;
      if (canvas.width !== rect.width) canvas.width = rect.width;
      if (canvas.height !== rect.height) canvas.height = rect.height;
      brush.setTransform(rect.width / WIDTH, 0, 0, rect.height / HEIGHT, 0, 0);
      if (media.matches) shore(brush, t);
    };
    const tick = (now: number) => {
      if (!last) last = now;
      t += Math.min(now - last, 52) / 1000;
      last = now;
      if (now - drawn >= 28 && rect.width && rect.height) { shore(brush, t); drawn = now; }
      frame = window.requestAnimationFrame(tick);
    };
    const sync = () => {
      window.cancelAnimationFrame(frame);
      frame = 0; last = 0;
      if (!media.matches) { delete outer.dataset.liveShore; ready = false; return; }
      if (!ready) {
        sizing();
        outer.dataset.liveShore = 'ready';
        ready = true;
      }
      if (control.checked && inView && !document.hidden) frame = window.requestAnimationFrame(tick);
    };
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sizing) : null;
    resize?.observe(canvas);
    const observe = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver(([e]) => { inView = e.isIntersecting; sync(); }) : null;
    observe?.observe(canvas);
    control.addEventListener('change', sync);
    media.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
    return () => {
      window.cancelAnimationFrame(frame); resize?.disconnect(); observe?.disconnect();
      control.removeEventListener('change', sync); media.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync); delete outer.dataset.liveShore;
    };
  }, []);
  return <canvas ref={surface} className="surf-liquid" aria-hidden="true" width={1080} height={255} />;
}
