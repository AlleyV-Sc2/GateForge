"use strict";
/* ============================================================ MOUSE */
let dragMode=null, panStart=null, objStart=null, spaceDown=false, resizeData=null, marquee=null, alignMode=false;
cv.addEventListener('wheel', e=>{
  e.preventDefault();
  const r=cv.getBoundingClientRect(), mx=e.clientX-r.left, my=e.clientY-r.top;
  const wx=s2wX(mx), wy=s2wY(my), f=e.deltaY<0?1.12:1/1.12;
  cam.zoom=Math.min(1,Math.max(0.05,cam.zoom*f)); cam.x=wx-mx/cam.zoom; cam.y=wy-my/cam.zoom;
  markDirty(); renderMinimap();
},{passive:false});

// Detects whether screen (mx,my) lands on a corner handle of the selected object
function resizeHandleAt(mx,my){
  const o=obj(state.selObj); if(!o) return null;
  if(typeof POR2!=='undefined' && (POR2.isPiece(o) || POR2.isObj(o))) return null;   // drawn in 3D: they can't be stretched
  if(typeof TOEE!=='undefined' && TOEE.isObj(o)) return null;
  const x=w2sX(o.x), y=w2sY(o.y), ww=o.w*cam.zoom, hh=o.h*cam.zoom, R=9;
  const corners=[['nw',x,y],['ne',x+ww,y],['sw',x,y+hh],['se',x+ww,y+hh]];
  for(const [name,cx,cy] of corners){ if(Math.abs(mx-cx)<=R && Math.abs(my-cy)<=R) return name; }
  return null;
}
function applyResize(o,d,mx,my,free){
  const dxw=(mx-d.mx)/cam.zoom, dyw=(my-d.my)/cam.zoom;
  const east=d.corner.includes('e'), south=d.corner.includes('s');
  let nw = east ? d.ow+dxw : d.ow-dxw;
  let nh = south ? d.oh+dyw : d.oh-dyw;
  nw=Math.max(8,nw); nh=Math.max(8,nh);
  if(!free){ // proportional (uniform): scales by the axis that changes most
    const sx=nw/d.ow, sy=nh/d.oh; const s=Math.abs(sx-1)>=Math.abs(sy-1)?sx:sy;
    nw=Math.max(8,d.ow*s); nh=Math.max(8,d.oh*s);
  }
  let nx=d.ox, ny=d.oy;
  if(!east) nx=d.ox+(d.ow-nw);   // anchor the opposite corner
  if(!south) ny=d.oy+(d.oh-nh);
  o.w=Math.round(nw); o.h=Math.round(nh); o.x=Math.round(nx); o.y=Math.round(ny);
}

