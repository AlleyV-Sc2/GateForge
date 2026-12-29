"use strict";
/* ===================== TERRAIN v2: layers, blend modes, full-resolution masks =====================
   Every terrain layer = a colour source (repeating texture with its own scale/rotation/offset
   and colour adjustments · a flat colour · the imported Lionheart ground) × a full-resolution
   coverage mask (terrain/masks.js), composited bottom→top with a blend mode and opacity over
   the map's background colour. The screen, the minimap and the PNG/TIS export all use the
   SAME renderer (terrain_view.js) → what you see is exactly what gets exported, always opaque.
   A painted layer can also go OVER the objects (L.over, v14.4): to cover what is left over of a picture, for instance
   in black. Those layers are kept at the end of the list and drawn in a pass of their own, after the objects. */
const terrainCanvas = document.createElement('canvas');      // low-res composite (minimap, far zoom)
const overCanvas = document.createElement('canvas');         // the same for the layers that go over the objects
let terrDirty=false, terrDirtyRect=null, brushWX=null, brushWY=null, lastPaint=null;
const LOWCAP=1024;
const BLEND_MODES=[
  ['source-over','Normal','Normal'],['multiply','Multiplicar','Multiply'],['screen','Trama','Screen'],['overlay','Superponer','Overlay'],
  ['soft-light','Luz suave','Soft light'],['hard-light','Luz fuerte','Hard light'],['darken','Oscurecer','Darken'],['lighten','Aclarar','Lighten'],
  ['color-dodge','Sobreexponer','Color dodge'],['color-burn','Subexponer','Color burn'],['difference','Diferencia','Difference'],
  ['hue','Tono','Hue'],['saturation','Saturación','Saturation'],['color','Color','Color'],['luminosity','Luminosidad','Luminosity']];
const ADJ0={bri:0,con:0,sat:0,hue:0,tint:'#c08040',tintAmt:0};
const TEX0={scale:1,rot:0,ox:0,oy:0};

// legacy name: the low-res composite size/scale
function maskDims(mp){ mp=mp||state.map; const W=mapPxW(mp), H=mapPxH(mp); const s=Math.min(1, LOWCAP/Math.max(W,H,1)); return { w:Math.max(1,Math.round(W*s)), h:Math.max(1,Math.round(H*s)), s }; }
function makeMaskCanvas(){ const {w,h}=maskDims(); const c=document.createElement('canvas'); c.width=w; c.height=h; return c; }
function texLabel(key){ if(!key) return 'Capa'; return key.replace(/\\/g,'/').split('/').pop().replace(/\.[^.]+$/,''); }
function activeTerrLayer(){ return state.map.terrainLayers.find(L=>L.id===state.map.activeTerr) || null; }
// the ground (what is under the objects) and the layers painted over the objects
const isOver=L=>!!(L && L.over && L.kind==null && L.type!=='curb');
const hasGround=m=>((m||state.map).terrainLayers||[]).some(L=>!isOver(L));
const hasOver=m=>((m||state.map).terrainLayers||[]).some(isOver);
function sortOver(m){ const a=(m||state.map).terrainLayers, s=a.filter(L=>!isOver(L)).concat(a.filter(isOver)); for(let i=0;i<s.length;i++) a[i]=s[i]; }
function isPaintable(L){ return !!(L && L.mask && L.kind!=='lhground'); }

function newTerrLayer(type, o){
  o=o||{}; const m=state.map;
  const L={ id:m.nextTerrId++, type, name:o.name||(type==='color'?t('tl_color'):texLabel(o.texKey)), visible:true, locked:false,
    opacity:1, blend:'source-over', texKey:o.texKey||null, tex:{...TEX0}, adj:{...ADJ0}, color:o.color||'#6b5a3e',
    mask:TiledMask.forMap(m) };
  // the first layer of a map starts FULL (an opaque base) — no holes, nothing dark in the export
  if(o.over) L.over=true;
  if(o.full || (!o.over && !hasGround(m))) L.mask.fill(255);
  return L;
}
function addTerrLayer(key, o){
  if(!key){ toast(t('t_needTex'),true); return null; }
  terrUndoPush({kind:'lorder', before:state.map.terrainLayers.slice(), active:state.map.activeTerr});
  const L=newTerrLayer('texture',{...o,texKey:key}); insertTerrLayer(L); return L;
}
function addColorLayer(){ terrUndoPush({kind:'lorder', before:state.map.terrainLayers.slice(), active:state.map.activeTerr});
  const L=newTerrLayer('color',{}); insertTerrLayer(L); return L; }
// a black layer over the objects, empty and ready to paint: to cover what is left over
function addCoverLayer(){ terrUndoPush({kind:'lorder', before:state.map.terrainLayers.slice(), active:state.map.activeTerr});
  const en=state.lang==='en', L=newTerrLayer('color',{over:true, color:'#000000', name:en?'Cover (over)':'Tapar (por encima)'}); state.map.activeTerr=null; insertTerrLayer(L);
  if(state.mode!=='paint') setMode('paint'); PAINT.solid();
  toast('⬛ '+(en?'Paint in black over the pieces · F: click the corners of a shape and it is filled · E: eraser':'Pinta de negro por encima de las piezas · F: marca las esquinas de una forma y se rellena · E: borrador')); return L; }
