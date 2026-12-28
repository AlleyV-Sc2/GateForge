"use strict";
/* ===================== TERRAIN RENDERER (screen, minimap, PNG/TIS export) =====================
   One function renders any world rectangle at any resolution: renderRegion(x0,y0,ow,oh,k)
   (k = world px per output px). Background colour first (always opaque), then each visible
   layer: colour source × mask, composited with its blend mode and opacity.
   On screen the visible area is drawn from cached chunks whose world size doubles per zoom
   level (output is always 256 px), so painting only re-renders the few chunks it touches. */
const TV = (()=>{
  const OUT=256, MAXPX=48e6, LHMAXPX=28e6;
  const comp=new Map(), lh=new Map();     // key → {cv, px}
  let compPx=0, lhPx=0;
  const lc=document.createElement('canvas'), mc=document.createElement('canvas');
  function lru(map,key){ const e=map.get(key); if(e){ map.delete(key); map.set(key,e); } return e; }
  function put(map,key,cv,isLh){ const old=map.get(key); if(old){ map.delete(key); if(isLh) lhPx-=old.px; else compPx-=old.px; }
    const px=cv.width*cv.height; map.set(key,{cv,px});
    if(isLh){ lhPx+=px; while(lhPx>LHMAXPX && map.size>1){ const k=map.keys().next().value; lhPx-=map.get(k).px; map.delete(k); } }
    else { compPx+=px; while(compPx>MAXPX && map.size>1){ const k=map.keys().next().value; compPx-=map.get(k).px; map.delete(k); } } }
  const chW=lv=>OUT<<lv;                                       // chunk size in world px at level lv
  // invalidated chunks stay drawable ('stale') until re-rendered → no flicker while painting
  let sig=null;                                                  // another map / new size → drop everything
  function checkMap(){ const m=state.map, k=mapPxW(m)+'x'+mapPxH(m); if(!sig || sig.m!==m || sig.k!==k){ comp.clear(); compPx=0; sig={m,k}; return true; } return false; }
  function invalidateAll(){ if(!checkMap()) for(const e of comp.values()) e.stale=true; markDirty(); }
  function invalidateRect(x0,y0,x1,y1){
    for(const [k,e] of comp){ const p=k.replace('o','').split('|'), lv=+p[0], cx=+p[1], cy=+p[2], s=chW(lv);
      if(cx*s<x1 && (cx+1)*s>x0 && cy*s<y1 && (cy+1)*s>y0) e.stale=true; }
  }
  function clearAll(){ comp.clear(); compPx=0; markDirty(); }
  let uidN=0; const lhUid=L=>L._uid||(L._uid=++uidN);           // runtime id: layer ids repeat across maps
  function dropLayer(L){ const pre=lhUid(L)+'|'; for(const [k,e] of [...lh]) if(k.startsWith(pre)){ lh.delete(k); lhPx-=e.px; } }
  function levelFor(zoom){ let lv=0; while(lv<7 && Math.pow(2,-(lv+1))>=zoom) lv++; return lv; }
  function useChunks(zoom){ if(!state.map.terrainLayers.length) return false; return maskDims().s < Math.pow(2,-levelFor(zoom))*0.999; }
  function sized(c,w,h){ if(c.width!==w||c.height!==h){ c.width=w; c.height=h; } return c; }

  /* ---- the renderer. opts: {only:L (single layer, no bg), over (only the layers that go over the objects, see-through), noBg, allowPending, lhKey:[lv,cx,cy]} → canvas or null when a ground is still loading */
  // a broken ground never takes the whole map down: the error is reported once and the layer skipped
  function lhSafe(L,x0,y0,ow,oh,k){
    try{ return LHG.toCanvas(L,x0,y0,ow,oh,k); }
    catch(e){ if(!L._errShown){ L._errShown=true; console.error('Lionheart ground', e); toast('⚠ '+(e&&e.message||e),true); } return null; }
  }
  function renderRegion(x0,y0,ow,oh,k,opts){
    opts=opts||{}; ow=Math.max(1,Math.ceil(ow)); oh=Math.max(1,Math.ceil(oh));
    const m=state.map, out=document.createElement('canvas'); out.width=ow; out.height=oh;
    const c=out.getContext('2d'); c.imageSmoothingEnabled=true;
    if(!opts.noBg && !opts.only && !opts.over){ c.fillStyle=m.bgColor||'#000000'; c.fillRect(0,0,ow,oh); }
    const sc=1/k;
    for(const L of (opts.only?[opts.only]:m.terrainLayers)){
      if(!opts.only && (L.visible===false || isOver(L)!==!!opts.over)) continue;
      const op=(L.opacity==null?1:L.opacity), blend=L.blend||'source-over';
      if(L.kind==='ietiles' || L.kind==='toeeground' || L.kind==='nwnground'){
        // Infinity Engine tiles / ToEE picture squares / NWN area picture: they load once; without the game folder the layer is simply not drawn
        const ens= L.kind==='ietiles'? IET_ensure : L.kind==='nwnground'? NWN_ensure : TOEE_ensure, tc= L.kind==='ietiles'? IETILES.toCanvas : L.kind==='nwnground'? NWN1.toCanvas : TOEE.toCanvas;
        if(!L._ready){ const p=ens(L); if(!p || opts.allowPending) continue; return null; }
        let g;
        const gx=x0+(L.ox||0), gy=y0+(L.oy||0);                   // a map cut by «Recortar»: the layer's picture from (ox, oy)
        if(opts.lhKey){ const key=`${lhUid(L)}|${L._ver||0}|${opts.lhKey.join('|')}`; const hit=lru(lh,key); g=hit&&hit.cv; if(!g){ g=tc(L,gx,gy,ow,oh,k); put(lh,key,g,true); } }
        else g=tc(L,gx,gy,ow,oh,k);
        const f=adjFilter(L.adj); if(f!=='none') c.filter=f;
        c.globalAlpha=op; c.globalCompositeOperation=blend; c.drawImage(g,0,0);
        if(L.adj && L.adj.tintAmt>0){ c.globalCompositeOperation='color'; c.globalAlpha=op*L.adj.tintAmt; c.fillStyle=L.adj.tint; c.fillRect(0,0,ow,oh); }
        c.filter='none'; c.globalAlpha=1; c.globalCompositeOperation='source-over'; continue;
      }
      if(L.kind==='lhground'){
        let g;
        if(!L._tex){ LHG_ensure(L); if(opts.allowPending) continue; return null; }
        const gx=x0+(L.ox||0), gy=y0+(L.oy||0);
        if(opts.lhKey){ const key=`${lhUid(L)}|${L._ver||0}|${opts.lhKey.join('|')}`; const hit=lru(lh,key); g=hit&&hit.cv; if(!g){ g=lhSafe(L,gx,gy,ow,oh,k); if(g) put(lh,key,g,true); } }
        else g=lhSafe(L,gx,gy,ow,oh,k);
        if(!g) continue;
        const f=adjFilter(L.adj); if(f!=='none') c.filter=f;
        c.globalAlpha=op; c.globalCompositeOperation=blend; c.drawImage(g,0,0);
        if(L.adj && L.adj.tintAmt>0){ c.globalCompositeOperation='color'; c.globalAlpha=op*L.adj.tintAmt; c.fillStyle=L.adj.tint; c.fillRect(0,0,ow,oh); }
        c.filter='none'; c.globalAlpha=1; c.globalCompositeOperation='source-over'; continue;
      }
      if(L.type==='curb'){                                         // curbs: drawn in 3D by terrain/curbs.js
        const g=CURB.render(L,x0,y0,ow,oh,k); if(!g) continue;
        c.globalAlpha=op; c.globalCompositeOperation=blend; c.drawImage(g,0,0); c.globalAlpha=1; c.globalCompositeOperation='source-over'; continue;
      }
      // coverage of this region
      const mk=L.mask; let state_='full';
      if(mk){ state_=mk.rectState(Math.floor(x0*mk.s), Math.floor(y0*mk.s), Math.ceil((x0+ow*k)*mk.s), Math.ceil((y0+oh*k)*mk.s)); if(state_==='empty') continue; }
      const l=sized(lc,ow,oh).getContext('2d'); l.setTransform(1,0,0,1,0,0); l.globalCompositeOperation='source-over'; l.globalAlpha=1; l.clearRect(0,0,ow,oh);
      if(L.type==='color'){ l.fillStyle=L.color||'#6b5a3e'; l.fillRect(0,0,ow,oh); }
      else {
        const tex=layerTexCanvas(L);
        if(tex){ const pat=l.createPattern(tex,'repeat'); const T=L.tex||TEX0;
          pat.setTransform(new DOMMatrix().translate(T.ox||0,T.oy||0).rotate(T.rot||0).scale(T.scale||1));
          l.setTransform(sc,0,0,sc,-x0*sc,-y0*sc); l.imageSmoothingEnabled=true; l.fillStyle=pat; l.fillRect(x0,y0,ow*k,oh*k); l.setTransform(1,0,0,1,0,0); }
        else { l.fillStyle='#39414f'; l.fillRect(0,0,ow,oh); }
      }
      if(mk && state_==='mixed'){
        const toCv=(cv_)=>{ const a=new Uint8Array(ow*oh); mk.sampleAlpha(x0,y0,ow,oh,k,a); const mx=sized(cv_,ow,oh).getContext('2d'), im=mx.createImageData(ow,oh), d=im.data;
          for(let i=0,j=3;i<a.length;i++,j+=4) d[j]=a[i]; mx.putImageData(im,0,0); return cv_; };
        let mcv;
        if(opts.cacheKey){ const ck=opts.cacheKey+'|'+mk.ver; if(L._lowK===ck && L._lowCv) mcv=L._lowCv; else { mcv=toCv(L._lowCv||document.createElement('canvas')); L._lowCv=mcv; L._lowK=ck; } }
        else mcv=toCv(mc);
        l.globalCompositeOperation='destination-in'; l.drawImage(mcv,0,0); l.globalCompositeOperation='source-over';
      }
      c.globalAlpha=op; c.globalCompositeOperation=blend; c.drawImage(lc,0,0); c.globalAlpha=1; c.globalCompositeOperation='source-over';
    }
    return out;
  }
  // composite chunk (over: of the layers over the objects; where nothing is painted, a single clear pixel)
  let clearPx=null; const clear=()=>{ if(!clearPx){ clearPx=document.createElement('canvas'); clearPx.width=clearPx.height=1; } return clearPx; };
  const bare=(x0,y0,s)=>!state.map.terrainLayers.some(L=>isOver(L) && L.visible!==false && (!L.mask || L.mask.rectState(Math.floor(x0*L.mask.s),Math.floor(y0*L.mask.s),Math.ceil((x0+s)*L.mask.s),Math.ceil((y0+s)*L.mask.s))!=='empty'));
  function chunk(lv,cx,cy,over){
    const key=`${over?'o':''}${lv}|${cx}|${cy}`; const hit=lru(comp,key); if(hit && !hit.stale) return hit.cv;
    const s=chW(lv), k=1<<lv, mw=mapPxW(), mh=mapPxH(), x0=cx*s, y0=cy*s;
    const cvs= over && bare(x0,y0,s)? clear() : renderRegion(x0,y0,Math.min(s,mw-x0)/k,Math.min(s,mh-y0)/k,k,over? {over:true} : {lhKey:[lv,cx,cy]});
    if(cvs) put(comp,key,cvs,false); return cvs;
  }
  function draw(ctx, W, H, over){
    checkMap(); if(!useChunks(cam.zoom)) return false;
    const lv=levelFor(cam.zoom), s=chW(lv), mw=mapPxW(), mh=mapPxH();
    const pre=over?'o':'';
    if(!over && terrainCanvas.width>0) ctx.drawImage(terrainCanvas, w2sX(0), w2sY(0), mw*cam.zoom, mh*cam.zoom);   // backdrop
    const wx0=Math.max(0,s2wX(0)), wy0=Math.max(0,s2wY(0)), wx1=Math.min(mw,s2wX(W)), wy1=Math.min(mh,s2wY(H));
    if(wx1<=wx0||wy1<=wy0) return true;
    const cx0=Math.floor(wx0/s), cy0=Math.floor(wy0/s), cx1=Math.floor((wx1-1)/s), cy1=Math.floor((wy1-1)/s);
    const deadline=performance.now()+14; let pending=false;
    const ccx=(cx0+cx1)/2, ccy=(cy0+cy1)/2, list=[];
    for(let cy=cy0;cy<=cy1;cy++) for(let cx=cx0;cx<=cx1;cx++){ const e=comp.get(`${pre}${lv}|${cx}|${cy}`); list.push([cx,cy,(cx-ccx)**2+(cy-ccy)**2-(e&&e.stale?1e9:0)]); }
    list.sort((a,b)=>a[2]-b[2]);                                   // stale chunks first, then centre-out
    for(const [cx,cy] of list){
      const e=lru(comp,`${pre}${lv}|${cx}|${cy}`); let cv=e&&e.cv;
      if(!e || e.stale){ if(performance.now()<deadline){ const n=chunk(lv,cx,cy,over); if(n) cv=n; else pending=true; } else pending=true; }
      if(!cv && !over) continue;
      const x0=cx*s, y0=cy*s, x1=Math.min(mw,x0+s), y1=Math.min(mh,y0+s);
      const sx0=Math.round(w2sX(x0)), sy0=Math.round(w2sY(y0)), sx1=Math.round(w2sX(x1)), sy1=Math.round(w2sY(y1));
      // over the objects there is no blurred copy below (its edges would show): only while the piece is not ready
      if(!cv){ const q=maskDims().s; if(overCanvas.width>0) ctx.drawImage(overCanvas, x0*q,y0*q, (x1-x0)*q,(y1-y0)*q, sx0,sy0, sx1-sx0, sy1-sy0); continue; }
      ctx.drawImage(cv, 0,0, cv.width,cv.height, sx0,sy0, sx1-sx0, sy1-sy0);
    }
    if(pending) requestAnimationFrame(markDirty);
    return true;
  }
  // full-resolution terrain into ctx (export), 512-px strips, nothing cached
  async function exportInto(ctx, onProgress, over){
    for(const L of state.map.terrainLayers) if(L.kind==='lhground' && !L._tex) await LHG_ensure(L);
    for(const L of state.map.terrainLayers) if(L.kind==='ietiles' && !L._ready){ const p=IET_ensure(L); if(p) await p; }
    for(const L of state.map.terrainLayers) if(L.kind==='toeeground' && !L._ready){ const p=TOEE_ensure(L); if(p) await p; }
    for(const L of state.map.terrainLayers) if(L.kind==='nwnground' && !L._ready){ const p=NWN_ensure(L); if(p) await p; }
    const mw=mapPxW(), mh=mapPxH(), S=512, n=Math.ceil(mw/S)*Math.ceil(mh/S); let i=0;
    for(let y=0;y<mh;y+=S) for(let x=0;x<mw;x+=S){
      const cvs=renderRegion(x,y,Math.min(S,mw-x),Math.min(S,mh-y),1,over? {over:true} : {}); if(cvs) ctx.drawImage(cvs,x,y);
      if(onProgress) onProgress(++i/n); await new Promise(r=>setTimeout(r,0));
    }
  }
  return { draw, invalidateAll, invalidateRect, clearAll, dropLayer, renderRegion, exportInto, levelFor, useChunks };
})();
// load a ground layer's textures once, then refresh everything that shows it
function LHG_ensure(L){
  if(L._loading) return L._loading;
  L._loading=LHG.ensureTextures(L, state.files).then(missing=>{
    L._missing=missing; TV.dropLayer(L); compositeTerrain(); renderMinimap(); renderTerrList(); markDirty();
    return missing;
  });
  return L._loading;
}
