"use strict";
/* ============================================================ MOUSE */
let dragMode=null, panStart=null, objStart=null, spaceDown=false, resizeData=null, shiftAdjust=false, marquee=null;
cv.addEventListener('wheel', e=>{
  e.preventDefault();
  const r=cv.getBoundingClientRect(), mx=e.clientX-r.left, my=e.clientY-r.top;
  const wx=s2wX(mx), wy=s2wY(my), f=e.deltaY<0?1.12:1/1.12;
  cam.zoom=Math.min(1,Math.max(0.05,cam.zoom*f)); cam.x=wx-mx/cam.zoom; cam.y=wy-my/cam.zoom;
  markDirty(); renderMinimap();
},{passive:false});

// Detecta si (mx,my) en pantalla cae sobre un tirador de esquina del objeto seleccionado
function resizeHandleAt(mx,my){
  const o=obj(state.selObj); if(!o) return null;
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
  if(!free){ // proporcional (uniforme): escala por el eje que más cambia
    const sx=nw/d.ow, sy=nh/d.oh; const s=Math.abs(sx-1)>=Math.abs(sy-1)?sx:sy;
    nw=Math.max(8,d.ow*s); nh=Math.max(8,d.oh*s);
  }
  let nx=d.ox, ny=d.oy;
  if(!east) nx=d.ox+(d.ow-nw);   // ancla la esquina opuesta
  if(!south) ny=d.oy+(d.oh-nh);
  o.w=Math.round(nw); o.h=Math.round(nh); o.x=Math.round(nx); o.y=Math.round(ny);
}

cv.addEventListener('mousedown', e=>{
  const r=cv.getBoundingClientRect(), mx=e.clientX-r.left, my=e.clientY-r.top;
  const wx=s2wX(mx), wy=s2wY(my);
  if(e.button===1 || spaceDown){ dragMode='pan'; panStart={mx,my,cx:cam.x,cy:cam.y}; stage.dataset.mode='pan'; return; }
  if(state.mode==='paint' && e.button===0){ const L=activeTerrLayer(); if(!L){ toast(t('t_needLayer'),true); return; } dragMode='paint'; pushTerrUndo(L); lastPaint=null; brushStroke(wx,wy); return; }
  if(e.button===0){
    // ¿esquina del objeto seleccionado? → redimensionar
    const hnd=resizeHandleAt(mx,my);
    if(hnd){ const o=obj(state.selObj); dragMode='resize'; resizeData={corner:hnd,ox:o.x,oy:o.y,ow:o.w,oh:o.h,mx,my}; pushUndo(); e.preventDefault(); return; }
    const hit=hitObject(wx,wy);
    const add=e.ctrlKey||e.metaKey;
    if(hit){
      if(add){ selectObject(hit.id,true); return; }               // alternar en la selección, sin arrastrar
      if(!selSet.has(hit.id)) selectObject(hit.id);               // fuera de la selección → selección simple
      else { state.selObj=hit.id; refreshSelRows(); markDirty(); }// dentro → ese pasa a principal
      dragMode='obj';
      objStart={mx,my, items:selection().map(o=>({o,ox:o.x,oy:o.y}))};   // arrastra TODA la selección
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
  else if(dragMode==='paint'){ brushStroke(s2wX(mx),s2wY(my)); }
  else if(dragMode==='resize'){ const o=obj(state.selObj); if(o){ applyResize(o,resizeData,mx,my,e.shiftKey); markDirty(); updateStatus(); renderMinimap(); } }
  else if(dragMode==='obj'){ const dx=(mx-objStart.mx)/cam.zoom, dy=(my-objStart.my)/cam.zoom;
    for(const it of objStart.items){ it.o.x=Math.round(it.ox+dx); it.o.y=Math.round(it.oy+dy); }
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
  if(dragMode==='paint'||dragMode==='obj'||dragMode==='resize') renderMinimap(); if(dragMode==='paint') lastPaint=null; dragMode=null; stage.dataset.mode=state.mode; });
cv.addEventListener('mousemove', e=>{ const r=cv.getBoundingClientRect(); const mx=e.clientX-r.left, my=e.clientY-r.top; const wx=s2wX(mx), wy=s2wY(my); updateStatus(wx,wy);
  if(state.mode==='paint'){ brushWX=wx; brushWY=wy; markDirty(); }
  else if(!dragMode){ const hnd=resizeHandleAt(mx,my); cv.style.cursor = hnd ? ((hnd==='nw'||hnd==='se')?'nwse-resize':'nesw-resize') : ''; }
});
cv.addEventListener('mouseleave', ()=>{ if(brushWX!=null){ brushWX=brushWY=null; markDirty(); } cv.style.cursor=''; });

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

