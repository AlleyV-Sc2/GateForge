"use strict";
/* ============================================================ MINIMAP */
const mm=$('minimap'), mmx=mm.getContext('2d');
function renderMinimap(){
  const m=state.map, W=mm.clientWidth, H=mm.clientHeight, dpr=window.devicePixelRatio||1;
  if(mm.width!==W*dpr){ mm.width=W*dpr; mm.height=H*dpr; }
  mmx.setTransform(dpr,0,0,dpr,0,0); mmx.clearRect(0,0,W,H);
  const mapW=mapPxW(m), mapH=mapPxH(m), sc=Math.min(W/mapW,H/mapH);
  const ox=(W-mapW*sc)/2, oy=(H-mapH*sc)/2; mm._sc=sc; mm._ox=ox; mm._oy=oy;
  mmx.fillStyle='#15191e'; mmx.fillRect(ox,oy,mapW*sc,mapH*sc);
  mmx.imageSmoothingEnabled=true;
  if(terrainCanvas.width>0){ const g=DEV.active(); if(g) mmx.filter=DEV.filterCss(); mmx.drawImage(terrainCanvas, ox, oy, mapW*sc, mapH*sc); if(g) mmx.filter='none'; }
  const P2=typeof POR2!=='undefined'? POR2 : null;              // Pool of Radiance rooms are the ground: drawn as pictures
  if(P2) for(const o of m.objects){ if(!effVisible(o) || !P2.isPiece(o)) continue; const im=state.imgCache.get(o.path); if(!im) continue; OLIT.set(o); if(!IMIP.draw(mmx, im, ox+o.x*sc, oy+o.y*sc, o.w*sc, o.h*sc)) mmx.drawImage(im, ox+o.x*sc, oy+o.y*sc, o.w*sc, o.h*sc); }
  OLIT.set(null);
  if(hasOver(m) && overCanvas.width>0) mmx.drawImage(overCanvas, ox, oy, mapW*sc, mapH*sc);
  if(typeof LUZ!=='undefined') LUZ.paint(mmx, ox, oy, mapW*sc, mapH*sc);
  mmx.fillStyle='#7fd08c';
  for(const o of m.objects){ if(!effVisible(o) || (P2 && P2.isPiece(o))) continue; mmx.fillRect(ox+(o.x+o.w/2)*sc-1, oy+(o.y+o.h/2)*sc-1, 2,2); }
  const vx=ox+cam.x*sc, vy=oy+cam.y*sc, vw=(cv.clientWidth/cam.zoom)*sc, vh=(cv.clientHeight/cam.zoom)*sc;
  mmx.strokeStyle='#e3c64b'; mmx.lineWidth=1.5; mmx.strokeRect(vx,vy,vw,vh);
}
mm.addEventListener('mousedown', mmJump);
mm.addEventListener('mousemove', e=>{ if(e.buttons&1) mmJump(e); });
function mmJump(e){
  const r=mm.getBoundingClientRect();
  const wx=(e.clientX-r.left-mm._ox)/mm._sc, wy=(e.clientY-r.top-mm._oy)/mm._sc;
  cam.x=wx-(cv.clientWidth/cam.zoom)/2; cam.y=wy-(cv.clientHeight/cam.zoom)/2;
  markDirty(); renderMinimap();
}

