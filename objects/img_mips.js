"use strict";
/* ============================================================ SMALLER COPIES OF BIG PICTURES (for the map view)
   A town of NWN2 buildings holds pictures of up to 6510 × 4958 px (130 MB each once decoded, most of it empty
   border). Drawing them whole at every camera move, shrunk to a few hundred pixels, kept the graphics card at
   100 % and froze the view for seconds. Now each big picture gets, once, in the background:
   · its useful part (the box around what is not transparent), and
   · copies of that part at 1/2, 1/4, 1/8 … of its size (down to ~96 px),
   and each draw uses the smallest copy that is still at least as big as what is shown on screen. Until the copies
   are ready the picture is drawn as before. Exports draw at full size, so they use the original.
   Only pictures that do not change: images of files, and canvases marked with _mipOk (Pool of Radiance rooms…). */
const IMIP=(()=>{
  const MIN=600, LOW=96;                         // only pictures wider or taller than MIN; copies down to LOW px
  const M=new WeakMap();                         // picture → {W,H, bb:[x,y,w,h], lv:[null, bitmap½, bitmap¼, …], busy}
  const queue=[]; let running=0, done=0;
  const ok=img=>img && ((typeof HTMLImageElement!=='undefined' && img instanceof HTMLImageElement && img.complete && img.naturalWidth>0) || img._mipOk || (typeof ImageBitmap!=='undefined' && img instanceof ImageBitmap && img._mipOk));
  const sizeOf=img=>[img.naturalWidth||img.width, img.naturalHeight||img.height];
  function big(img){ if(!ok(img)) return false; const [w,h]=sizeOf(img); return w>MIN || h>MIN; }

  // the useful part, read from a small copy (cheap): a 1-px margin at that size, rounded outwards
  async function box(img, W, H){
    const k=Math.max(1, Math.max(W,H)/256), w=Math.max(1,Math.round(W/k)), h=Math.max(1,Math.round(H/k));
    const bm=await createImageBitmap(img,{resizeWidth:w, resizeHeight:h, resizeQuality:'low'});
    const c=(typeof OffscreenCanvas!=='undefined')? new OffscreenCanvas(w,h) : Object.assign(document.createElement('canvas'),{width:w,height:h});
    const x=c.getContext('2d'); x.drawImage(bm,0,0); bm.close&&bm.close();
    const d=x.getImageData(0,0,w,h).data; let x0=w, y0=h, x1=-1, y1=-1;
    for(let y=0;y<h;y++) for(let i=0;i<w;i++) if(d[(y*w+i)*4+3]>2){ if(i<x0)x0=i; if(i>x1)x1=i; if(y<y0)y0=y; if(y>y1)y1=y; }
    if(x1<0) return [0,0,W,H];
    const X0=Math.max(0,Math.floor((x0-1)*k)), Y0=Math.max(0,Math.floor((y0-1)*k)), X1=Math.min(W,Math.ceil((x1+2)*k)), Y1=Math.min(H,Math.ceil((y1+2)*k));
    return [X0,Y0,X1-X0,Y1-Y0];
  }
  async function build(img){
    const e=M.get(img); const [W,H]=[e.W,e.H];
    e.bb=await box(img,W,H);
    const [bx,by,bw,bh]=e.bb;
    // level 0: just the useful part, full size (less to send to the graphics card when zoomed in)
    if(bw*bh < W*H*0.8) e.lv[0]=await createImageBitmap(img,bx,by,bw,bh);
    let src=e.lv[0]||img, sx=e.lv[0]?0:bx, sy=e.lv[0]?0:by, sw=bw, sh=bh;
    for(let L=1; Math.max(bw,bh)/(1<<L)>=LOW; L++){
      const w=Math.max(1,Math.ceil(bw/(1<<L))), h=Math.max(1,Math.ceil(bh/(1<<L)));
      const bm=await createImageBitmap(src,sx,sy,sw,sh,{resizeWidth:w, resizeHeight:h, resizeQuality:'medium'});
      e.lv[L]=bm; src=bm; sx=0; sy=0; sw=w; sh=h;                  // each level from the one before: halving keeps it sharp
      if(typeof markDirty==='function') markDirty();
    }
  }
  function pump(){
    while(running<2 && queue.length){ const img=queue.shift(), e=M.get(img); if(!e) continue; running++;
      build(img).catch(err=>{ e.failed=true; console.warn('mips', err); })
        .finally(()=>{ running--; e.busy=false; done++; if(typeof markDirty==='function') markDirty(); setTimeout(pump,0); }); }
  }
  function prepare(img){
    if(!big(img) || M.has(img)) return;
    const [W,H]=sizeOf(img); M.set(img,{W,H,bb:null,lv:[],busy:true}); queue.push(img); pump();
  }
  /* what to draw for a picture shown dw device pixels wide: {img, sx,sy,sw,sh, bx,by,bw,bh} (source rect in that
     image; bx… = the part of the original it covers) or null = draw the original as it is */
  function pick(img, dw){
    const e=M.get(img); if(!e){ if(big(img)) prepare(img); return null; }
    if(!e.bb) return null;
    const [bx,by,bw,bh]=e.bb, want=dw*bw/e.W;                        // device px the useful part takes
    let L=0; while(e.lv[L+1] && bw/(1<<(L+1))>=want) L++;
    const s=e.lv[L]; if(!s) return L===0 && e.bb ? {img, sx:bx, sy:by, sw:bw, sh:bh, bx,by,bw,bh} : null;
    return {img:s, sx:0, sy:0, sw:s.width, sh:s.height, bx,by,bw,bh};
  }
  // draw img into (x,y,w,h) of c with the copy that fits (c's transform decides the device size)
  function draw(c, img, x, y, w, h){
    if(!big(img)) return false;
    const T=c.getTransform? c.getTransform() : null, sc= T? Math.hypot(T.a,T.b) : 1;
    const p=pick(img, Math.abs(w)*sc); if(!p) return false;
    const kx=w/(img.naturalWidth||img.width), ky=h/(img.naturalHeight||img.height);
    c.drawImage(typeof OLIT!=='undefined'? OLIT.src(p.img, false, p.img===img? null : [p.bx/(img.naturalWidth||img.width), p.by/(img.naturalHeight||img.height), p.bw/(img.naturalWidth||img.width), p.bh/(img.naturalHeight||img.height)]) : p.img, p.sx,p.sy,p.sw,p.sh, x+p.bx*kx, y+p.by*ky, p.bw*kx, p.bh*ky);
    return true;
  }
  // the useful part of a picture in its own pixels (for culling), when known
  // big, and its copies are not ready yet
  const pending=img=>{ if(!big(img)) return false; const e=M.get(img); return !e || (!e.bb && !e.failed); };
  const bbox=img=>{ const e=M.get(img); return e && e.bb; };
  return { prepare, pick, draw, bbox, pending, get stats(){ return {queued:queue.length, running, done}; } };
})();
if(typeof window!=='undefined') window.IMIP=IMIP;
