"use strict";
/* ===================== TERRAIN: layers + mask blending (splatmap) ===================== */
const MASKCAP = 1024;
const terrainCanvas = document.createElement('canvas');
let terrDirty=false, brushWX=null, brushWY=null, lastPaint=null;
const brush = { tool:'brush', shape:'circle', size:96, soft:0.6, flow:0.55 };

/* ===== BRUSH LIBRARY (procedural, self-contained) =====
   Shapes as DISTANCE FIELDS with the classic brush's linear center→edge falloff:
   circle = Euclidean · square = Chebyshev max(|dx|,|dy|) · diamond = Manhattan |dx|+|dy|.
   «chalk» = circle with deterministic grain (integer hash per pixel) · «spray» = random dots. */
const BRUSH_DIST = {
  circle:(dx,dy)=>Math.hypot(dx,dy),
  square:(dx,dy)=>Math.max(Math.abs(dx),Math.abs(dy)),
  diamond:(dx,dy)=>Math.abs(dx)+Math.abs(dy),
};
const _stampCache=new Map();
function brushStampImage(shape,rad,hard,flow){
  const R=Math.max(1,Math.ceil(rad)), S=R*2+1;
  const key=`${shape}|${S}|${(hard*100)|0}|${(flow*100)|0}`;
  const hit=_stampCache.get(key); if(hit) return hit;
  const cv=document.createElement('canvas'); cv.width=S; cv.height=S;
  const c=cv.getContext('2d'), im=c.createImageData(S,S), px=im.data;
  const chalk = shape==='chalk';
  const dist=BRUSH_DIST[chalk?'circle':shape]||BRUSH_DIST.circle;
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    const d=dist(x-R,y-R)/rad;
    let a = d<=hard ? 1 : d>=1 ? 0 : 1-(d-hard)/(1-hard);
    if(chalk && a>0){
      let h=((x*374761393)^(y*668265263)^(S*974711))|0;      // fixed grain per stamp (deterministic)
      h=Math.imul(h^(h>>>13),1274126177); h=(h^(h>>>16))>>>0;
      const g=(h%1000)/1000;
      a*=g*g;                                                 // many gaps → chalk texture
    }
    const i=(y*S+x)*4; px[i]=px[i+1]=px[i+2]=255; px[i+3]=Math.round(a*flow*255);
  }
  c.putImageData(im,0,0);
  if(_stampCache.size>64) _stampCache.clear();
  _stampCache.set(key,cv); return cv;
}
function sprayDots(rad,flow){
  const n=Math.max(3,Math.round(rad*flow*1.4)); const out=[];
  for(let i=0;i<n;i++){ const a=Math.random()*Math.PI*2, r=Math.sqrt(Math.random())*rad;
    out.push({x:Math.cos(a)*r, y:Math.sin(a)*r, s:1+Math.random()*Math.max(1,rad*0.06)}); }
  return out;
}

function maskDims(mp){ mp=mp||state.map; const W=mp.gridW*TILE, H=mp.gridH*TILE; const s=Math.min(1, MASKCAP/Math.max(W,H,1)); return { w:Math.max(1,Math.round(W*s)), h:Math.max(1,Math.round(H*s)), s }; }
function texLabel(key){ if(!key) return 'Capa'; return key.replace(/\\/g,'/').split('/').pop().replace(/\.[^.]+$/,''); }
function makeMaskCanvas(){ const {w,h}=maskDims(); const c=document.createElement('canvas'); c.width=w; c.height=h; return c; }
function makeTerrLayer(texKey){ return { id:state.map.nextTerrId++, texKey, name:texLabel(texKey), opacity:1, visible:true, _mask:makeMaskCanvas(), _rendered:makeMaskCanvas() }; }
function activeTerrLayer(){ return state.map.terrainLayers.find(L=>L.id===state.map.activeTerr) || null; }

