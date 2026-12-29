'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useState, type CSSProperties } from 'react';
import { ArrowLeftIcon, ArrowRightIcon } from '@/components/ui/icons';

const cards = [
  ['lagoon', '/images/yumi-art/lagoon.webp'],
  ['islands', '/images/island-archipelago.jpg'],
  ['journal', '/images/yumi-art/study.webp'],
  ['coast', '/images/explore-vanuatu.jpg'],
  ['atlas', '/images/yumi-art/atlas.webp'],
] as const;

export function SpiralGallery() {
  const t=useTranslations('landing.studio');
  const [index, setIndex]=useState(0);
  const n=cards.length;
  const step=(v:number)=>setIndex(i=>(i+v+n)%n);
  return <div className="landing-spiral">
    <div className="landing-spiral-field" aria-hidden="true">
      <svg className="landing-spiral-line" viewBox="0 0 200 160" preserveAspectRatio="none"><path d="M101 76c9-13 31-4 32 11 1 24-38 36-58 15-33-34 9-79 58-72 52 8 70 68 32 104" /></svg>
      {cards.map(([name,src],i)=>{
        const rank=(i-index+n)%n;
        const a=(rank*1.28-.9), r=rank===0?0:17+rank*3.9;
        const style={'--x':(50+Math.cos(a)*r)+'%', '--y':(42+Math.sin(a)*r*.82)+'%', '--z':rank===0?1:1-rank*.105, '--twist':(rank===0?-3:Math.sin(a)*17)+'deg',zIndex:n-rank} as CSSProperties;
        return <div className="landing-spiral-card" key={name} style={style} data-active={rank===0}><Image src={src} width={320} height={220} alt="" sizes="(max-width: 760px) 150px, 230px" unoptimized /></div>;
      })}
    </div>
    <div className="landing-spiral-nav" data-studio-controls>
      <button type="button" aria-label={t('previous')} onClick={()=>step(-1)}><ArrowLeftIcon /></button>
      <span aria-live="polite" aria-atomic="true"><span className="landing-index">{String(index+1).padStart(2,'0')} / 05</span>{t(cards[index][0])}</span>
      <button type="button" aria-label={t('next')} onClick={()=>step(1)}><ArrowRightIcon /></button>
    </div>
  </div>;
}
