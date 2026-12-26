"use strict";
/* ============================================================ THE SHADOW OF AN OBJECT, OVER THE OTHER OBJECTS
   The renders of NWN2 and NWN carry their shadow painted on the ground, in the same picture. What stands on that
   ground (a tree by a tall house, a cart in an alley) was drawn over it in full sun, as if cut out and pasted.
   Here each object gets the shade of those that stand between it and the sun.
   · The light of those renders is always the same: sun at the upper left, 45° high, camera at 48.6°. A point h px
     above the ground (on the screen) throws its shadow h·KX to the right and h·KY down. So a point of an object is
     in the shade of another one when ITS OWN shadow would fall inside the other's shadow: a look-up in the picture.
   · Each object is taken as standing on its lower outline. Worked out at a quarter of the size, once, and again only
     for the objects whose neighbours changed. The result goes into the picture that is drawn (objects/obj_light.js),
     so moving around the map costs the same as before.
   · Models of Lionheart receive this shade too, but do not give it: their sun is another one. Rooms and floors, and
     the objects of Pool of Radiance and ToEE (already lit for their place), are left alone.
   map.shade===false: off for the whole map · o.ns: off for one object. */
const OSHADE=(()=>{
  const Q=4, KX=1.069, KY=0.802, SH_A=236, SH_D=44;                      // px of the map per cell · shadow per px of height · what counts as shadow
  const T=(es,en)=>state.lang==='en'? en : es;
  const FIRE=/brazier|lamp|lantern|torch|candle|candel|fire|bonfire|forge|brasero|farol|antorcha|hoguera/i;               // their flame stays lit
  const on=m=>(m||state.map).shade!==false;
  const own=o=>(typeof POR2!=='undefined' && (POR2.isPiece(o)||POR2.isObj(o))) || (typeof TOEE!=='undefined' && TOEE.isObj(o)) || (o.sortY!=null && o.sortY<FLOOR_K) || (typeof NWNI!=='undefined' && NWNI.isObj(o));
  /* ---------------------------------------------------------------- a picture in cells: where it is solid, its shadow, its foot */
  const P=new Map(); let late=false;                                      // late: some picture was not ready
  const pkey=o=>o.path+'|'+(o.seq||'')+'|'+Math.round(o.w)+'|'+Math.round(o.h)+(o.flipH?'h':'')+(o.flipV?'v':'');
  function pic(o){
    const key=pkey(o); let p=P.get(key); if(p!==undefined) return p;
    const W=Math.max(1,Math.ceil(o.w/Q)), H=Math.max(1,Math.ceil(o.h/Q)), mdl=isMdlKey(o.path); if(W*H>6e6){ P.set(key,null); return null; }
    if(mdl){ if(mdlBroken.has(o.path)){ P.set(key,null); return null; } if(!mdlData.get(o.path)){ late=true; return null; } }
    else { const im=state.imgCache.get(o.path); if(!im || (IMIP.pending(im) && !force)){ if(im || state.files.has(o.path)) late=true; return null; } }
    const c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d',{willReadFrequently:true}); x.imageSmoothingEnabled=true;
    const q={path:o.path, seq:o.seq, x:0, y:0, w:o.w, h:o.h, sortY:0, flipH:o.flipH, flipV:o.flipV, visible:true};
    paintObjects(x,[q],1/Q,v=>v/Q,v=>v/Q,k=>state.imgCache.get(k),null,(_o,p)=>p.shadow||p.mode==='amplify');
    const d=x.getImageData(0,0,W,H).data, body=new Uint8Array(W*H), sh=mdl? null : new Uint8Array(W*H); let x0=W,y0=H,x1=-1,y1=-1, sx0=W,sy0=H,sx1=-1,sy1=-1, n=0, ns=0;
    for(let y=0,i=0;y<H;y++) for(let xx=0;xx<W;xx++,i++){ const a=d[i*4+3]; if(a<24) continue;
      const m=Math.max(d[i*4],d[i*4+1],d[i*4+2]); if(sh && a<SH_A && m<SH_D){ sh[i]=a; ns++; if(xx<sx0)sx0=xx; if(xx>sx1)sx1=xx; if(y<sy0)sy0=y; if(y>sy1)sy1=y; }
      else if(a>100){ body[i]=1; n++; if(xx<x0)x0=xx; if(xx>x1)x1=xx; if(y<y0)y0=y; if(y>y1)y1=y; } }
    if(!n){ P.set(key,null); return null; }
    // the foot under each column: its lowest solid cell, but never higher than the ground allows (a tree top hangs over its trunk)
    let bx=x0, bn=0; for(let xx=x0;xx<=x1;xx++) if(body[y1*W+xx]){ bx+=xx-x0; bn++; } bx= bn? x0+(bx-x0)/bn : (x0+x1)/2;
    const foot=new Int16Array(W); let gr=0; for(let xx=x0;xx<=x1;xx++){ let y=y1; while(y>=y0 && !body[y*W+xx]) y--; const g=y1-0.78*Math.abs(xx-bx); if(y>=g-3) gr++; foot[xx]=Math.max(y, Math.round(g)); }
    // how much of what is seen above the foot is height, and how much is depth: a post is all height; a cart or a house, which touch the ground all along, go back too
    const bw=x1-x0+1, bh=y1-y0+1, up=1-Math.min(0.6, 0.5*bw*(gr/bw)/bh);
    if(ns<n*0.03) ns=0;
    p={W,H,body,sh:ns? sh : null,foot,up,x0,y0,x1,y1,sx0,sy0,sx1,sy1, cx:(x0+x1)/2, cy:y1-Math.min((x1-x0)*0.3,(y1-y0)*0.6)};
    if(P.size>1500) P.clear(); P.set(key,p); return p;
  }
  /* ---------------------------------------------------------------- the shade of one object: from the ones before it, towards the sun */
  const R=new Map(); let ids=0, queue=[], sum=0, tLast=0, force=false, jobs=0;   // R: object id → {sig, id, m (cells), W, H, fh, fv, C}
  function solve(o, p, casters){
    const {W,H,body,foot,up}=p, m=new Uint8Array(W*H), X=o.x/Q, Y=o.y/Q; let top=0;
    const C=casters.map(([c,q])=>({sh:q.sh, W:q.W, x0:q.sx0, x1:q.sx1, y0:q.sy0, y1:q.sy1, dx:X-c.x/Q, dy:Y-c.y/Q}));
    for(let x=p.x0;x<=p.x1;x++){ const f=foot[x];
      for(let y=p.y0;y<=p.y1;y++){ const i=y*W+x; if(!body[i]) continue; const h=Math.max(0,f-y)*up, gx=x+h*KX, gy=y+h+h*KY; let v=0;
        for(const c of C){ const a=(gx+c.dx+0.5)|0, b=(gy+c.dy+0.5)|0; if(a<c.x0||a>c.x1||b<c.y0||b>c.y1) continue; const s=c.sh[b*c.W+a]; if(s>v) v=s; }
        if(v){ m[i]=v; if(v>top) top=v; } } }
    if(top<20) return null;
    // a soft edge, only between solid cells (the outline of the object is not a border of the shade)
    const o2=new Uint8Array(W*H), blur=(a,b)=>{ for(let y=p.y0;y<=p.y1;y++) for(let x=p.x0;x<=p.x1;x++){ let s=0,n=0; for(let v=-1;v<=1;v++){ const yy=y+v; if(yy<0||yy>=H) continue; for(let u=-1;u<=1;u++){ const xx=x+u; if(xx<0||xx>=W) continue; const j=yy*W+xx; if(body[j]||a[j]){ s+=a[j]; n++; } } } b[y*W+x]=n? s/n : 0; } };
    blur(m,o2); blur(o2,m); return m;
  }
  function plan(){
    const m=state.map, L=[], K=m.objects.some(o=>o.sortY==null)? objKeys(m.objects) : null, seen=new Set(); late=false; queue=[];
    m.objects.forEach((o,li)=>{ if(!effVisible(o) || o.edOnly || own(o)) return; const p=pic(o); if(!p) return; const e=K && o.sortY==null? K.get(o) : null; L.push({o,p,li,k:o.sortY!=null? o.sortY+(o.zo||0) : e? e.k : -Infinity, gx:o.x/Q+p.cx, gy:o.y/Q+p.cy}); });
    const cast=L.filter(c=>c.p.sh);
    for(const r of L){ const {o,p}=r; seen.add(o.id); let near=[];
      if(!o.ns && cast.length){ const H=p.y1-p.y0, X0=o.x/Q+p.x0, X1=o.x/Q+p.x1+H*KX, Y0=o.y/Q+p.y0, Y1=o.y/Q+p.y1+H*KY;      // where its own shadow can fall
        for(const c of cast){ if(c===r || c.k>r.k || (c.k===r.k && c.li>r.li)) continue;                          // (those drawn later already put their shadow on it)
          const cx=c.o.x/Q, cy=c.o.y/Q; if(cx+c.p.sx0>X1||cx+c.p.sx1<X0||cy+c.p.sy0>Y1||cy+c.p.sy1<Y0) continue;
          if((r.gx-c.gx)*KX+(r.gy-c.gy)*KY<=0) continue; near.push(c); } }
      const sig=near.length? pkey(o)+near.map(c=>pkey(c.o)+'@'+Math.round(c.o.x-o.x)+','+Math.round(c.o.y-o.y)).join(';') : ''; const old=R.get(o.id);
      if(!sig){ if(old) R.delete(o.id); continue; } if(old && old.sig===sig) continue;
      queue.push([o,p,near.map(c=>[c.o,c.p]),sig]); }
    for(const id of [...R.keys()]) if(!seen.has(id)) R.delete(id);
  }
  function run(ms){ const t=performance.now(); let any=false;
    while(queue.length && performance.now()-t<ms){ const [o,p,C,sig]=queue.shift(), m=solve(o,p,C); jobs++; any=true; R.set(o.id,{sig, id:m? ++ids : 0, m, W:p.W, H:p.H, fh:!!o.flipH, fv:!!o.flipV, fire:FIRE.test(o.path), K:new Map()}); }
    return any; }
  // a number that changes when an object that matters changes
  const ph=new Map(), strh=s=>{ let h=ph.get(s); if(h===undefined){ h=7; for(let i=0;i<s.length;i++) h=(h*31+s.charCodeAt(i))|0; if(ph.size>20000) ph.clear(); ph.set(s,h); } return h; };
  function stamp(){ let h=17; const m=state.map, G=new Map(m.groups.map(g=>[g.id,g.visible!==false])); for(const o of m.objects){ if(o.visible===false || (o.groupId!=null && G.get(o.groupId)===false)) continue;
      h=(Math.imul(h,31)+o.id)|0; h=(Math.imul(h,31)+strh(o.path))|0; h=(Math.imul(h,31)+(o.x*7+o.y*13+o.w*3+o.h*5))|0; h=(Math.imul(h,31)+((o.sortY||0)+(o.zo||0))*3+(o.flipH?1:0)+(o.flipV?2:0)+(o.ns?4:0)+(o.seq? strh(o.seq) : 0))|0; } return h; }
  // before each drawing of the map (terrain.js): sees what changed and works out a little
  function tick(){
    if(!on()){ if(R.size){ R.clear(); queue=[]; } sum=0; return; }
    const now=performance.now(), s=stamp(); if((s!==sum || late) && now-tLast>(dragMode? 90 : late? 250 : 0)){ sum=s; tLast=now; plan(); }
    else if(s!==sum) setTimeout(markDirty,95);
    if(queue.length) run(12); if(queue.length || late) setTimeout(markDirty, queue.length? 0 : 260);
  }
  function finish(){ if(!on()) return; force=true; try{ plan(); run(1e9); sum=stamp(); } finally{ force=false; } }   // all of it, now (exports)
  const of=o=>{ const e= o && o.id!=null && !o.ns && R.get(o.id); return e && e.m && on()? e : null; };

  /* ---------------------------------------------------------------- into the picture: d = its pixels, reg = the part of the object it shows (0…1) */
  const WG=new Float32Array(256); for(let i=0;i<256;i++){ const t=Math.max(0,Math.min(1,(i-18)/110)); WG[i]=(0.42+0.58*t*t*(3-2*t))/255; }   // what had no sun loses less
  function paint(d, w, h, e, reg){
    const {m,W,H}=e, X=new Int32Array(w), FX=new Float32Array(w); for(let x=0;x<w;x++){ let u=reg[0]+(x+0.5)/w*reg[2]; if(e.fh) u=1-u; u=Math.max(0,Math.min(W-1.001,u*W-0.5)); X[x]=u|0; FX[x]=u-(u|0); }
    for(let y=0;y<h;y++){ let v=reg[1]+(y+0.5)/h*reg[3]; if(e.fv) v=1-v; v=Math.max(0,Math.min(H-1.001,v*H-0.5)); const y0=v|0, fy=v-y0, r0=y0*W, r1=Math.min(H-1,y0+1)*W;
      for(let x=0;x<w;x++){ const i=(y*w+x)*4, a=d[i+3]; if(a<8) continue; const c=X[x], c1=c+1<W? c+1 : c, fx=FX[x], s=(m[r0+c]*(1-fx)+m[r0+c1]*fx)*(1-fy)+(m[r1+c]*(1-fx)+m[r1+c1]*fx)*fy; if(s<2) continue;
        const r=d[i], g=d[i+1], b=d[i+2]; if(e.fire && r>150 && r-b>55) continue; if(a<SH_A && r<SH_D && g<SH_D && b<SH_D) continue; const k=1-s*WG[(r*54+g*183+b*19)>>8]; d[i]=r*k; d[i+1]=g*k; d[i+2]=b*k; } }
  }
  function toggle(v){ const m=state.map; if(v==null? on() : !v) m.shade=false; else delete m.shade; sum=0; markDirty(); if(typeof GFDOC!=='undefined') GFDOC.touch(); toast(on()? T('Las sombras de NWN2 y NWN oscurecen a los demás objetos','The shadows of NWN2 and NWN darken the other objects') : T('Las sombras solo se ven en el suelo','The shadows show only on the ground')); }
  return { tick, finish, of, paint, toggle, on, pic, plan, own, KX, KY, get info(){ return {shaded:[...R.values()].filter(e=>e.m).length, seen:R.size, queue:queue.length, jobs, late}; } };
})();
if(typeof window!=='undefined') window.OSHADE=OSHADE;