function renderTerrLayer(L){
  const {w,h,s}=maskDims();
  if(L._mask.width!==w || L._mask.height!==h){ const nm=document.createElement('canvas'); nm.width=w; nm.height=h; nm.getContext('2d').drawImage(L._mask,0,0,w,h); L._mask=nm; L._rendered=makeMaskCanvas(); }
  const rc=L._rendered.getContext('2d'); rc.clearRect(0,0,w,h);
  const tex=getImage(L.texKey);
  if(tex){ const pat=rc.createPattern(tex,'repeat'); rc.save(); rc.imageSmoothingEnabled=true; rc.scale(s,s); rc.fillStyle=pat; rc.fillRect(0,0,w/s,h/s); rc.restore(); }
  else { rc.fillStyle='#39414f'; rc.fillRect(0,0,w,h); }
  rc.globalCompositeOperation='destination-in'; rc.drawImage(L._mask,0,0); rc.globalCompositeOperation='source-over';
}
function compositeTerrain(){
  const {w,h}=maskDims();
  if(terrainCanvas.width!==w||terrainCanvas.height!==h){ terrainCanvas.width=w; terrainCanvas.height=h; }
  const tc=terrainCanvas.getContext('2d'); tc.clearRect(0,0,w,h);
  for(const L of state.map.terrainLayers){ if(L.visible===false) continue; tc.globalAlpha=(L.opacity==null?1:L.opacity); tc.drawImage(L._rendered,0,0); }
  tc.globalAlpha=1;
}
function rebuildAllTerr(){ for(const L of state.map.terrainLayers) renderTerrLayer(L); compositeTerrain(); markDirty(); renderMinimap(); }
function onTexLoaded(key){ let any=false; for(const L of state.map.terrainLayers) if(L.texKey===key){ renderTerrLayer(L); any=true; } if(any){ compositeTerrain(); markDirty(); } }

// brush on the active layer (every shape also works as eraser: destination-out)
function brushStamp(wx,wy){
  const L=activeTerrLayer(); if(!L) return false;
  const {s}=maskDims(); const mc=L._mask.getContext('2d');
  const rad=Math.max(0.6, brush.size*0.5*s), a=Math.max(0.04,brush.flow), hard=Math.max(0,Math.min(0.99, 1-brush.soft));
  const mx=wx*s, my=wy*s;
  mc.globalCompositeOperation = brush.tool==='eraser'?'destination-out':'source-over';
  if(brush.shape==='spray'){
    mc.fillStyle=`rgba(255,255,255,${Math.min(1,a*1.35)})`;
    for(const p of sprayDots(rad,a)){ mc.beginPath(); mc.arc(mx+p.x,my+p.y,p.s,0,Math.PI*2); mc.fill(); }
  } else {
    const st=brushStampImage(brush.shape,rad,hard,a);
    mc.drawImage(st, Math.round(mx)-(st.width>>1), Math.round(my)-(st.height>>1));
  }
  mc.globalCompositeOperation='source-over';
  return true;
}
function brushStroke(wx,wy){
  const L=activeTerrLayer(); if(!L){ toast(t('t_needLayer'),true); return; }
  if(lastPaint){ const dx=wx-lastPaint.x, dy=wy-lastPaint.y, dist=Math.hypot(dx,dy), step=Math.max(1,brush.size*0.2), n=Math.floor(dist/step);
    for(let i=1;i<=n;i++) brushStamp(lastPaint.x+dx*i/n, lastPaint.y+dy*i/n); }
  brushStamp(wx,wy); lastPaint={x:wx,y:wy}; terrDirty=true; markDirty();
}

// terrain undo (mask as compressed dataURL)
function terrUndoEntry(L){ return {kind:'terr', layerId:L.id, before:L._mask.toDataURL()}; }
function pushTerrUndo(L){ if(!L)return; state.undo.push(terrUndoEntry(L)); if(state.undo.length>60) state.undo.shift(); state.redo.length=0; }
function loadMaskDataURL(L,url){ const img=new Image(); img.onload=()=>{ const mc=L._mask.getContext('2d'); mc.clearRect(0,0,L._mask.width,L._mask.height); mc.drawImage(img,0,0,L._mask.width,L._mask.height); renderTerrLayer(L); compositeTerrain(); markDirty(); renderMinimap(); }; img.src=url; }