function insertTerrLayer(L){
  const a=state.map.terrainLayers, i=a.findIndex(x=>x.id===state.map.activeTerr);
  if(i>=0) a.splice(i+1,0,L); else a.push(L);
  sortOver();
  state.map.activeTerr=L.id; compositeTerrain(); renderTerrList(); markDirty(); renderMinimap();
}
function duplicateTerrLayer(){
  const L=activeTerrLayer();
  if(L && L.type==='curb'){ terrUndoPush({kind:'lorder', before:state.map.terrainLayers.slice(), active:state.map.activeTerr}); insertTerrLayer(CURB.clone(L)); return; }
  if(!L || !L.mask) return;
  terrUndoPush({kind:'lorder', before:state.map.terrainLayers.slice(), active:state.map.activeTerr});
  const D={...L, id:state.map.nextTerrId++, name:L.name+' ©', tex:{...L.tex}, adj:{...L.adj}, mask:Object.assign(Object.create(TiledMask.prototype), L.mask, {t:L.mask.t.map(a=>a instanceof Uint8Array?a.slice():a)})};
  delete D._texCv; insertTerrLayer(D);
}
function delTerr(id){
  const a=state.map.terrainLayers, i=a.findIndex(L=>L.id===id); if(i<0) return;
  terrUndoPush({kind:'lorder', before:a.slice(), active:state.map.activeTerr});
  if(a[i].kind==='lhground'||a[i].kind==='ietiles'||a[i].kind==='toeeground'||a[i].kind==='nwnground') TV.dropLayer(a[i]);
  a.splice(i,1); if(state.map.activeTerr===id) state.map.activeTerr=a.length?a[Math.min(i,a.length-1)].id:null;
  compositeTerrain(); markDirty(); renderMinimap(); renderTerrList();
}
function moveTerrTo(id, newIdx){
  const a=state.map.terrainLayers, i=a.findIndex(L=>L.id===id); if(i<0) return;
  terrUndoPush({kind:'lorder', before:a.slice(), active:state.map.activeTerr});
  const [L]=a.splice(i,1); a.splice(Math.max(0,Math.min(a.length,newIdx)),0,L); sortOver();
  compositeTerrain(); markDirty(); renderMinimap(); renderTerrList();
}

/* ---------- colour sources */
const _adjKey=L=>JSON.stringify([L.texKey,L.adj]);
function adjFilter(adj){
  if(!adj) return 'none'; const f=[];
  if(adj.bri) f.push(`brightness(${(1+adj.bri).toFixed(3)})`); if(adj.con) f.push(`contrast(${(1+adj.con).toFixed(3)})`);
  if(adj.sat) f.push(`saturate(${(1+adj.sat).toFixed(3)})`); if(adj.hue) f.push(`hue-rotate(${adj.hue|0}deg)`);
  return f.length?f.join(' '):'none';
}
// texture with the layer's colour adjustments baked in (cached; the pattern is built from it)
function layerTexCanvas(L){
  const img=getImage(L.texKey); if(!img) return null;
  if(L._texCv && L._texCvKey===_adjKey(L) && L._texCvSrc===img) return L._texCv;
  const w=img.naturalWidth||img.width, h=img.naturalHeight||img.height;
  const cv=document.createElement('canvas'); cv.width=w; cv.height=h; const c=cv.getContext('2d');
  c.filter=adjFilter(L.adj); c.drawImage(img,0,0); c.filter='none';
  if(L.adj && L.adj.tintAmt>0){ c.globalCompositeOperation='color'; c.globalAlpha=L.adj.tintAmt; c.fillStyle=L.adj.tint; c.fillRect(0,0,w,h); c.globalAlpha=1; c.globalCompositeOperation='source-over'; }
  L._texCv=cv; L._texCvKey=_adjKey(L); L._texCvSrc=img; return cv;
}

/* ---------- low-res composite (minimap / zoomed-out view) via the shared renderer */
function compositeTerrainLow(rect){
  const {w,h,s}=maskDims();
  if(terrainCanvas.width!==w||terrainCanvas.height!==h){ terrainCanvas.width=w; terrainCanvas.height=h; rect=null; }
  if(hasOver() && (overCanvas.width!==w||overCanvas.height!==h)){ overCanvas.width=w; overCanvas.height=h; rect=null; }
  const tc=terrainCanvas.getContext('2d');
  if(!state.map.terrainLayers.length){ tc.fillStyle=state.map.bgColor||'#000'; tc.fillRect(0,0,w,h); return; }
  let x0=0,y0=0,x1=w,y1=h;
  if(rect){ x0=Math.max(0,Math.floor(rect[0]*s)-1); y0=Math.max(0,Math.floor(rect[1]*s)-1); x1=Math.min(w,Math.ceil(rect[2]*s)+1); y1=Math.min(h,Math.ceil(rect[3]*s)+1); if(x1<=x0||y1<=y0) return; }
  const k=1/s, full=!rect, cvs=TV.renderRegion(x0*k, y0*k, (x1-x0), (y1-y0), k, full ? {allowPending:true, cacheKey:`low${w}x${h}`, lhKey:['low',w,h]} : {allowPending:true});
  if(cvs) tc.drawImage(cvs, x0, y0);
  if(hasOver()){ const o=TV.renderRegion(x0*k, y0*k, (x1-x0), (y1-y0), k, full ? {over:true, allowPending:true, cacheKey:`low${w}x${h}`} : {over:true, allowPending:true}), oc=overCanvas.getContext('2d'); oc.clearRect(x0,y0,x1-x0,y1-y0); if(o) oc.drawImage(o, x0, y0); }
  if(typeof LUZ!=='undefined') LUZ.groundDrawn();
}
function compositeTerrain(){ compositeTerrainLow(); if(typeof TV!=='undefined') TV.invalidateAll(); refreshTerrThumbs(); }
function markTerrDirty(x0,y0,x1,y1){ const r=terrDirtyRect; terrDirtyRect= r? [Math.min(r[0],x0),Math.min(r[1],y0),Math.max(r[2],x1),Math.max(r[3],y1)] : [x0,y0,x1,y1]; TV.invalidateRect(x0,y0,x1,y1); markDirty(); }
function flushTerrDirty(){ if(terrDirty){ terrDirty=false; terrDirtyRect=null; compositeTerrain(); renderMinimap(); return; }
  if(terrDirtyRect){ const r=terrDirtyRect; terrDirtyRect=null; compositeTerrainLow(r); } }
