"use strict";
/* ============================================================ MDL16 OBJECTS (layers + live shift) */
const mdlData = new Map();   // key -> {frames:[{width,height,rows,opaque,shift}]}
const mdlPix  = new Map();   // "key|layer|shift" -> canvas
function isMdlKey(key){ const i=state.files.get(key); return !!(i && (i.mdl || /\.mdl16$/i.test(i.name||''))); }
async function ensureMdl(key){
  if(mdlData.has(key)) return mdlData.get(key);
  const info=state.files.get(key); if(!info) return null;
  try{
    const d=new Uint8Array(await info.file.arrayBuffer());
    let frames=MDL.decodeAll(d).filter(f=>f.opaque>0);
    // main first: NON-shadow before shadow (a large shadow can have more opaque
    // pixels than the object and would steal the box/anchor), then most opaque within each group.
    frames.sort((a,b)=>(a.isShadow?1:0)-(b.isShadow?1:0) || b.opaque-a.opaque);
    // ANIMATION (swaying trees, etc.): variants share W×H and nearly the same
    // position. A static map should paint only ONE per group (most opaque = first);
    // stacking them all overlaid N displaced shadows = distorted lines. Frames marked
    // 'dup' remain reachable as layers with «,»/«.». 100% structural criterion.
    const kept=[];
    for(const f of frames){
      f.dup = !!kept.find(k=>k.isShadow===f.isShadow && k.width===f.width && k.height===f.height
        && Math.abs((k.posX||0)-(f.posX||0))<=2 && Math.abs((k.posY||0)-(f.posY||0))<=2);
      if(!f.dup) kept.push(f);
    }
    frames.forEach(f=>{ f.shift=0; });   // no shift: the row table already places each row
    const e={frames};
    mdlData.set(key,e); return e;
  }catch(err){ mdlData.set(key,{frames:[]}); return mdlData.get(key); }
}
function mdlPixCanvas(key,layer,shift){
  const e=mdlData.get(key); if(!e||!e.frames[layer]) return null;
  const f=e.frames[layer]; const W=f.width; const sh=((shift%W)+W)%W;
  const ck=key+'|'+layer+'|'+sh;
  if(mdlPix.has(ck)) return mdlPix.get(ck);
  const cv=MDL.toCanvas(f.rows,W,sh,false);   // NO cropping → stable size while adjusting shift
  mdlPix.set(ck,cv); return cv;
}
// Composes ALL of the MDL's frames into one image, like the game (object + shadow + silhouette).
// The canvas spans the BOUNDING BOX of every frame (aligned by posX/posY), so shadows/
// lighting that stick out beyond the main frame are NOT cropped. Painted from least
// opaque (shadow, below) to most opaque (object, above). Stores on 'e' the main frame's
// offset within the canvas (mergedAnchorX/Y) and its size (mainW/mainH) to anchor drawing.
function mdlMergedCanvas(key){
  const e=mdlData.get(key); if(!e||!e.frames.length) return null;
  const main=e.frames[0];
  const used=e.frames.filter(f=>!f.dup);                    // without animation variants
  const anyMain=used.some(f=>!f.isShadow);                  // shadow-only MDL → normal color
  // bounding box of the USED frames relative to the main frame at (0,0). ALWAYS computed
  // (cheap) so mainW/anchor stay available even when the canvas comes from cache.
  let minX=0, minY=0, maxX=main.width, maxY=main.height;
  for(const f of used){
    const lx=(f.posX||0)-(main.posX||0), ly=(f.posY||0)-(main.posY||0);
    if(lx<minX) minX=lx; if(ly<minY) minY=ly;
    if(lx+f.width>maxX) maxX=lx+f.width; if(ly+f.height>maxY) maxY=ly+f.height;
  }
  e.mergedAnchorX=-minX; e.mergedAnchorY=-minY; e.mainW=main.width; e.mainH=main.height;
  const ck=key+'|merged';
  if(mdlPix.has(ck)) return mdlPix.get(ck);
  const W=Math.max(1,maxX-minX), H=Math.max(1,maxY-minY);
  const cv=document.createElement('canvas'); cv.width=W; cv.height=H;
  const ctx=cv.getContext('2d');
  // MERGED into a single image: first the SHADOWS baked as black-α (≡ Blend_Black_Bias
  // multiply for greys: dst·g/255 = dst·(1-a/255)), then the object on top.
  const paint=(f,asShadow)=>{
    const lx=(f.posX||0)-(main.posX||0)-minX, ly=(f.posY||0)-(main.posY||0)-minY;
    ctx.drawImage(MDL.toCanvas(f.rows,f.width,0,false,asShadow), lx, ly);
  };
  for(let i=used.length-1;i>=0;i--){ const f=used[i]; if(anyMain&&f.isShadow)   paint(f,true);  }
  for(let i=used.length-1;i>=0;i--){ const f=used[i]; if(!(anyMain&&f.isShadow)) paint(f,false); }
  mdlPix.set(ck,cv); return cv;
}
// ready image for an MDL object (or null while still decoding)
function mdlObjImage(o){
  const e=mdlData.get(o.path);
  if(!e){ ensureMdl(o.path).then(()=>markDirty()); return null; }
  if(!e.frames.length) return null;
  if(o.layer==null) return mdlMergedCanvas(o.path);   // default: all frames merged (like the game)
  if(o.layer>=e.frames.length) o.layer=0;
  if(o.shift==null) o.shift=e.frames[o.layer].shift;
  return mdlPixCanvas(o.path,o.layer,o.shift);
}
// Draws an MDL object. The object's logical box is (o.w × o.h) = the main frame.
// In «Merged» mode the canvas is larger (includes shadows): drawn at natural scale and offset
// by the anchor, so the main frame lands EXACTLY in the box and the shadow sticks out
// without cropping. 'unit' = screen px per logical unit (cam.zoom on canvas; 1 on export).
function drawMdlObj(c,o,sx,sy,unit,img){
  const e=mdlData.get(o.path); if(!img) img=mdlObjImage(o); if(!img) return;
  const boxW=o.w*unit, boxH=o.h*unit;
  if(o.layer!=null || !e || e.mergedAnchorX==null || !e.mainW){   // single frame: direct draw
    drawImgFlipped(c,img,sx,sy,boxW,boxH,o.flipH,o.flipV); return;
  }
  const scx=boxW/e.mainW, scy=boxH/e.mainH;                       // canvas px → screen
  const dw=img.width*scx, dh=img.height*scy;
  const rightOver=img.width-e.mergedAnchorX-e.mainW, botOver=img.height-e.mergedAnchorY-e.mainH;
  const dx=o.flipH ? sx-rightOver*scx : sx-e.mergedAnchorX*scx;   // with flip the overhang switches sides
  const dy=o.flipV ? sy-botOver*scy   : sy-e.mergedAnchorY*scy;
  drawImgFlipped(c,img,dx,dy,dw,dh,o.flipH,o.flipV);              // object + shadow MERGED
}
const cv=$('canvas'), ctx=cv.getContext('2d'), stage=$('stage');
function resizeCanvas(){
  const r=stage.getBoundingClientRect(), dpr=window.devicePixelRatio||1;
  cv.width=Math.floor(r.width*dpr); cv.height=Math.floor(r.height*dpr);
  cv.style.width=r.width+'px'; cv.style.height=r.height+'px';
  ctx.setTransform(dpr,0,0,dpr,0,0); markDirty();
}
new ResizeObserver(resizeCanvas).observe(stage);
const cam=state.cam;
const w2sX=wx=>(wx-cam.x)*cam.zoom, w2sY=wy=>(wy-cam.y)*cam.zoom;
const s2wX=sx=>sx/cam.zoom+cam.x, s2wY=sy=>sy/cam.zoom+cam.y;
function markDirty(){ state.dirty=true; }
function loop(){
  if(terrDirty){ const L=activeTerrLayer(); if(L) renderTerrLayer(L); compositeTerrain(); terrDirty=false; state.dirty=true; }
  if(state.dirty){ draw(); state.dirty=false; }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

let bgMode='dark';
function drawImgFlipped(c,img,x,y,w,h,fh,fv){
  if(!fh&&!fv){ c.drawImage(img,x,y,w,h); return; }
  c.save(); c.translate(x+(fh?w:0),y+(fv?h:0)); c.scale(fh?-1:1,fv?-1:1); c.drawImage(img,0,0,w,h); c.restore();
}
