"use strict";
/* ============================================================ IE TILE GROUND (terrain layer kind 'ietiles')
   The picture of an Infinity Engine area, drawn from its own tiles: WED overlay 0 (64×64 tiles),
   the TIS tileset (EE: PVRZ pages; classic: palette tiles packed here into 1024×1024 pages) and the
   water/lava overlays under the cells that let them show through. Doors show their open or closed
   tiles like the engine: state = open ? !closedIndex : closedIndex → 1 = secondary tile. */
const IETILES = (()=>{
  // where a layer's files come from: the BG game (IERES) or Planescape: Torment (PSTRES, L.src='pst')
  const resOf=L=> L && L.src==='pst' && typeof PSTRES!=='undefined' ? PSTRES : IERES;
  /* ---------- tilesets: tile i → {page,x,y}; pages → canvas (made on first use) */
  function tileset(name, tisBytes, R){
    const T=IEF.parseTis(tisBytes);
    const ts={ name, n:T.n, pvrz:T.pvrz, pages:new Map(), loading:new Map(), R:R||IERES };
    if(T.pvrz){ ts.loc=i=>{ const t=T.tile(i); return t.page<0? null : t; }; }
    else { ts.loc=i=> i<T.n ? {page:(i>>8), x:(i&15)*64, y:((i>>4)&15)*64} : null;
      ts.palPage=p=>{ const cv=document.createElement('canvas'); cv.width=cv.height=1024; const c=cv.getContext('2d'), im=c.createImageData(1024,1024), d=im.data;
        for(let k=0;k<256;k++){ const i=p*256+k; if(i>=T.n) break; const {pal,px}=T.tile(i), ox=(k&15)*64, oy=(k>>4)*64;
          for(let y=0;y<64;y++) for(let x=0;x<64;x++){ const v=px[y*64+x], q=((oy+y)*1024+ox+x)*4, b=pal[v*4], g=pal[v*4+1], r=pal[v*4+2];
            d[q]=r; d[q+1]=g; d[q+2]=b; d[q+3]=(r===0&&g===255&&b===0)?0:255; } }
        c.putImageData(im,0,0); return cv; }; }
    return ts;
  }
  async function loadPage(ts,p){
    if(ts.pages.has(p)) return ts.pages.get(p);
    if(ts.loading.has(p)) return ts.loading.get(p);
    const job=(async()=>{
      let cv=null;
      try{
        if(ts.palPage) cv=ts.palPage(p);
        else { const b=await ts.R.get(IEF.pvrzName(ts.name,p),'PVRZ');
          if(b){ const P=await IEF.parsePvrz(b); cv=document.createElement('canvas'); cv.width=P.w; cv.height=P.h;
            const c=cv.getContext('2d'), im=c.createImageData(P.w,P.h); im.data.set(P.rgba); c.putImageData(im,0,0); } }
      }catch(e){ console.warn('IE page',ts.name,p,e); }
      ts.pages.set(p,cv); ts.loading.delete(p); return cv;
    })();
    ts.loading.set(p,job); return job;
  }

  // decoded tilesets are shared between maps (same game folder): the last few stay in memory
  const CACHE=new Map(); const KEEP=3;
  async function cachedTileset(name, R){
    R=R||IERES; const key=(R===IERES?'':'pst')+R.gen+'|'+name; let ts=CACHE.get(key);
    if(ts){ CACHE.delete(key); CACHE.set(key,ts); return ts; }
    const b=await R.get(name,'TIS'); if(!b) return null;
    ts=tileset(name,b,R); CACHE.set(key,ts);
    let big=0; for(const k of [...CACHE.keys()].reverse()){ const t=CACHE.get(k); if(t.n>64 && ++big>KEEP) CACHE.delete(k); }   // water sets are tiny: kept
    return ts;
  }
  /* ---------- the layer */
  // wed: parsed WED · doorsOpen: Map WED door name → open? (from the ARE)
  function cellTiles(wed, doorsOpen){
    const ov=wed.overlays[0], n=ov.w*ov.h, prim=new Int32Array(n), alt=new Int32Array(n), wmask=new Uint8Array(n), door=new Int16Array(n).fill(-1);
    const frames={};                                                     // animated cells (several tiles in turn): kept for saving
    for(let i=0;i<n;i++){ const c=ov.cells[i]; prim[i]=wed.lookup(ov,c.start); alt[i]=c.alt; wmask[i]=c.mask;
      if(c.count>1){ const f=[]; for(let k=0;k<c.count;k++) f.push(wed.lookup(ov,c.start+k)); frames[i]=f; } }
    wed.doors.forEach((d,di)=>{ for(const c of d.cells) if(c<n) door[c]=di; });
    const doors=wed.doors.map(d=>({name:d.name, closedIndex:d.closed?1:0, open: doorsOpen&&doorsOpen.has(d.name) ? doorsOpen.get(d.name) : !d.closed}));
    const subs=wed.overlays.slice(1).map(o=> o.tis && o.w ? {tis:o.tis, tile: o.cells.length? wed.lookup(o,o.cells[0].start) : 0} : null);
    return {w:ov.w, h:ov.h, tis:ov.tis, prim, alt, wmask, door, doors, subs, frames};   // wmask: NOT 'mask' (terrain layers use L.mask for paint masks)
  }
  async function create(res, wed, doorsOpen, src){
    const C=cellTiles(wed, doorsOpen);
    const L={ kind:'ietiles', name:(src==='pst'?'🌀 ':'🏰 ')+res, res, opacity:1, visible:true, blend:'source-over', locked:false, ...C };
    if(src) L.src=src;
    await ensure(L);
    return L;
  }
  // tilesets of the layer (base + water overlays) and every page they use, loaded once
  async function ensure(L, onProgress){
    if(L._ready) return L._missing||0;
    if(L._loading) return L._loading;
    L._loading=(async()=>{
      L._ts=[]; let missing=0; const R=resOf(L);
      L._ts[0]=await cachedTileset(L.tis, R); if(!L._ts[0]) throw new Error((state.lang==='en'?'Tileset not found: ':'No encuentro el tileset ')+L.tis+'.TIS');
      if(L.baseN==null) L.baseN=L._ts[0].n;                       // tiles from baseN on are new ones made in the editor (L.extra)
      if(!L.extra) L.extra=[];
      if(L.extraSrc){ const src=L.extraSrc; L.extraSrc=null; L.extra=await Promise.all(src.map(u=>new Promise(res=>{ const im=new Image(); im.onload=()=>{ const c=document.createElement('canvas'); c.width=c.height=64; c.getContext('2d').drawImage(im,0,0); res(c); }; im.onerror=()=>res(blankTile()); im.src=u; }))); }
      for(let k=0;k<L.subs.length;k++){ const s=L.subs[k]; if(!s) continue; const t=await cachedTileset(s.tis, R); if(t) L._ts[k+1]=t; else missing++; }
      const need=new Set(); const n=L.w*L.h;
      for(let i=0;i<n;i++){ for(const ti of [L.prim[i], L.alt[i]]){ if(ti<0 || ti>=L.baseN) continue; const l=L._ts[0].loc(ti); if(l) need.add(l.page); } }
      const list=[...need]; let done=0;
      for(const p of list){ const cv=await loadPage(L._ts[0],p); if(!cv) missing++; done++; if(onProgress) onProgress(done/list.length); }
      for(let k=1;k<L._ts.length;k++){ const ts=L._ts[k]; if(!ts) continue; const l=ts.loc(L.subs[k-1].tile); if(l) await loadPage(ts,l.page); }
      L._missing=missing; L._ready=true; L._ver=(L._ver||0)+1; return missing;
    })();
    try{ return await L._loading; } finally { L._loading=null; }
  }
  const tileOf=(L,i)=>{ const d=L.door[i]; if(d>=0 && L.alt[i]>=0){ const D=L.doors[d]; const st= D.open ? 1-D.closedIndex : D.closedIndex; if(st===1) return L.alt[i]; } return L.prim[i]; };
  function drawTile(c, ts, ti, dx, dy, L){
    if(!ts || ti<0) return;
    if(L && ti>=L.baseN){ const e=L.extra[ti-L.baseN]; if(e) c.drawImage(e, dx, dy); return; }
    const l=ts.loc(ti); if(!l) return; const pg=ts.pages.get(l.page); if(!pg) return;
    c.drawImage(pg, l.x, l.y, 64, 64, dx, dy, 64, 64);
  }
  const blankTile=()=>{ const c=document.createElement('canvas'); c.width=c.height=64; return c; };
  // a 64×64 picture of tile ti (loads its page if needed) — for the inspector and the tile browser
  async function tileCanvas(L, ti){
    const c=blankTile(); if(ti==null || ti<0 || !L._ts || !L._ts[0]) return c;
    if(ti>=L.baseN){ const e=L.extra[ti-L.baseN]; if(e) c.getContext('2d').drawImage(e,0,0); return c; }
    const ts=L._ts[0], l=ts.loc(ti); if(!l) return c; await loadPage(ts,l.page); drawTile(c.getContext('2d'), ts, ti, 0, 0, L); return c;
  }
  // a new tile made in the editor (imported picture); returns its index
  function addExtra(L, canvas){ if(!L.extra) L.extra=[]; L.extra.push(canvas); return L.baseN + L.extra.length - 1; }
  const tileCount=L=> (L.baseN||0) + (L.extra? L.extra.length : 0);
  function changed(L){ L._ver=(L._ver||0)+1; TV.dropLayer(L); }
  // water / lava tilesets of the WED overlays 1-4
  function setSub(L, k, tis){ L.subs[k]= tis ? {tis:String(tis).toUpperCase(), tile:0} : null; L._ready=false; L._ts=null; }
  // world rect (x0,y0) of ow×oh output px at k world px per output px
  function toCanvas(L, x0,y0,ow,oh,k){
    const cv=document.createElement('canvas'); cv.width=ow; cv.height=oh;
    if(!L._ready) return cv;
    const c=cv.getContext('2d'); c.imageSmoothingEnabled=true; c.setTransform(1/k,0,0,1/k,-x0/k,-y0/k);
    const tx0=Math.max(0,Math.floor(x0/64)), ty0=Math.max(0,Math.floor(y0/64)), tx1=Math.min(L.w-1,Math.floor((x0+ow*k-1)/64)), ty1=Math.min(L.h-1,Math.floor((y0+oh*k-1)/64));
    const base=L._ts[0];
    for(let ty=ty0;ty<=ty1;ty++) for(let tx=tx0;tx<=tx1;tx++){ const i=ty*L.w+tx, X=tx*64, Y=ty*64;
      const m=L.wmask[i]; if(m) for(let b=1;b<=4;b++) if(m&(1<<b) && L.subs[b-1] && L._ts[b]) drawTile(c, L._ts[b], L.subs[b-1].tile, X, Y);
      drawTile(c, base, tileOf(L,i), X, Y, L); }
    return cv;
  }
  function setDoor(L, name, open){ const D=L.doors.find(d=>d.name===name); if(!D || D.open===open) return false; D.open=open; L._ver=(L._ver||0)+1; return true; }

  /* ---------- persistence: the map keeps the cells; the pictures come from the game again */
  const b64=u=>{ const v=new Uint8Array(u.buffer,u.byteOffset,u.byteLength); let s=''; for(let i=0;i<v.length;i+=32768) s+=String.fromCharCode.apply(null,v.subarray(i,i+32768)); return btoa(s); };
  const unb64=(s,T)=>{ const t=atob(s||''), u=new Uint8Array(t.length); for(let i=0;i<t.length;i++) u[i]=t.charCodeAt(i); return new T(u.buffer); };
  function serialize(L){ return { kind:'ietiles', src:L.src||undefined, id:L.id, name:L.name, res:L.res, opacity:L.opacity, visible:L.visible!==false, blend:L.blend||'source-over', locked:!!L.locked,
    w:L.w, h:L.h, tis:L.tis, dayTis:L.dayTis||null, baseN:L.baseN, prim:b64(L.prim), alt:b64(L.alt), wmask:b64(L.wmask), door:b64(L.door), doors:L.doors, subs:L.subs, frames:L.frames||{},
    extra:(L.extra||[]).map(c=>c.toDataURL('image/png')).concat(L.extraSrc||[]) }; }
  function deserialize(d){ return { kind:'ietiles', src:d.src||undefined, id:d.id, name:d.name, res:d.res, opacity:d.opacity==null?1:d.opacity, visible:d.visible!==false, blend:d.blend||'source-over', locked:!!d.locked,
    w:d.w, h:d.h, tis:d.tis, dayTis:d.dayTis||undefined, baseN:d.baseN, prim:unb64(d.prim,Int32Array), alt:unb64(d.alt,Int32Array), wmask:unb64(d.wmask,Uint8Array), door:unb64(d.door,Int16Array), doors:d.doors||[], subs:d.subs||[], frames:d.frames||{},
    extra:[], extraSrc:(d.extra&&d.extra.length)? d.extra : null }; }
  return { create, ensure, toCanvas, setDoor, serialize, deserialize, cellTiles, tileset, tileCanvas, addExtra, tileCount, changed, setSub, tileOf, resOf };
})();
// load a tile ground's pages once, then refresh everything that shows it
function IET_ensure(L){
  if(L._ready || L._pend) return L._pend;
  if(!IETILES.resOf(L).loaded){ if(!L._warned){ L._warned=true; const en=state.lang==='en';
    toast(L.src==='pst' ? (en?'🌀 Load Planescape: Torment (its game folder or the exported one) to see this area\'s tiles':'🌀 Carga Planescape: Torment (la carpeta del juego o la exportada) para ver los tiles de esta área')
      : (en?'🏰 Load the game folder (or the exported one) to see this area\'s tiles':'🏰 Carga la carpeta del juego (o la exportada) para ver los tiles de esta área'),true); } return null; }
  L._pend=IETILES.ensure(L).then(miss=>{ L._pend=null; TV.dropLayer(L); compositeTerrain(); renderMinimap(); renderTerrList(); markDirty(); return miss; })
    .catch(e=>{ L._pend=null; L._ready=false; console.error(e); toast('⚠ '+(e&&e.message||e),true); });
  return L._pend;
}
if(typeof module!=='undefined') module.exports=IETILES;