function renderTerrLayer(L){ if(L && L.kind==='lhground' && !L._tex) LHG_ensure(L); }      // kept for older call sites
function requestComposite(){ terrDirty=true; markDirty(); }     // coalesced: done once per frame by the render loop
function rebuildAllTerr(){ compositeTerrain(); markDirty(); renderMinimap(); }
function onTexLoaded(key){ if(state.map.terrainLayers.some(L=>L.texKey===key)){ compositeTerrain(); markDirty(); renderMinimap(); } }

/* ---------- undo for terrain: mask tiles, layer order, layer properties */
let _terrUndoBytes=0;
function terrUndoPush(e){
  state.undo.push(e); state.redo.length=0;
  if(e.kind==='mask') for(const a of e.snap.values()) _terrUndoBytes+= a instanceof Uint8Array ? a.length : 8;
  while(state.undo.length>120 || _terrUndoBytes>320e6){ const x=state.undo.shift(); if(x && x.kind==='mask') for(const a of x.snap.values()) _terrUndoBytes-= a instanceof Uint8Array ? a.length : 8; if(!x) break; }
}
function pushTerrUndo(L){ if(isPaintable(L)) terrUndoPush({kind:'mask', layerId:L.id, snap:L.mask.snapAll()}); }   // whole-mask ops
function tileRect(mask, idxs){ let x0=1e9,y0=1e9,x1=-1,y1=-1; for(const i of idxs){ const tx=i%mask.tw, ty=(i/mask.tw)|0; x0=Math.min(x0,tx); y0=Math.min(y0,ty); x1=Math.max(x1,tx); y1=Math.max(y1,ty); }
  return [x0*MASK_TS/mask.s, y0*MASK_TS/mask.s, (x1+1)*MASK_TS/mask.s, (y1+1)*MASK_TS/mask.s]; }
// applies an undo/redo entry, returns its inverse (null if not a terrain entry)
function terrUndoApply(e){
  const m=state.map;
  if(e.kind==='mask'){ const L=m.terrainLayers.find(x=>x.id===e.layerId); if(!L||!L.mask) return null;
    const back=L.mask.swap(e.snap); const r=tileRect(L.mask, e.snap.keys()); markTerrDirty(...r); refreshTerrThumbs(); return {kind:'mask', layerId:e.layerId, snap:back}; }
  if(e.kind==='lorder'){ const inv={kind:'lorder', before:m.terrainLayers.slice(), active:m.activeTerr};
    m.terrainLayers=e.before.slice(); m.activeTerr=e.active; compositeTerrain(); renderTerrList(); markDirty(); renderMinimap(); return inv; }
  if(e.kind==='lprops'){ const L=m.terrainLayers.find(x=>x.id===e.layerId); if(!L) return null;
    const inv={kind:'lprops', layerId:e.layerId, props:snapProps(L)}; Object.assign(L, JSON.parse(JSON.stringify(e.props))); if('over' in inv.props && !('over' in e.props)) delete L.over; sortOver(m); delete L._texCv; delete L._geo;
    compositeTerrain(); renderTerrList(); markDirty(); renderMinimap(); return inv; }
  if(e.kind==='area') return AREA.undoApply(e);
  if(e.kind==='luz') return LUZ.undoApply(e);                          // 💡 the light of the map
  if(e.kind==='nwnown') return (typeof NWNBUILD!=='undefined') ? NWNBUILD.undoApply(e) : null;   // 🧱 the tiles of a map made with a tileset
  if(e.kind==='view') return (typeof NWNI!=='undefined') ? NWNI.undoApply(e) : null;           // 🎥 the view of the NWN rooms
  if(e.kind==='iearea') return (typeof IEAREA!=='undefined') ? IEAREA.undoApply(e) : null;
  if(e.kind==='crop') return (typeof CROP!=='undefined') ? CROP.undoApply(e) : null;           // ✂ the whole map before / after the cut
  if(e.kind==='terr') return null;                                // pre-v18 entries: obsolete
  return null;
}
const PROPKEYS=['over','name','visible','locked','opacity','blend','texKey','tex','adj','color','curb','curbs'];
function snapProps(L){ const o={}; for(const k of PROPKEYS) if(L[k]!==undefined) o[k]=JSON.parse(JSON.stringify(L[k])); return o; }
// coalesce slider drags into one undo step per layer/property burst
let _propUndoT=0, _propUndoId=null;
function propUndo(L){ const now=performance.now(); if(_propUndoId===L.id && now-_propUndoT<900){ _propUndoT=now; return; } _propUndoId=L.id; _propUndoT=now; terrUndoPush({kind:'lprops', layerId:L.id, props:snapProps(L)}); }

