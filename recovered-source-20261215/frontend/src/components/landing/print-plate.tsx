'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { Mode } from './studio-modes';
import { captureScene, drawPlate, type Point, type Scene } from './print-engine';

export default function PrintPlate({ mode, replay }: { mode: Mode; replay: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const play = useRef<(() => void) | null>(null);
  const lastReplay = useRef(replay);
  const trigger = useCallback(() => play.current?.(), []);

  useEffect(() => {
    const canvas=ref.current;
    const stage=canvas?.closest<HTMLElement>('.landing-stage');
    const art=stage?.querySelector<HTMLElement>('.landing-art');
    const ctx=canvas?.getContext('2d');
    if (!canvas || !stage || !art || !ctx) return;
    delete canvas.dataset.rendered;
    const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
    const animated=['ascii-animation','particle-portrait','liquid-distortion','parallax','streaks'].includes(mode);
    let scene: Scene | null=null, frame=0, dead=false, visible=true, lastPaint=0, until=0;
    let replayStart=-Infinity;
    let point: Point={x:0,y:0,energy:0,scroll:0};
    const paint=(now:number) => {
      frame=0;
      if (dead || !visible || !scene) return;
      if (now-lastPaint<32 && now<until) { frame=requestAnimationFrame(paint); return; }
      lastPaint=now;
      const t=Math.min(1,(now-replayStart)/850);
      const pp = !motion.matches && t<1 ? { x: Math.sin(2*Math.PI*t)*.75, y: -Math.sin(Math.PI*t)*.55, scroll:Math.sin(2*Math.PI*t)*.75, energy:Math.sin(Math.PI*t) } : point;
      drawPlate(ctx,scene,mode,pp);
      canvas.dataset.rendered=mode;
      if (!motion.matches && now<until) frame=requestAnimationFrame(paint);
    };
    const schedule=() => { if (!dead && visible && !frame) frame=requestAnimationFrame(paint); };
    const read=() => { if(dead)return; scene=captureScene(art); schedule(); };
    const reset=() => { point={x:0,y:0,energy:0,scroll:0};until=0;replayStart=-Infinity;schedule(); };
    const move=(e:PointerEvent) => {
      if(motion.matches || !visible || (e.target as Element)?.closest('[data-studio-controls]'))return;
      const rect=art.getBoundingClientRect();
      point={...point, x:Math.max(-1,Math.min(1,(e.clientX-rect.left)/rect.width*2-1)),y:Math.max(-1,Math.min(1,(e.clientY-rect.top)/rect.height*2-1)),energy:1};
      replayStart=-Infinity;until=0;schedule();
    };
    const scroll=() => {
      if(motion.matches || !visible)return;
      point={...point,scroll:Math.max(-1,Math.min(1,-art.getBoundingClientRect().top/Math.max(1,art.offsetHeight))),energy:.75}; schedule();
    };
    play.current=()=>{ if(!motion.matches && animated && visible){replayStart=performance.now();until=replayStart+850;schedule();} };
    const images=[...art.querySelectorAll('img')];
    images.forEach(img=>img.addEventListener('load',read));
    const size=new ResizeObserver(read);size.observe(art);
    const observer=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      if(visible){if(!scene)read();else schedule();}else{cancelAnimationFrame(frame);frame=0;until=0;}
    });observer.observe(art);
    if(animated){ stage.addEventListener('pointermove',move,{passive:true});stage.addEventListener('pointerleave',reset);window.addEventListener('scroll',scroll,{passive:true}); }
    motion.addEventListener('change',reset);
    read();
    return ()=>{dead=true;play.current=null;cancelAnimationFrame(frame);size.disconnect();observer.disconnect();images.forEach(img=>img.removeEventListener('load',read));stage.removeEventListener('pointermove',move);stage.removeEventListener('pointerleave',reset);window.removeEventListener('scroll',scroll);motion.removeEventListener('change',reset);};
  }, [mode]);
  useEffect(()=>{ if(lastReplay.current!==replay){lastReplay.current=replay;trigger();} },[replay,trigger]);
  return <canvas ref={ref} className="landing-print" aria-hidden="true" />;
}