cv.addEventListener('mousedown', e=>{
  const r=cv.getBoundingClientRect(), mx=e.clientX-r.left, my=e.clientY-r.top;
  const wx=s2wX(mx), wy=s2wY(my);
  if(e.button===1 || spaceDown){ dragMode='pan'; panStart={mx,my,cx:cam.x,cy:cam.y}; stage.dataset.mode='pan'; return; }
  if((state.mode==='paint'||state.mode==='area') && e.button===0) return;   // pointer events in terrain/brush_engine.js / map/area.js
  if(e.button===0){
    // corner of the selected object? → resize
    const hnd=!OLIT.picking && resizeHandleAt(mx,my);
    if(hnd && !(typeof POR2!=='undefined' && POR2.isPiece(obj(state.selObj)))){ const o=obj(state.selObj); dragMode='resize'; resizeData={corner:hnd,ox:o.x,oy:o.y,ow:o.w,oh:o.h,mx,my}; pushUndo(); e.preventDefault(); return; }
    const hit=hitObject(wx,wy);
    if(OLIT.picked(hit)) return;                     // «Match another…»: this click picks the object with the good light
    if(alignMode){                                   // align mode: this click picks the TARGET
      setAlignMode(false);
      if(hit && !selSet.has(hit.id) && selection().length) showAlignDialog(hit);
      return;
    }
    const add=e.ctrlKey||e.metaKey;
    if(hit){
      if(add){ selectObject(hit.id,true); return; }               // toggle in the selection, no dragging
      if(!selSet.has(hit.id)) selectObject(hit.id);               // outside the selection → single select
      else { state.selObj=hit.id; refreshSelRows(); markDirty(); }// inside → it becomes the primary
      dragMode='obj';
      objStart={mx,my, items:selection().map(o=>({o,ox:o.x,oy:o.y}))};   // drags the WHOLE selection
      pushUndo();
    }
    else if(e.shiftKey && state.mode!=='paint'){ dragMode='marquee'; marquee={x0:wx,y0:wy,x1:wx,y1:wy,add}; markDirty(); }
    else { dragMode='pan'; panStart={mx,my,cx:cam.x,cy:cam.y}; stage.dataset.mode='pan'; deselect(); }
  }
});
window.addEventListener('mousemove', e=>{
  if(!dragMode) return;
  const r=cv.getBoundingClientRect(), mx=e.clientX-r.left, my=e.clientY-r.top;
  if(dragMode==='pan'){ cam.x=panStart.cx-(mx-panStart.mx)/cam.zoom; cam.y=panStart.cy-(my-panStart.my)/cam.zoom; markDirty(); renderMinimap(); }
  else if(dragMode==='resize'){ const o=obj(state.selObj); if(o){ applyResize(o,resizeData,mx,my,e.shiftKey); markDirty(); updateStatus(); renderMinimap(); } }
  else if(dragMode==='obj'){ const dx=(mx-objStart.mx)/cam.zoom, dy=(my-objStart.my)/cam.zoom;
    for(const it of objStart.items){ it.o.x=Math.round(it.ox+dx); it.o.y=Math.round(it.oy+dy); }
    if(typeof POR2!=='undefined') POR2.dragSnap(objStart.items);           // Pool of Radiance rooms jump from cell to cell
    if(typeof TOEE!=='undefined') TOEE.dragSnap(objStart.items);           // ToEE objects: drawing order from their foot
    if(typeof NWNI!=='undefined') NWNI.dragSnap(objStart.items);           // NWN interior pieces fit on the grid of the others
    if(typeof NWNP!=='undefined') NWNP.dragSnap(objStart.items);           // NWN placeables: their order from their foot, small things on the tables
    markDirty(); updateStatus(); renderMinimap(); }
  else if(dragMode==='marquee'){ marquee.x1=s2wX(mx); marquee.y1=s2wY(my); markDirty(); }
});
window.addEventListener('mouseup', ()=>{
  if(dragMode==='marquee' && marquee){
    const x0=Math.min(marquee.x0,marquee.x1), x1=Math.max(marquee.x0,marquee.x1);
    const y0=Math.min(marquee.y0,marquee.y1), y1=Math.max(marquee.y0,marquee.y1);
    const ids=state.map.objects.filter(o=>effVisible(o) && o.x<x1 && o.x+o.w>x0 && o.y<y1 && o.y+o.h>y0).map(o=>o.id);
    selectMany(ids, marquee.add);
    marquee=null; markDirty();
  }
  if(dragMode==='obj' && objStart && objStart.items.every(it=>it.o.x===it.ox && it.o.y===it.oy)) cancelUndoStep();
  else if(dragMode==='resize' && resizeData){ const o=obj(state.selObj); if(o && o.x===resizeData.ox && o.y===resizeData.oy && o.w===resizeData.ow && o.h===resizeData.oh) cancelUndoStep(); }
  if(dragMode==='obj' && objStart && typeof POR2!=='undefined') POR2.dragEnd(objStart.items);   // into the folder of the room it now stands in
  if(dragMode==='obj'||dragMode==='resize') renderMinimap(); dragMode=null; stage.dataset.mode=state.mode; });