/* ---------- layer commands (whole mask) */
function maskCommand(kind, arg){
  const L=activeTerrLayer(); if(!L){ toast(t('t_needLayer'),true); return; }
  if(!isPaintable(L)){ toast(t('z_noPaint'),true); return; }
  if(L.locked){ toast(t('tl_locked'),true); return; }
  if(kind==='blur'){ const snap=L.mask.blur(arg*L.mask.s); terrUndoPush({kind:'mask', layerId:L.id, snap}); }
  else {
    pushTerrUndo(L);
    if(kind==='fill') L.mask.fill(255); else if(kind==='clear') L.mask.fill(0); else if(kind==='invert') L.mask.invert();
    else if(kind==='noise') noiseMask(L.mask, arg);
  }
  compositeTerrain(); markDirty(); renderMinimap();
}
// procedural mask: fractal noise, 'scale' world px per feature, 'cover' 0..1 how much is filled, 'soft' edge width
function noiseMask(mask, o){
  const sc=Math.max(8,o.scale||220), cover=o.cover??0.5, soft=Math.max(0.01,o.soft??0.15), seed=(o.seed||1)*37.7;
  const th=1-cover;
  for(let ty=0;ty<mask.th;ty++) for(let tx=0;tx<mask.tw;tx++){ const a=new Uint8Array(MASK_TS2); let any=false, all=true;
    for(let y=0;y<256;y+=1){ const my=ty*256+y; if(my>=mask.H){ all=false; break; } const wy=my/mask.s;
      for(let x=0;x<256;x++){ const mx=tx*256+x; if(mx>=mask.W){ all=false; continue; } const wx=mx/mask.s;
        const n=NOISE.fbm(wx/sc+seed, wy/sc-seed, 5); let v=(n-th)/soft+0.5; v=v<0?0:v>1?1:v; const b=Math.round(v*255); a[(y<<8)|x]=b; if(b) any=true; if(b!==255) all=false; } }
    mask.t[ty*mask.tw+tx]= all?1 : any?a:0; }
  mask.ver++;
}

/* ---------- legacy terrain grid (v1/v2 maps) → layers */
function gridToLayers(m, grid, resolve){
  const byTex=new Map();
  for(let r=0;r<m.gridH;r++)for(let c=0;c<m.gridW;c++){ const k=resolve((grid&&grid[r]||[])[c]??null); if(!k)continue; if(!byTex.has(k))byTex.set(k,[]); byTex.get(k).push([c,r]); }
  for(const [key,cells] of byTex){ const L={id:m.nextTerrId++, type:'texture', texKey:key, name:texLabel(key), visible:true, locked:false, opacity:1, blend:'source-over', tex:{...TEX0}, adj:{...ADJ0}, color:'#6b5a3e', mask:TiledMask.forMap(m)};
    for(const [c,r] of cells) for(let y=Math.round(r*TILE*L.mask.s);y<Math.round((r+1)*TILE*L.mask.s)&&y<L.mask.H;y++) for(let x=Math.round(c*TILE*L.mask.s);x<Math.round((c+1)*TILE*L.mask.s)&&x<L.mask.W;x++) L.mask.arr((y>>8)*L.mask.tw+(x>>8))[((y&255)<<8)|(x&255)]=255;
    L.mask.compact(); m.terrainLayers.push(L); }
}

