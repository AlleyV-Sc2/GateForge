"use strict";
/* ============================================================ MDL16 TOOLS */
// --- MDL16/FRM16 decoder ---
const MDL = {
  findFrames(d){
    const frames=[];
    for(let i=0;i<d.length-20;i++){
      if(d[i]===0x01 && d[i+1]===0x32 && d[i+2]===0x10){
        const ws=d[i+7]|(d[i+8]<<8), hs=d[i+9]|(d[i+10]<<8);
        if(ws>0&&ws<=4096&&hs>0&&hs<=4096) frames.push({offset:i,width:ws,height:hs,dataStart:i+42});
      }
    }
    return frames;
  },
  nextMarker(d,start){
    for(let i=start;i<d.length-3;i++){
      if(d[i]===0x04&&d[i+1]===0&&d[i+2]===0&&d[i+3]===0) return i;
    }
    return d.length;
  },
  decodeRLE(d,start,end,width){
    const rows=[]; let row=new Array(width).fill(null), x=0, pos=start;
    const flush=()=>{rows.push(row);row=new Array(width).fill(null);x=0;};
    while(pos<end&&pos<d.length){
      const ctrl=d[pos++];
      if(ctrl&0x80){ const n=ctrl&0x7F; for(let i=0;i<n;i++){x++;if(x>=width)flush();} }
      else if(ctrl&0x40){ const c=ctrl&0x3F; for(let i=0;i<c;i++){ if(pos+1>=d.length)break; row[x]=d[pos]|(d[pos+1]<<8); pos+=2;x++; if(x>=width)flush(); } }
      else{ const c=ctrl&0x3F; if(pos+1<d.length){ const v=d[pos]|(d[pos+1]<<8); pos+=2; for(let i=0;i<c;i++){row[x]=v;x++;if(x>=width)flush();} } }
    }
    if(row.some(p=>p!==null)) rows.push(row);
    return rows;
  },
  // Decodes EXACTLY nrows rows (height comes from the header → robust, no marker dependence)
  decodeByHeight(d,start,width,nrows){
    const rows=[]; let row=new Array(width).fill(null), x=0, pos=start;
    const flush=()=>{rows.push(row);row=new Array(width).fill(null);x=0;};
    while(pos<d.length && rows.length<nrows){
      const ctrl=d[pos++];
      if(ctrl&0x80){ const n=ctrl&0x7F; for(let i=0;i<n;i++){x++;if(x>=width){flush();if(rows.length>=nrows)break;}} }
      else if(ctrl&0x40){ const c=ctrl&0x3F; for(let i=0;i<c;i++){ if(pos+1>=d.length)break; row[x]=d[pos]|(d[pos+1]<<8); pos+=2;x++; if(x>=width){flush();if(rows.length>=nrows)break;} } }
      else{ const c=ctrl&0x3F; if(pos+1<d.length){ const v=d[pos]|(d[pos+1]<<8); pos+=2; for(let i=0;i<c;i++){row[x]=v;x++;if(x>=width){flush();if(rows.length>=nrows)break;}} } }
    }
    while(rows.length<nrows) rows.push(new Array(width).fill(null));
    return rows;
  },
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
  // Picks the frame with the MOST opaque content (the main image; in many models
  // frame 0 is a near-empty mask and the real image comes later)
  mainFrame(frames){
    if(!frames.length) return null;
    const rank=f=>(f.isShadow?0:0x10000000)+f.opaque;      // non-shadow first, then most opaque
    let best=frames[0],bi=0;
    frames.forEach((f,i)=>{ if(rank(f)>rank(best)){best=f;bi=i;} });
    return {frame:best,index:bi};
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
  // Automatic shift: finds the displacement that minimizes opacity at the
  // edges (pushes content to the center and the transparent band to the edge).
  // Direct global optimization — no thresholds or fragile heuristics.
  autoShift(rows,width,margin=12){
    if(width<=2*margin) return 0;
    const col=new Array(width).fill(0);
    for(const row of rows) for(let x=0;x<width;x++){ const v=row[x]; if(v!==null&&v!==0xFFFF) col[x]++; }
    let total=0; for(const c of col) total+=c;
    if(total===0) return 0;
    // O(1) circular window sum using prefixes over the doubled array
    const pref=new Array(2*width+1).fill(0);
    for(let i=0;i<2*width;i++) pref[i+1]=pref[i]+col[i%width];
    let bestS=0,bestVal=Infinity;
    for(let S=0;S<width;S++){
      const seam=(width-S)%width;                 // column that lands on the x=0 edge
      const start=((seam-margin)%width+width)%width;
      const val=pref[start+2*margin]-pref[start];  // opacity across the 2*margin edge columns
      if(val<bestVal){ bestVal=val; bestS=S; }
    }
    return bestS;
  },
  // batch_convert-style centering: moves the column with the LEAST opacity to the edge
  // (the sprite's natural "seam"). Centers best in testing.
  bestShift(rows,width){
    const col=new Array(width).fill(0);
    for(const row of rows) for(let x=0;x<width;x++){ const v=row[x]; if(v!==null&&v!==0xFFFF) col[x]++; }
    let minX=0,minV=Infinity;
    for(let x=0;x<width;x++){ if(col[x]<minV){ minV=col[x]; minX=x; } }
    return (width-minX)%width;
  },
  // Closes thin seams: fills transparent pixels that have opaque neighbors on both
  // sides (H, V or diagonal) up to 'maxgap' px. Leaves the outer silhouette untouched.
  crackFill(canvas, maxgap=3, passes=2){
    const W=canvas.width, H=canvas.height, ctx=canvas.getContext('2d');
    const img=ctx.getImageData(0,0,W,H), d=img.data;
    const A=(x,y)=>d[(y*W+x)*4+3]>0;
    const dirs=[[1,0],[0,1],[1,1],[1,-1]];
    for(let p=0;p<passes;p++){
      const fills=[];
      for(let y=0;y<H;y++)for(let x=0;x<W;x++){
        if(A(x,y))continue;
        for(const [dx,dy] of dirs){
          let p1=null,p2=null;
          for(let k=1;k<=maxgap;k++){ const xx=x+dx*k,yy=y+dy*k; if(xx<0||yy<0||xx>=W||yy>=H)break; if(A(xx,yy)){p1=[xx,yy];break;} }
          for(let k=1;k<=maxgap;k++){ const xx=x-dx*k,yy=y-dy*k; if(xx<0||yy<0||xx>=W||yy>=H)break; if(A(xx,yy)){p2=[xx,yy];break;} }
          if(p1&&p2){ const i1=(p1[1]*W+p1[0])*4, i2=(p2[1]*W+p2[0])*4;
            fills.push([x,y,(d[i1]+d[i2])>>1,(d[i1+1]+d[i2+1])>>1,(d[i1+2]+d[i2+2])>>1]); break; }
        }
      }
      for(const [x,y,r,g,b] of fills){ const i=(y*W+x)*4; d[i]=r;d[i+1]=g;d[i+2]=b;d[i+3]=255; }
    }
    ctx.putImageData(img,0,0);
    return canvas;
  },
  // Removes the THIN geometry/wireframe LINES (1px) that pollute many MDL16 files,
  // without shrinking the sprite's silhouette: MORPHOLOGICAL OPENING of the alpha channel
  // (3×3 "all neighbors" erosion + dilation, keeping only original pixels).
  cleanLines(canvas){
    const W=canvas.width, H=canvas.height; if(W<3||H<3) return canvas;
    const ctx=canvas.getContext('2d'); const img=ctx.getImageData(0,0,W,H); const d=img.data;
    const A=new Uint8Array(W*H); for(let i=0;i<W*H;i++) A[i]=d[i*4+3]>0?1:0;
    const idx=(x,y)=>y*W+x;
    // erosion: survives only with all 8 opaque neighbors (line pixels, with ≤2, drop out)
    const E=new Uint8Array(W*H);
    for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
      if(!A[idx(x,y)]) continue;
      if(A[idx(x-1,y-1)]&&A[idx(x,y-1)]&&A[idx(x+1,y-1)]&&A[idx(x-1,y)]&&A[idx(x+1,y)]&&A[idx(x-1,y+1)]&&A[idx(x,y+1)]&&A[idx(x+1,y+1)]) E[idx(x,y)]=1;
    }
    // dilation: recovers the edge (only where original opaque existed) → silhouette intact, lines gone
    const keep=new Uint8Array(W*H);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      if(!A[idx(x,y)]) continue;
      if(E[idx(x,y)]){ keep[idx(x,y)]=1; continue; }
      let f=false;
      for(let dy=-1;dy<=1&&!f;dy++)for(let dx=-1;dx<=1;dx++){ const xx=x+dx,yy=y+dy; if(xx<0||yy<0||xx>=W||yy>=H)continue; if(E[idx(xx,yy)]){f=true;break;} }
      if(f) keep[idx(x,y)]=1;
    }
    for(let i=0;i<W*H;i++){ if(A[i] && !keep[i]) d[i*4+3]=0; }
    ctx.putImageData(img,0,0);
    return canvas;
  },
  // table or another layer). SAFE and targeted: only removes a sudden DARK line
  // (the one above wasn't dark) or a dense row right after an empty gap. Low cap.
  trimEdgeRows(rows){
    const isDark=v=>((v>>11)&31)<5 && ((v>>5)&63)<10 && (v&31)<5;
    const opq=row=>{ let o=0; for(const v of row) if(v!==null&&v!==0xFFFF) o++; return o; };
    const drk=row=>{ let d=0; for(const v of row) if(v!==null&&v!==0xFFFF&&isDark(v)) d++; return d; };
    const df =row=>{ const o=opq(row); return o?drk(row)/o:0; };
    const ch=v=>[(v>>11)&31,(v>>5)&63,v&31];
    // horizontal roughness: mean color change between adjacent pixels (noise = high)
    const rough=row=>{ let t=0,c=0,prev=null; for(const v of row){ if(v!==null&&v!==0xFFFF){ if(prev!==null){ const a=ch(v),b=ch(prev); t+=Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2]); c++; } prev=v; } else prev=null; } return c?t/c:0; };
    // vertical color coherence between two rows (0..1)
    const matchRow=(A,B)=>{ let m=0,o=0,n=Math.min(A.length,B.length); for(let x=0;x<n;x++){ const va=A[x]; if(va===null||va===0xFFFF) continue; o++; const vb=B[x]; if(vb===null||vb===0xFFFF) continue; const a=ch(va),b=ch(vb); if(Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2])<12) m++; } return o?m/o:0; };
    let r=rows.slice();
    let maxO=0; for(const row of r){ const o=opq(row); if(o>maxO)maxO=o; }
    if(maxO===0) return r;
    // body reference roughness (median of samples from the middle third)
    const a0=Math.floor(r.length*0.33), b0=Math.floor(r.length*0.67), samp=[];
    for(let y=a0;y<b0;y+=Math.max(1,Math.floor((b0-a0)/30))){ if(opq(r[y])>20) samp.push(rough(r[y])); }
    samp.sort((p,q)=>p-q); const bodyRough = samp.length? samp[samp.length>>1] : 8;
    const LINE=maxO*0.30;               // an artifact "line" is usually wide and dense
    const trimSide=(top)=>{
      for(let g=0; g<60 && r.length>4; g++){
        while(r.length>3 && opq(top?r[0]:r[r.length-1])===0){ top?r.shift():r.pop(); }   // empty ones
        if(r.length<=4) break;
        const at=k=> top? r[k] : r[r.length-1-k];   // k=0 is the edge, moving inward as it grows
        const drop=s=>{ for(let k=0;k<s;k++){ top?r.shift():r.pop(); } };
        let did=false;
        // (1) dense BAND of up to 3 lines (at least one dark) ending in sparse content
        for(let s=3;s>=1;s--){
          if(r.length<=s+2) continue;
          const band=[]; for(let k=0;k<s;k++) band.push(at(k));
          if(!band.every(row=>opq(row)>LINE)) continue;      // all of them are dense lines
          if(!band.some(row=>df(row)>0.4)) continue;         // the band contains a dark part
          if(opq(at(s))>=LINE) continue;                     // the inner row is still a line → do not cut here
          drop(s); did=true; break;
        }
        if(did) continue;
        const e=at(0), inside=at(1);
        // (2) single-row dark ANOMALY (loose black line over non-dark content)
        if(opq(e)>8 && df(e)>0.45 && df(inside) < df(e)*0.4){ drop(1); continue; }
        // (3) multicolor NOISE ROW (header/garbage bytes): only on substantial rows,
        //     low vertical color coherence or roughness far above the body's
        if(opq(e)>Math.max(25,maxO*0.20) && ( matchRow(e,inside)<0.45 || rough(e) > Math.max(11,bodyRough*2.0) )){ drop(1); continue; }
        break;
      }
    };
    trimSide(false); trimSide(true);
    while(r.length>2 && opq(r[r.length-1])===0) r.pop();
    while(r.length>2 && opq(r[0])===0) r.shift();
    return r;
  },
  // Detects HEADERLESS layers: a row-offset table (monotonic u32, last
  // value = a reasonable RLE size) followed by the data. This is how fill
  // layers (shop) and exterior layers (house) are stored.
  findHeaderlessLayers(d){
    const out=[]; let i=0;
    while(i<d.length-8){
      let pos=i,prev=-1,n=0;
      while(pos+4<=d.length){
        const v=d[pos]|(d[pos+1]<<8)|(d[pos+2]<<16)|(d[pos+3]<<24);
        if(v<prev||v>1000000) break;
        prev=v; pos+=4; n++;
      }
      if(n>=30 && prev>=200 && prev<=200000 && pos+prev<=d.length){
        out.push({dataStart:pos, byteSize:prev, rows:n});
        i=pos+prev;
      } else i++;
    }
    return out;
  },
  _grid(rows,W,shift){ const H=rows.length,g=[]; for(let y=0;y<H;y++){ const r=new Uint8Array(W); for(let x=0;x<W;x++){ const v=rows[y][x]; if(v!==null&&v!==0xFFFF) r[(x+shift)%W]=1; } g.push(r);} return g; },
  _holes(g,W){ const H=g.length, out=g.map(r=>new Uint8Array(r)); const st=[]; const push=(x,y)=>{ if(x>=0&&x<W&&y>=0&&y<H&&!out[y][x]){ out[y][x]=1; st.push(x,y);} };
    for(let x=0;x<W;x++){push(x,0);push(x,H-1);} for(let y=0;y<H;y++){push(0,y);push(W-1,y);}
    while(st.length){ const y=st.pop(),x=st.pop(); push(x+1,y);push(x-1,y);push(x,y+1);push(x,y-1); }
    const holes=[]; for(let y=0;y<H;y++)for(let x=0;x<W;x++) if(!g[y][x]&&!out[y][x]) holes.push(x,y); return holes; },
  // Registers layer L against base B (both as row sets) and decides ordering.
  // Returns {shift,dy,behind,score}. Maximizes gap filling + overlap.
  _register(baseRows,baseShift,W,Lrows){
    // build the base grid with its shift
    const B=this._grid(baseRows,W,baseShift);
    let Bholes=this._holes(B,W); const Hb=B.length;
    // BOUND the cost: with too many gaps, sample (avoids hangs)
    const MAXH=4000;
    if(Bholes.length/2>MAXH){ const step=Math.ceil((Bholes.length/2)/MAXH)*2; const s=[]; for(let k=0;k<Bholes.length;k+=step){ s.push(Bholes[k],Bholes[k+1]); } Bholes=s; }
    // set of L's opaque pixels in original coords
    const HL=Lrows.length;
    let best={score:-1,shift:0,dy:0,behind:true,fillB:0};
    for(let sL=0;sL<W;sL+=1){
      for(let dy=-12;dy<=12;dy++){
        let fillB=0;
        for(let k=0;k<Bholes.length;k+=2){ const hx=Bholes[k],hy=Bholes[k+1]; const ox=((hx-sL)%W+W)%W, oy=hy-dy; if(oy>=0&&oy<HL){ const v=Lrows[oy][ox]; if(v!==null&&v!==0xFFFF) fillB++; } }
        if(fillB>best.score){ best={score:fillB,shift:sL,dy,fillB}; }
      }
    }
    // At the best alignment, does B fill L's gaps? (to decide ordering)
    const sL=best.shift, dy=best.dy;
    const Lg=this._grid(Lrows,W,sL); const Lholes=this._holes(Lg,W);
    let fillL=0; for(let k=0;k<Lholes.length;k+=2){ const hx=Lholes[k],hy=Lholes[k+1]+dy; if(hy>=0&&hy<Hb){ if(B[hy][hx]) fillL++; } }
    best.behind = (best.fillB>=fillL);
    return best;
  },
  // Do these rows look like a real image (not a near-empty mask nor geometry
  // that decodes as stripes)? Vertical coherence: in real images opaque pixels
  // usually have opaque above them; striped geometry does not.
  looksLikeImage(rows,W){
    let op=0,coh=0;
    for(let y=1;y<rows.length;y++)for(let x=0;x<W;x++){
      const v=rows[y][x]; if(v===null||v===0xFFFF) continue; op++;
      const u=rows[y-1][x]; if(u!==null&&u!==0xFFFF) coh++;
    }
    if(op<60) return false;                  // mask/empty
    const ratio=op/(W*Math.max(1,rows.length));
    if(ratio>0.93) return false;             // solid block → likely geometry
    return (coh/op) > 0.42;                   // vertical coherence typical of images
  },
  // Composes the FULL image of a (multilayer) MDL16. Returns canvas or null.
  composeComplete(d, opts){
    opts=opts||{};
    const frames=this.decodeAll(d);
    if(!frames.length) return null;
    const main=this.mainFrame(frames); const W=main.frame.width;
    let layers=[];
    for(const f of frames){ if(f.width===W && f.opaque>50) layers.push({rows:f.rows,opaque:f.opaque,kind:'frame'}); }
    if(opts.multilayer){
      for(const L of this.findHeaderlessLayers(d)){
        const rows=this.decodeRLE(d,L.dataStart,L.dataStart+L.byteSize,W);
        let op=0; for(const r of rows)for(const p of r) if(p!==null&&p!==0xFFFF)op++;
        // discard noise (geometry): layers with extreme or near-zero fill
        const ratio=op/(W*Math.max(1,rows.length));
        if(op>80 && ratio<0.85) layers.push({rows:this.trimEdgeRows(rows),opaque:op,kind:'headerless'});
      }
    }
    if(!layers.length) return null;
    // base = densest
    let base=layers[0],bi=0; layers.forEach((l,i)=>{ if(l.opaque>base.opaque){base=l;bi=i;} });
    base.rows=this.trimEdgeRows(base.rows);
    const sBase=this.autoShift(base.rows,W);
    const Hbase=base.rows.length;

    // register and classify the remaining layers
    const behind=[], front=[];
    if(opts.multilayer){
      layers.forEach((L,i)=>{ if(i===bi) return;
        const reg=this._register(base.rows,sBase,W,L.rows);
        if(reg.score<30) return; // does not contribute enough
        const entry={rows:L.rows,shift:reg.shift,dy:reg.dy};
        if(reg.behind) behind.push(entry); else front.push(entry);
      });
    }

    // paint: behind (bottom) → base → front (top)
    const H=Hbase+10;
    const cv=document.createElement('canvas'); cv.width=W; cv.height=H;
    const ctx=cv.getContext('2d'); const img=ctx.createImageData(W,H); const data=img.data;
    const paint=(rows,shift,dy)=>{ for(let y=0;y<rows.length;y++){ const ty=y+dy; if(ty<0||ty>=H)continue; for(let x=0;x<W;x++){ const v=rows[y][x]; if(v===null||v===0xFFFF)continue; const nx=(x+shift)%W, idx=(ty*W+nx)*4; data[idx]=((v>>11)&31)*255/31|0; data[idx+1]=((v>>5)&63)*255/63|0; data[idx+2]=(v&31)*255/31|0; data[idx+3]=255; } } };
    for(const e of behind) paint(e.rows,e.shift,e.dy);
    paint(base.rows,sBase,0);
    for(const e of front) paint(e.rows,e.shift,e.dy);
    ctx.putImageData(img,0,0);
    return cv;
  }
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
