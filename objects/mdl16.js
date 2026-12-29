"use strict";
/* ============================================================ MDL16 OBJECTS
   A model = its sequences (objects/mdl_seq.js). What an entity shows = its sequence plus every
   sequence chained after it (parts, shadow), each with its own position and draw order.
   Frames are decoded with the engine's own layout (object pixels + soft-edge pixels with alpha);
   all 18 872 frames of the game's 4 787 models decode this way. */
const mdlData = new Map();   // key -> {frames:[all non-empty frames], seqs:[sequences], bytes}
const mdlPix  = new Map();   // merged-canvas cache (previews)
function isMdlKey(key){ const i=state.files.get(key); return !!(i && (i.mdl || /\.mdl16$/i.test(i.name||''))); }
// one decode per file: the render loop asks for every visible object each frame, so without this
// a big map decoded the same sprite hundreds of times while loading (minutes instead of seconds)
const mdlLoading = new Map();
// problems found while decoding/drawing models (shown in the import report, see map/zax_report.js)
const mdlIssues = new Map();   // key -> message
function mdlIssue(key,msg){ if(!mdlIssues.has(key)){ mdlIssues.set(key,String(msg)); console.warn('[MDL]',key,msg); } }
function ensureMdl(key){
  if(mdlData.has(key)) return Promise.resolve(mdlData.get(key));
  let p=mdlLoading.get(key);
  if(!p){ p=loadMdl(key).finally(()=>mdlLoading.delete(key)); mdlLoading.set(key,p); }
  return p;
}
async function loadMdl(key){
  if(mdlData.has(key)) return mdlData.get(key);
  const info=state.files.get(key); if(!info) return null;
  try{
    const d=new Uint8Array(await info.file.arrayBuffer());
    const all=MDL.decodeAll(d);
    // the model's sequences (states + their shadows), see objects/mdl_seq.js
    let seqs=[]; try{ seqs=MDLSEQ.parse(d,all); }catch(_e){ seqs=[]; }
    for(const q of seqs) if(q.isShadow) for(const f of q.frames) f.isShadow=true;
    // only for a file without a sequence table (none in the game): object frames first, densest first
    const frames=all.filter(f=>f.opaque>0);
    frames.sort((a,b)=>(a.isShadow?1:0)-(b.isShadow?1:0) || b.opaque-a.opaque);
    // memory: pixel rows (plain JS arrays) are dropped and decoded again from the file bytes only
    // when a canvas is built — big maps reference hundreds of large sprites
    for(const f of all) f.rows=null;
    const e={frames, seqs, bytes:d, sortY:0};
    try{ e.sortY=MDLSEQ.modelSortY(d, seqs); }catch(_e){ e.sortY=0; }
    try{ e.foot=MDLSEQ.footprint(d, seqs); }catch(_e){ e.foot=null; }
    if(!all.length) mdlIssue(key, 'sin imágenes reconocibles ('+d.length+' bytes)');
    mdlData.set(key,e); return e;
  }catch(err){ mdlIssue(key, 'no se pudo leer: '+(err&&err.message||err)); mdlData.set(key,{frames:[],seqs:[]}); return mdlData.get(key); }
}
function mdlRows(e,f){ if(f.rows) return f.rows; const r=MDL.decodeFrameComposite(e.bytes,f.at); return r?r.rows:[]; }
// What the game shows for an entity: its sequence (the .zax "Cur Sequence"; "Idle" or the first
// state otherwise) AND every sequence chained after it. Each sequence names the next one to render
// with it (the field after the flags): simple models chain Idle → Idle Shadow; composite buildings
// chain several parts, e.g. Houses: Idle → Idle Front → Idle Mid → Idle Middle → Idle Railing →
// Idle Shadow. Every part has its own offset, sort offset, ground flag and cutting lines.
// Animated sequences show their first frame (first non-empty one if the sequence auto-animates).
// Without a sequence table: the most opaque object frame + the most opaque shadow frame.
// Cutting lines (CVerticalCut: x from the hotspot + sort offset of the strip that starts there).
// A cut starts a strip that sorts with the cut's offset; left of the first cut, the sequence's.
// (Checked on the game's models: over 2 300 strips this reading follows the sprite's base line.)
function mdlStrips(q, f, base, W, dy0){
  if(!q || !q.cuts || !q.cuts.length) return null;
  const st=[]; let x0=0, dy=dy0;
  for(const ct of [...q.cuts].sort((a,b)=>a.x-b.x)){
    const cx=Math.max(0, Math.min(W, ct.x-(f.posX||0)));
    if(cx>x0){ st.push({x0, x1:cx, dy}); x0=cx; }
    dy=(ct.sy||0)-base;
  }
  if(x0<W) st.push({x0, x1:W, dy});
  return (st.length>1 || (st.length===1 && st[0].dy!==dy0)) ? st : null;
}
function seqRot0(q){ return q.frames.slice(0, Math.max(1, Math.min(q.frames.length, q.perRot||q.frames.length))); }
function mdlMain(e, seqName){
  if(e.seqs && e.seqs.length){
    const i=MDLSEQ.pick(e.seqs, seqName);
    if(i>=0){
      const q=e.seqs[i], rot0=seqRot0(q);
      let main=rot0[0]; if(q.autoAnimate || !main.opaque){ const ne=rot0.find(f=>f.opaque>0); if(ne) main=ne; }
      const fi=Math.max(0,rot0.indexOf(main));
      const chain=[{q,f:main}], seen=new Set([i]);
      for(let j=q.shadowIdx; j>=0 && j<e.seqs.length && !seen.has(j); j=e.seqs[j].shadowIdx){
        seen.add(j); const z=e.seqs[j]; if(z.editorOnly || !z.frames.length) continue;
        const r=seqRot0(z); let f=r[Math.min(fi, r.length-1)];
        if(!f || !f.opaque) f=r.find(x=>x.opaque>0)||null;
        if(f) chain.push({q:z,f});
      }
      return {main, seq:q, idx:i, mode:q.mode||'normal', chain};
    }
  }
  const obj=e.frames.find(f=>!f.isShadow);
  const main=obj||e.frames[0]||null;
  const shadow= obj ? e.frames.find(f=>f.isShadow && f!==main)||null : null;
  const chain=[]; if(main) chain.push({q:null,f:main}); if(shadow) chain.push({q:null,f:shadow,shadow:true});
  return {main, seq:null, idx:-1, mode:'normal', chain};
}
// A sprite = everything the game draws for one model + sequence, as PARTS (one per chained
// sequence). Part offsets are relative to the main frame's top-left; the object's logical box is
// the main frame (mw × mh). part.dy = its sort offset relative to the object's (main) sort position;
// part.strips = vertical strips from the cutting lines, each with its own sort offset.
const mdlSprites = new Map();
const mdlBroken = new Set();   // models whose canvas could not be built: skipped instead of retried every frame
function mdlSprite(key, seqName){
  try{ return mdlSprite_(key, seqName); }
  catch(err){ mdlBroken.add(key); mdlIssue(key, 'no se pudo componer: '+(err&&err.message||err)); return null; }
}
function mdlSprite_(key, seqName){
  const e=mdlData.get(key); if(!e || mdlBroken.has(key)) return null;
  const sel=mdlMain(e, seqName); const main=sel.main; if(!main) return null;
  const ck=key+'|'+(sel.seq? sel.idx : 'f'); let S=mdlSprites.get(ck); if(S) return S;
  const mk=f=>{ const rr=mdlRows(e,f); if(!rr.length || !f.width) return null; return MDL.toCanvas(rr,f.width,0,false,false); };
  const base=sel.seq? (sel.seq.sortY||0) : 0;
  const parts=[];
  for(const c of sel.chain){
    const q=c.q, f=c.f, cv=mk(f); if(!cv) continue;
    const shadow= q? !!q.isShadow : !!c.shadow;
    const p={ cv, x:(f.posX||0)-(main.posX||0), y:(f.posY||0)-(main.posY||0),
      ground: shadow || !!(q&&q.onGround), shadow, mode: q&&q.mode || 'normal',
      dy: q? (q.sortY||0)-base : 0, name: q? q.name : '', main: f===main, strips:null, q: q||null };
    if(!p.ground && p.mode!=='amplify') p.strips=mdlStrips(q, f, base, cv.width, p.dy);
    parts.push(p);
  }
  if(!parts.length) return null;
  const mw=main.width, mh=main.height;
  let ux0=0, uy0=0, ux1=mw, uy1=mh;
  for(const p of parts){ ux0=Math.min(ux0,p.x); uy0=Math.min(uy0,p.y); ux1=Math.max(ux1,p.x+p.cv.width); uy1=Math.max(uy1,p.y+p.cv.height); }
  const mp=parts.find(p=>p.main)||parts[0], sp=parts.find(p=>p.shadow)||null;
  S={ isSprite:true, parts, obj:mp, sh:sp, mw, mh, ux0, uy0, uw:ux1-ux0, uh:uy1-uy0, width:ux1-ux0, height:uy1-uy0,
      main, seq:sel.seq, mode:sel.mode||'normal', key, ck };
  mdlSprites.set(ck,S); return S;
}
// Everything in ONE canvas (previews, thumbnails, tools): ground parts first, then the rest in
// chain order. Carries the main frame's offset inside it (_ax/_ay), its size (_mw/_mh), the main
// frame (_main) and the sequence (_seq).
function mdlMergedCanvas(key, seqName){
  const S=mdlSprite(key, seqName); if(!S) return null;
  const ck=S.ck+'|merged'; if(mdlPix.has(ck)) return mdlPix.get(ck);
  const cv=document.createElement('canvas'); cv.width=Math.max(1,S.uw); cv.height=Math.max(1,S.uh);
  const o={path:key, seq:seqName, x:-S.ux0, y:-S.uy0, w:S.mw, h:S.mh, sortY:0};
  paintObjects(cv.getContext('2d'), [o], 1, v=>v, v=>v, ()=>null, null);   // same painter as the map
  cv._ax=-S.ux0; cv._ay=-S.uy0; cv._mw=S.mw; cv._mh=S.mh; cv._main=S.main; cv._seq=S.seq;
  mdlPix.set(ck,cv); return cv;
}
// What the game draws for one state of a model, straight from the file bytes, one canvas per frame
// of the animation (tools that work on a loose file: BAM export, recolour). Each frame carries
// (minX,minY) = its top-left relative to the entity position (hotspot). opts.shadows: include shadows.
// draws the parts of one frame (items: {f, dy, ground, strips}) in the game's order into one canvas;
// minX/minY = its top-left relative to the entity position (hotspot)
function mdlDrawItems(items){
  if(!items.length) return null;
  let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
  for(const it of items){ x0=Math.min(x0,it.f.posX); y0=Math.min(y0,it.f.posY); x1=Math.max(x1,it.f.posX+it.f.width); y1=Math.max(y1,it.f.posY+it.f.height); }
  const cv=document.createElement('canvas'); cv.width=Math.max(1,x1-x0); cv.height=Math.max(1,y1-y0); const c=cv.getContext('2d');
  const pieces=[]; items.forEach((it,pi)=>{ const img=MDL.toCanvas(it.f.rows,it.f.width,0,false,false);
    if(it.strips) it.strips.forEach((s,si)=>pieces.push({img,it,s,k:s.dy,pi,si})); else pieces.push({img,it,s:null,k:it.dy,pi,si:0}); });
  pieces.sort((a,b)=>(a.it.ground===b.it.ground?0:a.it.ground?-1:1) || a.k-b.k || a.pi-b.pi || a.si-b.si);
  for(const p of pieces){ const sx=p.s?p.s.x0:0, sw=p.s?p.s.x1-p.s.x0:p.img.width; if(sw>0) c.drawImage(p.img,sx,0,sw,p.img.height,p.it.f.posX-x0+sx,p.it.f.posY-y0,sw,p.img.height); }
  return {canvas:cv, minX:x0, minY:y0, w:cv.width, h:cv.height};
}
// frames of rotation r of a sequence (frames are stored rotation after rotation)
function seqRotN(q, r){ const per=Math.max(1, q.perRot||q.frames.length), n=Math.max(1, Math.min(q.nRot||1, Math.floor(q.frames.length/per)||1));
  const k=((r%n)+n)%n; const out=q.frames.slice(k*per, k*per+per); return out.length? out : q.frames.slice(0, per); }
