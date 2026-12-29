'use client';

import dynamic from 'next/dynamic';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { prints, gestures, type Mode } from './studio-modes';

const PrintPlate = dynamic(() => import('./print-plate'), { ssr:false });
const SpiralGallery = dynamic(() => import('./spiral-gallery').then(m=>m.SpiralGallery), { ssr:false });
const subscribeToHydration = () => () => {};

export function LandingStage({ children }: { children: ReactNode }) {
  const t=useTranslations('landing.studio');
  const interactive=useSyncExternalStore(subscribeToHydration,()=>true,()=>false);
  const id=useId(), toggleRef=useRef<HTMLButtonElement>(null);
  const [open,setOpen]=useState(false),[mode,setMode]=useState<Mode>('duotone'),[split,setSplit]=useState(38),[replay,setReplay]=useState(0);
  const gallery=mode==='spiral-gallery';
  const canReplay=!gallery && gestures.some(([value])=>value===mode);
  function close(){setOpen(false);toggleRef.current?.focus();}
  return <div className="landing-stage" data-studio-open={open} style={{'--split':split+'%'} as CSSProperties}
    onKeyDown={e=>{if(open && e.key==='Escape'){e.preventDefault();close();}}}>
    {children}
    {open && !gallery && <>
      <PrintPlate mode={mode} replay={replay} />
      <label className="landing-comparator">
        <span className="sr-only">{t('compare')}</span>
        <input type="range" min={0} max={100} value={split} aria-valuetext={t('splitValue',{value:split})}
          onChange={e=>setSplit(e.currentTarget.valueAsNumber)}/>
        <span className="landing-divider" aria-hidden="true"><span>‹ ›</span></span>
      </label>
    </>}
    {open && gallery && <SpiralGallery />}
    <button type="button" ref={toggleRef} className="landing-studio-toggle" hidden={!interactive} data-studio-controls
      aria-expanded={open} aria-controls={id} onClick={()=>open?close():setOpen(true)}>
      <svg viewBox="0 0 18 18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5">
        {open?<path d="m4 4 10 10M14 4 4 14"/>:<><rect x="1.75" y="2.75" width="14.5" height="12.5" rx="2"/><path d="M9 3v12M3 11l2-2 2 2"/></>}
      </svg>{open?t('close'):t('open')}
    </button>
    <div id={id} className="landing-studio-dock" hidden={!open} data-studio-controls>
      <label><span>{t('edition')}</span><select value={mode} onChange={e=>setMode(e.target.value as Mode)}>
        <optgroup label={t('prints')}>{prints.map(([v,n])=><option key={v} value={v}>{n}</option>)}</optgroup>
        <optgroup label={t('motions')}>{gestures.map(([v,n])=><option key={v} value={v}>{n}</option>)}</optgroup>
      </select></label>
      {canReplay && <button className="landing-replay" type="button" onClick={()=>setReplay(i=>i+1)}>{t('replay')}</button>}
      {!gallery && <span className="landing-studio-tip">{t('drag')}</span>}
    </div>
  </div>;
}
