"use strict";
/* ============================================================ OBJETOS MDL16 (capas + shift en vivo) */
const mdlData = new Map();   // key -> {frames:[{width,height,rows,opaque,shift}]}
const mdlPix  = new Map();   // "key|layer|shift" -> canvas
function isMdlKey(key){ const i=state.files.get(key); return !!(i && (i.mdl || /\.mdl16$/i.test(i.name||''))); }
async function ensureMdl(key){
  if(mdlData.has(key)) return mdlData.get(key);
  const info=state.files.get(key); if(!info) return null;
  try{
    const d=new Uint8Array(await info.file.arrayBuffer());
    let frames=MDL.decodeAll(d).filter(f=>f.opaque>0);
    // la principal primero: NO-sombra antes que sombra (una sombra grande puede tener más
    // opacos que el objeto y robaría la caja/ancla), y dentro de cada grupo la más opaca.
    frames.sort((a,b)=>(a.isShadow?1:0)-(b.isShadow?1:0) || b.opaque-a.opaque);
    // ANIMACIÓN (árboles que se mecen, etc.): las variantes comparten W×H y casi la misma
    // posición. En un mapa estático solo debe pintarse UNA por grupo (la más opaca = primera);
    // apilarlas todas superponía N sombras desplazadas = líneas distorsionadas. Las marcadas
    // 'dup' siguen accesibles como capas con «,»/«.». Criterio 100% estructural.
    const kept=[];
    for(const f of frames){
      f.dup = !!kept.find(k=>k.isShadow===f.isShadow && k.width===f.width && k.height===f.height
        && Math.abs((k.posX||0)-(f.posX||0))<=2 && Math.abs((k.posY||0)-(f.posY||0))<=2);
      if(!f.dup) kept.push(f);
    }
    frames.forEach(f=>{ f.shift=0; });   // sin shift: la tabla de filas ya coloca cada fila
    const e={frames};
    mdlData.set(key,e); return e;
  }catch(err){ mdlData.set(key,{frames:[]}); return mdlData.get(key); }
}
function mdlPixCanvas(key,layer,shift){
  const e=mdlData.get(key); if(!e||!e.frames[layer]) return null;
  const f=e.frames[layer]; const W=f.width; const sh=((shift%W)+W)%W;
  const ck=key+'|'+layer+'|'+sh;
  if(mdlPix.has(ck)) return mdlPix.get(ck);
  const cv=MDL.toCanvas(f.rows,W,sh,false);   // SIN recortar → tamaño estable al ajustar shift
  mdlPix.set(ck,cv); return cv;
}
// Compone TODOS los frames del MDL en una imagen, como el juego (objeto + sombra + silueta).
// El lienzo abarca el BOUNDING BOX de todos los frames (alineados por posX/posY), de modo que
// las sombras/iluminaciones que sobresalen del frame principal NO se recortan. Se dibujan del
// menos opaco (sombra, debajo) al más opaco (objeto, encima). Guarda en 'e' el desplazamiento del
// frame principal dentro del lienzo (mergedAnchorX/Y) y su tamaño (mainW/mainH) para anclar el dibujo.
function mdlMergedCanvas(key){
  const e=mdlData.get(key); if(!e||!e.frames.length) return null;
  const main=e.frames[0];
  const used=e.frames.filter(f=>!f.dup);                    // sin variantes de animación
  const anyMain=used.some(f=>!f.isShadow);                  // MDL de solo-sombra → color normal
  // bounding box de los frames USADOS relativo al frame principal en (0,0). Se calcula SIEMPRE
  // (barato) para que mainW/anchor estén disponibles aunque el lienzo venga de caché.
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
  // UNIDO en una sola imagen: primero las SOMBRAS horneadas como negro-α (≡ multiply de
  // Blend_Black_Bias para grises: dst·g/255 = dst·(1-a/255)), después el objeto encima.
  const paint=(f,asShadow)=>{
    const lx=(f.posX||0)-(main.posX||0)-minX, ly=(f.posY||0)-(main.posY||0)-minY;
    ctx.drawImage(MDL.toCanvas(f.rows,f.width,0,false,asShadow), lx, ly);
  };
  for(let i=used.length-1;i>=0;i--){ const f=used[i]; if(anyMain&&f.isShadow)   paint(f,true);  }
  for(let i=used.length-1;i>=0;i--){ const f=used[i]; if(!(anyMain&&f.isShadow)) paint(f,false); }
  mdlPix.set(ck,cv); return cv;
}
// imagen lista para un objeto MDL (o null si aún decodificando)
function mdlObjImage(o){
  const e=mdlData.get(o.path);
  if(!e){ ensureMdl(o.path).then(()=>markDirty()); return null; }
  if(!e.frames.length) return null;
  if(o.layer==null) return mdlMergedCanvas(o.path);   // por defecto: todos los frames unidos (como el juego)
  if(o.layer>=e.frames.length) o.layer=0;
  if(o.shift==null) o.shift=e.frames[o.layer].shift;
  return mdlPixCanvas(o.path,o.layer,o.shift);
}
// Dibuja un objeto MDL. La caja lógica del objeto es (o.w × o.h) = frame principal.
// En modo «Unido», el lienzo es mayor (incluye sombras): se dibuja a escala natural y desplazado
// por el ancla, de forma que el frame principal cae EXACTAMENTE en la caja y la sombra sobresale
// sin recortarse. 'unit' = px de pantalla por unidad lógica (cam.zoom en el lienzo; 1 en el export).
function drawMdlObj(c,o,sx,sy,unit,img){
  const e=mdlData.get(o.path); if(!img) img=mdlObjImage(o); if(!img) return;
  const boxW=o.w*unit, boxH=o.h*unit;
  if(o.layer!=null || !e || e.mergedAnchorX==null || !e.mainW){   // frame único: dibujo directo
    drawImgFlipped(c,img,sx,sy,boxW,boxH,o.flipH,o.flipV); return;
  }
  const scx=boxW/e.mainW, scy=boxH/e.mainH;                       // lienzo-px → pantalla
  const dw=img.width*scx, dh=img.height*scy;
  const rightOver=img.width-e.mergedAnchorX-e.mainW, botOver=img.height-e.mergedAnchorY-e.mainH;
  const dx=o.flipH ? sx-rightOver*scx : sx-e.mergedAnchorX*scx;   // con flip el sobrante cambia de lado
  const dy=o.flipV ? sy-botOver*scy   : sy-e.mergedAnchorY*scy;
  drawImgFlipped(c,img,dx,dy,dw,dh,o.flipH,o.flipV);              // objeto + sombra UNIDOS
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