// legacy grid -> layers (compatibility)
function gridToLayers(m, grid, resolve){
  const byTex=new Map();
  for(let r=0;r<m.gridH;r++)for(let c=0;c<m.gridW;c++){ const k=resolve((grid&&grid[r]||[])[c]??null); if(!k)continue; if(!byTex.has(k))byTex.set(k,[]); byTex.get(k).push([c,r]); }
  const {s}=maskDims(m);
  for(const [key,cells] of byTex){ const L={id:m.nextTerrId++, texKey:key, name:texLabel(key), opacity:1, visible:true, _mask:makeMaskCanvas(), _rendered:makeMaskCanvas()};
    const mc=L._mask.getContext('2d'); mc.fillStyle='#fff'; for(const [c,r] of cells) mc.fillRect(c*TILE*s, r*TILE*s, TILE*s+1, TILE*s+1); m.terrainLayers.push(L); }
}

// ---- terrain layer panel ----
function renderTerrList(){
  const box=$('terrList'); if(!box) return; box.innerHTML='';
  const layers=state.map.terrainLayers;
  $('terrCount').textContent = layers.length ? (layers.length+' '+t(layers.length===1?'u_layer':'u_layers')) : '';
  if(!layers.length){ const e=document.createElement('div'); e.className='terr-empty'; e.textContent=t('terr_empty'); box.appendChild(e); return; }
  for(let i=layers.length-1;i>=0;i--) box.appendChild(makeTerrRow(layers[i], i));
}
function makeTerrRow(L, idx){
  const row=document.createElement('div'); row.className='terr-row'; if(L.id===state.map.activeTerr) row.dataset.active='1';
  const thumb=document.createElement('canvas'); thumb.className='terr-thumb'; thumb.width=34; thumb.height=34;
  const tex=getImage(L.texKey), tc=thumb.getContext('2d'); tc.imageSmoothingEnabled=true; if(tex) tc.drawImage(tex,0,0,34,34); else { tc.fillStyle='#39414f'; tc.fillRect(0,0,34,34); }
  const name=document.createElement('div'); name.className='terr-name'; name.textContent=L.name; name.title=L.name;
  const mk=(txt,cls,fn,title)=>{ const b=document.createElement('button'); b.className='mini-btn'; b.textContent=txt; if(title)b.title=title; b.onclick=e=>{ e.stopPropagation(); fn(); }; return b; };
  const eye=mk(L.visible===false?'🚫':'👁','', ()=>{ L.visible=!(L.visible!==false); compositeTerrain(); markDirty(); renderMinimap(); renderTerrList(); });
  const up =mk('▲','', ()=>moveTerr(idx,+1));
  const dn =mk('▼','', ()=>moveTerr(idx,-1));
  const del=mk('🗑','', ()=>delTerr(L.id));
  const top=document.createElement('div'); top.className='terr-top'; top.append(thumb,name,eye,up,dn,del);
  const op=document.createElement('input'); op.type='range'; op.min=0; op.max=100; op.value=Math.round((L.opacity==null?1:L.opacity)*100); op.className='terr-op'; op.title=t('terr_opacity');
  op.oninput=e=>{ e.stopPropagation(); L.opacity=op.value/100; compositeTerrain(); markDirty(); renderMinimap(); };
  op.onclick=e=>e.stopPropagation();
  row.append(top, op);
  row.onclick=()=>{ state.map.activeTerr=L.id; renderTerrList(); };
  return row;
}
function moveTerr(idx,dir){ const a=state.map.terrainLayers, j=idx+dir; if(j<0||j>=a.length)return; const t0=a[idx]; a[idx]=a[j]; a[j]=t0; compositeTerrain(); markDirty(); renderMinimap(); renderTerrList(); }
function delTerr(id){ const a=state.map.terrainLayers, i=a.findIndex(L=>L.id===id); if(i<0)return; a.splice(i,1); if(state.map.activeTerr===id) state.map.activeTerr=a.length?a[a.length-1].id:null; compositeTerrain(); markDirty(); renderMinimap(); renderTerrList(); }
function addTerrLayer(key){ if(!key){ toast(t('t_needTex'),true); return null; } const L=makeTerrLayer(key); state.map.terrainLayers.push(L); state.map.activeTerr=L.id; renderTerrLayer(L); compositeTerrain(); renderTerrList(); markDirty(); renderMinimap(); return L; }

