"use strict";
/* ============================================================ MDL16 → BAM (Infinity Engine)
   BAM V1 format replicated from DLTCEP's code (bam.cpp):
   · Header 24B: 'BAM V1  ' + u16 frames + u8 cycles + u8 transparentIndex + u32 framesOfs + u32 paletteOfs + u32 fltOfs
   · FrameEntry 12B: u16 w, u16 h, s16 cx, s16 cy, u32 dataOfs — bit31=1 → RAW, bit31=0 → RLE
   · RLE: [transparentIndex][count-1], runs capped at 256 (DLTCEP's RLECompression)
   · Cycle 4B: u16 frameCount + u16 first index into the FLT (u16 per entry)
   · Palette 256×4 on disk as B,G,R,A (RGB(GetBValue..) in bam.cpp:437 confirms the swap).
     Index 0 = transparent (green 0,255,0). In EE mode the 4th byte carries real alpha. */
const BAMIE = {
  // --- RGBA quantization → 256 palette (index 0 reserved for transparency) ---
  // eeAlpha: keeps per-color alpha (EE honors it; DLTCEP ignores it). Otherwise: threshold 128.
  quantize(frames, eeAlpha){
    const counts=new Map();                        // u32 key r<<24|g<<16|b<<8|a
    for(const f of frames){ const p=f.rgba;
      for(let i=0;i<p.length;i+=4){
        let a=p[i+3];
        if(!eeAlpha) a = a>=128 ? 255 : 0;
        if(a===0) continue;                        // transparent → index 0
        const k=((p[i]<<24)|(p[i+1]<<16)|(p[i+2]<<8)|a)>>>0;
        counts.set(k,(counts.get(k)||0)+1);
      }
    }
    let entries=[...counts.entries()].map(([k,n])=>({r:(k>>>24)&255,g:(k>>>16)&255,b:(k>>>8)&255,a:k&255,n,k}));
    const colorIdx=new Map();                      // exact key → palette index
    let pal=[];
    if(entries.length<=255){
      entries.sort((x,y)=>y.n-x.n);
      pal=entries.map(e=>({r:e.r,g:e.g,b:e.b,a:e.a}));
      entries.forEach((e,i)=>colorIdx.set(e.k,i+1));
    }else{
      // median cut in RGBA: always split the box with most pixels along its widest channel
      const boxes=[entries];
      const range=(box,ch)=>{ let lo=255,hi=0; for(const e of box){ const v=e[ch]; if(v<lo)lo=v; if(v>hi)hi=v; } return hi-lo; };
      while(boxes.length<255){
        let bi=-1,best=-1;
        for(let i=0;i<boxes.length;i++){ if(boxes[i].length<2) continue;
          let n=0; for(const e of boxes[i]) n+=e.n; if(n>best){best=n;bi=i;} }
        if(bi<0) break;
        const box=boxes[bi];
        let ch='r',w=-1; for(const c of ['r','g','b','a']){ const rr=range(box,c); if(rr>w){w=rr;ch=c;} }
        box.sort((x,y)=>x[ch]-y[ch]);
        let tot=0; for(const e of box) tot+=e.n;
        let acc=0,cut=1;
        for(let i=0;i<box.length-1;i++){ acc+=box[i].n; if(acc*2>=tot){ cut=i+1; break; } }
        boxes.splice(bi,1,box.slice(0,cut),box.slice(cut));
      }
      boxes.forEach((box,i)=>{
        let r=0,g=0,b=0,a=0,n=0;
        for(const e of box){ r+=e.r*e.n; g+=e.g*e.n; b+=e.b*e.n; a+=e.a*e.n; n+=e.n; }
        pal.push({r:Math.round(r/n),g:Math.round(g/n),b:Math.round(b/n),a:Math.round(a/n)});
        for(const e of box) colorIdx.set(e.k,i+1);
      });
    }
    const palette=new Uint8Array(1024);            // disk: B,G,R,A · [0]=transparent green α0
    palette[0]=0x00; palette[1]=0xFF; palette[2]=0x00; palette[3]=0x00;
    pal.forEach((c,i)=>{ const o=(i+1)*4; palette[o]=c.b; palette[o+1]=c.g; palette[o+2]=c.r; palette[o+3]=eeAlpha?c.a:0; });
    const mapFrame=f=>{ const p=f.rgba, out=new Uint8Array(f.w*f.h);
      for(let i=0,j=0;i<p.length;i+=4,j++){
        let a=p[i+3]; if(!eeAlpha) a=a>=128?255:0;
        if(a===0){ out[j]=0; continue; }
        out[j]=colorIdx.get(((p[i]<<24)|(p[i+1]<<16)|(p[i+2]<<8)|a)>>>0);
      }
      return out; };
    return {palette, mapFrame, colors:pal.length+1};
  },
  // --- RLE identical to INF_BAM_FRAMEDATA::RLECompression (transparent runs capped at 256) ---
  rle(idx, transIdx=0){
    const out=[]; let i=0;
    while(i<idx.length){
      if(idx[i]===transIdx){
        let n=0; while(i<idx.length && idx[i]===transIdx && n<256){ n++; i++; }
        out.push(transIdx, n-1);
      } else out.push(idx[i++]);
    }
    return new Uint8Array(out);
  },
  // --- BAM V1 assembly (order: header · frames · cycles · palette · FLT · data) ---
  write(frames, opts){
    opts=opts||{};
    const q=this.quantize(frames, !!opts.eeAlpha);
    const N=frames.length;
    const packed=frames.map(f=>{
      const idx=q.mapFrame(f);
      const r=this.rle(idx,0);
      return r.length<idx.length ? {data:r, rle:true} : {data:idx, rle:false};
    });
    const HDR=24, FRAMES=N*12, CYCLES=1*4, PAL=1024, FLT=N*2;
    let size=HDR+FRAMES+CYCLES+PAL+FLT; const ofsData=[];
    for(const p of packed){ ofsData.push(size); size+=p.data.length; }
    const buf=new Uint8Array(size); const dv=new DataView(buf.buffer);
    const S='BAM V1  '; for(let i=0;i<8;i++) buf[i]=S.charCodeAt(i);
    dv.setUint16(8,N,true); buf[10]=1; buf[11]=0;                     // 1 cycle · transparent index 0
    dv.setUint32(12,HDR,true);                                        // frame entries offset
    dv.setUint32(16,HDR+FRAMES+CYCLES,true);                          // palette offset
    dv.setUint32(20,HDR+FRAMES+CYCLES+PAL,true);                      // FLT offset
    frames.forEach((f,i)=>{ const o=HDR+i*12;
      dv.setUint16(o,f.w,true); dv.setUint16(o+2,f.h,true);
      const cl=v=>Math.max(-32768,Math.min(32767,Math.round(v)));
      dv.setInt16(o+4,cl(f.cx),true); dv.setInt16(o+6,cl(f.cy),true);
      dv.setUint32(o+8,(ofsData[i] | (packed[i].rle?0:0x80000000))>>>0,true);
    });
    const oc=HDR+FRAMES; dv.setUint16(oc,N,true); dv.setUint16(oc+2,0,true);   // cycle 0: N frames starting at FLT[0]
    buf.set(q.palette, HDR+FRAMES+CYCLES);
    for(let i=0;i<N;i++) dv.setUint16(HDR+FRAMES+CYCLES+PAL+i*2, i, true);      // identity FLT
    packed.forEach((p,i)=>buf.set(p.data, ofsData[i]));
    return {bytes:buf, colors:q.colors, rleFrames:packed.filter(p=>p.rle).length};
  }
};

