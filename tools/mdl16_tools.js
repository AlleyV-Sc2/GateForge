"use strict";
/* ============================================================ MDL16 / FRM16 FRAME DECODER
   Exactly the game's frame layout (loader FUN_0055bcd0): one header + five data slots, each slot =
   RLE rows + a row table. The game's models use slot 0 (object pixels) and slots 3+4 (soft-edge
   pixels with their alpha); every frame of the 4 787 models decodes this way. The old guessing
   tools (auto shift, crack filling, headerless "layers"…) from before the format was known are gone. */
const MDL = {
  // === REAL FRM16 FORMAT (derived from the game loader, FUN_0055bcd0) ===
  // 36-byte header from 0x32: pos X/Y (negated) at 2-5, width/height at 6-9,
  // flags at 12-15, and FIVE layer sizes at 16-35. Each layer = [RLE data][row table: height*4].
  // The table gives each row's offset → decoded row by row, with NO shift or wrap.
  decodeRowRLE(d,start,end,width){
    const row=new Array(width).fill(null); let x=0,pos=start;
    if(end>d.length) end=d.length;
    while(pos<end && x<width){
      const ctrl=d[pos++];
      if(ctrl&0x80){ x+=ctrl&0x7F; }
      else if(ctrl&0x40){ const c=ctrl&0x3F; for(let i=0;i<c;i++){ if(pos+1<d.length && x<width) row[x]=d[pos]|(d[pos+1]<<8); pos+=2; x++; } }
      else{ const c=ctrl&0x3F; if(pos+1<d.length){ const v=d[pos]|(d[pos+1]<<8); pos+=2; for(let i=0;i<c;i++){ if(x<width) row[x]=v; x++; } } }
    }
    return row;
  },
  decodeLayerTable(d,dataStart,size,tableStart,width,height){
    const rows=[]; const t=r=>(d[tableStart+r*4]|(d[tableStart+r*4+1]<<8)|(d[tableStart+r*4+2]<<16)|(d[tableStart+r*4+3]<<24))>>>0;
    for(let r=0;r<height;r++){
      const s=dataStart+t(r), e=dataStart+(r+1<height? t(r+1) : size);
      rows.push(this.decodeRowRLE(d,s,Math.min(e,dataStart+size),width));
    }
    return rows;
  },
  // Decodes the SILHOUETTE: color from slot 4 (16-bit RLE) + its ALPHA from slot 3.
  // CONSUMPTION RULE (validated row by row against real row tables, 363/363,
  // including all 79 discriminating rows with RUN>1): SKIPs consume no alpha; each LITERAL
  // pixel consumes 1 byte; each RUN consumes a SINGLE byte shared by all of its pixels.
  // The previous rule (1 byte per pixel in RUNs too) desynced the alpha stream inside the
  // row → rippling and opaque black lines on foliage/shadows with long RUN spans.
  // Returns packed rows: null = transparent · color(≤0xFFFF) = opaque · (alpha<<16|color) = partial alpha.
  decodeSilhouette(d, s4d,s4s,s4t, s3d,s3s,s3t, W,H){
    const out=[];
    const t4=r=>(d[s4t+r*4]|(d[s4t+r*4+1]<<8)|(d[s4t+r*4+2]<<16)|(d[s4t+r*4+3]<<24))>>>0;
    const t3=r=>(d[s3t+r*4]|(d[s3t+r*4+1]<<8)|(d[s3t+r*4+2]<<16)|(d[s3t+r*4+3]<<24))>>>0;
    for(let y=0;y<H;y++){
      const row=new Array(W).fill(null);
      let p=s4d+t4(y); const pend=Math.min(s4d+(y+1<H? t4(y+1):s4s), s4d+s4s);
      let a=s3d+t3(y); let col=0;
      while(p<pend && col<W){
        const ctrl=d[p++];
        if(ctrl&0x80){ col+=ctrl&0x7F; }                       // SKIP: transparent, consumes no alpha
        else if(ctrl&0x40){ const L=ctrl&0x3F;                 // LITERAL: L colors, L alphas
          for(let k=0;k<L;k++){
            if(col<W && p+1<d.length){ const c=d[p]|(d[p+1]<<8); const al=a<d.length?d[a]:255;
              if(al>0) row[col]= al>=255? c : (((al&0xff)<<16)|c); }
            p+=2; a++; col++;
          }
        } else { const L=ctrl&0x3F; const c=(p+1<d.length)?(d[p]|(d[p+1]<<8)):0; p+=2;  // RUN: 1 color, 1 shared ALPHA
          const al=a<d.length?d[a]:255; a++;
          for(let k=0;k<L;k++){
            if(col<W && al>0) row[col]= al>=255? c : (((al&0xff)<<16)|c);
            col++;
          }
        }
      }
      out.push(row);
    }
    return out;
  },
  // Decodes ONE FRM16 frame (hs = position of the 0x32) and composes it LIKE THE GAME.
  // Slot roles derived from the game's real sampler (FUN_0055d8b0, mode-4 branch, flags&6==4):
  //   · SLOT 0 = OBJECT (RGB565 color). If it has color at (x,y) → opaque object pixel.
  //   · SLOT 4 = SILHOUETTE/SHADOW/LIGHTING (RGB565 color). Only where slot 0 is transparent.
  //   · SLOT 3 = silhouette ALPHA (1 byte/pixel, in lockstep with slot 4 — see decodeSilhouette).
  // Anti-aliased edges (alpha ~10) fade out and shadows/lighting carry their real alpha.
  // No colorkey: 0x0000/0xFFFF are valid colors.
  // 'rows' encoding: null = transparent · color(≤0xFFFF) = opaque · (alpha<<16|color) = partial alpha.
  // Valid row table: NON-decreasing u32 offsets and ≤ size. A '01 32 10' signature that lands
  // by chance inside RLE pixel data yields garbage tables → each row starts at a random
  // offset = «distorted lines». The odds of H random offsets passing this check ≈ 0.
  _tableOK(d,tableStart,size,H){
    let prev=0;
    for(let r=0;r<H;r++){
      const v=(d[tableStart+r*4]|(d[tableStart+r*4+1]<<8)|(d[tableStart+r*4+2]<<16)|(d[tableStart+r*4+3]<<24))>>>0;
      if(v<prev || v>size) return false;
      prev=v;
    }
    return true;
  },
  decodeFrameComposite(d,hs){
    if(hs<0 || hs+36>d.length || d[hs]!==0x32) return null;
    const W=d[hs+6]|(d[hs+7]<<8), H=d[hs+8]|(d[hs+9]<<8);
    if(W<1||W>4096||H<1||H>4096) return null;
    const s16=o=>{ const v=d[hs+o]|(d[hs+o+1]<<8); return v>=0x8000? v-0x10000 : v; };
    const posX=-s16(2), posY=-s16(4);
    const u32=o=>(d[o]|(d[o+1]<<8)|(d[o+2]<<16)|(d[o+3]<<24))>>>0;
    const flags=u32(hs+12);
    const sizes=[0,1,2,3,4].map(k=>u32(hs+16+4*k));
    // Locate the 5 slots: each one = [data: sizes[slot]][row table: H*4]
    let pos=hs+36; const slots=[];
    for(let slot=0;slot<5;slot++){
      const sz=sizes[slot]; if(sz===0){ slots.push(null); continue; }
      if(sz>0x400000) return null;                       // impossible size → not a valid frame
      const dataStart=pos; pos+=sz;
      const tableStart=pos; pos+=H*4;
      if(pos>d.length) return null;                       // runs past the file → false positive
      if(!this._tableOK(d,tableStart,sz,H)) return null;  // garbage table → false positive
      slots.push({slot,dataStart,size:sz,tableStart});
    }
    const empty=()=>{ const g=[]; for(let y=0;y<H;y++) g.push(null); return g; };
    const obj = slots[0] ? this.decodeLayerTable(d,slots[0].dataStart,slots[0].size,slots[0].tableStart,W,H) : empty();
    let objOpaque=0; for(const r of obj){ if(r) for(const v of r) if(v!==null) objOpaque++; }
    // SHADOW FRAME (structural, holds for ANY MDL16): no slot-0 content and slot 4 present.
    // The engine paints these with "Blend_Black_Bias" (FUN_00634420) → baked here as black-α.
    // Its slot-3 alpha DOES count (with the per-operation rule above): a residual shadow
    // frame with a handful of α≈6 pixels must stay near-invisible; painting it opaque left black specks.
    const isShadow = objOpaque===0 && !!slots[4];
    const sil = !slots[4] ? null
      : slots[3]
        ? this.decodeSilhouette(d, slots[4].dataStart,slots[4].size,slots[4].tableStart, slots[3].dataStart,slots[3].size,slots[3].tableStart, W,H)
        : this.decodeLayerTable(d,slots[4].dataStart,slots[4].size,slots[4].tableStart,W,H);
    // Compose: object (slot 0) opaque on top; where transparent, silhouette with its alpha
    // (linear alpha a*v/255 confirmed by the FUN_004bea40 tables — no gamma; canvas already does it).
    const rows=[]; let opaque=0;
    for(let y=0;y<H;y++){
      const orow=obj[y]||null, srow=sil?sil[y]:null;
      const out=new Array(W).fill(null);
      for(let x=0;x<W;x++){
        const o = orow?orow[x]:null;
        if(o!==null){ out[x]=o; opaque++; continue; }     // opaque OBJECT
        if(srow){ const s=srow[x]; if(s!==null){ out[x]=s; opaque++; } }   // SILHOUETTE (shadow: pure color)
      }
      rows.push(out);
    }
    return {width:W,height:H,rows,opaque,objOpaque,silOpaque:opaque-objOpaque,isShadow,posX,posY,at:hs,endOffset:pos,flags,sizes};
  },
  // One composite per FRM16 frame in the MDL16 (01 32 10) or standalone .frm16 (32 10).
  decodeAll(d){
    const out=[];
    for(let i=0;i+37<=d.length;i++){
      if(d[i]===0x01 && d[i+1]===0x32 && d[i+2]===0x10){
        const fr=this.decodeFrameComposite(d,i+1);
        if(fr){ out.push(fr); i=fr.endOffset-1; }         // jump to the end of the frame
      }
    }
    if(out.length) return out;
    if(d[0]===0x32 && d[1]===0x10){ const fr=this.decodeFrameComposite(d,0); if(fr) out.push(fr); }
    return out;
  },
  // Renders rows to a canvas with optional shift and autocrop.
  // null = transparent · color(≤0xFFFF) = opaque · (alpha<<16|color) = silhouette with partial alpha.
  // NO colorkey (0x0000/0xFFFF are valid colors). Partial alpha lets edges/shadows/
  // lighting blend with the terrain, like in the game.
  toCanvas(rows,width,shift=0,autocrop=false,shadowBlack=false){
    const height=rows.length;
    const cv=document.createElement('canvas'); cv.width=width; cv.height=height;
    const ctx=cv.getContext('2d'); const img=ctx.createImageData(width,height); const data=img.data;
    for(let y=0;y<height;y++){ const row=rows[y];
      for(let x=0;x<width;x++){ const v=row[x];
        if(v===null) continue;
        let cc,al;
        if(v<=0xFFFF){ cc=v; al=255; } else { cc=v&0xFFFF; al=(v>>16)&0xFF; }
        const nx=(x+shift)%width; const idx=(y*width+nx)*4;
        if(shadowBlack){
          // BAKED Blend_Black_Bias: multiplying by grey g is EXACTLY equivalent to painting
          // BLACK with alpha 255-g in source-over (dst·g/255 = dst·(1-a/255)). The shadow thus
          // stays MERGED with the object in a single canvas and composes over any background.
          const r=((cc>>11)&31)*255/31|0, g=((cc>>5)&63)*255/63|0, b=(cc&31)*255/31|0;
          const lum=(r+g+b)/3|0;
          data[idx]=0; data[idx+1]=0; data[idx+2]=0; data[idx+3]=(255-lum)*al/255|0;
        } else {
          data[idx]=((cc>>11)&31)*255/31|0; data[idx+1]=((cc>>5)&63)*255/63|0; data[idx+2]=(cc&31)*255/31|0; data[idx+3]=al;
        }
      }
    }
    ctx.putImageData(img,0,0);
    if(autocrop){
      let minX=width,maxX=-1,minY=height,maxY=-1;
      for(let y=0;y<height;y++)for(let x=0;x<width;x++){ if(data[(y*width+x)*4+3]>0){ if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y; } }
      if(maxX>=minX&&maxY>=minY){
        const w=maxX-minX+1,h=maxY-minY+1;
        const c2=document.createElement('canvas'); c2.width=w; c2.height=h;
        c2.getContext('2d').drawImage(cv,minX,minY,w,h,0,0,w,h);
        return c2;
      }
    }
    return cv;
  },
};

// Crops a canvas to its opaque bounding box (returns the original if fully transparent)
function cropCanvas(cv){
  const ctx=cv.getContext('2d'), im=ctx.getImageData(0,0,cv.width,cv.height).data;
  let mnx=cv.width,mxx=-1,mny=cv.height,mxy=-1;
  for(let y=0;y<cv.height;y++)for(let x=0;x<cv.width;x++){ if(im[(y*cv.width+x)*4+3]>0){ if(x<mnx)mnx=x;if(x>mxx)mxx=x;if(y<mny)mny=y;if(y>mxy)mxy=y; } }
  if(mxx<mnx) return cv;
  const c2=document.createElement('canvas'); c2.width=mxx-mnx+1; c2.height=mxy-mny+1;
  c2.getContext('2d').drawImage(cv,mnx,mny,c2.width,c2.height,0,0,c2.width,c2.height);
  return c2;
}