cv.addEventListener('mousemove', e=>{ const r=cv.getBoundingClientRect(); const mx=e.clientX-r.left, my=e.clientY-r.top; const wx=s2wX(mx), wy=s2wY(my); updateStatus(wx,wy);
  if(state.mode==='paint'){ if(!PAINT.isBusy()){ brushWX=wx; brushWY=wy; } markDirty(); }
  else if(!dragMode && !OLIT.picking && !alignMode){ const hnd=resizeHandleAt(mx,my); cv.style.cursor = hnd ? ((hnd==='nw'||hnd==='se')?'nwse-resize':'nesw-resize') : ''; }
});
cv.addEventListener('mouseleave', ()=>{ if(brushWX!=null){ brushWX=brushWY=null; markDirty(); } cv.style.cursor=''; });

// a step pushed on mouse down that changed nothing: take it back
function cancelUndoStep(){ if(!state.undo.length) return; state.undo.pop(); if(typeof GFDOC!=='undefined') GFDOC.untouch(); }
function paintAt(wx,wy){
  const m=state.map, c=Math.floor(wx/TILE), r=Math.floor(wy/TILE);
  if(c<0||r<0||c>=m.gridW||r>=m.gridH) return;
  if(!state.paintTexture){ toast(t('t_needTex'), true); return; }
  if(m.terrain[r][c]!==state.paintTexture){ m.terrain[r][c]=state.paintTexture; markDirty(); }
}
function hitObject(wx,wy){
  const o=state.map.objects;
  for(let i=o.length-1;i>=0;i--){ const b=o[i]; if(effVisible(b) && wx>=b.x&&wx<=b.x+b.w&&wy>=b.y&&wy<=b.y+b.h) return b; }
  return null;
}


/* ---- Align selection to a target object (3ds-Max-like: pick target, then choose axes) ---- */
function setAlignMode(on){ alignMode=on; $('btnAlign').dataset.active=on?'1':'0'; cv.style.cursor=on?'crosshair':''; }
$('btnAlign').onclick=()=>{ if(!selection().length){ toast(t('t_alignSel'),true); return; } setAlignMode(!alignMode); if(alignMode) toast(t('t_alignPick')); };
function showAlignDialog(target){
  const T=(es,en)=>state.lang==='es'?es:en;
  const b=mdlModal('⌖ '+T('Alinear con','Align to')+` «${texLabel(target.path)}»`, `
    <div style="display:grid;grid-template-columns:repeat(3,auto);gap:6px;justify-content:start">
      <button class="tb-btn" data-al="xl">⇤ ${T('Izquierda','Left')}</button>
      <button class="tb-btn" data-al="xc">↔ ${T('Centro X','Center X')}</button>
      <button class="tb-btn" data-al="xr">⇥ ${T('Derecha','Right')}</button>
      <button class="tb-btn" data-al="yt">⤒ ${T('Arriba','Top')}</button>
      <button class="tb-btn" data-al="yc">↕ ${T('Centro Y','Center Y')}</button>
      <button class="tb-btn" data-al="yb">⤓ ${T('Abajo','Bottom')}</button>
    </div>
    <div style="margin-top:8px">
      <button class="tb-btn" data-al="base">⌖ ${T('Base (centro-abajo)','Base (bottom-center)')}</button>
      <button class="tb-btn" data-al="cc">◎ ${T('Centrar ambos ejes','Center both axes')}</button>
    </div>`);
  b.querySelectorAll('[data-al]').forEach(x=>x.onclick=()=>{
    pushUndo();
    for(const o of selection()){
      switch(x.dataset.al){
        case 'xl': o.x=target.x; break;
        case 'xc': o.x=Math.round(target.x+target.w/2-o.w/2); break;
        case 'xr': o.x=target.x+target.w-o.w; break;
        case 'yt': o.y=target.y; break;
        case 'yc': o.y=Math.round(target.y+target.h/2-o.h/2); break;
        case 'yb': o.y=target.y+target.h-o.h; break;
        case 'base': o.x=Math.round(target.x+target.w/2-o.w/2); o.y=target.y+target.h-o.h; break;
        case 'cc': o.x=Math.round(target.x+target.w/2-o.w/2); o.y=Math.round(target.y+target.h/2-o.h/2); break;
      }
    }
    markDirty(); renderMinimap(); updateStatus();
  });
}