function draw(){
  const W=cv.clientWidth, H=cv.clientHeight;
  const out = bgMode==='light'?'#b8bcc4':(bgMode==='checker'?'#23272e':'#0c0e11');
  ctx.clearRect(0,0,W,H); ctx.fillStyle=out; ctx.fillRect(0,0,W,H);
  const m=state.map, mapW=m.gridW*TILE, mapH=m.gridH*TILE;
  const mX=w2sX(0), mY=w2sY(0), mW=mapW*cam.zoom, mH=mapH*cam.zoom;
  if(bgMode==='checker'){
    ctx.save(); ctx.beginPath(); ctx.rect(mX,mY,mW,mH); ctx.clip();
    ctx.fillStyle='#d6d9de'; ctx.fillRect(mX,mY,mW,mH);
    ctx.fillStyle='#aab0b8'; const s=12;
    const x0=Math.max(mX,0),y0=Math.max(mY,0),x1=Math.min(mX+mW,W),y1=Math.min(mY+mH,H);
    for(let yy=Math.floor(y0/s)*s; yy<y1; yy+=s) for(let xx=Math.floor(x0/s)*s; xx<x1; xx+=s){ if((((xx/s)|0)+((yy/s)|0))&1) ctx.fillRect(xx,yy,s,s); }
    ctx.restore();
  } else { ctx.fillStyle = bgMode==='light'?'#eef1f5':'#15191e'; ctx.fillRect(mX,mY,mW,mH); }

  const c0=Math.max(0,Math.floor(s2wX(0)/TILE)), r0=Math.max(0,Math.floor(s2wY(0)/TILE));
  const c1=Math.min(m.gridW-1,Math.ceil(s2wX(W)/TILE)), r1=Math.min(m.gridH-1,Math.ceil(s2wY(H)/TILE));

  // terrain — composited splatmap (textures blended by masks)
  ctx.imageSmoothingEnabled=true;
  if(terrainCanvas.width>0) ctx.drawImage(terrainCanvas, mX, mY, mW, mH);
  // grid lines (screen only)
  if(cam.zoom>0.18){
    ctx.strokeStyle='rgba(255,255,255,.05)'; ctx.lineWidth=1; ctx.beginPath();
    for(let c=c0;c<=c1+1;c++){ const x=w2sX(c*TILE); ctx.moveTo(x,w2sY(r0*TILE)); ctx.lineTo(x,w2sY((r1+1)*TILE)); }
    for(let r=r0;r<=r1+1;r++){ const y=w2sY(r*TILE); ctx.moveTo(w2sX(c0*TILE),y); ctx.lineTo(w2sX((c1+1)*TILE),y); }
    ctx.stroke();
  }
  ctx.strokeStyle='#2c333c'; ctx.lineWidth=2; ctx.strokeRect(w2sX(0),w2sY(0),mapW*cam.zoom,mapH*cam.zoom);

  // objects — smoothing ON
  ctx.imageSmoothingEnabled=true;
  for(const o of m.objects){
    if(!effVisible(o)) continue;
    const isM = isMdlKey(o.path);
    const img = isM ? mdlObjImage(o) : getImage(o.path);
    const x=w2sX(o.x), y=w2sY(o.y), ww=o.w*cam.zoom, hh=o.h*cam.zoom;
    if(img){ if(isM) drawMdlObj(ctx,o,x,y,cam.zoom,img); else drawImgFlipped(ctx,img,x,y,ww,hh,o.flipH,o.flipV); }
    else { ctx.fillStyle='rgba(120,140,170,.25)'; ctx.fillRect(x,y,ww,hh); ctx.strokeStyle='#46505c'; ctx.strokeRect(x,y,ww,hh); }
    if(o.id!==state.selObj && selSet.has(o.id)){
      ctx.strokeStyle='#e8b54b'; ctx.lineWidth=1; ctx.setLineDash([4,3]); ctx.strokeRect(x-1,y-1,ww+2,hh+2); ctx.setLineDash([]);
    }
    if(o.id===state.selObj){
      ctx.strokeStyle = shiftAdjust ? '#5fbf6e' : '#e8b54b'; ctx.lineWidth=2; ctx.strokeRect(x-1,y-1,ww+2,hh+2);
      ctx.fillStyle = ctx.strokeStyle; const tk=4;
      [[x,y],[x+ww,y],[x,y+hh],[x+ww,y+hh]].forEach(([px,py])=>ctx.fillRect(px-tk,py-tk,tk*2,tk*2));
      // layer/shift indicator for MDL objects
      if(isMdlKey(o.path)){
        const e=mdlData.get(o.path);
        if(e&&e.frames.length){
          const txt = shiftAdjust ? `SHIFT ${o.shift||0}  ( , .  ajustar · S salir )` : (o.layer==null ? `Unido (todas las capas)  ( , .  ver capas )` : `Capa ${o.layer+1}/${e.frames.length}  ( , .  cambiar · S shift )`);
          ctx.font='12px ui-monospace,monospace'; const tw=ctx.measureText(txt).width;
          ctx.fillStyle='rgba(10,12,16,.85)'; ctx.fillRect(x-1, y-22, tw+12, 18);
          ctx.fillStyle = shiftAdjust ? '#7fe08c' : '#e8b54b'; ctx.fillText(txt, x+5, y-9);
        }
      }
    }
  }

  // brush cursor (terrain mode)
  if(state.mode==='paint' && brushWX!=null){
    const sx=w2sX(brushWX), sy=w2sY(brushWY), rr=Math.max(2,brush.size*0.5*cam.zoom);
    const outline=r=>{ ctx.beginPath();
      if(brush.shape==='square') ctx.rect(sx-r,sy-r,r*2,r*2);
      else if(brush.shape==='diamond'){ ctx.moveTo(sx,sy-r); ctx.lineTo(sx+r,sy); ctx.lineTo(sx,sy+r); ctx.lineTo(sx-r,sy); ctx.closePath(); }
      else ctx.arc(sx,sy,r,0,Math.PI*2);        // spray and chalk: circular outline
      ctx.stroke(); };
    ctx.save(); ctx.lineWidth=1.5; ctx.strokeStyle='rgba(0,0,0,.55)'; outline(rr+1);
    ctx.strokeStyle = brush.tool==='eraser' ? '#e07b39' : '#e3c64b'; outline(rr);
    if(brush.soft>0.02 && brush.shape!=='spray'){ ctx.setLineDash([3,3]); ctx.globalAlpha=.5; outline(rr*Math.max(0.05,1-brush.soft)); }
    ctx.restore();
  }
  // multi-selection rectangle (Shift+drag in object mode)
  if(marquee){
    const rx=w2sX(Math.min(marquee.x0,marquee.x1)), ry=w2sY(Math.min(marquee.y0,marquee.y1));
    const rw=Math.abs(marquee.x1-marquee.x0)*cam.zoom, rh=Math.abs(marquee.y1-marquee.y0)*cam.zoom;
    ctx.fillStyle='rgba(232,181,75,.10)'; ctx.fillRect(rx,ry,rw,rh);
    ctx.strokeStyle='#e8b54b'; ctx.lineWidth=1; ctx.setLineDash([5,4]); ctx.strokeRect(rx,ry,rw,rh); ctx.setLineDash([]);
  }
}