// One frame of one rotation of a sequence, as the game draws it (creature converter):
// which='obj' → the sequence and the non-shadow parts chained to it; 'shadow' → only its shadows.
// Parts with fewer rotations use the nearest one. Returns null when nothing is drawn.
function mdlComposeFrame(seqs, qi, rot, fi, which){
  const q=seqs[qi]; if(!q) return null;
  const base=q.sortY||0, chain=[q], seen=new Set([qi]);
  for(let j=q.shadowIdx; j>=0 && j<seqs.length && !seen.has(j); j=seqs[j].shadowIdx){ seen.add(j); const z=seqs[j]; if(!z.editorOnly && z.frames.length) chain.push(z); }
  const items=[], nq=Math.max(1,q.nRot||1);
  for(const z of chain){
    const shadow=!!z.isShadow && z!==q; if((which==='shadow')!==shadow) continue;
    const nz=Math.max(1,z.nRot||1), rz= nz===nq ? rot : Math.round(rot*nz/nq)%nz;
    const r=seqRotN(z, rz), f=r[Math.min(fi, r.length-1)]; if(!f || !f.opaque) continue;
    const ground= shadow || !!z.onGround, dy=(z.sortY||0)-base;
    items.push({f, dy, ground, strips: ground? null : mdlStrips(z, f, base, f.width, dy)});
  }
  return mdlDrawItems(items);
}
function mdlComposeBytes(d, seqName, opts){
  opts=opts||{}; const all=MDL.decodeAll(d); let seqs=[]; try{ seqs=MDLSEQ.parse(d,all); }catch(_e){ seqs=[]; }
  const draw=mdlDrawItems;
  if(!seqs.length){
    const fr=all.filter(f=>f.opaque>0 && (!f.isShadow || opts.shadows));
    return {seq:null, parts:[], frames:fr.map(f=>draw([{f,dy:0,ground:false,strips:null}])).filter(Boolean)};
  }
  const i=MDLSEQ.pick(seqs, seqName); if(i<0) return null;
  const q=seqs[i], base=q.sortY||0, chain=[q], seen=new Set([i]);
  for(let j=q.shadowIdx; j>=0 && j<seqs.length && !seen.has(j); j=seqs[j].shadowIdx){ seen.add(j); const z=seqs[j]; if(!z.editorOnly && z.frames.length) chain.push(z); }
  const N=seqRot0(q).length, frames=[];
  for(let fi=0; fi<N; fi++){
    const items=[];
    for(const z of chain){
      const shadow=!!z.isShadow; if(shadow && !opts.shadows && z!==q) continue;
      const r=seqRot0(z), f=r[Math.min(fi, r.length-1)]; if(!f || !f.opaque) continue;
      const ground= shadow || !!z.onGround, dy=(z.sortY||0)-base;
      items.push({f, dy, ground, strips: ground? null : mdlStrips(z, f, base, f.width, dy)});
    }
    const fr=draw(items); if(fr) frames.push(fr);
  }
  return {seq:q.name, parts:chain.map(z=>z.name), frames};
}
// ready image for an MDL object (or null while still decoding): always what the game draws —
// its sequence and every part chained to it. (The old «,»/«.» "layers" showed raw frames one by
// one; they were a workaround from when the frames could not be composed and are gone.)
function mdlObjImage(o){
  const e=mdlData.get(o.path);
  if(!e){ ensureMdl(o.path).then(()=>markDirty()); return null; }
  if(!e.frames.length && !(e.seqs&&e.seqs.length)) return null;
  return mdlSprite(o.path, o.seq);
}
// The model's STATES: sequences that start a chain (Idle, Open, Closed, Broken…). Parts reached
// through another sequence (Idle Front, Idle Shadow…) are not states; editor-only ones neither.
function mdlStates(e){
  if(!e || !e.seqs || !e.seqs.length) return [];
  const linked=new Set(e.seqs.map(q=>q.shadowIdx).filter(i=>i>=0));
  const out=[]; e.seqs.forEach((q,i)=>{ if(!linked.has(i) && q.frames.length && !q.editorOnly) out.push(i); });
  return out;
}
// Entity position (the game's Position X/Y) of a placed model, from its box: hotspot of the main
// frame (mirrored with the object), raised back by the rendering height. Follows moves.
function mdlEntityPos(o, S){
  S=S||mdlObjImage(o); if(!S || !S.isSprite) return null;
  const sx=o.w/S.mw, sy=o.h/S.mh; let hx=-(S.main.posX||0); if(o.flipH) hx=S.mw-hx;
  return {x:o.x+hx*sx, y:o.y-(S.main.posY||0)*sy+(o.rh||0), sx, sy};
}
// Its footprint on the ground in map pixels ([x0,y0,…]) or null (no polygon in the model)
function mdlFootprint(o){
  const e=mdlData.get(o.path); if(!e || !e.foot) return null;
  const P=mdlEntityPos(o); if(!P) return null;
  const f=e.foot, out=new Array(f.length);
  for(let i=0;i<f.length;i+=2){ out[i]=P.x+(o.flipH? -f[i] : f[i])*P.sx; out[i+1]=P.y+f[i+1]*P.sy; }
  return out;
}
// Puts an MDL object in another state like the game does: the entity position (hotspot) stays,
// the box follows the new main frame (keeping any scale the user gave it).
function mdlSetSeq(o, name){
  const S0=mdlSprite(o.path, o.seq); if(!S0) return false;
  const sx=o.w/S0.mw, sy=o.h/S0.mh;
  // the anchor follows the box when the object was moved (or never had one); mirroring included
  const P=mdlEntityPos(o,S0);
  if(P && (o.ax==null || Math.abs(P.x-o.ax)>1.5 || Math.abs(P.y-o.ay)>1.5)){ o.ax=P.x; o.ay=P.y; o.anchored=true; }
  const S=mdlSprite(o.path, name); if(!S) return false;
  o.seq=name;
  o.w=Math.max(1,Math.round(S.mw*sx)); o.h=Math.max(1,Math.round(S.mh*sy));
  const hx= o.flipH ? S.mw+(S.main.posX||0) : -(S.main.posX||0);
  o.x=Math.round(o.ax-hx*sx); o.y=Math.round(o.ay+(S.main.posY||0)*sy-(o.rh||0));
  if(o.sortY!=null){ const q=S.seq, e=mdlData.get(o.path); o.sortY=o.ay+(e&&e.sortY||0)+(q&&q.sortY||0); o.ground=!!(q&&q.onGround); }
  return true;
}
// Objects saved with the old frame "layers": back to the real model, same centre.
async function mdlFixLegacyLayers(m){
  const todo=m.objects.filter(o=>o._oldLayer && isMdlKey(o.path)); if(!todo.length) return;
  for(const o of todo){
    try{ await ensureMdl(o.path); const S=mdlSprite(o.path,o.seq);
      if(S){ const cx=o.x+o.w/2, cy=o.y+o.h/2; o.w=S.mw; o.h=S.mh; o.x=Math.round(cx-o.w/2); o.y=Math.round(cy-o.h/2); } }catch(_e){}
    delete o._oldLayer;
  }
  markDirty(); renderMinimap();
}
// Draws an MDL object into its box (sx,sy, o.w×o.h · unit). part: 'all' | 'shadow' (= the ground
// parts) | 'object' (= the upright parts). Parts stick out of the box at their real offsets; flips
// mirror everything inside the box.
function drawSubFlipped(c,img,sx,sy,sw,sh,dx,dy,dw,dh,fh,fv){
  if(!(sw>0&&sh>0&&dw>0&&dh>0)) return;
  img=OLIT.src(img);                                            // with the light of its object, while the map is drawn (objects/obj_light.js)
  if(!fh&&!fv){ c.drawImage(img,sx,sy,sw,sh,dx,dy,dw,dh); return; }
  c.save(); c.translate(dx+(fh?dw:0), dy+(fv?dh:0)); c.scale(fh?-1:1, fv?-1:1); c.drawImage(img,sx,sy,sw,sh,0,0,dw,dh); c.restore();
}
function drawMdlPart(c,o,sx,sy,unit,img,p,st){
  const scx=o.w*unit/img.mw, scy=o.h*unit/img.mh, W=p.cv.width, H=p.cv.height;
  const x0=st? st.x0 : 0, x1=st? st.x1 : W;
  let lx=p.x+x0, ly=p.y; const lw=x1-x0;
  if(o.flipH) lx=img.mw-(lx+lw);
  if(o.flipV) ly=img.mh-(ly+H);
  if(p.mode==='amplify') drawAmplify(c,p.cv,sx+(o.flipH? img.mw-(p.x+W) : p.x)*scx,sy+ly*scy,W*scx,H*scy,o.flipH,o.flipV);
  else drawSubFlipped(c,p.cv,x0,0,lw,H,sx+lx*scx,sy+ly*scy,lw*scx,H*scy,o.flipH,o.flipV);
}
function drawMdlObj(c,o,sx,sy,unit,img,part){
  if(!img) img=mdlObjImage(o); if(!img) return;
  if(!img.isSprite){ if(part!=='shadow') drawImgFlipped(c,img,sx,sy,o.w*unit,o.h*unit,o.flipH,o.flipV); return; }   // single layer
  for(const g of [true,false]){
    if(g && part==='object') continue;
    if(!g && part==='shadow') continue;
    for(const p of img.parts) if(p.ground===g) drawMdlPart(c,o,sx,sy,unit,img,p,null);
  }
}
// world rectangle actually covered by a drawn MDL object (box + shadow overhang)
function mdlDrawRect(o){
  const S=isMdlKey(o.path)? mdlObjImage(o) : null;
  if(!S || !S.isSprite) return {x:o.x,y:o.y,w:o.w,h:o.h};
  const scx=o.w/S.mw, scy=o.h/S.mh;
  const ux= o.flipH? S.mw-(S.ux0+S.uw) : S.ux0, uy= o.flipV? S.mh-(S.uy0+S.uh) : S.uy0;
  return { x:o.x+ux*scx, y:o.y+uy*scy, w:S.uw*scx, h:S.uh*scy };
}
// Paints objects like the game: first the ground layer (shadows, rugs, street patterns: every part
// whose sequence renders on the ground), then the upright parts. Each part — and each strip of a
// part with cutting lines — is sorted on its own: object sort position + its sort offset.
// Objects placed by hand (no sort position) keep their place in the list.
// X/Y map world → target coordinates, 'unit' = target px per world px.
// skip(o, part) → true leaves that part out (area export: parts that become real animations)
/* The drawing position of each object (v12.9). Objects with a sort position (NWN2, PoR2, ToEE, NWN, imported .zax)
   use it. Those placed by hand without one (Lionheart models, own pictures) go over what they overlap among the
   objects before them in the list. They used to take the position of the previous sorted object in the list, wherever
   that was: after a piece placed high on the map, or a floor, everything dropped next was drawn under the others and
   looked as if it had not been added. Returns Map object → {k, fl: floor under it (or -Infinity), pic: over a picture} */