// ============================== frame construction from an MDL16 ==============================
// Pairs object[i] + shadow[i] (when «mergeShadows» and counts match), bakes the shadow as black-α,
// aligns ALL frames to a global anchor (coords of the FIRST object frame) → coherent cx/cy.
function bamBuildFrames(d, mergeShadows){
  const all=MDL.decodeAll(d).filter(f=>f.opaque>0);                   // file order = animation order
  const mains=all.filter(f=>!f.isShadow), shads=all.filter(f=>f.isShadow);
  const list = mains.length? mains : shads;                           // shadow-only MDL: export the shadow
  if(!list.length) return null;
  const paired = mergeShadows && mains.length>0 && shads.length===mains.length;
  const R=list[0];                                                    // global reference: first frame
  const out=[];
  for(let i=0;i<list.length;i++){
    const m=list[i], s=paired?shads[i]:null;
    const parts=[{f:m,shadow:m.isShadow}]; if(s) parts.unshift({f:s,shadow:true});   // shadow below
    let minX=1e9,minY=1e9,maxX=-1e9,maxY=-1e9;
    for(const p of parts){ const lx=(p.f.posX||0)-(R.posX||0), ly=(p.f.posY||0)-(R.posY||0);
      minX=Math.min(minX,lx); minY=Math.min(minY,ly);
      maxX=Math.max(maxX,lx+p.f.width); maxY=Math.max(maxY,ly+p.f.height); }
    const W=maxX-minX, H=maxY-minY;
    const cv=document.createElement('canvas'); cv.width=W; cv.height=H;
    const cx2=cv.getContext('2d');
    for(const p of parts){ const lx=(p.f.posX||0)-(R.posX||0)-minX, ly=(p.f.posY||0)-(R.posY||0)-minY;
      cx2.drawImage(MDL.toCanvas(p.f.rows,p.f.width,0,false,p.shadow), lx, ly); }
    out.push({w:W,h:H,originX:minX,originY:minY,canvas:cv});          // origin: corner in R coords
  }
  // automatic anchor in R coords: the reference frame's (posX,posY) if inside; else bottom-center
  const inR = (R.posX>=0&&R.posX<R.width&&R.posY>=0&&R.posY<R.height);
  const anchor = inR ? {x:R.posX, y:R.posY} : {x:R.width>>1, y:R.height-1};
  return {frames:out, anchor, auto:anchor, paired, nMains:mains.length, nShads:shads.length};
}