/* ===================== LAYERS PANEL ===================== */
function refreshTerrThumbs(){ document.querySelectorAll('canvas.tl-thumb, canvas.tl-mthumb').forEach(c=>{ const L=state.map.terrainLayers.find(x=>x.id===+c.dataset.id); if(L) drawLayerThumb(c,L,c.classList.contains('tl-mthumb')); }); }
function drawLayerThumb(c, L, maskThumb){
  const x=c.getContext('2d'); x.clearRect(0,0,c.width,c.height);
  if(maskThumb){ if(!L.mask) return; const W=mapPxW(), H=mapPxH(), k=Math.max(W/c.width,H/c.height); const a=new Uint8Array(c.width*c.height); L.mask.sampleAlpha(0,0,c.width,c.height,k,a);
    const im=x.createImageData(c.width,c.height); for(let i=0;i<a.length;i++){ im.data[i*4]=im.data[i*4+1]=im.data[i*4+2]=a[i]; im.data[i*4+3]=255; } x.putImageData(im,0,0); return; }
  if(L.kind==='lhground'||L.kind==='ietiles'||L.kind==='toeeground'||L.kind==='nwnground'){ if(terrainCanvas.width) x.drawImage(terrainCanvas,0,0,c.width,c.height); return; }
  if(L.type==='color'){ x.fillStyle=L.color; x.fillRect(0,0,c.width,c.height); return; }
  if(L.type==='curb'){ CURB.thumb(x,L); return; }
  const tc=layerTexCanvas(L); if(tc){ x.imageSmoothingEnabled=true; x.drawImage(tc,0,0,c.width,c.height); } else { x.fillStyle='#39414f'; x.fillRect(0,0,c.width,c.height); }
}
let _dragTerrId=null;
function renderTerrList(){
  const box=$('terrList'); if(!box) return; box.innerHTML='';
  const layers=state.map.terrainLayers;
  $('terrCount').textContent = layers.length ? (layers.length+' '+t(layers.length===1?'u_layer':'u_layers')) : '';
  if(!layers.length){ const e=document.createElement('div'); e.className='terr-empty'; e.textContent=t('terr_empty'); box.appendChild(e); renderTerrProps(); return; }
  fillTerrRows(box, layers);
  renderTerrProps();
}
// the rows, from the top one down; with layers over the objects, a line says where the objects are
function fillTerrRows(box, layers){
  const line=s=>{ const e=document.createElement('div'); e.className='tl-line'; e.textContent=s; box.appendChild(e); }, en=state.lang==='en'; let under=!hasOver();
  for(let i=layers.length-1;i>=0;i--){ if(!under && !isOver(layers[i])){ under=true; line(en?'— pieces and objects —':'— piezas y objetos —'); } box.appendChild(makeTerrRow(layers[i], i)); }
  if(!under) line(en?'— pieces and objects —':'— piezas y objetos —');
}
function makeTerrRow(L, idx){
  const row=document.createElement('div'); row.className='tl-row'; if(L.id===state.map.activeTerr) row.dataset.active='1'; if(L.visible===false) row.classList.add('hid');
  row.draggable=true;
  const isLh=L.kind==='lhground';
  const eye=document.createElement('span'); eye.className='tl-ic'+(L.visible===false?' off':''); eye.textContent='👁'; eye.title=t('tl_vis');
  eye.onclick=e=>{ e.stopPropagation(); terrUndoPush({kind:'lprops',layerId:L.id,props:snapProps(L)}); L.visible=L.visible===false; compositeTerrain(); markDirty(); renderMinimap(); renderTerrList(); };
  const lock=document.createElement('span'); lock.className='tl-ic'+(L.locked?'':' off'); lock.textContent= L.locked?'🔒':'🔓'; lock.title=t('tl_lock');
  lock.onclick=e=>{ e.stopPropagation(); L.locked=!L.locked; renderTerrList(); };
  const th=document.createElement('canvas'); th.className='tl-thumb'; th.width=30; th.height=30; th.dataset.id=L.id; drawLayerThumb(th,L,false);
  const mt=document.createElement('canvas'); mt.className='tl-mthumb'; mt.width=30; mt.height=30; mt.dataset.id=L.id; if(L.mask) drawLayerThumb(mt,L,true); else mt.style.visibility='hidden';
  const nm=document.createElement('div'); nm.className='tl-name'; nm.textContent=(isLh?'🗺 ':L.type==='color'?'🎨 ':L.type==='curb'?'🧱 ':'')+L.name; if(isOver(L)) row.classList.add('over');
  nm.title= L.own ? `Neverwinter Nights · ${L.own.set} · ${L.w}×${L.h} px` : L.kind==='nwnground' ? `Neverwinter Nights · ${L.module} · ${L.area} · ${L.w}×${L.h} px` : L.kind==='toeeground' ? `ToEE · ${L.map} · ${L.tw}×${L.th} × 256 px` : L.kind==='ietiles' ? `${L.res} · ${L.w}×${L.h} tiles · ${L.tis}.TIS${L._missing?(state.lang==='en'?` · ${L._missing} missing`:` · faltan ${L._missing}`):''}` : isLh ? t('z_groundTip',{n:L.texKeys.length,b:L.blending,m:L._missing?(state.lang==='en'?` · ${L._missing} missing`:` · faltan ${L._missing}`):''}) : L.name;
  nm.ondblclick=e=>{ e.stopPropagation(); nm.contentEditable='true'; nm.textContent=L.name; nm.focus(); document.getSelection().selectAllChildren(nm);
    const done=()=>{ nm.contentEditable='false'; const v=nm.textContent.trim(); if(v && v!==L.name){ terrUndoPush({kind:'lprops',layerId:L.id,props:snapProps(L)}); L.name=v; } renderTerrList(); };
    nm.onblur=done; nm.onkeydown=ev=>{ ev.stopPropagation(); if(ev.key==='Enter'){ ev.preventDefault(); nm.blur(); } if(ev.key==='Escape'){ nm.textContent=L.name; nm.blur(); } }; };
  const op=document.createElement('span'); op.className='tl-op'; op.textContent=Math.round((L.opacity??1)*100)+'%';
  const blendLbl=L.blend&&L.blend!=='source-over' ? (BLEND_MODES.find(b=>b[0]===L.blend)||[])[state.lang==='en'?2:1] : '';
  if(blendLbl){ op.textContent+=' · '+blendLbl; }
  row.append(eye,lock,th,mt,nm,op);
  row.onclick=()=>{ state.map.activeTerr=L.id; renderTerrList(); };
  row.ondragstart=e=>{ _dragTerrId=L.id; e.dataTransfer.effectAllowed='move'; e.dataTransfer.setData('text/plain',''); row.classList.add('dragging'); };
  row.ondragend=()=>{ _dragTerrId=null; row.classList.remove('dragging'); document.querySelectorAll('.tl-row').forEach(r=>r.classList.remove('dz-above','dz-below')); };
  row.ondragover=e=>{ if(_dragTerrId==null||_dragTerrId===L.id) return; e.preventDefault(); const r=row.getBoundingClientRect(), above=(e.clientY-r.top)<r.height/2;
    document.querySelectorAll('.tl-row').forEach(x=>x.classList.remove('dz-above','dz-below')); row.classList.add(above?'dz-above':'dz-below'); };
  row.ondrop=e=>{ if(_dragTerrId==null) return; e.preventDefault(); const r=row.getBoundingClientRect(), above=(e.clientY-r.top)<r.height/2;
    const a=state.map.terrainLayers, from=a.findIndex(x=>x.id===_dragTerrId); let to=a.findIndex(x=>x.id===L.id); if(above) to++; if(from<to) to--; moveTerrTo(_dragTerrId,to); };
  return row;
}
/* ---------- properties of the active layer + map settings */
function renderTerrProps(){
  const box=$('terrProps'); if(!box) return;
  const L=activeTerrLayer(), en=state.lang==='en';
  const sl=(id,lbl,min,max,step,val,fmt)=>`<label class="tp-row"><span>${lbl}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${val}"><output id="${id}V">${fmt?fmt(val):val}</output></label>`;
  let h='';
  if(L){
    h+=`<details class="tp" open><summary>${t('tp_layer')}</summary>
      <label class="tp-row"><span>${t('tp_blend')}</span><select id="tpBlend">${BLEND_MODES.map(b=>`<option value="${b[0]}" ${b[0]===(L.blend||'source-over')?'selected':''}>${en?b[2]:b[1]}</option>`).join('')}</select></label>
      ${sl('tpOp',t('tp_opacity'),0,100,1,Math.round((L.opacity??1)*100),v=>v+'%')}
      ${isPaintable(L)?`<label class="tp-row" title="${en?'To cover what is left over of the pieces, for instance in black. It also goes into the picture and the area':'Para tapar lo que sobra de las piezas, por ejemplo en negro. También sale en la imagen y en el área'}"><span style="flex:1">${en?'Over the pieces and objects':'Por encima de las piezas y objetos'}</span><input type="checkbox" id="tpOver" ${isOver(L)?'checked':''}></label>`:''}</details>`;
    if(L.own) h+=`<div class="tp-row"><button class="mini-btn" id="tpBuild" style="margin:6px 0">🧱 ${en?'Go on building this map':'Seguir montando este mapa'}</button></div>`;
    if(L.type==='texture'){
      h+=`<details class="tp" open><summary>${t('tp_tex')}</summary>
        <div class="tp-row"><span class="tp-tex" title="${esc(L.texKey||'')}">${esc(texLabel(L.texKey))}</span><button class="mini-btn" id="tpUseTex" title="${t('tp_usetex_t')}">↺ ${t('tp_usetex')}</button></div>
        ${sl('tpScale',t('tp_scale'),10,400,1,Math.round(L.tex.scale*100),v=>v+'%')}
        ${sl('tpRot',t('tp_rot'),-180,180,1,L.tex.rot,v=>v+'°')}
        ${sl('tpOx',t('tp_ox'),0,512,1,L.tex.ox,v=>v+' px')}
        ${sl('tpOy',t('tp_oy'),0,512,1,L.tex.oy,v=>v+' px')}</details>`;
    }
    if(L.type==='color') h+=`<details class="tp" open><summary>${t('tp_colorlayer')}</summary><label class="tp-row"><span>${t('tp_color')}</span><input type="color" id="tpColor" value="${L.color}"></label></details>`;
    if(L.type==='curb') h+=CURB.propsHtml(L);
    if(L.type!=='color' && L.type!=='curb'){
      const a=L.adj||ADJ0;
      h+=`<details class="tp" ${a.bri||a.con||a.sat||a.hue||a.tintAmt?'open':''}><summary>${t('tp_adj')}</summary>
        ${sl('tpBri',t('tp_bri'),-100,100,1,Math.round(a.bri*100))}${sl('tpCon',t('tp_con'),-100,100,1,Math.round(a.con*100))}
        ${sl('tpSat',t('tp_sat'),-100,100,1,Math.round(a.sat*100))}${sl('tpHue',t('tp_hue'),-180,180,1,a.hue,v=>v+'°')}
        <label class="tp-row"><span>${t('tp_tint')}</span><input type="color" id="tpTint" value="${a.tint}"><input type="range" id="tpTintAmt" min="0" max="100" value="${Math.round(a.tintAmt*100)}" style="flex:1"></label>
        <div class="tp-row"><button class="mini-btn" id="tpAdjReset">${t('tp_reset')}</button></div></details>`;
    }
    if(isPaintable(L)) h+=`<details class="tp"><summary>${t('tp_mask')}</summary>
      <div class="tp-btns"><button class="mini-btn" data-mc="fill">⬛ ${t('tp_fill')}</button><button class="mini-btn" data-mc="clear">⬜ ${t('tp_clear')}</button><button class="mini-btn" data-mc="invert">◑ ${t('tp_invert')}</button></div>
      <div class="tp-row"><span>${t('tp_blur')}</span><input type="number" id="tpBlurR" value="6" min="1" max="200" style="width:56px"> px <button class="mini-btn" data-mc="blur">${t('tp_apply')}</button></div>
      <div class="tp-sub">${t('tp_noise')}</div>
      ${sl('tpNsScale',t('tp_nscale'),20,1500,10,220,v=>v+' px')}${sl('tpNsCover',t('tp_ncover'),0,100,1,50,v=>v+'%')}${sl('tpNsSoft',t('tp_nsoft'),1,60,1,15,v=>v+'%')}
      <div class="tp-btns"><button class="mini-btn" data-mc="noise">🌫 ${t('tp_gen')}</button><button class="mini-btn" id="tpNsSeed">🎲</button></div></details>`;
  }
  h+=`<details class="tp" open><summary>${t('tp_map')}</summary>
    <label class="tp-row"><span>${t('tp_bg')}</span><input type="color" id="tpBg" value="${state.map.bgColor||'#000000'}"></label>
    ${DEV.panelHtml()}</details>`;
  box.innerHTML=h;
  // wiring
  const on=(id,ev,fn)=>{ const el=$(id); if(el) el[ev]=fn; };
  const live=(id,fn,fmt)=>on(id,'oninput',e=>{ const v=+e.target.value; const o=$(id+'V'); if(o) o.textContent=fmt?fmt(v):v; if(L) propUndo(L); fn(v); delete L._texCv; requestComposite(); renderTerrListRowsOnly(); });
  if(L){
    on('tpBlend','onchange',e=>{ terrUndoPush({kind:'lprops',layerId:L.id,props:snapProps(L)}); L.blend=e.target.value; compositeTerrain(); markDirty(); renderMinimap(); renderTerrList(); });
    live('tpOp',v=>L.opacity=v/100,v=>v+'%');
    on('tpBuild','onclick',()=>NWNBUILD.start(L));
    on('tpOver','onchange',e=>{ // a layer that fills the map (the first one does) would hide everything: over the pieces it starts empty
      if(e.target.checked && L.mask.isFull()){ pushTerrUndo(L); L.mask.fill(0); toast(en?'The layer starts empty: paint what you want to cover':'La capa empieza vacía: pinta lo que quieras tapar'); }
      terrUndoPush({kind:'lprops',layerId:L.id,props:snapProps(L)}); if(e.target.checked) L.over=true; else delete L.over; sortOver(); compositeTerrain(); markDirty(); renderMinimap(); renderTerrList(); });
    if(L.type==='texture'){
      live('tpScale',v=>L.tex.scale=v/100,v=>v+'%'); live('tpRot',v=>L.tex.rot=v,v=>v+'°'); live('tpOx',v=>L.tex.ox=v,v=>v+' px'); live('tpOy',v=>L.tex.oy=v,v=>v+' px');
      on('tpUseTex','onclick',()=>{ if(!state.paintTexture){ toast(t('t_needTex'),true); return; } terrUndoPush({kind:'lprops',layerId:L.id,props:snapProps(L)}); L.texKey=state.paintTexture; L.name=texLabel(L.texKey); delete L._texCv; getImage(L.texKey); compositeTerrain(); markDirty(); renderTerrList(); });
    }
    if(L.type==='color') on('tpColor','oninput',e=>{ propUndo(L); L.color=e.target.value; requestComposite(); renderTerrListRowsOnly(); });
    if(L.type==='curb') CURB.wireProps(L);
    if(L.type!=='color' && L.type!=='curb'){
      if(!L.adj) L.adj={...ADJ0};
      live('tpBri',v=>L.adj.bri=v/100); live('tpCon',v=>L.adj.con=v/100); live('tpSat',v=>L.adj.sat=v/100); live('tpHue',v=>L.adj.hue=v,v=>v+'°');
      on('tpTint','oninput',e=>{ propUndo(L); L.adj.tint=e.target.value; delete L._texCv; requestComposite(); });
      on('tpTintAmt','oninput',e=>{ propUndo(L); L.adj.tintAmt=e.target.value/100; delete L._texCv; requestComposite(); });
      on('tpAdjReset','onclick',()=>{ terrUndoPush({kind:'lprops',layerId:L.id,props:snapProps(L)}); L.adj={...ADJ0}; delete L._texCv; compositeTerrain(); markDirty(); renderTerrList(); });
    }
    let seed=1;
    on('tpNsSeed','onclick',()=>{ seed=1+Math.floor(Math.random()*9999); toast('🎲 '+seed); });
    box.querySelectorAll('[data-mc]').forEach(b=>b.onclick=()=>{ const k=b.dataset.mc;
      if(k==='blur') maskCommand('blur', Math.max(1,+$('tpBlurR').value||6));
      else if(k==='noise') maskCommand('noise',{scale:+$('tpNsScale').value, cover:+$('tpNsCover').value/100, soft:+$('tpNsSoft').value/100, seed});
      else maskCommand(k); });
    ['tpNsScale','tpNsCover','tpNsSoft'].forEach(id=>on(id,'oninput',e=>{ const o=$(id+'V'); o.textContent=e.target.value+(id==='tpNsScale'?' px':'%'); }));
  }
  on('tpBg','oninput',e=>{ state.map.bgColor=e.target.value; requestComposite(); });
  DEV.wire();
  if(typeof setModeHint==='function') setModeHint();
  const bb=$('brushBar'); if(bb) bb.classList.toggle('cb-dim', !!(L && L.type==='curb'));   // the brush settings don't apply to curbs
}
function renderTerrListRowsOnly(){ clearTimeout(renderTerrListRowsOnly._t); renderTerrListRowsOnly._t=setTimeout(()=>{ const box=$('terrList'); if(!box) return; const layers=state.map.terrainLayers; box.innerHTML=''; fillTerrRows(box, layers); },120); }