const FLOOR_K=-5e7;                                    // sort positions below this are floors and rooms
function objKeys(all){
  const K=new Map(), prev=[], some=all.some(o=>o.sortY!=null);
  for(const o of all){
    if(!effVisible(o)) continue;
    const mdl=isMdlKey(o.path);
    let x0=o.x, y0=o.y, x1=o.x+o.w, y1=o.y+o.h;
    if(!mdl){ const im=state.imgCache.get(o.path), bb=im && IMIP.bbox(im);              // without its empty margins
      if(bb && !o.flipH && !o.flipV){ const sx=o.w/(im.naturalWidth||im.width), sy=o.h/(im.naturalHeight||im.height); x0=o.x+bb[0]*sx; y0=o.y+bb[1]*sy; x1=x0+bb[2]*sx; y1=y0+bb[3]*sy; } }
    let k=o.sortY!=null? o.sortY+(o.zo||0) : null, top, fl=-Infinity, pic=false;
    if(k!=null){ top=k; const S=mdl && mdlData.get(o.path) && mdlSprite(o.path,o.seq);
      if(S) for(const p of S.parts){ if(p.ground) continue; if(p.strips) for(const s of p.strips) top=Math.max(top,k+s.dy); else top=Math.max(top,k+p.dy); } }
    else { k=-Infinity;
      if(some || mdl) for(const q of prev) if(q.x0<x1 && q.x1>x0 && q.y0<y1 && q.y1>y0){
        if(q.top>k) k=q.top; if(q.top<FLOOR_K && q.top>fl) fl=q.top; if(!q.mdl) pic=true; }
      top=k; }
    K.set(o,{k,top,fl,pic}); prev.push({x0,y0,x1,y1,top,mdl});
  }
  return K;
}
// list._all: the whole map when list is only what is on screen (so nothing changes order when the view moves)
function paintObjects(c, list, unit, X, Y, getImg, onMissing, skip){
  const G=[], U=[], K=list.some(o=>o.sortY==null)? objKeys(list._all||list) : null;
  for(let li=0; li<list.length; li++){
    const o=list[li];
    const hand=o.sortY==null, e=hand && K.get(o), k= hand? (e? e.k : -Infinity) : o.sortY+(o.zo||0);
    if(!isMdlKey(o.path)){ U.push({o,k,li,pi:0,si:0}); continue; }
    if(mdlBroken.has(o.path)) continue;
    let img=null; try{ img=mdlObjImage(o); }catch(err){ mdlIssue(o.path,'error al dibujar: '+(err&&err.message||err)); continue; }
    if(!img){ U.push({o,k,li,pi:0,si:0,missing:true}); continue; }
    if(!img.isSprite){ U.push({o,k,li,pi:0,si:0,img}); continue; }
    for(let pi=0; pi<img.parts.length; pi++){
      const p=img.parts[pi], arr=p.ground? G : U; if(skip && skip(o,p)) continue;
      if(hand){                                        // by hand: all its parts at its place; what lies on the ground, over the floor it was put on
        if(p.ground && e && (p.shadow? e.fl>-Infinity : e.pic)) U.push({o,img,p,k:p.shadow? e.fl : e.k,li,pi,si:0});
        else if(p.strips) for(let si=0; si<p.strips.length; si++) arr.push({o,img,p,st:p.strips[si],k,li,pi,si});
        else arr.push({o,img,p,k,li,pi,si:0});
        continue; }
      if(p.strips) for(let si=0; si<p.strips.length; si++) arr.push({o,img,p,st:p.strips[si],k:k+p.strips[si].dy,li,pi,si});
      else arr.push({o,img,p,k:k+p.dy,li,pi,si:0});
    }
  }
  const cmp=(a,b)=>(a.k-b.k) || (a.li-b.li) || (a.pi-b.pi) || (a.si-b.si);
  G.sort(cmp); U.sort(cmp);
  const one=it=>{
    if(c.luz){ c.luz(it); return; }                       // the relief of the map (map/lighting.js) wants the order, not the pictures
    const o=it.o, x=X(o.x), y=Y(o.y);
    try{ OLIT.set(o, it.p && (it.p.shadow || (it.p.mode==='amplify' && !o.fx)), it.p && [it.p.x/it.img.mw, it.p.y/it.img.mh, it.p.cv.width/it.img.mw, it.p.cv.height/it.img.mh]);   // its own light, the shade of the others
      if(it.p){ drawMdlPart(c,o,x,y,unit,it.img,it.p,it.st||null); return; }
      if(it.img){ drawImgFlipped(c,it.img,x,y,o.w*unit,o.h*unit,o.flipH,o.flipV); return; }
      if(it.missing){ if(onMissing) onMissing(o,x,y); return; }
      const img= typeof POR2!=='undefined' && POR2.isObj(o) ? POR2.objImage(o)             // Pool of Radiance objects: drawn for their place
        : typeof TOEE!=='undefined' && TOEE.isObj(o) ? TOEE.objImage(o) : getImg(o.path);   // ToEE objects too
      if(img) drawImgFlipped(c,img,x,y,o.w*unit,o.h*unit,o.flipH,o.flipV); else if(onMissing) onMissing(o,x,y);
    }catch(err){ mdlIssue(o.path, 'error al dibujar: '+(err&&err.message||err)); }
  };
  for(const it of G) one(it);
  for(const it of U) one(it);
  OLIT.set(null);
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
// screen-space overhang of a merged MDL (shadows sticking out of the box), for culling; null = unknown yet
function mdlObjScreenPad(o){
  const e=mdlData.get(o.path); if(!e) return null;
  const S=mdlSprite(o.path, o.seq); if(!S) return null;
  const sx=o.w/S.mw*cam.zoom, sy=o.h/S.mh*cam.zoom;
  const ox=Math.max(-S.ux0, S.ux0+S.uw-S.mw, 0)*sx, oy=Math.max(-S.uy0, S.uy0+S.uh-S.mh, 0)*sy;
  return {l:ox,r:ox,t:oy,b:oy};
}
// One failing draw must never stop the loop (that froze the editor with a blank map)
let _loopErr='';
function loop(){
  try{
    if(terrDirty||terrDirtyRect){ flushTerrDirty(); state.dirty=true; }
    if(state.dirty){ try{ draw(); }finally{ state.dirty=false; } }
  }catch(err){
    const m=String(err&&err.message||err);
    if(m!==_loopErr){ _loopErr=m; console.error('[draw]',err); if(typeof zaxLog==='function') zaxLog('Error al dibujar: '+m); toast('⚠ Error al dibujar: '+m, true); }
  }
  requestAnimationFrame(loop);
}
document.addEventListener('DOMContentLoaded',()=>requestAnimationFrame(loop));   // after every script has run

let bgMode='dark';
// "Blend Amplify Light": dst = dst·(1+src) per channel (clamped) — the engine's 16-bit table.
// Canvas has no such operator, so: copy what is below, multiply the sprite into it, keep it only
// where the sprite is, and ADD that on top (dst + dst·src). Works on the editor view and exports.
let _ampCv=null;
function drawAmplify(c,img,x,y,w,h,fh,fv){
  if(!(w>0&&h>0)) return;
  const T=c.getTransform? c.getTransform() : {a:1,b:0,c:0,d:1,e:0,f:0};
  if(T.b||T.c){ drawImgFlipped(c,img,x,y,w,h,fh,fv); return; }      // rotated target: plain draw
  const X0=Math.floor(T.a*x+T.e), Y0=Math.floor(T.d*y+T.f), X1=Math.ceil(T.a*(x+w)+T.e), Y1=Math.ceil(T.d*(y+h)+T.f);
  const cx0=Math.max(0,X0), cy0=Math.max(0,Y0), cx1=Math.min(c.canvas.width,X1), cy1=Math.min(c.canvas.height,Y1);
  const W=cx1-cx0, H=cy1-cy0; if(W<=0||H<=0) return;
  if(!_ampCv) _ampCv=document.createElement('canvas');
  if(_ampCv.width<W) _ampCv.width=W; if(_ampCv.height<H) _ampCv.height=H;
  const t=_ampCv.getContext('2d');
  t.setTransform(1,0,0,1,0,0); t.globalCompositeOperation='copy';
  t.drawImage(c.canvas,cx0,cy0,W,H,0,0,W,H);                                   // what is below
  t.setTransform(T.a,0,0,T.d,T.e-cx0,T.f-cy0);
  t.globalCompositeOperation='multiply'; drawImgFlipped(t,img,x,y,w,h,fh,fv);    // dst·src
  t.globalCompositeOperation='destination-in'; drawImgFlipped(t,img,x,y,w,h,fh,fv);   // only under the sprite
  t.setTransform(1,0,0,1,0,0); t.globalCompositeOperation='source-over';
  c.save(); c.setTransform(1,0,0,1,0,0); c.globalCompositeOperation='lighter';
  c.drawImage(_ampCv,0,0,W,H,cx0,cy0,W,H);                                    // dst + dst·src
  c.restore();
}
// big pictures are drawn from a smaller copy that fits the screen size (objects/img_mips.js)
function drawImgFlipped(c,img,x,y,w,h,fh,fv){
  const whole=()=>OLIT.src(img, IMIP.pending(img));
  if(!fh&&!fv){ if(!IMIP.draw(c,img,x,y,w,h)) c.drawImage(whole(),x,y,w,h); return; }
  c.save(); c.translate(x+(fh?w:0),y+(fv?h:0)); c.scale(fh?-1:1,fv?-1:1); if(!IMIP.draw(c,img,0,0,w,h)) c.drawImage(whole(),0,0,w,h); c.restore();
}