// ============================== user interface ==============================
let _bam={data:null,name:'objeto',built:null,cur:0,mergeShadows:true,ee:true};
function bamRefresh(){
  const B=_bam.built; if(!B) return;
  const f=B.frames[_bam.cur];
  $('bamInfo').textContent=`${_bam.name} · frames: ${B.frames.length}`+(B.paired?` (objeto+sombra fusionados)`:` (obj ${B.nMains} / sombra ${B.nShads})`)+` · ancla (${B.anchor.x}, ${B.anchor.y})`;
  $('bamCX').value=B.anchor.x; $('bamCY').value=B.anchor.y;
  $('bamFr').textContent=`${_bam.cur+1}/${B.frames.length} · ${f.w}×${f.h}`;
  const pv=$('bamPrev'); const scale=Math.min(1, 420/f.w, 320/f.h);
  pv.width=Math.max(1,Math.round(f.w*scale)); pv.height=Math.max(1,Math.round(f.h*scale));
  const c=pv.getContext('2d'); c.imageSmoothingEnabled=scale<1;
  c.clearRect(0,0,pv.width,pv.height);
  for(let y=0;y<pv.height;y+=10)for(let x=0;x<pv.width;x+=10){ c.fillStyle=(((x/10)|0)+((y/10)|0))&1?'#3a4048':'#2b3037'; c.fillRect(x,y,10,10); }
  c.drawImage(f.canvas,0,0,pv.width,pv.height);
  // anchor crosshair (global anchor → THIS frame's coords)
  const ax=(B.anchor.x-f.originX)*scale, ay=(B.anchor.y-f.originY)*scale;
  c.strokeStyle='#ff5252'; c.lineWidth=2; c.beginPath();
  c.moveTo(ax-9,ay); c.lineTo(ax+9,ay); c.moveTo(ax,ay-9); c.lineTo(ax,ay+9); c.stroke();
  pv.dataset.scale=scale; pv.dataset.ox=f.originX; pv.dataset.oy=f.originY;
}
async function bamLoad(file){
  _bam.data=new Uint8Array(await file.arrayBuffer());
  _bam.name=(file.name||'objeto').replace(/\.[^.]+$/,'');
  _bam.built=bamBuildFrames(_bam.data,_bam.mergeShadows); _bam.cur=0;
  if(!_bam.built){ toast('No se encontraron frames en ese archivo',true); return; }
  $('bamRes').value=_bam.name.toLowerCase().replace(/[^a-z0-9_#\-]/g,'').slice(0,8)||'anim';
  $('bamOpts').style.display='block';
  bamRefresh();
}
function showBamTool(){
  const b=mdlModal('MDL16 → BAM (Infinity Engine)', `
    <div id="bamDrop" style="border:3px dashed var(--gold);padding:26px;text-align:center;border-radius:12px;cursor:pointer">
      Suelta aquí un .mdl16 / .frm16 — o haz clic para elegirlo
      <input type="file" id="bamFile" accept=".mdl16,.frm16,.seq16" style="display:none">
    </div>
    <div id="bamOpts" style="display:none;margin-top:14px">
      <div id="bamInfo" style="color:var(--muted);margin-bottom:8px"></div>
      <label style="margin-right:16px"><input type="checkbox" id="bamFuse" checked> Fusionar sombra en cada frame</label>
      <label><input type="checkbox" id="bamEE" checked> Alfa en paleta (EE) — desmarcar para motor clásico</label>
      <div style="display:flex;gap:18px;margin-top:12px;align-items:flex-start;flex-wrap:wrap">
        <div>
          <canvas id="bamPrev" style="border:1px solid #444;border-radius:6px;cursor:crosshair"></canvas>
          <div style="margin-top:6px;color:var(--muted)">
            <button class="tb-btn" id="bamL">◀</button> <span id="bamFr"></span> <button class="tb-btn" id="bamR">▶</button>
            &nbsp;·&nbsp; clic en la vista = fijar ancla
          </div>
        </div>
        <div style="min-width:230px">
          <div style="margin-bottom:8px">Ancla (0,0 del juego):
            X <input type="number" id="bamCX" style="width:70px"> Y <input type="number" id="bamCY" style="width:70px">
            <button class="tb-btn" id="bamAuto">auto</button></div>
          <div style="margin-bottom:8px">Recurso (máx. 8): <input type="text" id="bamRes" maxlength="8" style="width:110px;text-transform:lowercase"></div>
          <button class="tb-btn" id="bamGo" style="font-weight:700">💾 Exportar .BAM</button>
          <div id="bamOut" style="color:var(--muted);margin-top:8px"></div>
        </div>
      </div>
    </div>`);
  $('bamDrop').onclick=()=>$('bamFile').click();
  $('bamFile').onchange=e=>{ if(e.target.files[0]) bamLoad(e.target.files[0]); };
  $('bamDrop').ondragover=e=>{ e.preventDefault(); };
  $('bamDrop').ondrop=e=>{ e.preventDefault(); if(e.dataTransfer.files[0]) bamLoad(e.dataTransfer.files[0]); };
  $('bamFuse').onchange=e=>{ _bam.mergeShadows=e.target.checked; if(_bam.data){ _bam.built=bamBuildFrames(_bam.data,_bam.mergeShadows); _bam.cur=0; bamRefresh(); } };
  $('bamEE').onchange=e=>{ _bam.ee=e.target.checked; };
  $('bamL').onclick=()=>{ if(!_bam.built)return; _bam.cur=(_bam.cur-1+_bam.built.frames.length)%_bam.built.frames.length; bamRefresh(); };
  $('bamR').onclick=()=>{ if(!_bam.built)return; _bam.cur=(_bam.cur+1)%_bam.built.frames.length; bamRefresh(); };
  $('bamAuto').onclick=()=>{ if(_bam.built){ _bam.built.anchor={..._bam.built.auto}; bamRefresh(); } };
  $('bamCX').onchange=e=>{ if(_bam.built){ _bam.built.anchor.x=+e.target.value|0; bamRefresh(); } };
  $('bamCY').onchange=e=>{ if(_bam.built){ _bam.built.anchor.y=+e.target.value|0; bamRefresh(); } };
  $('bamPrev').onclick=e=>{ if(!_bam.built)return; const pv=$('bamPrev'), r=pv.getBoundingClientRect(), s=+pv.dataset.scale;
    _bam.built.anchor={x:Math.round((e.clientX-r.left)/s + +pv.dataset.ox), y:Math.round((e.clientY-r.top)/s + +pv.dataset.oy)};
    bamRefresh(); };
  $('bamGo').onclick=()=>{
    const B=_bam.built; if(!B) return;
    const frames=B.frames.map(f=>{
      const c=f.canvas.getContext('2d').getImageData(0,0,f.w,f.h);
      return {w:f.w,h:f.h,rgba:c.data, cx:B.anchor.x-f.originX, cy:B.anchor.y-f.originY};
    });
    const res=BAMIE.write(frames,{eeAlpha:_bam.ee});
    const name=($('bamRes').value||'anim').toLowerCase().slice(0,8);
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([res.bytes],{type:'application/octet-stream'}));
    a.download=name+'.bam'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    $('bamOut').textContent=`${name}.bam · ${res.bytes.length} bytes · ${frames.length} frames · ${res.colors} colores · RLE ${res.rleFrames}/${frames.length}`;
    toast(`💾 ${name}.bam exportado`);
  };
}
$('btnBamTool').onclick=showBamTool;
