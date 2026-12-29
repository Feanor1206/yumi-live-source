import type { Mode } from './studio-modes';

export type Point = { x: number; y: number; energy: number; scroll: number };
type Layer = { img: HTMLImageElement; x: number; y: number; w: number; h: number };
export type Scene = { original: HTMLCanvasElement; pixels: Uint8ClampedArray; layers: Layer[] };

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const bayer = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const ramp = ' .:-=+*#%@';
const ink = '#0e302f', paper = '#f3e5c4';
function hash(x: number, y: number) {
  let h = Math.imul(x + 91, 1597334677) ^ Math.imul(y + 29, 3812015801);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

export function captureScene(root: HTMLElement): Scene | null {
  const images = [...root.querySelectorAll<HTMLImageElement>('img[data-layer]')];
  const box = root.getBoundingClientRect();
  if (!box.width || !box.height || images.length !== 3 || images.some(i => !i.complete || !i.naturalWidth)) return null;
  const ratio = Math.min(1, 760 / box.width, 580 / box.height);
  const original = document.createElement('canvas');
  original.width = Math.max(1, Math.round(box.width * ratio)); original.height = Math.max(1, Math.round(box.height * ratio));
  const ctx = original.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const layers: Layer[] = [];
  for (const img of images) {
    const b = img.getBoundingClientRect();
    let w = b.width, h = b.height, x = b.left-box.left, y = b.top-box.top;
    if (img.dataset.layer === 'background') {
      const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const pos = getComputedStyle(img).objectPosition.split(' ').map(p => parseFloat(p) / 100);
      w = img.naturalWidth * scale; h = img.naturalHeight * scale;
      x += (b.width - w) * (pos[0] ?? .5); y += (b.height - h) * (pos[1] ?? .5);
    }
    layers.push({ img, x: x*ratio, y: y*ratio, w: w*ratio, h: h*ratio });
  }
  ctx.fillStyle = '#bfe9e9'; ctx.fillRect(0,0,original.width,original.height);
  for (const l of layers) ctx.drawImage(l.img,l.x,l.y,l.w,l.h);
  const pixels = ctx.getImageData(0,0,original.width,original.height).data;
  return { original, layers, pixels };
}

export function drawPlate(ctx: CanvasRenderingContext2D, scene: Scene, mode: Mode, p: Point) {
  const {original, pixels} = scene, w = original.width, h = original.height;
  if (ctx.canvas.width !== w || ctx.canvas.height !== h) { ctx.canvas.width=w; ctx.canvas.height=h; }
  ctx.globalAlpha=1; ctx.globalCompositeOperation='source-over'; ctx.clearRect(0,0,w,h);
  if (mode === 'parallax') {
    ctx.fillStyle='#bfe9e9'; ctx.fillRect(0,0,w,h);
    scene.layers.forEach((l,i) => {
      const depth=[.016,.052,.09][i], scale = i === 0 ? 1.07 : 1.018;
      const x = l.x - l.w*(scale-1)*.5 + p.x*w*depth, y = l.y-l.h*(scale-1)*.5+(p.y+p.scroll*.35)*h*depth;
      ctx.drawImage(l.img,x,y,l.w*scale,l.h*scale);
    });
    return;
  }
  if (mode === 'liquid-distortion') {
    ctx.drawImage(original,0,0);
    for (let y=0;y<h;y+=3) {
      const delta = Math.sin(y/h*13 + p.scroll*5 + p.y*2.2) * (2 + p.energy*10 + Math.abs(p.scroll)*5);
      ctx.drawImage(original,0,y,w,Math.min(3,h-y),delta-7,y,w+14,Math.min(3,h-y));
    }
    return;
  }
  if (['one-bit','sand-grain','duotone','greyscale'].includes(mode)) {
    const out=ctx.createImageData(w,h), data=out.data;
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const i=(y*w+x)*4, r=pixels[i],g=pixels[i+1],b=pixels[i+2], l=(r*.2126+g*.7152+b*.0722)/255;
      const dot = (bayer[(y%4)*4+(x%4)]+.5)/16;
      let cr:number, cg:number, cb:number;
      if(mode==='sand-grain'){
        const sand = (hash(x,y)-.5)*58, value=clamp(l*1.08-.035);
        cr=57+value*191+sand;cg=45+value*182+sand;cb=32+value*165+sand;
      }else if(mode==='greyscale'){
        const k=Math.floor(l*4+dot)/4*255; cr=k; cg=k; cb=k;
      }else if(mode==='one-bit'){
        const k=l>=dot?247:15; cr=k; cg=k; cb=k;
      }else{
        const k=l>=(bayer[((y>>1)%4)*4+((x>>1)%4)]+.5)/16;
        cr=k?243:13;cg=k?224:78;cb=k?175:72;
      }
      data[i]=cr;data[i+1]=cg;data[i+2]=cb;data[i+3]=255;
    }
    ctx.putImageData(out,0,0); return;
  }
  const ascii=mode.startsWith('ascii-');
  const lightPaper=mode==='dot-matrix'||mode==='ascii-cutouts';
  ctx.fillStyle=lightPaper?paper:ink;ctx.fillRect(0,0,w,h);
  const cell = ascii ? (mode==='ascii-cutouts'?12:8) : mode==='led'?5:mode==='starlight'?5:6;
  const stepY=ascii ? Math.round(cell*1.33) : cell;
  ctx.font='bold '+(mode==='ascii-cutouts'?15:stepY)+'px monospace';
  ctx.textAlign='center';ctx.textBaseline='middle';
  const centerX=(p.x+1)*w/2, centerY=(p.y+1)*h/2;
  for(let y=Math.floor(stepY/2);y<h;y+=stepY) for(let x=Math.floor(cell/2);x<w;x+=cell){
    const i=(y*w+x)*4, r=pixels[i], g=pixels[i+1], b=pixels[i+2], l=(r*.2126+g*.7152+b*.0722)/255;
    const rgb='rgb('+r+','+g+','+b+')';
    if(ascii){
      const wave=mode==='ascii-animation' ? p.energy*Math.sin(x*.022+y*.033+p.x*8+p.scroll*6) : 0;
      const k=Math.round(clamp((mode==='ascii-cutouts'?1-l:l) + wave*.23)*(ramp.length-1));
      ctx.fillStyle=mode==='ascii-cutouts'?'rgb('+Math.round(r*.51)+','+Math.round(g*.53)+','+Math.round(b*.53)+')':rgb;
      ctx.fillText(ramp[k], x, y+wave*3);continue;
    }
    if(mode==='led'){
      const size=cell-1;ctx.fillStyle='rgb('+r+',24,24)';ctx.fillRect(x-2,y-2,1,size);
      ctx.fillStyle='rgb(20,'+g+',25)';ctx.fillRect(x-1,y-2,1,size);
      ctx.fillStyle='rgb(18,28,'+b+')';ctx.fillRect(x,y-2,1,size);continue;
    }
    if(mode==='starlight'){
      const n=hash(x,y);
      if(n>l*l*.91)continue;
      const cx=x+(hash(y,x)-.5)*3, cy=y+(n-.5)*2, size=.6+l*1.25;
      ctx.fillStyle=l>.72?'#fff1c7':rgb;
      ctx.fillRect(cx,cy,size,size);
      if(l>.75 && n>.39){ctx.fillRect(cx+size/2-.4,cy-2,.8,5);ctx.fillRect(cx-2,cy+size/2-.4,5,.8);}
      continue;
    }
    let cx=x,cy=y, radius:number;
    if(mode==='dot-matrix'){ctx.fillStyle=ink;radius=Math.max(.36, Math.sqrt(1-l)*cell*.58);}
    else{
      ctx.fillStyle=rgb; radius=Math.max(.49,Math.sqrt(l)*cell*.45);
      if(mode==='particle-glow'){
        ctx.globalAlpha=.18; ctx.beginPath();ctx.arc(x,y,radius*1.85,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;radius*=.68;
      }
      if(mode==='particle-portrait'){
        cx+=(hash(x,y)-.5)*3;cy+=(hash(y,x)-.5)*3;
        const dx=cx-centerX,dy=cy-centerY,dist=Math.hypot(dx,dy)||1,push=p.energy*Math.max(0,1-dist/(w*.16))**2*29;
        cx+=dx/dist*push;cy+=dy/dist*push;
      }
      if(mode==='streaks'){
        const dx=x-w*.55,dy=y-h*.52,d=Math.hypot(dx,dy)||1;
        const length=(2+p.energy*17+Math.abs(p.scroll)*7)*(d/w);
        ctx.strokeStyle=rgb;ctx.lineWidth=Math.max(.65,radius*.74);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx/d*length,y+dy/d*length);ctx.stroke();radius*=.62;
      }
    }
    ctx.beginPath();ctx.arc(cx,cy,radius,0,Math.PI*2);ctx.fill();
  }
}