/* ===================== MAIN DRAW ===================== */
const _world=document.createElement('canvas');       // world pass (terrain + objects) for the colour grade
function draw(){
  const W=cv.clientWidth, H=cv.clientHeight;
  const out = bgMode==='light'?'#b8bcc4':(bgMode==='checker'?'#23272e':'#0c0e11');
  ctx.clearRect(0,0,W,H); ctx.fillStyle=out; ctx.fillRect(0,0,W,H);
  const m=state.map, mapW=mapPxW(m), mapH=mapPxH(m);
  const mX=w2sX(0), mY=w2sY(0), mW=mapW*cam.zoom, mH=mapH*cam.zoom;
  // the map (terrain + objects) goes through the colour grade when one is set
  const graded=DEV.active();
  let g=ctx;
  if(graded){ const dpr=window.devicePixelRatio||1; if(_world.width!==cv.width||_world.height!==cv.height){ _world.width=cv.width; _world.height=cv.height; }
    g=_world.getContext('2d'); g.setTransform(dpr,0,0,dpr,0,0); g.clearRect(0,0,W,H); }
  const ground=hasGround(m);
  if(bgMode==='checker' && !ground){
    g.save(); g.beginPath(); g.rect(mX,mY,mW,mH); g.clip();
    g.fillStyle='#d6d9de'; g.fillRect(mX,mY,mW,mH);
    g.fillStyle='#aab0b8'; const s=12;
    const x0=Math.max(mX,0),y0=Math.max(mY,0),x1=Math.min(mX+mW,W),y1=Math.min(mY+mH,H);
    for(let yy=Math.floor(y0/s)*s; yy<y1; yy+=s) for(let xx=Math.floor(x0/s)*s; xx<x1; xx+=s){ if((((xx/s)|0)+((yy/s)|0))&1) g.fillRect(xx,yy,s,s); }
    g.restore();
  } else { g.fillStyle = ground ? (m.bgColor||'#000000') : (bgMode==='light'?'#eef1f5':'#15191e'); g.fillRect(mX,mY,mW,mH); }

  const c0=Math.max(0,Math.floor(s2wX(0)/TILE)), r0=Math.max(0,Math.floor(s2wY(0)/TILE));
  const c1=Math.min(m.gridW-1,Math.ceil(s2wX(W)/TILE)), r1=Math.min(m.gridH-1,Math.ceil(s2wY(H)/TILE));

  // terrain — hi-res chunks when the composite is too coarse for this zoom, else the composite
  g.imageSmoothingEnabled=true;
  if(ground && !TV.draw(g,W,H) && terrainCanvas.width>0) g.drawImage(terrainCanvas, mX, mY, mW, mH);

  // objects — smoothing ON · off-screen ones skipped (big imported maps have 1000+) · shadows on the ground first
  const sel=[], vis=[];
  for(const o of m.objects){
    if(!effVisible(o)) continue;
    const x=w2sX(o.x), y=w2sY(o.y), ww=o.w*cam.zoom, hh=o.h*cam.zoom;
    if(isMdlKey(o.path)){ if(o.id!==state.selObj){ const b=mdlObjScreenPad(o); if(b && (x-b.l>W || y-b.t>H || x+ww+b.r<0 || y+hh+b.b<0)) continue; } }
    else if(x-2>W || y-2>H || x+ww+2<0 || y+hh+2<0) continue;      // pictures (NWN2, PoR2, ToEE…) off screen: not drawn
    vis.push(o);
    if(o.id===state.selObj || selSet.has(o.id)) sel.push([o,x,y,ww,hh]);
  }
  vis._all=m.objects; OSHADE.tick();
  paintObjects(g, vis, cam.zoom, w2sX, w2sY, getImage, (o,x,y)=>{ const ww=o.w*cam.zoom, hh=o.h*cam.zoom; g.fillStyle='rgba(120,140,170,.25)'; g.fillRect(x,y,ww,hh); g.strokeStyle='#46505c'; g.strokeRect(x,y,ww,hh); });
  // the layers painted over the objects
  g.imageSmoothingEnabled=true;
  if(hasOver(m) && !TV.draw(g,W,H,true) && overCanvas.width>0) g.drawImage(overCanvas, mX, mY, mW, mH);
  if(typeof LUZ!=='undefined') LUZ.paint(g,mX,mY,mW,mH);              // 💡 the light of the map
  if(graded){ ctx.save(); ctx.setTransform(1,0,0,1,0,0); ctx.filter=DEV.filterCss(); ctx.drawImage(_world,0,0); ctx.filter='none'; ctx.restore(); }

  // ---- overlays (never colour-graded)
  if(cam.zoom>0.18 && state.showGrid!==false){
    ctx.strokeStyle='rgba(255,255,255,.05)'; ctx.lineWidth=1; ctx.beginPath();
    const gx1=Math.min((c1+1)*TILE,mapW), gy1=Math.min((r1+1)*TILE,mapH);
    for(let c=c0;c<=c1+1;c++){ const x=w2sX(Math.min(c*TILE,mapW)); ctx.moveTo(x,w2sY(r0*TILE)); ctx.lineTo(x,w2sY(gy1)); }
    for(let r=r0;r<=r1+1;r++){ const y=w2sY(Math.min(r*TILE,mapH)); ctx.moveTo(w2sX(c0*TILE),y); ctx.lineTo(w2sX(gx1),y); }
    ctx.stroke();
  }
  ctx.strokeStyle='#2c333c'; ctx.lineWidth=2; ctx.strokeRect(w2sX(0),w2sY(0),mapW*cam.zoom,mapH*cam.zoom);
  for(const [o,x,y,ww,hh] of sel){
    if(o.id!==state.selObj){ ctx.strokeStyle='#e8b54b'; ctx.lineWidth=1; ctx.setLineDash([4,3]); ctx.strokeRect(x-1,y-1,ww+2,hh+2); ctx.setLineDash([]); continue; }
    ctx.strokeStyle='#e8b54b'; ctx.lineWidth=2; ctx.strokeRect(x-1,y-1,ww+2,hh+2);
    ctx.fillStyle = ctx.strokeStyle; const tk=4;
    [[x,y],[x+ww,y],[x,y+hh],[x+ww,y+hh]].forEach(([px,py])=>ctx.fillRect(px-tk,py-tk,tk*2,tk*2));
    if(isMdlKey(o.path)){
      const e=mdlData.get(o.path), S=e && mdlSprite(o.path,o.seq);
      if(S && S.seq){
        const st=mdlStates(e), name=S.seq.name, i=st.indexOf(e.seqs.indexOf(S.seq));
        const txt = st.length>1 ? `${name}  ${i>=0?i+1:'·'}/${st.length}  ( , .  estado )` : name;
        ctx.font='12px ui-monospace,monospace'; const tw=ctx.measureText(txt).width;
        ctx.fillStyle='rgba(10,12,16,.85)'; ctx.fillRect(x-1, y-22, tw+12, 18);
        ctx.fillStyle='#e8b54b'; ctx.fillText(txt, x+5, y-9);
      }
    }
  }
  if(typeof POR2!=='undefined') POR2.drawOverlay(ctx,W,H);
  if(typeof IEAREA!=='undefined') IEAREA.drawOverlay(ctx,W,H);
  if(typeof AREA!=='undefined') AREA.drawOverlay(ctx,W,H);
  if(state.mode==='paint') PAINT.drawCursor(ctx);
  if(typeof NWNBUILD!=='undefined') NWNBUILD.drawOverlay(ctx,W,H);
  if(typeof CROP!=='undefined') CROP.drawOverlay(ctx,W,H);
  if(typeof LUZ!=='undefined') LUZ.drawOverlay(ctx);
  // multi-selection rectangle (Shift+drag in object mode)
  if(marquee){
    const rx=w2sX(Math.min(marquee.x0,marquee.x1)), ry=w2sY(Math.min(marquee.y0,marquee.y1));
    const rw=Math.abs(marquee.x1-marquee.x0)*cam.zoom, rh=Math.abs(marquee.y1-marquee.y0)*cam.zoom;
    ctx.fillStyle='rgba(232,181,75,.10)'; ctx.fillRect(rx,ry,rw,rh);
    ctx.strokeStyle='#e8b54b'; ctx.lineWidth=1; ctx.setLineDash([5,4]); ctx.strokeRect(rx,ry,rw,rh); ctx.setLineDash([]);
  }
}
