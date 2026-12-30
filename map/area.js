"use strict";
/* ===================== IE AREA (third mode) =====================
   Everything a BG1/BG2 EE / EET area needs besides the picture:
   · search map (SR: walkable materials / obstacles), height map (HT), light map (LM),
     painted on the engine's own 16×12 px grid;
   · wall polygons (actors behind a building/tree get covered) — drawn by hand or built
     automatically from the objects' silhouettes, with the baseline at the object's foot;
   · entrances and travel regions (exits to other areas);
   · area settings (resref, type flags, weather, songs, optional night version).
   Export = ZIP with ARE, WED, TIS, MOS, SR/HT/LM BMP (+ N files) and the WeiDU installer: .tp2 (install only) + lib/RES.tph (macro) + tra/<language>/*.tra (texts). */
const AREA = (()=>{
  const MAT=[ // [es, en, display colour]
    ['Obstáculo','Obstacle','#d23b3b'],['Arena','Sand','#d8b56a'],['Madera','Wood','#9a6a3a'],['Madera (cruje)','Wood (creaky)','#7a4f2a'],
    ['Piedra (eco)','Stone (echo)','#7b8aa3'],['Hierba','Grass','#4fae4f'],['Agua','Water','#3a7bd5'],['Piedra','Stone','#9aa0a8'],
    ['Obstáculo (deja ver)','Obstacle (see-through)','#e08a3a'],['Madera 2','Wood 2','#a8764a'],['Muro','Wall','#8a2a2a'],['Agua 2','Water 2','#4b8fe0'],
    ['Agua profunda','Deep water','#1f3f8f'],['Tejado','Roof','#9a5fc0'],['Salida mapamundi','Worldmap exit','#e3d13b'],['Hierba 2','Grass 2','#62c062']];
  const MATC=MAT.map(m=>{ const n=parseInt(m[2].slice(1),16); return [n>>16,(n>>8)&255,n&255]; });
  const FLAGS=[['outdoor',1],['daynight',2],['weather',4],['city',8],['forest',16],['dungeon',32],['night',64],['rest',128]];
  let tool='sr', size=96, srVal=5, htVal=8, lmCol='#ffffff', bucket=false, ovAlpha=0.45;
  let draft=null, sel=null, drag=null, gridDirty=true, cur=null;
  const VIEW={walls:true, travel:true, entr:true};          // show / hide (game areas start with walls hidden)
  const gcv=document.createElement('canvas');
  const en=()=>state.lang==='en';

  /* ---------- model */
  // «Escala BG»: a new map is drawn at Lionheart's size, but BG characters are smaller, so the area is
  // exported at a scale (like resizing a picture). Everything the area holds lives in map (world)
  // pixels; the search/height/light grid is the engine's 16×12 grid OF THE EXPORTED PICTURE, so one
  // cell covers 16/s × 12/s map pixels and what is painted is exactly what the game gets.
  // Game areas are already at BG size: always 1.
  const scaleOf=(m,a)=>{ m=m||state.map; a=a||m.area; return m.ie||!a ? 1 : Math.max(0.1,Math.min(2,+a.scale||1)); };
  function dims(m,a){ m=m||state.map; const s=scaleOf(m,a), Wp=Math.ceil(mapPxW(m)*s/64)*64, Hp=Math.ceil(mapPxH(m)*s/64)*64;
    return {Wp,Hp,gw:Math.ceil(Wp/16),gh:Math.ceil(Hp/12),tw:Wp/64,th:Hp/64, s, cw:16/s, ch:12/s, Ww:Wp/s, Hw:Hp/s}; }
  /* ---------- the mod's prefix (v12.7): asked when a map is made, remembered for the next ones. The area's name is the
     prefix and a number (6 characters, as BG's: AR0700): AV → AV0001, AV0002…; AVX → AVX001. Every file of the area
     comes from that name (AV0001.ARE, .WED, .TIS, AV0001SR.BMP, its animations…). */
  const PFX_KEY='gf.modPrefix', PFXN_KEY='gf.modPrefixN';
  const cleanPfx=p=>String(p||'').toUpperCase().replace(/[^A-Z0-9_#-]/g,'').slice(0,4);
  function prefix(){ try{ return cleanPfx(localStorage.getItem(PFX_KEY)||''); }catch(_e){ return ''; } }
  function setPrefix(p){ p=cleanPfx(p); try{ if(p.length>=2) localStorage.setItem(PFX_KEY,p); }catch(_e){} return p; }
  const usedN=()=>{ try{ return JSON.parse(localStorage.getItem(PFXN_KEY)||'{}')||{}; }catch(_e){ return {}; } };
  // a name taken: the next one goes after it
  function markRes(p, r){ p=cleanPfx(p); r=String(r||'').toUpperCase(); if(p.length<2 || !r.startsWith(p)) return; const n=parseInt(r.slice(p.length),10); if(!(n>0)) return;
    const U=usedN(); if((U[p]|0)<n){ U[p]=n; try{ localStorage.setItem(PFXN_KEY, JSON.stringify(U)); }catch(_e){} } }
  // the next free name with the prefix (not one of the game's areas, when the game is loaded); take: keep it as used
  function nextRes(p, take){
    p=cleanPfx(p); if(p.length<2) return null; const dg=6-p.length, top=10**dg; let n=(usedN()[p]|0)+1;
    for(let k=0;k<top;k++,n++){ if(n>=top) n=1; const r=p+String(n).padStart(dg,'0');
      if(typeof IERES!=='undefined' && IERES.loaded && IERES.has(r,'ARE')) continue;
      if(take) markRes(p,r); return r; }
    return p+'1'.padStart(dg,'0');
  }
  function defaults(m){
    const nm=(m.source&&m.source.name||'').replace(/\.[^.]+$/,''), pf=prefix();
    return { v:1, resref:(pf && nextRes(pf,true))||'AR9900', prefix:pf, modName:(nm? nm.replace(/[^A-Za-z0-9_]+/g,'_').slice(0,24) : 'MiArea')||'MiArea', script:'',
      flags:{outdoor:true,daynight:true,weather:true,city:false,forest:false,dungeon:false,night:false,rest:false},
      rain:20, snow:0, lightning:10, songDay:0, songNight:0, srDefault:5, nightDark:65,
      gw:0, gh:0, gs:1, sr:null, ht:null, lm:null, walls:[], travel:[], entr:[], nextId:1,
      scale:1, refShow:false, refX:null, refY:null, animOn:true, animSel:{}, nightLights:true, doorsOn:true, doorSel:{} };
  }
  function fit(a,m){
    const d=dims(m,a), gs=+a.gs||1; if(a.gw===d.gw && a.gh===d.gh && a.sr && gs===d.s) return;
    const n=d.gw*d.gh, sr=new Uint8Array(n).fill(a.srDefault??5), ht=new Uint8Array(n).fill(8), lm=new Uint8Array(n*3).fill(255);
    let ln= a.ln ? new Uint8Array(n*3).fill(128) : null;
    if(a.sr && a.gw){
      // the old grid is re-read by map position (cell centre → old cell), so a bigger map or a new
      // scale keeps everything where it was painted
      const ocw=16/gs, och=12/gs, sxOf=x=>Math.min(a.gw-1,Math.floor((x+0.5)*d.cw/ocw)), syOf=y=>Math.min(a.gh-1,Math.floor((y+0.5)*d.ch/och));
      for(let y=0;y<d.gh;y++){ const sy=syOf(y); for(let x=0;x<d.gw;x++){ const s=sy*a.gw+sxOf(x), i=y*d.gw+x;
        sr[i]=a.sr[s]; ht[i]=a.ht[s]; lm[i*3]=a.lm[s*3]; lm[i*3+1]=a.lm[s*3+1]; lm[i*3+2]=a.lm[s*3+2];
        if(ln){ ln[i*3]=a.ln[s*3]; ln[i*3+1]=a.ln[s*3+1]; ln[i*3+2]=a.ln[s*3+2]; } } }
    }
    Object.assign(a,{gw:d.gw,gh:d.gh,gs:d.s,sr,ht,lm,ln}); gridDirty=true;
  }
  function A(){ const m=state.map; if(!m.area) m.area=defaults(m); fit(m.area,m); return m.area; }
  const b64=u=>{ let s=''; for(let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null,u.subarray(i,i+32768)); return btoa(s); };
  const unb64=s=>{ const t=atob(s||''), u=new Uint8Array(t.length); for(let i=0;i<t.length;i++) u[i]=t.charCodeAt(i); return u; };
  function serialize(m){ const a=m.area; if(!a) return null; fit(a,m); return {...a, sr:b64(a.sr), ht:b64(a.ht), lm:b64(a.lm), ln:a.ln?b64(a.ln):null}; }
  function load(m,d){
    VIEW.walls=VIEW.travel=VIEW.entr=true;
    if(!d){ m.area=null; sel=null; draft=null; gridDirty=true; return; }
    const a={...defaults(m),...d, flags:{...defaults(m).flags,...(d.flags||{})}};
    a.sr=unb64(d.sr); a.ht=unb64(d.ht); a.lm=unb64(d.lm); a.ln=d.ln? unb64(d.ln) : null;
    if(a.ln && a.ln.length!==a.gw*a.gh*3) a.ln=null;
    if(a.sr.length!==a.gw*a.gh || a.ht.length!==a.gw*a.gh || a.lm.length!==a.gw*a.gh*3){ a.sr=a.ht=a.lm=null; a.gw=a.gh=0; }
    if(d.gs==null) a.gs=1;                                     // maps saved before «Escala BG»
    m.area=a; sel=null; draft=null; gridDirty=true;
  }
  const typeWord=a=>FLAGS.reduce((w,[k,b])=>w|(a.flags[k]?b:0),0);
  /* ---------- undo (shares the editor's undo stack) */
  function snap(){ const a=A(); return {kind:'area', data:{...a, sr:a.sr.slice(), ht:a.ht.slice(), lm:a.lm.slice(), ln:a.ln?a.ln.slice():null, walls:JSON.parse(JSON.stringify(a.walls)), travel:JSON.parse(JSON.stringify(a.travel)), entr:JSON.parse(JSON.stringify(a.entr)), flags:{...a.flags}}}; }
  function pushUndo(){ terrUndoPush(snap()); }
  function undoApply(e){ const inv=snap(); state.map.area=e.data; sel=null; draft=null; gridDirty=true; renderPanel(); markDirty(); return inv; }

  /* ---------- grid painting */
  const cell=()=>{ const s=scaleOf(); return {cw:16/s, ch:12/s}; };
  function paintAt(wx,wy){
    const a=A(), {cw,ch}=cell(), r=size/2, x0=Math.max(0,Math.floor((wx-r)/cw)), x1=Math.min(a.gw-1,Math.floor((wx+r)/cw)), y0=Math.max(0,Math.floor((wy-r)/ch)), y1=Math.min(a.gh-1,Math.floor((wy+r)/ch));
    const lc=hexRgb(lmCol);
    for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++){ const cx=(x+0.5)*cw, cy=(y+0.5)*ch; if((cx-wx)**2+(cy-wy)**2>r*r && !(x===Math.floor(wx/cw)&&y===Math.floor(wy/ch))) continue;
      const i=y*a.gw+x; if(tool==='sr') a.sr[i]=srVal; else if(tool==='ht') a.ht[i]=htVal; else if(tool==='lm'||(tool==='ln'&&a.ln)){ const G=tool==='ln'?a.ln:a.lm; G[i*3]=lc[0]; G[i*3+1]=lc[1]; G[i*3+2]=lc[2]; } }
    gridDirty=true; markDirty();
  }
  function bucketAt(wx,wy){
    const a=A(), {cw,ch}=cell(), gx=Math.floor(wx/cw), gy=Math.floor(wy/ch); if(gx<0||gy<0||gx>=a.gw||gy>=a.gh) return;
    const G= tool==='ht'? a.ht : a.sr, from=G[gy*a.gw+gx], to= tool==='ht'? htVal : srVal; if(from===to) return;
    const st=[gy*a.gw+gx]; while(st.length){ const i=st.pop(); if(G[i]!==from) continue; G[i]=to; const x=i%a.gw, y=(i/a.gw)|0;
      if(x>0) st.push(i-1); if(x<a.gw-1) st.push(i+1); if(y>0) st.push(i-a.gw); if(y<a.gh-1) st.push(i+a.gw); }
    gridDirty=true; markDirty();
  }
  function fillAll(){ pushUndo(); const a=A(); if(tool==='ht') a.ht.fill(htVal); else if(tool==='lm'||(tool==='ln'&&a.ln)){ const G=tool==='ln'?a.ln:a.lm, c=hexRgb(lmCol); for(let i=0;i<a.gw*a.gh;i++){ G[i*3]=c[0]; G[i*3+1]=c[1]; G[i*3+2]=c[2]; } } else a.sr.fill(srVal); gridDirty=true; markDirty(); }
  const hexRgb=h=>{ const n=parseInt(String(h).slice(1),16); return [n>>16,(n>>8)&255,n&255]; };
  function gridCanvas(){
    const a=A(), grid=(tool==='sr'||tool==='ht'||tool==='lm'||(tool==='ln'&&a.ln))?tool:'obst'; if(!gridDirty && gcv._tool===grid) return gcv; gridDirty=false; gcv._tool=grid;
    const BLOCK=[1,0,0,0,0,0,0,0,1,0,1,0,1,1,0,0];          // other tools: only what can't be walked is shown
    gcv.width=a.gw; gcv.height=a.gh; const c=gcv.getContext('2d'), im=c.createImageData(a.gw,a.gh), d=im.data;
    for(let i=0;i<a.gw*a.gh;i++){ let r,g,b;
      if(grid==='ht'){ const v=a.ht[i]*17; r=g=b=v; } else if(grid==='lm'||grid==='ln'){ const G=grid==='ln'?a.ln:a.lm; r=G[i*3]; g=G[i*3+1]; b=G[i*3+2]; } else [r,g,b]=MATC[a.sr[i]];
      d[i*4]=r; d[i*4+1]=g; d[i*4+2]=b; d[i*4+3]= grid==='obst' && !BLOCK[a.sr[i]] ? 0 : 255; }
    c.putImageData(im,0,0); return gcv;
  }

  /* ---------- reference character («Escala BG»): a BG-sized sprite drawn at the size it will have
     in this map once exported, so the scale is set by eye (the user's own template by default) */
  // map/hero.js: BG's fighter, standing on the point between his feet (refX, refY)
  function refRect(){                                   // world rect of the picture
    const a=A(); if(!a.refShow) return null; const im=HERO.sprite(0,0,null); if(!im) return null;
    const s=scaleOf();
    if(a.refX==null){ a.refX=Math.round(cam.x+cv.clientWidth/cam.zoom/2); a.refY=Math.round(cam.y+cv.clientHeight/cam.zoom/2+im.hy/s/2); }
    return {x:a.refX-im.hx/s, y:a.refY-im.hy/s, w:im.w/s, h:im.h/s, im};
  }
  function drawRef(c){
    const R=refRect(); if(!R) return;
    const a=A(), X=w2sX(a.refX), Y=w2sY(a.refY), z=cam.zoom/scaleOf(), top=Y-R.im.hy*z;
    HERO.ring(c,X,Y,z); HERO.draw(c,R.im,X,Y,z);
    c.save(); c.font='bold 11px ui-monospace,monospace'; c.fillStyle='#bfffcb'; c.strokeStyle='#0c0e11'; c.lineWidth=3; c.textAlign='center';
    const lab=`BG · ${Math.round(scaleOf()*100)}%`; c.strokeText(lab,X,top-5); c.fillText(lab,X,top-5);
    c.restore();
  }
  const refHit=(P)=>{ const R=refRect(); return R && P.x>=R.x-4/cam.zoom && P.x<=R.x+R.w+4/cam.zoom && P.y>=R.y-4/cam.zoom && P.y<=R.y+R.h+8/cam.zoom ? R : null; };

  /* ---------- geometry helpers */
  const ptIn=(pts,x,y)=>{ let c=false; for(let i=0,j=pts.length-2;i<pts.length;j=i,i+=2){ const xi=pts[i],yi=pts[i+1],xj=pts[j],yj=pts[j+1]; if(((yi>y)!==(yj>y)) && x<(xj-xi)*(y-yi)/(yj-yi)+xi) c=!c; } return c; };
  function hit(wx,wy){
    const a=A(), tol=10/cam.zoom;
    if(sel){ const it=item(sel); if(it && it.pts) for(let i=0;i<it.pts.length;i+=2) if(Math.hypot(it.pts[i]-wx,it.pts[i+1]-wy)<=tol) return {...sel,vert:i}; }
    if(VIEW.entr) for(const e of a.entr) if(Math.hypot(e.x-wx,e.y-wy)<=tol*1.4) return {kind:'entr',id:e.id};
    if(VIEW.travel) for(let i=a.travel.length-1;i>=0;i--) if(ptIn(a.travel[i].pts,wx,wy)) return {kind:'travel',id:a.travel[i].id};
    if(VIEW.walls) for(let i=a.walls.length-1;i>=0;i--) if(ptIn(a.walls[i].pts,wx,wy)) return {kind:'wall',id:a.walls[i].id};
    return null;
  }
  function item(s){ if(!s) return null; const a=A(); const L= s.kind==='wall'?a.walls : s.kind==='travel'?a.travel : a.entr; return L.find(x=>x.id===s.id)||null; }
  function removeSel(){ if(!sel) return; pushUndo(); const a=A(); const k= sel.kind==='wall'?'walls': sel.kind==='travel'?'travel':'entr'; a[k]=a[k].filter(x=>x.id!==sel.id); sel=null; renderPanel(); markDirty(); }
  function closeDraft(){
    if(!draft || draft.pts.length<6){ draft=null; markDirty(); return; }
    pushUndo(); const a=A(), id=a.nextId++;
    if(draft.kind==='wall') a.walls.push({id, pts:draft.pts, base:null, flags:9});
    else a.travel.push({id, name:'Tran'+String(a.travel.length+1).padStart(2,'0'), pts:draft.pts, dest:'', entrance:''});
    sel={kind:draft.kind,id}; draft=null; renderPanel(); markDirty();
  }
  const orientOf=(dx,dy)=>{ // IE: 0 = south, clockwise in 16 steps (4 = west, 8 = north, 12 = east)
    const ang=Math.atan2(-dx,dy); return ((Math.round(ang/(Math.PI/8))%16)+16)%16; };

  /* ---------- pointer input (area mode) */
  function evW(e){ const r=cv.getBoundingClientRect(); return {x:s2wX(e.clientX-r.left), y:s2wY(e.clientY-r.top)}; }
  cv.addEventListener('pointerdown',e=>{
    if(state.mode!=='area' || e.button!==0 || spaceDown) return;
    e.preventDefault(); e.stopImmediatePropagation(); const P=evW(e);
    // records (actors, regions, containers, ambients…) are edited the same in game areas and new areas
    const IE= typeof IEAREA!=='undefined' && IEAREA.active();
    if(IE && IEAREA.downPlace(P,e)){ cv.setPointerCapture(e.pointerId); return; }          // placing a new record / picking a point
    if(!state.map.ie && !draft && (tool==='select'||e.altKey) && refHit(P)){ const a=A(); drag={kind:'ref', dx:P.x-a.refX, dy:P.y-a.refY}; cv.setPointerCapture(e.pointerId); return; }
    if(tool==='tile'){ if(state.map.ie){ IEAREA.tileDown(P,e); cv.setPointerCapture(e.pointerId); } return; }
    if(tool==='walk'){ walkClick(P); return; }
    if(tool==='sr'||tool==='ht'||tool==='lm'||tool==='ln'){ pushUndo(); if(bucket && tool!=='lm' && tool!=='ln'){ bucketAt(P.x,P.y); return; } drag={kind:'paint',last:P}; paintAt(P.x,P.y); cv.setPointerCapture(e.pointerId); return; }
    if(tool==='wall'||tool==='travel'){
      if(draft && draft.kind!==tool) draft=null;
      if(!draft) draft={kind:tool,pts:[]};
      const n=draft.pts.length; if(n>=6 && Math.hypot(draft.pts[0]-P.x,draft.pts[1]-P.y)<=10/cam.zoom){ closeDraft(); return; }
      if(n>=2 && Math.hypot(draft.pts[n-2]-P.x,draft.pts[n-1]-P.y)<=4/cam.zoom) return;   // 2nd click of a double-click
      draft.pts.push(Math.round(P.x),Math.round(P.y)); markDirty(); return;
    }
    if(tool==='entr'){ pushUndo(); const a=A(), id=a.nextId++; const en_={id,name:'Exit'+String(a.entr.length+1).padStart(2,'0'),x:Math.round(P.x),y:Math.round(P.y),orient:0}; a.entr.push(en_); sel={kind:'entr',id}; drag={kind:'orient',it:en_}; cv.setPointerCapture(e.pointerId); renderPanel(); markDirty(); return; }
    // select / move — handles of the selected game item first, then game items (actors, doors, containers…)
    // win over the big wall / exit polygons
    if(IE && IEAREA.downHandle(P,e)){ cv.setPointerCapture(e.pointerId); return; }
    const h=hit(P.x,P.y);
    if(IE){
      if((!h || (h.vert==null && (h.kind==='wall'||h.kind==='travel'))) && IEAREA.downPick(P,e)){ sel=null; renderPanel(); markDirty(); cv.setPointerCapture(e.pointerId); return; }
      IEAREA.clearSel(); if(h) IEAREA.tab='obj'; }
    sel=h?{kind:h.kind,id:h.id}:null; renderPanel(); markDirty();
    if(h){ pushUndo(); const it=item(h); drag={kind:h.vert!=null?'vert':'move', it, vert:h.vert, start:P, orig: it.pts? it.pts.slice() : [it.x,it.y], base: it.base? it.base.slice():null}; cv.setPointerCapture(e.pointerId); }
  }, true);
  cv.addEventListener('pointermove',e=>{
    if(state.mode!=='area') return; const P=evW(e); cur=P;
    if(typeof IEAREA!=='undefined' && IEAREA.active() && IEAREA.move(P,e)){ markDirty(); return; }
    if(drag){
      if(drag.kind==='paint'){ const d=Math.hypot(P.x-drag.last.x,P.y-drag.last.y), st=Math.max(4,size/4), n=Math.ceil(d/st);
        for(let i=1;i<=n;i++) paintAt(drag.last.x+(P.x-drag.last.x)*i/n, drag.last.y+(P.y-drag.last.y)*i/n); drag.last=P; }
      else if(drag.kind==='ref'){ const a=A(); a.refX=Math.round(P.x-drag.dx); a.refY=Math.round(P.y-drag.dy); }
      else if(drag.kind==='orient'){ const dx=P.x-drag.it.x, dy=P.y-drag.it.y; if(Math.hypot(dx,dy)>6/cam.zoom) drag.it.orient=orientOf(dx,dy); }
      else if(drag.kind==='vert'){ drag.it.pts[drag.vert]=Math.round(P.x); drag.it.pts[drag.vert+1]=Math.round(P.y); }
      else if(drag.kind==='move'){ const dx=Math.round(P.x-drag.start.x), dy=Math.round(P.y-drag.start.y);
        if(drag.it.pts){ for(let i=0;i<drag.orig.length;i+=2){ drag.it.pts[i]=drag.orig[i]+dx; drag.it.pts[i+1]=drag.orig[i+1]+dy; } if(drag.base) drag.it.base=[drag.base[0]+dx,drag.base[1]+dy,drag.base[2]+dx,drag.base[3]+dy]; }
        else { drag.it.x=drag.orig[0]+dx; drag.it.y=drag.orig[1]+dy; } }
    }
    markDirty();
  });
  cv.addEventListener('dblclick',()=>{ if(state.mode!=='area') return; if(draft) closeDraft(); else if(typeof IEAREA!=='undefined' && IEAREA.active()) IEAREA.dbl(); });
  const end=()=>{ if(state.mode!=='area') return; if(typeof IEAREA!=='undefined' && IEAREA.active() && IEAREA.up()) return; if(drag && drag.kind!=='paint' && drag.kind!=='ref') renderPanel(); drag=null; };
  cv.addEventListener('pointerup',end); cv.addEventListener('pointercancel',end);
  cv.addEventListener('pointerleave',()=>{ if(state.mode==='area'){ cur=null; markDirty(); } });
  function key(e){
    if(typeof IEAREA!=='undefined' && IEAREA.active() && !draft && IEAREA.key(e)) return true;
    if(e.key==='Enter'){ closeDraft(); return true; }
    if(e.key==='Escape' && walker && [walker,...mates].some(w=>w.path.length)){ for(const w of [walker,...mates]) w.path=[]; markDirty(); return true; }
    if(e.key==='Escape'){ if(draft){ draft=null; markDirty(); return true; } if(sel){ sel=null; renderPanel(); markDirty(); return true; }
      if(typeof IEAREA!=='undefined' && IEAREA.clearSel()){ renderPanel(); markDirty(); return true; } return false; }
    if(e.key==='Backspace' && draft){ draft.pts.length=Math.max(0,draft.pts.length-2); markDirty(); return true; }
    if((e.key==='Delete'||e.key==='Backspace') && sel){ removeSel(); return true; }
    if(e.ctrlKey||e.metaKey) return false;
    const k=e.key.toLowerCase(), map={v:'select',s:'sr',h:'ht',l:'lm',w:'wall',n:'entr',t:'travel',g:'tile',p:'walk'};
    if(map[k]){ setTool(map[k]); return true; }
    if(k==='['||k===']'){ size=Math.max(8,Math.min(1200,Math.round(size*(k===']'?1.2:1/1.2)))); syncBar(); markDirty(); return true; }
    return false;
  }

  /* ---------- automatic walls from object silhouettes */
  const objDrawRect=o=>mdlDrawRect(o);
  function contours(G,w,h){                    // outer loops of a binary grid (holes filled), clockwise, filled on the right
    const reach=new Uint8Array(w*h), st=[]; for(let x=0;x<w;x++){ st.push(x, (h-1)*w+x); } for(let y=0;y<h;y++){ st.push(y*w, y*w+w-1); }
    while(st.length){ const i=st.pop(); if(reach[i]||G[i]) continue; reach[i]=1; const x=i%w, y=(i/w)|0; if(x>0) st.push(i-1); if(x<w-1) st.push(i+1); if(y>0) st.push(i-w); if(y<h-1) st.push(i+w); }
    for(let i=0;i<w*h;i++) if(!G[i] && !reach[i]) G[i]=1;
    const at=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&G[y*w+x]; const out=new Map(), W1=w+1, key=(x,y)=>y*W1+x;
    const add=(x0,y0,x1,y1)=>{ const k=key(x0,y0); if(!out.has(k)) out.set(k,[]); out.get(k).push([x1,y1]); };
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(G[y*w+x]){
      if(!at(x,y-1)) add(x,y,x+1,y); if(!at(x+1,y)) add(x+1,y,x+1,y+1); if(!at(x,y+1)) add(x+1,y+1,x,y+1); if(!at(x-1,y)) add(x,y+1,x,y); }
    const loops=[];
    for(const [k0] of out){ while(out.has(k0) && out.get(k0).length){
      let sx=k0%W1, sy=(k0/W1)|0, px=sx, py=sy, dx=0, dy=0; const pts=[];
      for(let guard=0;guard<1e6;guard++){
        const L=out.get(key(px,py)); if(!L||!L.length) break;
        let j=0; if(L.length>1){ let bestT=9; L.forEach(([nx,ny],q)=>{ const ex=nx-px, ey=ny-py, turn=(dx*ey-dy*ex); const pr= turn>0?0 : turn===0?1:2; if(pr<bestT){ bestT=pr; j=q; } }); }
        const [nx,ny]=L.splice(j,1)[0]; if(!L.length) out.delete(key(px,py));
        const ndx=nx-px, ndy=ny-py; if(ndx!==dx||ndy!==dy) pts.push(px,py); dx=ndx; dy=ndy; px=nx; py=ny;
        if(px===sx&&py===sy) break; }
      if(pts.length>=6) loops.push(pts); } }
    return loops;
  }
  function simplify(pts,eps){                  // Douglas–Peucker on a closed loop
    const n=pts.length/2; if(n<=4) return pts;
    let far=0, fd=-1; for(let i=1;i<n;i++){ const d=(pts[i*2]-pts[0])**2+(pts[i*2+1]-pts[1])**2; if(d>fd){ fd=d; far=i; } }
    const P=i=>[pts[(i%n)*2],pts[(i%n)*2+1]];
    const keep=new Uint8Array(n); keep[0]=keep[far]=1;
    const rec=(a,b)=>{ if(b-a<2) return; const [ax,ay]=P(a),[bx,by]=P(b); let mi=-1, md=eps; const L=Math.hypot(bx-ax,by-ay)||1;
      for(let i=a+1;i<b;i++){ const [x,y]=P(i), d=Math.abs((bx-ax)*(ay-y)-(ax-x)*(by-ay))/L; if(d>md){ md=d; mi=i; } }
      if(mi>=0){ keep[mi%n]=1; rec(a,mi); rec(mi,b); } };
    rec(0,far); rec(far,n);
    const out=[]; for(let i=0;i<n;i++) if(keep[i]) out.push(pts[i*2],pts[i*2+1]); return out;
  }
  /* ---------- 🚶 walk test: the BG-sized character walks where the search map lets it (A* on the
     16×12 grid, closed doors block their cells), lit by the light map (or the night one), covered
     by the walls it goes behind; it tells the footstep material and the exit it steps on.
     A click on a ticked door opens / closes it (the object's state, like , and .). */
  let walker=null, walkNight=false, walkLM=null, walkRAF=0, walkLast=0;
  const WALK_SPEED=135, STEP_PX=9;                            // BG px a second and a frame of the walk (6100.INI: move_scale=9, 15 frames a second)
  function walkGrid(){
    const a=A(), d=dims(), g=new Uint8Array(a.gw*a.gh);
    for(let i=0;i<g.length;i++) g[i]=BLOCKSR.has(a.sr[i])?1:0;
    if(!state.map.ie && typeof ARDOOR!=='undefined' && a.doorsOn!==false)
      for(const c of ARDOOR.scan(state.map)) if(ARDOOR.isOn(a,c) && !c.startOpen){ const R=mdlDrawRect(c.o), cells=ARDOOR.blocked(c.o,{rect:R, base:R.y+R.h},a,d); for(let k=0;k<cells.length;k+=2) g[cells[k+1]*a.gw+cells[k]]=1; }
    return g;
  }
  function astar(g, gw, gh, s, t){
    if(s===t) return [s];
    const N=gw*gh, cost=new Float32Array(N).fill(Infinity), from=new Int32Array(N).fill(-1), shut=new Uint8Array(N), heap=[];
    const hx=i=>{ const dx=Math.abs(i%gw-t%gw)*16, dy=Math.abs(((i/gw)|0)-((t/gw)|0))*12; return Math.hypot(dx,dy); };
    const push=(i,f)=>{ heap.push([f,i]); let k=heap.length-1; while(k>0){ const p=(k-1)>>1; if(heap[p][0]<=heap[k][0]) break; [heap[p],heap[k]]=[heap[k],heap[p]]; k=p; } };
    const pop=()=>{ const top=heap[0], last=heap.pop(); if(heap.length){ heap[0]=last; let k=0; for(;;){ const l=2*k+1, r=l+1; let m=k; if(l<heap.length&&heap[l][0]<heap[m][0]) m=l; if(r<heap.length&&heap[r][0]<heap[m][0]) m=r; if(m===k) break; [heap[m],heap[k]]=[heap[k],heap[m]]; k=m; } } return top; };
    cost[s]=0; push(s,hx(s));
    while(heap.length){
      const [,i]=pop(); if(shut[i]) continue; shut[i]=1; if(i===t) break;
      const x=i%gw, y=(i/gw)|0;
      for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ if(!dx&&!dy) continue; const X=x+dx, Y=y+dy; if(X<0||Y<0||X>=gw||Y>=gh) continue; const j=Y*gw+X; if(g[j]||shut[j]) continue;
        if(dx&&dy && (g[y*gw+X]||g[Y*gw+x])) continue;           // no corner cutting
        const c=cost[i]+(dx&&dy?20:dx?16:12); if(c<cost[j]){ cost[j]=c; from[j]=i; push(j,c+hx(j)); } }
    }
    if(from[t]<0) return null;
    const path=[]; for(let i=t;i>=0;i=from[i]){ path.push(i); if(i===s) break; } return path.reverse();
  }
  function nearestFree(g, gw, gh, i){
    if(!g[i]) return i; const seen=new Uint8Array(gw*gh), q=[i]; seen[i]=1;
    for(let h=0;h<q.length && h<40000;h++){ const c=q[h], x=c%gw, y=(c/gw)|0; for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const X=x+dx, Y=y+dy; if(X<0||Y<0||X>=gw||Y>=gh) continue; const j=Y*gw+X; if(seen[j]) continue; seen[j]=1; if(!g[j]) return j; q.push(j); } }
    return -1;
  }
  // the party (v13.2): the leader (walker) and up to five more, two abreast behind him as BG walks
  let party=6, mates=[]; try{ party=localStorage.getItem('gf.walkN')==='1'? 1 : 6; }catch(_e){}
  const FORM=[[44,0],[0,56],[44,56],[0,112],[44,112]];                                  // BG px: to his side, behind him
  // free places round cell t for the others: only ground joined to t, apart from each other, nearest to the formation
  function places(g, t, x, y, dir){
    const a=A(), d=dims(), gw=a.gw, gh=a.gh, seen=new Set([t]), q=[t], s=d.s;
    for(let h=0;h<q.length && q.length<900;h++){ const c=q[h], cx=c%gw, cy=(c/gw)|0; for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){ const X=cx+dx, Y=cy+dy; if(X<0||Y<0||X>=gw||Y>=gh) continue; const j=Y*gw+X; if(!g[j] && !seen.has(j)){ seen.add(j); q.push(j); } } }
    const an=dir*Math.PI/8, fx=-Math.sin(an), fy=Math.cos(an), used=[[x,y]], out=[];
    for(let i=0;i<party-1;i++){ const [sd,bk]=FORM[i], wx=x+(-fy*sd-fx*bk)/s, wy=y+(fx*sd-fy*bk)*0.75/s; let best=null, bd=Infinity;
      for(const c of q){ const px=(c%gw+0.5)*d.cw, py=(((c/gw)|0)+0.5)*d.ch; let v=Math.hypot(px-wx,(py-wy)/0.75); for(const u of used){ const n=Math.hypot(px-u[0],(py-u[1])/0.75)*s; if(n<26) v+=(26-n)*40; } if(v<bd){ bd=v; best=[px,py]; } }
      best=best||[x,y]; used.push(best); out.push(best); }
    return out;
  }
  function walkPlace(x, y, dir){
    const a=A(), d=dims(); walker={x, y, path:[], dir:dir||0, step:0};
    const g=walkGrid(), t=Math.max(0,Math.min(a.gh-1,Math.floor(y/d.ch)))*a.gw+Math.max(0,Math.min(a.gw-1,Math.floor(x/d.cw)));
    mates= party>1? places(g,t,x,y,walker.dir).map(p=>({x:p[0], y:p[1], path:[], dir:walker.dir, step:0})) : [];
  }
  function walkStart(){
    const e0=A().entr[0];
    if(e0) walkPlace(e0.x,e0.y,e0.orient); else walkPlace(Math.round(cam.x+cv.clientWidth/cam.zoom/2), Math.round(cam.y+cv.clientHeight/cam.zoom/2), 0);
  }
  function walkClick(P){
    const a=A(), d=dims(), m=state.map;
    // a ticked door under the click: open / close it
    const onExit=a.travel.some(r=>r.pts.length>=6 && ptIn(r.pts,P.x,P.y));     // an exit wins: walk onto it
    if(!m.ie && !onExit && typeof ARDOOR!=='undefined' && a.doorsOn!==false){
      const c=ARDOOR.scan(m).filter(c=>ARDOOR.isOn(a,c)).find(c=>{ const R=mdlDrawRect(c.o); return P.x>=R.x && P.x<=R.x+R.w && P.y>=R.y && P.y<=R.y+R.h; });
      if(c){ if(typeof window.pushUndo==='function') window.pushUndo(); ARDOOR.switchTo(c.o, c.startOpen? c.closed : c.open); toast(t(c.startOpen?'ar_walkClosed':'ar_walkOpened',{n:c.name})); renderPanel(); renderMinimap(); markDirty(); return; }
    }
    if(!walker) walkStart();
    const g=walkGrid(), cw=d.cw, ch=d.ch, cell=(x,y)=>Math.max(0,Math.min(a.gh-1,Math.floor(y/ch)))*a.gw+Math.max(0,Math.min(a.gw-1,Math.floor(x/cw)));
    const s=cell(walker.x,walker.y); g[s]=0;                     // it can always leave where it stands
    const t0=nearestFree(g,a.gw,a.gh,cell(P.x,P.y)); if(t0<0){ toast(t('ar_walkNo'),true); return; }
    const path=astar(g,a.gw,a.gh,s,t0); if(!path){ toast(t('ar_walkNo'),true); return; }
    const pts=path.slice(1).map(i=>[(i%a.gw+0.5)*cw, (((i/a.gw)|0)+0.5)*ch]);
    if(t0===cell(P.x,P.y) && pts.length) pts[pts.length-1]=[P.x,P.y];
    walker.path=pts; walker.goal=[P.x,P.y];
    if(mates.length){ const E=pts.length? pts[pts.length-1] : [walker.x,walker.y], dir=orientOf(E[0]-walker.x,E[1]-walker.y);
      places(g,t0,E[0],E[1],dir).forEach((p,i)=>{ const m1=mates[i]; if(!m1) return; const s1=cell(m1.x,m1.y), was=g[s1]; g[s1]=0; const pa=astar(g,a.gw,a.gh,s1,cell(p[0],p[1])); g[s1]=was;
        m1.path= pa? pa.slice(1).map(k=>[(k%a.gw+0.5)*cw, (((k/a.gw)|0)+0.5)*ch]) : []; m1.wait=0.08*(i+1); }); }
    if(!walkRAF){ walkLast=performance.now(); walkRAF=requestAnimationFrame(walkStep); }
    markDirty();
  }
  function walkStep(now){
    walkRAF=0; if(!walker || state.mode!=='area' || tool!=='walk'){ return; }
    const dt=Math.min(0.1,(now-walkLast)/1000); walkLast=now;
    const s=dims().s;
    for(const w of [walker,...mates]){
      let left=WALK_SPEED/s*dt; if(w.wait>0){ w.wait-=dt; continue; }
      while(left>0 && w.path.length){ const [tx,ty]=w.path[0], dx=tx-w.x, dy=ty-w.y, L=Math.hypot(dx,dy), go=Math.min(L,left);
        if(L>1e-6) w.dir=orientOf(dx,dy); w.step=(w.step||0)+go*s/STEP_PX;
        if(L<=left){ w.x=tx; w.y=ty; w.path.shift(); left-=L; } else { w.x+=dx/L*left; w.y+=dy/L*left; left=0; } } }
    walkInfo(); markDirty();
    if([walker,...mates].some(w=>w.path.length)) walkRAF=requestAnimationFrame(walkStep);
  }
  function walkInfo(){
    const el=$('abWalkInfo'); if(!el || !walker) return;
    const a=A(), d=dims(), i=Math.max(0,Math.min(a.gh-1,Math.floor(walker.y/d.ch)))*a.gw+Math.max(0,Math.min(a.gw-1,Math.floor(walker.x/d.cw))), mt=MAT[a.sr[i]]||MAT[0];
    const ex=a.travel.find(r=>r.pts.length>=6 && ptIn(r.pts,walker.x,walker.y));
    const html=`👣 ${esc(en()?mt[1]:mt[0])}${ex?` · <b style="color:#4daae6">🗺 ${esc(ex.name)} → ${esc(ex.dest||'?')}${ex.entrance?' ('+esc(ex.entrance)+')':''}</b>`:''}`;
    if(el.innerHTML!==html) el.innerHTML=html;
  }
  // light at the feet: the light map (or the night one) colour, as the engine tints characters
  function walkTint(){
    const a=A(), d=dims();
    if(walkNight && a.flags.night){ if(!walkLM){ const L= a.nightLights!==false && typeof ARLIGHT!=='undefined' && !state.map.ie ? ARLIGHT.detect(state.map,d.s) : []; walkLM=ARLIGHT.nightLM(a.lm,L,a,d,a.nightDark); } return walkLM; }
    return a.lm;
  }
  function drawWalker(c){
    if(!walker) walkStart();
    walkInfo();
    if(mates.length!==party-1){ const w=walker; walkPlace(w.x,w.y,w.dir); }
    // path
    if(walker.path.length){ c.save(); c.beginPath(); c.moveTo(w2sX(walker.x),w2sY(walker.y)); for(const [x,y] of walker.path) c.lineTo(w2sX(x),w2sY(y));
      c.setLineDash([4,5]); c.strokeStyle='rgba(95,224,122,.8)'; c.lineWidth=1.5; c.stroke(); c.setLineDash([]); c.restore(); }
    const all=[walker,...mates].map((m,i)=>[m,i]); for(const [m] of all) HERO.ring(c,w2sX(m.x),w2sY(m.y),cam.zoom/dims().s);
    all.sort((p,q)=>p[0].y-q[0].y || q[1]-p[1]); for(const [m,i] of all) drawOne(c,m,i);
  }
  function drawOne(c, walker, who){
    const im=HERO.sprite(who, walker.dir, walker.path.length && !(walker.wait>0)? walker.step||0 : null); if(!im) return;
    const a=A(), d=dims(), s=d.s, w=im.w/s, h=im.h/s, x0=walker.x-im.hx/s, y0=walker.y-im.hy/s;
    const W=Math.max(1,Math.round(w*cam.zoom)), H=Math.max(1,Math.round(h*cam.zoom));
    const tc=document.createElement('canvas'); tc.width=W; tc.height=H; const x=tc.getContext('2d');
    x.imageSmoothingEnabled=W<im.w; const put=()=>{ if(im.flip){ x.translate(W,0); x.scale(-1,1); } x.drawImage(im.img,0,0,W,H); x.setTransform(1,0,0,1,0,0); }; put();
    // tint by the light at the feet
    const LM=walkTint(), i=Math.max(0,Math.min(a.gh-1,Math.floor(walker.y/d.ch)))*a.gw+Math.max(0,Math.min(a.gw-1,Math.floor(walker.x/d.cw)));
    if(LM){ x.globalCompositeOperation='multiply'; x.fillStyle=`rgb(${LM[i*3]},${LM[i*3+1]},${LM[i*3+2]})`; x.fillRect(0,0,W,H); x.globalCompositeOperation='destination-in'; put(); x.globalCompositeOperation='source-over'; }
    // walls it is behind: what they cover is hidden (the engine dithers it)
    x.globalCompositeOperation='destination-out'; x.globalAlpha=0.75;
    for(const wl of a.walls){ if(!wl.pts || wl.pts.length<6) continue;
      let bx0,by0,bx1,by1; if(wl.base){ [bx0,by0,bx1,by1]=wl.base; } else { let my=-1e9; for(let k=1;k<wl.pts.length;k+=2) my=Math.max(my,wl.pts[k]); bx0=Math.min(...wl.pts.filter((_,k)=>k%2===0)); bx1=Math.max(...wl.pts.filter((_,k)=>k%2===0)); by0=by1=my; }
      const lo=Math.min(bx0,bx1), hi=Math.max(bx0,bx1); if(walker.x<lo || walker.x>hi) continue;
      const by= bx1===bx0 ? by0 : by0+(by1-by0)*(walker.x-bx0)/(bx1-bx0); if(walker.y>=by) continue;      // in front of it
      x.beginPath(); for(let k=0;k<wl.pts.length;k+=2){ const X=(wl.pts[k]-x0)*cam.zoom, Y=(wl.pts[k+1]-y0)*cam.zoom; if(k) x.lineTo(X,Y); else x.moveTo(X,Y); } x.closePath(); x.fill(); }
    x.globalAlpha=1; x.globalCompositeOperation='source-over';
    c.drawImage(tc, w2sX(x0), w2sY(y0));
  }
  /* ---------- quick exits on the map edges, and the exits / arrival points of the Lionheart map */
  let destVal='';
  const BLOCKSR=new Set([0,8,10,12,13]);
  const shortRes=r=>{ r=String(r||'').toUpperCase(); return /^[A-Z]{2}\d{4}$/.test(r) ? r.slice(2) : r; };   // AR0700 → 0700 (BG names: Tran0700, Exit0700)
  const camel=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').split(/[^A-Za-z0-9]+/).filter(Boolean).map(w=>w[0].toUpperCase()+w.slice(1)).join('');
  const uniqueName=(L,n)=>{ let k=0, nm=n.slice(0,32); while(L.some(x=>x.name===nm)) nm=(n.slice(0,30)+String.fromCharCode(98+k++)); return nm; };
  // region along the walkable stretch nearest to that edge + an entrance a little inside, facing in
  function edgeExit(side){
    const m=state.map; if(m.ie) return null;
    const a=A(), d=dims(), W=mapPxW(m), H=mapPxH(m), RES=a.resref.toUpperCase(), dest=destVal;
    const gwIn=Math.max(1,Math.min(a.gw, Math.floor(W/d.cw))), ghIn=Math.max(1,Math.min(a.gh, Math.floor(H/d.ch)));
    const horiz= side==='N'||side==='S', len= horiz? gwIn : ghIn, deep= horiz? ghIn : gwIn;
    const cell=(i,k)=> horiz ? [i, side==='N'? k : ghIn-1-k] : [side==='W'? k : gwIn-1-k, i];
    const walk=(i,k)=>{ const [x,y]=cell(i,k); return !BLOCKSR.has(a.sr[y*a.gw+x]); };
    // a band of 3 lines is walkable at i when 2 of its 3 cells are
    const band=(i,k)=>(walk(i,k)?1:0)+(walk(i,k+1)?1:0)+(walk(i,k+2)?1:0)>=2;
    const runAt=k=>{ let run=null, cur=null, gap=0;
      for(let i=0;i<len;i++){ if(band(i,k)){ if(!cur) cur=[i,i]; else cur[1]=i; gap=0; } else if(cur && ++gap>1){ if(!run || cur[1]-cur[0]>run[1]-run[0]) run=cur; cur=null; gap=0; } }
      if(cur && (!run || cur[1]-cur[0]>run[1]-run[0])) run=cur;
      return run && run[1]-run[0]+1>=3 ? {k, i0:run[0], i1:run[1]} : null; };
    // the first band from the edge with a walkable stretch (≥ 3 cells), then the longest within 4 more lines
    let best=null, first=-1;
    for(let k=0;k<deep-8;k++){ const r=runAt(k); if(!r) continue; if(first<0) first=k; if(!best || r.i1-r.i0>best.i1-best.i0) best=r; if(k>=first+4) break; }
    if(!best) best={k:0, i0:Math.floor(len/3), i1:Math.max(Math.floor(len/3),Math.floor(len*2/3)-1)};   // no search map yet: middle third of the edge
    const k0=best.k, k1=best.k+3, mid=Math.round((best.i0+best.i1)/2);
    // entrance: on the middle of the stretch, a few cells inside, on the nearest walkable cell
    let ek=Math.min(deep-1,k1+3), ei=mid;
    search: for(let r=0;r<10;r++) for(const [di,dk] of [[0,r],[-r,0],[r,0],[0,-r],[-r,r],[r,r]]){ const i=mid+di, k=Math.min(deep-1,k1+3+dk); if(i<0||i>=len||k<k1) continue; if(walk(i,k)){ ei=i; ek=k; break search; } }
    const [ax,ay]=cell(best.i0,k0), [bx,by]=cell(best.i1,k1-1), [ex,ey]=cell(ei,ek);
    const x0=Math.min(ax,bx)*d.cw, x1=(Math.max(ax,bx)+1)*d.cw, y0=Math.min(ay,by)*d.ch, y1=(Math.max(ay,by)+1)*d.ch;
    pushUndo();
    const tag= dest? shortRes(dest) : side, rn=uniqueName(a.travel,'Tran'+tag), en=uniqueName(a.entr,'Exit'+tag);
    const R={id:a.nextId++, name:rn, pts:[x0,y0, x1,y0, x1,y1, x0,y1].map(v=>Math.round(v)), dest, entrance: dest? 'Exit'+shortRes(RES) : ''};
    const E={id:a.nextId++, name:en, x:Math.round((ex+0.5)*d.cw), y:Math.round((ey+0.5)*d.ch), orient:{N:0,S:8,W:12,E:4}[side]};
    a.travel.push(R); a.entr.push(E); VIEW.travel=VIEW.entr=true; sel={kind:'travel', id:R.id};
    renderPanel(); markDirty();
    toast(t('ar_qMade',{r:rn, d:dest||'?', x:R.entrance||'?', e:en}), !dest);
    return {region:R, entrance:E};
  }
  function fromLH(){
    const m=state.map, a=A(); if(m.ie) return null;
    const ex=(m.lhPolys||[]).filter(P=>!P.coll && P.pts && P.pts.length>=6), sp=(m.lhSpawns||[]).filter(S=>Number.isFinite(S.x));
    const newR=ex.filter(P=>!a.travel.some(r=>r.lh===P.name && r.pts.length===P.pts.length)), newE=sp.filter(S=>!a.entr.some(e=>e.lh===S.name));
    if(!newR.length && !newE.length){ toast(t('ar_fromLH_none')); return null; }
    pushUndo();
    for(const P of newR){ const target=P.name.replace(/^.*?\bto\b\s*/i,'').trim()||P.name||'Exit';
      a.travel.push({id:a.nextId++, name:uniqueName(a.travel,'Tran'+camel(target)), pts:P.pts.map(v=>Math.round(v)), dest:'', entrance:'', lh:P.name}); }
    for(const S of newE) a.entr.push({id:a.nextId++, name:uniqueName(a.entr,camel(S.name)||'Spawn'), x:Math.round(S.x), y:Math.round(S.y), orient:0, lh:S.name});
    VIEW.travel=VIEW.entr=true; renderPanel(); markDirty();
    toast(t('ar_fromLH_done',{r:newR.length, e:newE.length}), newR.length>0);
    return {regions:newR.length, entrances:newE.length};
  }
  // light map from the picture + the lamps, torches and fires of the map (map/area_lights.js)
  let lastLights=null;
  async function autoLM(){
    const m=state.map; if(m.ie) return;
    toast(t('ar_autoLM_w'));
    await Promise.all([...new Set(m.objects.filter(o=>isMdlKey(o.path)).map(o=>o.path))].map(p=>ensureMdl(p)));
    const a=A(), d=dims(), L=ARLIGHT.detect(m, d.s), lm=await ARLIGHT.autoLM(m, a, d, L);
    if(!lm){ toast(t('ar_fail'),true); return null; }
    pushUndo(); a.lm=lm; lastLights=L; gridDirty=true; renderPanel(); markDirty();
    toast(t('ar_autoLM_done',{n:L.length}));
    return L;
  }
  // search map from the ground textures + what blocks walking (map/area_auto.js)
  async function autoSR(){
    const m=state.map; if(m.ie) return;
    if(typeof POR2!=='undefined' && POR2.has(m)) return POR2.auto();       // Pool of Radiance rooms: depth + collision
    if(typeof TOEE!=='undefined' && TOEE.has(m)) return TOEE.auto();       // ToEE maps: the game's walking tiles + clipping meshes
    if(typeof NWN1!=='undefined' && NWN1.has(m)) return NWN1.auto();       // Neverwinter Nights areas: the game's walk meshes
    toast(t('ar_autoSR_w'));
    await Promise.all([...new Set(m.objects.filter(o=>isMdlKey(o.path)).map(o=>o.path))].map(p=>ensureMdl(p))); await nwn2Feet(m.objects);
    const rooms= typeof NWNROOMS!=='undefined' && NWNROOMS.has(m); if(rooms && !NWNROOMS.ready()){ toast(state.lang==='en'? '⚠ Load Neverwinter Nights first' : '⚠ Carga antes Neverwinter Nights',true); return; }
    const a=A(), d=dims(), r=AREAAUTO.searchMap(rooms? {...m, objects:m.objects.filter(o=>!NWNROOMS.isNwn(o))} : m, a, d);
    if(rooms){ const q=await NWNROOMS.search(m, a, d, r.sr); if(state.map!==m) return; if(q) r.stats.walk=q.walk; }                 // NWN's rooms: the game's own walk meshes
    pushUndo(); a.sr=r.sr; gridDirty=true; renderPanel(); markDirty();
    const old= m.source && m.source.kind==='zax' && !m.lhPolys;
    toast(t('ar_autoSR_done',{w:Math.round(r.stats.walk*100), n:r.stats.objs, p:r.stats.polys})+(old? ' '+t('ar_autoSR_old') : ''), old);
    return r;
  }
  // wall polygons of one object from its silhouette (models loaded): [{pts, base:[x0,y,x1,y]}]
  // NWN2's renders: their size and the floor they cover (nwn2/nwn2_foot.js), before asking for it
  async function nwn2Feet(L){ if(typeof NWN2FOOT==='undefined' || !NWN2.ready) return; const N=L.filter(o=>NWN2.isObj(o)); if(!N.length) return; await Promise.all([...new Set(N.map(o=>o.path))].map(p=>NWN2.dims(p))); await NWN2FOOT.prepare(N); }
  // after the automatic of an NWN map: the walls and the blocked cells of the objects of other games put on it
  async function othersToo(){
    const m=state.map, nwn=o=> typeof NWNROOMS!=='undefined' && NWNROOMS.isNwn(o), objs=m.objects.filter(o=>effVisible(o) && !nwn(o) && o.h>=40 && o.w>=16 && o.cat!=='ed' && o.cat!=='fx'); const a=A(), d=dims(); a.walls=a.walls.filter(w=>!(w.auto && w.objId)); if(!objs.length) return;
    await Promise.all([...new Set(objs.filter(o=>isMdlKey(o.path)).map(o=>o.path))].map(p=>ensureMdl(p))); await nwn2Feet(objs); if(state.map!==m) return;
    for(const o of objs) for(const W of objWalls(o)) a.walls.push({id:a.nextId++, pts:W.pts, base:W.base, flags:13, auto:true, objId:o.id});
    for(const b of AREAAUTO.blockers({...m, objects:objs, lhPolys:null}, d.s)) AREAAUTO.raster(b.pts, a.gw, a.gh, d.cw, d.ch, (i,c)=>{ if(c>=4 && a.sr[i]!==0) a.sr[i]=b.mat; });
    gridDirty=true;
  }
  function objWalls(o){
    const CELL=4, out=[];
    const img=isMdlKey(o.path)?mdlObjImage(o):getImage(o.path); if(!img) return out;
    if(o.ground || (img.isSprite && img.mode!=='normal')) return out;   // decals, rugs, glows: never walls
    const n2= typeof NWN2FOOT!=='undefined' && NWN2.isObj(o) && NWN2FOOT.plan(o); if(n2 && !n2.small && (n2.hung || (!n2.over && !n2.loops.length))) return out;   // NWN2: a rug, scattered papers, a painting
    const feet= n2 ? NWN2FOOT.front(o) : null;
    const R=objDrawRect(o), x0=Math.floor(R.x), y0=Math.floor(R.y), w=Math.max(1,Math.ceil(R.x+R.w)-x0), h=Math.max(1,Math.ceil(R.y+R.h)-y0);
    if(w*h>16e6) return out;
    const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d',{willReadFrequently:true});
    if(isMdlKey(o.path)) drawMdlObj(x,o,o.x-x0,o.y-y0,1,img,'object'); else drawImgFlipped(x,img,o.x-x0,o.y-y0,o.w,o.h,o.flipH,o.flipV);   // shadows never make walls
    const d=x.getImageData(0,0,w,h).data;
    // foot of the object = its baseline: the entity position (from the box, follows moves), else the lowest solid row
    let foot=-1; const solid=i=>d[i+3]>=240 && d[i]+d[i+1]+d[i+2]>=8;
    for(let y=h-1;y>=0&&foot<0;y--) for(let xx=0;xx<w;xx++) if(solid((y*w+xx)*4)){ foot=y; break; }
    if(foot<0) return out;
    const P= img.isSprite ? mdlEntityPos(o,img) : null, ay= P? P.y : o.ay;
    const baseY= feet ? Math.min(h-1,Math.max(0,Math.round(Math.max(...feet.filter((v,i)=>i%2))-y0))) : ay!=null ? Math.min(h-1,Math.max(0,Math.round(ay-y0))) : foot;
    const gw=Math.ceil(w/CELL), gh=Math.ceil(Math.min(h,baseY+CELL)/CELL), G=new Uint8Array(gw*gh);
    for(let gy=0;gy<gh;gy++) for(let gx=0;gx<gw;gx++){ let any=false;
      for(let yy=gy*CELL;yy<Math.min(h,(gy+1)*CELL)&&!any;yy++) for(let xx=gx*CELL;xx<Math.min(w,(gx+1)*CELL);xx++) if(solid((yy*w+xx)*4)){ any=true; break; }
      if(any) G[gy*gw+gx]=1; }
    if(feet && feet.length>=4){ // NWN2: one piece per side of its base, each with its own slanted foot, so that who stands in front of a corner is not hidden
      for(let k=0;k+3<feet.length;k+=2){ const [ax,ay_,bx,by_]=feet.slice(k,k+4), c0= k? Math.round((ax-x0)/CELL) : 0, c1= k+5<feet.length? Math.round((bx-x0)/CELL) : gw; if(c1<=c0) continue;
        const g2=new Uint8Array(gw*gh); for(let gy=0;gy<gh;gy++) for(let gx=c0;gx<c1;gx++) g2[gy*gw+gx]=G[gy*gw+gx];
        const yAt=X=>Math.round(ay_+(by_-ay_)*Math.min(1,Math.max(0,(X-ax)/Math.max(1,bx-ax))));
        for(const loop of contours(g2,gw,gh)){ let area=0; for(let i=0,j=loop.length-2;i<loop.length;j=i,i+=2) area+=loop[j]*loop[i+1]-loop[i]*loop[j+1]; if(Math.abs(area)/2<6) continue;
          let eps=1.2, sp=simplify(loop,eps); while(sp.length/2>48 && eps<8){ eps*=1.4; sp=simplify(loop,eps); }
          const pts=[]; let mnx=1e9,mxx=-1e9; for(let i=0;i<sp.length;i+=2){ const X=Math.max(0,Math.round(x0+sp[i]*CELL)), Y=Math.max(0,Math.round(y0+Math.min(sp[i+1]*CELL,baseY))); pts.push(X,Y); mnx=Math.min(mnx,X); mxx=Math.max(mxx,X); }
          out.push({pts, base:[mnx,yAt(mnx),mxx,yAt(mxx)], area:Math.abs(area)}); } }
      return out; }
    for(const loop of contours(G,gw,gh)){
      let area=0; for(let i=0,j=loop.length-2;i<loop.length;j=i,i+=2) area+=loop[j]*loop[i+1]-loop[i]*loop[j+1];
      if(Math.abs(area)/2<6) continue;
      let eps=1.2, sp=simplify(loop,eps); while(sp.length/2>48 && eps<8){ eps*=1.4; sp=simplify(loop,eps); }
      const pts=[]; let mnx=1e9,mxx=-1e9; for(let i=0;i<sp.length;i+=2){ const X=Math.max(0,Math.round(x0+sp[i]*CELL)), Y=Math.max(0,Math.round(y0+Math.min(sp[i+1]*CELL,baseY))); pts.push(X,Y); mnx=Math.min(mnx,X); mxx=Math.max(mxx,X); }
      const by=Math.round(y0+baseY);
      out.push({pts, base:[mnx,by,mxx,by], area:Math.abs(area)});
    }
    return out;
  }
  async function autoWalls(){
    if(typeof POR2!=='undefined' && POR2.has(state.map) && selection().every(o=>POR2.isPiece(o))) return POR2.auto();   // Pool of Radiance rooms
    if(typeof TOEE!=='undefined' && TOEE.has(state.map) && !selection().length) return TOEE.auto();   // ToEE maps
    if(typeof NWN1!=='undefined' && NWN1.has(state.map) && !selection().length) return NWN1.auto();   // Neverwinter Nights areas
    // Lionheart editor markers and effects are invisible in the game → never walls
    const m=state.map, picked=selection();
    // rooms made with NWN's loose pieces: seen in 3D with their furniture (nwn/nwn_rooms.js), not as one picture each
    const rooms= typeof NWNROOMS!=='undefined' && NWNROOMS.has(m) && (!picked.length || picked.some(NWNROOMS.isNwn)); if(rooms && !NWNROOMS.ready()){ toast(state.lang==='en'? '⚠ Load Neverwinter Nights first' : '⚠ Carga antes Neverwinter Nights',true); return; }
    const objs=(picked.length?picked:m.objects).filter(o=>effVisible(o) && o.h>=40 && o.w>=16 && o.cat!=='ed' && o.cat!=='fx' && !(rooms && NWNROOMS.isNwn(o)));
    if(!objs.length && !rooms){ toast(t('ar_noObjs'),true); return; }
    toast(t('ar_autoWalls',{n:objs.length})); pushUndo();
    await Promise.all([...new Set(objs.filter(o=>isMdlKey(o.path)).map(o=>o.path))].map(p=>ensureMdl(p))); await nwn2Feet(objs); if(state.map!==m) return;
    const a=A(), ids=new Set(objs.map(o=>o.id)); a.walls=a.walls.filter(w=>!(w.auto && ids.has(w.objId)));
    let made=0, k=0;
    for(const o of objs){
      if(++k%20===0) await new Promise(r=>setTimeout(r,0));
      for(const W of objWalls(o)){ a.walls.push({id:a.nextId++, pts:W.pts, base:W.base, flags:13, auto:true, objId:o.id}); made++; }
    }
    if(rooms){ const W=await NWNROOMS.walls(m); if(state.map!==m) return; const mine=new Set(m.objects.filter(NWNROOMS.isNwn).map(o=>o.id));
      a.walls=a.walls.filter(w=>!(w.auto && (w.nwnRooms || mine.has(w.objId)))); for(const w of W){ a.walls.push({id:a.nextId++, pts:w.pts, base:w.base, flags:13, auto:true, nwnRooms:true}); made++; } }
    renderPanel(); markDirty(); toast(t('ar_wallsMade',{n:made}));
  }

  /* ---------- overlay */
  function drawOverlay(c){
    if(state.mode!=='area') return;
    const a=A(), d=dims();
    if(ovAlpha>0){
      const g=gridCanvas(); c.save(); c.globalAlpha=ovAlpha; c.imageSmoothingEnabled=false;
      c.drawImage(g, w2sX(0), w2sY(0), a.gw*d.cw*cam.zoom, a.gh*d.ch*cam.zoom); c.restore(); }
    c.save(); c.strokeStyle='rgba(255,255,255,.35)'; c.setLineDash([4,4]); c.strokeRect(w2sX(0),w2sY(0),d.Ww*cam.zoom,d.Hw*cam.zoom); c.setLineDash([]);
    const poly=(pts,fill,stroke,lw)=>{ c.beginPath(); for(let i=0;i<pts.length;i+=2){ const X=w2sX(pts[i]), Y=w2sY(pts[i+1]); if(i) c.lineTo(X,Y); else c.moveTo(X,Y); } c.closePath(); if(fill){ c.fillStyle=fill; c.fill(); } c.lineWidth=lw||1.5; c.strokeStyle=stroke; c.stroke(); };
    const line=(x0,y0,x1,y1,col,lw)=>{ c.beginPath(); c.moveTo(w2sX(x0),w2sY(y0)); c.lineTo(w2sX(x1),w2sY(y1)); c.strokeStyle=col; c.lineWidth=lw; c.stroke(); };
    if(tool==='walk') drawWalker(c);
    if(tool==='lm' && lastLights) for(const L of lastLights){ const X=w2sX(L.x), Y=w2sY(L.y), R=L.r*cam.zoom;
      c.beginPath(); c.ellipse(X,Y,R,R/1.3,0,0,Math.PI*2); c.strokeStyle=`rgba(${L.c[0]},${L.c[1]},${L.c[2]},.55)`; c.lineWidth=1; c.setLineDash([3,4]); c.stroke(); c.setLineDash([]);
      c.beginPath(); c.arc(X,Y,4,0,Math.PI*2); c.fillStyle=`rgb(${L.c[0]},${L.c[1]},${L.c[2]})`; c.fill(); c.strokeStyle='#000'; c.lineWidth=1; c.stroke(); }
    if(VIEW.walls||(sel&&sel.kind==='wall')) for(const w of a.walls){ const s=sel&&sel.kind==='wall'&&sel.id===w.id; if(!VIEW.walls && !s) continue;
      poly(w.pts, s?'rgba(227,198,75,.28)':'rgba(227,198,75,.12)', s?'#ffe07a':'#e3c64b', s?2:1.2);
      if(w.base) line(w.base[0],w.base[1],w.base[2],w.base[3],'#ff5a5a',2.5); else if(w.flags&1) line(w.pts[0],w.pts[1],w.pts[2],w.pts[3],'#ff5a5a',2.5); }
    for(const r of a.travel){ const s=sel&&sel.kind==='travel'&&sel.id===r.id; if(!VIEW.travel && !s) continue; poly(r.pts, s?'rgba(77,170,230,.35)':'rgba(77,170,230,.18)', '#4daae6', s?2:1.4);
      const cx=r.pts.reduce((s,v,i)=>i%2?s:s+v,0)/(r.pts.length/2), cy=r.pts.reduce((s,v,i)=>i%2?s+v:s,0)/(r.pts.length/2);
      c.font='11px ui-monospace,monospace'; c.fillStyle='#bfe3ff'; c.fillText(`${r.name} → ${r.dest||'?'}`, w2sX(cx)-30, w2sY(cy)); }
    for(const e of a.entr){ const s=sel&&sel.kind==='entr'&&sel.id===e.id; if(!VIEW.entr && !s) continue; const X=w2sX(e.x), Y=w2sY(e.y), ang=Math.atan2(1,0)+e.orient*Math.PI/8;
      const dx=-Math.sin(e.orient*Math.PI/8), dy=Math.cos(e.orient*Math.PI/8);
      c.beginPath(); c.arc(X,Y,s?8:6,0,7); c.fillStyle=s?'#9ff0a8':'#5fbf6e'; c.fill(); c.strokeStyle='#0c0e11'; c.lineWidth=1.5; c.stroke();
      c.beginPath(); c.moveTo(X,Y); c.lineTo(X+dx*22,Y+dy*22); c.strokeStyle='#9ff0a8'; c.lineWidth=2; c.stroke();
      c.font='11px ui-monospace,monospace'; c.fillStyle='#d7ffdc'; c.fillText(e.name, X+10, Y-8); void ang; }
    if(sel){ const it=item(sel); if(it&&it.pts){ c.fillStyle='#fff'; for(let i=0;i<it.pts.length;i+=2) c.fillRect(w2sX(it.pts[i])-3,w2sY(it.pts[i+1])-3,6,6); } }
    if(draft && draft.pts.length){ const col=draft.kind==='wall'?'#e3c64b':'#4daae6'; c.setLineDash([5,4]); c.beginPath();
      for(let i=0;i<draft.pts.length;i+=2){ const X=w2sX(draft.pts[i]), Y=w2sY(draft.pts[i+1]); if(i) c.lineTo(X,Y); else c.moveTo(X,Y); }
      if(cur) c.lineTo(w2sX(cur.x),w2sY(cur.y)); c.strokeStyle=col; c.lineWidth=1.5; c.stroke(); c.setLineDash([]);
      if(draft.kind==='wall' && draft.pts.length>=4) line(draft.pts[0],draft.pts[1],draft.pts[2],draft.pts[3],'#ff5a5a',2.5);
      c.fillStyle=col; for(let i=0;i<draft.pts.length;i+=2) c.fillRect(w2sX(draft.pts[i])-3,w2sY(draft.pts[i+1])-3,6,6); }
    if(cur && (tool==='sr'||tool==='ht'||tool==='lm'||tool==='ln') && !bucket){ c.beginPath(); c.arc(w2sX(cur.x),w2sY(cur.y),size/2*cam.zoom,0,7); c.strokeStyle='#fff'; c.lineWidth=1; c.stroke(); }
    c.restore();
    if(!state.map.ie) drawRef(c);
  }

  /* ---------- UI: bar + panel */
  const TOOLS=[['select','🖐','ar_t_select'],['sr','🟫','ar_t_sr'],['ht','⛰','ar_t_ht'],['lm','💡','ar_t_lm'],['wall','🧱','ar_t_wall'],['entr','🚪','ar_t_entr'],['travel','🗺','ar_t_travel'],['walk','🚶','ar_t_walk']];
  function setTool(tl){ if(tl==='walk') HERO.want(); if(tl==='ln' && !(state.map.area&&state.map.area.ln)) tl='lm'; if(tl==='tile' && !state.map.ie) tl='select'; tool=tl; if(tl==='wall') VIEW.walls=true; if(tl==='travel') VIEW.travel=true; if(tl==='entr') VIEW.entr=true; if(tl!=='wall'&&tl!=='travel') draft=null; gridDirty=true; syncBar(); if(state.map.ie && state.mode==='area') renderPanel(); markDirty(); }
  function syncBar(){
    const bar=$('areaBar'); if(!bar) return;
    const tools=TOOLS.concat(A().ln?[['ln','🌙','ar_t_ln']]:[]).concat(state.map.ie?[['tile','🧩','ar_t_tile']]:[]);
    if(!tools.some(x=>x[0]===tool)) tool='select';
    let h=`<div class="bb-group">${tools.map(([id,ic,k])=>`<button class="bb-tool" data-atool="${id}" data-active="${tool===id?1:0}" title="${t(k)}">${ic}</button>`).join('')}</div>`;
    if(tool==='sr') h+=`<label class="bb-ctl"><span>${t('ar_mat')}</span><select id="abMat">${MAT.map((m,i)=>`<option value="${i}" ${i===srVal?'selected':''} style="color:${m[2]}">■ ${i} · ${en()?m[1]:m[0]}</option>`).join('')}</select></label>`;
    if(tool==='ht') h+=`<label class="bb-ctl"><span>${t('ar_height')}</span><input type="range" id="abHt" min="0" max="15" value="${htVal}"><span class="bb-val" id="abHtV">${htVal}</span></label>`;
    if(tool==='lm'||tool==='ln') h+=`<label class="bb-ctl"><span>${t(tool==='ln'?'ar_lightN':'ar_light')}</span><input type="color" id="abLm" value="${lmCol}"></label>`;
    if(tool==='sr'||tool==='ht'||tool==='lm'||tool==='ln'){
      h+=`<label class="bb-ctl"><span>${t('bb_size')}</span><input type="range" id="abSize" min="8" max="800" value="${size}"><span class="bb-val" id="abSizeV">${size}</span></label>`;
      if(tool!=='lm'&&tool!=='ln') h+=`<button class="bb-tool" id="abBucket" data-active="${bucket?1:0}" title="${t('ar_bucket')}">🪣</button>`;
      h+=`<button class="mini-btn" id="abFill">${t('ar_fillAll')}</button>`;
      if(tool==='sr' && !state.map.ie) h+=`<button class="mini-btn" id="abAutoSR" title="${t('ar_autoSR_t')}">🤖 ${t('ar_autoSR')}</button>`;
      if(tool==='lm' && !state.map.ie) h+=`<button class="mini-btn" id="abAutoLM" title="${t('ar_autoLM_t')}">🤖 ${t('ar_autoSR')}</button>`;
    }
    if(tool==='wall') h+=`<span class="bb-hint">${t('ar_h_wall')}</span><button class="mini-btn" id="abAuto">🤖 ${t('ar_auto')}</button>`;
    if(tool==='travel'){ h+=`<span class="bb-hint">${t('ar_h_travel')}</span>`;
      if(!state.map.ie){ const m=state.map;
        h+=`<label class="bb-ctl" title="${t('ar_qDest_t')}"><span>${t('ar_qDest')}</span><input type="text" id="abDest" maxlength="8" value="${esc(destVal)}" placeholder="AR0700" style="width:72px" spellcheck="false"></label>
          <div class="bb-group">${[['N','⬆'],['E','➡'],['S','⬇'],['W','⬅']].map(([k,ic])=>`<button class="bb-tool" data-edge="${k}" title="${t('ar_qEdge_'+k)}">${ic}</button>`).join('')}</div>`;
        if((m.lhPolys&&m.lhPolys.some(P=>!P.coll))||(m.lhSpawns&&m.lhSpawns.length)) h+=`<button class="mini-btn" id="abFromLH" title="${t('ar_fromLH_t')}">🦁 ${t('ar_fromLH')}</button>`; } }
    if(tool==='entr') h+=`<span class="bb-hint">${t('ar_h_entr')}</span>`;
    if(tool==='walk'){ const a=A();
      h+=`<span class="bb-hint">${t('ar_h_walk')}</span><label class="bb-ctl"><span>${t('ar_walkAt')}</span><select id="abWalkAt"><option value="">—</option>${a.entr.map(e=>`<option value="${e.id}">${esc(e.name)}</option>`).join('')}</select></label>`;
      if(a.flags.night) h+=`<label class="bb-ctl"><input type="checkbox" id="abWalkN" ${walkNight?'checked':''}> 🌙 ${t('ar_walkNight')}</label>`;
      h+=`<label class="bb-ctl"><span>👥</span><select id="abWalkP"><option value="1">${en()?'1 character':'1 personaje'}</option><option value="6" ${party>1?'selected':''}>${en()?'Party of 6':'Grupo de 6'}</option></select></label><span class="bb-hint" id="abWalkInfo"></span>`;
      if(!HERO.walks) h+=`<span class="bb-hint" style="color:#e8b54b">⚠ ${en()?'Load the BG game (Dependencies) to see them walk':'Carga el juego de BG (Dependencias) para verlos andar'}</span>`; }
    if(tool==='select') h+=`<span class="bb-hint">${t('ar_h_select')}</span>`;
    if(tool==='tile') h+=`<span class="bb-hint">${t('ar_h_tile')}</span>`;
    if(!state.map.ie) h+=`<button class="mini-btn" id="abCrop" style="margin-left:auto" title="${en()? 'Cut the map to the size of a BG area (BG1\'s largest: 5120×3840 px, at the export scale)' : 'Recorta el mapa al tamaño de un área de BG (la mayor de BG1: 5120×3840 px, a la escala de exportación)'}">✂ ${en()? 'Crop to BG size' : 'Recortar a tamaño BG'}</button>`;
    h+=`<label class="bb-ctl" style="${state.map.ie? 'margin-left:auto' : ''}"><span>${t('ar_ovl')}</span><input type="range" id="abOv" min="0" max="100" value="${Math.round(ovAlpha*100)}"></label>`;
    bar.innerHTML=h;
    bar.querySelectorAll('[data-atool]').forEach(b=>b.onclick=()=>setTool(b.dataset.atool));
    { const cb=$('abCrop'); if(cb) cb.onclick=()=>{ if(typeof CROP!=='undefined') CROP.start(); }; }
    const on=(id,ev,fn)=>{ const el=$(id); if(el) el[ev]=fn; };
    on('abMat','onchange',e=>srVal=+e.target.value); on('abHt','oninput',e=>{ htVal=+e.target.value; $('abHtV').textContent=htVal; });
    on('abLm','oninput',e=>lmCol=e.target.value); on('abSize','oninput',e=>{ size=+e.target.value; $('abSizeV').textContent=size; markDirty(); });
    on('abBucket','onclick',()=>{ bucket=!bucket; syncBar(); }); on('abDest','onchange',e=>{ destVal=e.target.value.toUpperCase().replace(/[^A-Z0-9_#-]/g,'').slice(0,8); e.target.value=destVal; });
    bar.querySelectorAll('[data-edge]').forEach(b=>b.onclick=()=>edgeExit(b.dataset.edge)); on('abFromLH','onclick',fromLH);
    on('abWalkAt','onchange',e=>{ const en_=A().entr.find(x=>String(x.id)===e.target.value); if(en_){ walkPlace(en_.x,en_.y,en_.orient); cam.x=en_.x-cv.clientWidth/cam.zoom/2; cam.y=en_.y-cv.clientHeight/cam.zoom/2; renderMinimap(); walkInfo(); markDirty(); } });
    on('abWalkP','onchange',e=>{ party=+e.target.value===1?1:6; try{ localStorage.setItem('gf.walkN',String(party)); }catch(_e){} if(walker) walkPlace(walker.x,walker.y,walker.dir); markDirty(); });
    on('abWalkN','onchange',e=>{ walkNight=e.target.checked; walkLM=null; markDirty(); });
    on('abFill','onclick',fillAll); on('abAuto','onclick',autoWalls); on('abAutoSR','onclick',autoSR); on('abAutoLM','onclick',autoLM);
    on('abOv','oninput',e=>{ ovAlpha=e.target.value/100; markDirty(); });
  }
  function renderPanel(){
    if(!$('areaPanel') || state.mode!=='area') return;
    const IE= !!state.map.ie;
    const a=A(), d=dims(), it=item(sel), parts={};
    const chk=(k)=>`<label class="ar-chk"><input type="checkbox" data-flag="${k}" ${a.flags[k]?'checked':''}> ${t('ar_f_'+k)}</label>`;
    let h=`<details class="tp" open><summary>${t('ar_area')}</summary>
      <label class="tp-row" title="${t('ar_prefix_t')}"><span>${t('ar_prefix')}</span><input type="text" id="apPfx" maxlength="4" value="${esc(a.prefix||'')}" class="ar-in" spellcheck="false" placeholder="AV"></label>
      <label class="tp-row"><span>${t('ar_resref')}</span><input type="text" id="apRes" maxlength="6" value="${esc(a.resref)}" class="ar-in" spellcheck="false"></label>
      <label class="tp-row"><span>${t('ar_mod')}</span><input type="text" id="apMod" maxlength="24" value="${esc(a.modName)}" class="ar-in" spellcheck="false"></label>
      <label class="tp-row"><span>${t('ar_script')}</span><input type="text" id="apScript" maxlength="8" value="${esc(a.script||'')}" class="ar-in" spellcheck="false" placeholder="—"></label>
      <div class="tp-note">${d.Wp}×${d.Hp} px · ${d.tw}×${d.th} ${t('ar_tiles')} · ${t('ar_grid')} ${a.gw}×${a.gh}</div>
      <div class="ar-flags">${FLAGS.map(([k])=>chk(k)).join('')}</div>
      <label class="tp-row"><span>${t('ar_rain')}</span><input type="number" id="apRain" min="0" max="100" value="${a.rain}"> % <span style="width:auto">${t('ar_light2')}</span><input type="number" id="apLight" min="0" max="100" value="${a.lightning}"> %</label>
      <label class="tp-row"><span>${t('ar_snow')}</span><input type="number" id="apSnow" min="0" max="100" value="${a.snow}"> %</label>
      <label class="tp-row"><span>${t('ar_songs')}</span><input type="number" id="apSongD" min="0" max="999" value="${a.songDay}" title="${t('ar_songs_t')}"> / <input type="number" id="apSongN" min="0" max="999" value="${a.songNight}" title="${t('ar_songs_t')}"></label>
      ${a.flags.night?`<label class="tp-row"><span>${t('ar_nightDark')}</span><input type="range" id="apNight" min="10" max="95" value="${a.nightDark}"><output>${a.nightDark}%</output></label>
        ${state.map.ie?'':`<label class="ar-chk" title="${t('ar_nightL_t')}"><input type="checkbox" id="apNightL" ${a.nightLights!==false?'checked':''}> 💡 ${t('ar_nightL')}</label>`}`:''}
    </details>`;
    if(!IE){
      const pct=Math.round(d.s*100), ref=a.refShow;
      h+=`<details class="tp ar-scale" open><summary>📏 ${t('ar_scale')}</summary>
        <label class="tp-row"><span>${t('ar_scale_v')}</span><input type="range" id="apScale" min="10" max="150" value="${Math.min(150,pct)}"><input type="number" id="apScaleN" min="10" max="200" value="${pct}" style="width:62px"> %</label>
        <div class="tp-note" id="apScaleInfo">${scaleInfo(d)}</div>
        <label class="ar-chk"><input type="checkbox" id="apRef" ${ref?'checked':''}> ${t('ar_ref')}</label>
        <div class="tp-btns"><button class="mini-btn" id="apRefHere">📍 ${t('ar_refHere')}</button><button class="mini-btn" id="apRefImg">🖼 ${t('ar_refImg')}</button><button class="mini-btn" id="apRefDef" title="${t('ar_refDef_t')}">↺</button></div>
        <div class="tp-note">${t('ar_scale_h')}</div>
      </details>`;
    }
    parts.general=h.split('<details class="tp ar-scale"')[0]; parts.scale= IE? '' : h.slice(parts.general.length);
    parts.anims= IE? '' : animHtml(a); parts.doors= IE? '' : doorHtml(a);
    parts.settings=h; h='';
    if(it){
      h+=`<details class="tp" open><summary>${t('ar_sel')} · ${t('ar_k_'+sel.kind)}</summary>`;
      if(sel.kind==='wall') h+=`<label class="tp-row"><span>${t('ar_base')}</span><select id="apBase">
          <option value="first" ${!it.base&&(it.flags&1)?'selected':''}>${t('ar_base_first')}</option>
          <option value="foot" ${it.base?'selected':''}>${t('ar_base_foot')}</option>
          <option value="none" ${!it.base&&!(it.flags&1)?'selected':''}>${t('ar_base_none')}</option></select></label>
        <label class="ar-chk"><input type="checkbox" id="apCover" ${it.flags&8?'checked':''}> ${t('ar_cover')}</label>
        <label class="ar-chk"><input type="checkbox" id="apDither" ${it.flags&2?'checked':''}> ${t('ar_dither')}</label>
        <div class="tp-note">${it.pts.length/2} ${t('ar_verts')}${it.auto?' · 🤖':''}</div>`;
      if(sel.kind==='travel') h+=`<label class="tp-row"><span>${t('ar_name')}</span><input type="text" id="apName" maxlength="32" value="${esc(it.name)}" class="ar-in"></label>
        <label class="tp-row"><span>${t('ar_dest')}</span><input type="text" id="apDest" maxlength="8" value="${esc(it.dest||'')}" class="ar-in" placeholder="AR0700" spellcheck="false"></label>
        <label class="tp-row"><span>${t('ar_destEnt')}</span><input type="text" id="apDestE" maxlength="32" value="${esc(it.entrance||'')}" class="ar-in" placeholder="Exit0700" spellcheck="false"></label>`;
      if(sel.kind==='entr') h+=`<label class="tp-row"><span>${t('ar_name')}</span><input type="text" id="apName" maxlength="32" value="${esc(it.name)}" class="ar-in"></label>
        <label class="tp-row"><span>${t('ar_orient')}</span><input type="range" id="apOrient" min="0" max="15" value="${it.orient}"><output id="apOrientV">${it.orient}</output></label>`;
      h+=`<div class="tp-btns"><button class="mini-btn" id="apDel">🗑 ${t('ar_delete')}</button></div></details>`;
    }
    parts.sel=h; h='';
    h+=`<details class="tp" open><summary>${t('ar_list')}</summary>
      <div class="tp-note">🧱 ${a.walls.length} · 🗺 ${a.travel.length} · 🚪 ${a.entr.length}</div>
      ${a.entr.map(e=>`<div class="ar-item" data-k="entr" data-id="${e.id}">🚪 ${esc(e.name)}</div>`).join('')}
      ${a.travel.map(r=>`<div class="ar-item" data-k="travel" data-id="${r.id}" ${r.lh?`title="Lionheart: ${esc(r.lh)}"`:''}>🗺 ${esc(r.name)} → ${r.dest?esc(r.dest):'<b style="color:#e3c64b">?</b>'}</div>`).join('')}
      <div class="tp-btns">${a.walls.length?`<button class="mini-btn" id="apClrWalls">🧱 ${t('ar_clrWalls')}</button>`:''}</div>
    </details>`;
    parts.list=h;
    parts.exp= IE ? `<div class="ar-export"><button class="lhbtn small" id="apSaveIE">💾 ${t('ar_ieSave')}</button><div class="tp-note">${t('ar_ieSave_t')}</div></div>`
      : `<div class="ar-export"><button class="lhbtn small" id="apExport">📦 ${t('ar_export')}</button><div class="tp-note">${t('ar_export_t')}</div></div>`;
    // everything lives in the DLTCEP-style window (ui/area_window.js); the bindings below find their ids there
    AREAWIN.render(parts);
    const box=$('awWin');
    const on=(id,ev,fn)=>{ const el=$(id); if(el) el[ev]=fn; };
    const txt=(id,fn)=>on(id,'onchange',e=>{ pushUndo(); fn(e.target.value); renderPanel(); markDirty(); });
    txt('apRes',v=>{ a.resref=v.toUpperCase().replace(/[^A-Z0-9_#-]/g,'').slice(0,6)||'AR9900'; markRes(a.prefix, a.resref); });
    // a new prefix: remembered for the next maps, and this area takes its next name (if it had the old one)
    txt('apPfx',v=>{ const p=cleanPfx(v), old=a.prefix||''; if(p===old) return; if(p.length===1){ toast(t('ar_prefix_short'),true); return; }
      a.prefix=p; if(p){ setPrefix(p); if(!old || a.resref.startsWith(old) || a.resref==='AR9900') a.resref=nextRes(p,true); } }); txt('apMod',v=>a.modName=v.replace(/[^A-Za-z0-9_-]/g,'_').slice(0,24)||'MiArea');
    txt('apScript',v=>a.script=v.toUpperCase().replace(/[^A-Z0-9_#-]/g,'').slice(0,8));
    box.querySelectorAll('[data-flag]').forEach(cb=>cb.onchange=()=>{ pushUndo(); a.flags[cb.dataset.flag]=cb.checked; renderPanel(); });
    const num=(id,k,mx)=>on(id,'onchange',e=>{ a[k]=Math.max(0,Math.min(mx,Math.round(+e.target.value||0))); });
    num('apRain','rain',100); num('apLight','lightning',100); num('apSnow','snow',100); num('apSongD','songDay',9999); num('apSongN','songNight',9999);
    on('apNightL','onchange',e=>{ pushUndo(); a.nightLights=e.target.checked; });
    on('apNight','oninput',e=>{ a.nightDark=+e.target.value; e.target.nextElementSibling.textContent=a.nightDark+'%'; });
    if(it){
      on('apBase','onchange',e=>{ pushUndo(); const v=e.target.value;
        if(v==='foot'){ let mnx=1e9,mxx=-1e9,my=-1e9; for(let i=0;i<it.pts.length;i+=2){ mnx=Math.min(mnx,it.pts[i]); mxx=Math.max(mxx,it.pts[i]); my=Math.max(my,it.pts[i+1]); } it.base=[mnx,my,mxx,my]; it.flags=(it.flags|1|4); }
        else { it.base=null; it.flags= v==='first' ? ((it.flags|1)&~4) : (it.flags&~5); } markDirty(); });
      on('apCover','onchange',e=>{ pushUndo(); it.flags= e.target.checked ? it.flags|8 : it.flags&~8; });
      on('apDither','onchange',e=>{ pushUndo(); it.flags= e.target.checked ? it.flags|2 : it.flags&~2; });
      txt('apName',v=>it.name=v.slice(0,32)||it.name); txt('apDest',v=>it.dest=v.toUpperCase().replace(/[^A-Z0-9_#-]/g,'').slice(0,8)); txt('apDestE',v=>it.entrance=v.slice(0,32));
      on('apOrient','oninput',e=>{ it.orient=+e.target.value; $('apOrientV').textContent=it.orient; markDirty(); });
      on('apDel','onclick',removeSel);
    }
    box.querySelectorAll('.ar-item:not(.iea-item)').forEach(r=>r.onclick=()=>{ sel={kind:r.dataset.k,id:+r.dataset.id}; VIEW[r.dataset.k==='wall'?'walls':r.dataset.k]=true; const i=item(sel); if(i){ const x=i.pts?i.pts[0]:i.x, y=i.pts?i.pts[1]:i.y; cam.x=x-cv.clientWidth/cam.zoom/2; cam.y=y-cv.clientHeight/cam.zoom/2; renderMinimap(); } renderPanel(); markDirty(); });
    on('apClrWalls','onclick',()=>{ if(!confirm(t('ar_clrWalls_c'))) return; pushUndo(); a.walls=[]; sel=null; renderPanel(); markDirty(); });
    on('apExport','onclick',()=>exportZip());
    on('apSaveIE','onclick',()=>IESAVEUI.dialog());
    // «Escala BG»: while the slider moves, the grid is re-read from the copy taken when it started,
    // so dragging back and forth never blurs what was painted; one undo step for the whole drag
    const scaleTo=v=>{ v=Math.max(10,Math.min(200,Math.round(+v||100)));
      if(!scDrag) scDrag=snap();
      const o=scDrag.data; Object.assign(a,{sr:o.sr.slice(), ht:o.ht.slice(), lm:o.lm.slice(), ln:o.ln?o.ln.slice():null, gw:o.gw, gh:o.gh, gs:o.gs});
      a.scale=v/100; fit(a,state.map); gridDirty=true;
      const dd=dims(), inf=$('apScaleInfo'); if(inf) inf.innerHTML=scaleInfo(dd);
      if($('apScale')) $('apScale').value=Math.min(150,v); if($('apScaleN')) $('apScaleN').value=v; markDirty(); };
    const scaleEnd=()=>{ if(scDrag){ if(scDrag.data.scale!==a.scale) terrUndoPush(scDrag); scDrag=null; } renderPanel(); };
    on('apScale','oninput',e=>scaleTo(e.target.value)); on('apScale','onchange',scaleEnd);
    on('apScaleN','onchange',e=>{ scaleTo(e.target.value); scaleEnd(); });
    on('apRef','onchange',e=>{ a.refShow=e.target.checked; if(a.refShow){ HERO.want(); if(!refVisible()) a.refX=a.refY=null; if(tool!=='select') setTool('select'); } markDirty(); });
    on('apRefHere','onclick',()=>{ HERO.want(); a.refShow=true; a.refX=a.refY=null; if(tool!=='select') setTool('select'); renderPanel(); markDirty(); });
    on('apRefImg','onclick',()=>{ const fi=document.createElement('input'); fi.type='file'; fi.accept='image/*';
      fi.onchange=()=>{ const f=fi.files&&fi.files[0]; if(!f) return; const r=new FileReader();
        r.onload=()=>{ try{ localStorage.setItem('gf.refImg', r.result); }catch(_e){ toast(t('ar_refBig'),true); return; } a.refShow=true; renderPanel(); markDirty(); }; r.readAsDataURL(f); };
      fi.click(); });
    on('apRefDef','onclick',()=>{ try{ localStorage.removeItem('gf.refImg'); }catch(_e){} renderPanel(); markDirty(); });
    on('apAnimOn','onchange',e=>{ pushUndo(); a.animOn=e.target.checked; renderPanel(); });
    on('apDoorsOn','onchange',e=>{ pushUndo(); a.doorsOn=e.target.checked; renderPanel(); });
    box.querySelectorAll('[data-door]').forEach(cb=>cb.onchange=()=>{ const c=doorList[+cb.dataset.door]; if(!c) return; pushUndo(); a.doorSel={...(a.doorSel||{}), [c.o.id]:cb.checked}; renderPanel(); });
    box.querySelectorAll('[data-doorgo]').forEach(el=>el.onclick=e=>{ e.preventDefault(); const c=doorList[+el.dataset.doorgo]; if(!c) return; cam.x=c.o.x+c.o.w/2-cv.clientWidth/cam.zoom/2; cam.y=c.o.y+c.o.h/2-cv.clientHeight/cam.zoom/2; renderMinimap(); markDirty(); });
    box.querySelectorAll('[data-anim]').forEach(cb=>cb.onchange=()=>{ const g=animList[+cb.dataset.anim]; if(!g) return; pushUndo(); a.animSel={...(a.animSel||{}), [g.key]:cb.checked}; renderPanel(); });
  }
  /* ---------- doors (map/area_doors.js) */
  let doorList=[];
  function doorHtml(a){
    doorList=ARDOOR.scan(state.map);
    const on=a.doorsOn!==false, nOn=doorList.filter(c=>ARDOOR.isOn(a,c)).length;
    const rows=doorList.map((c,i)=>`<div class="ar-chk ar-anim-row aw-li ${a.doorPick===c.o.id?'on':''}" data-doorpick="${c.o.id}" title="${esc(c.o.path)}"><input type="checkbox" data-door="${i}" ${ARDOOR.isOn(a,c)?'checked':''} ${on?'':'disabled'}>
        <span class="ar-anim-nm">${esc(c.name)}${a.doorOpts&&a.doorOpts[c.o.id]?' ⚙':''}</span><span class="ar-anim-n">${t(c.startOpen?'ar_door_open':'ar_door_closed')} <a href="#" data-doorgo="${i}" title="${t('ar_door_go')}">🔍</a></span></div>`).join('');
    return `<details class="tp ar-anim" ${doorList.length?'open':''}><summary>🚪 ${t('ar_doors')} <span class="ar-anim-c">${on?nOn:0}/${doorList.length}</span></summary>
        ${doorList.length? `<label class="ar-chk"><input type="checkbox" id="apDoorsOn" ${on?'checked':''}> ${t('ar_doors_on')}</label><div class="ar-anim-list">${rows}</div><div class="tp-note">${t('ar_doors_h')}</div>`
          : `<div class="tp-note">${t('ar_doors_none')}</div>`}
      </details>`;
  }
  /* ---------- animated objects → area animations (map/area_anims.js) */
  let animList=[], animLoading=false;
  function animHtml(a){
    const m=state.map, miss=ARANIM.missing(m);
    if(miss.length && !animLoading){ animLoading=true; ARANIM.loadAll(m).then(()=>{ animLoading=false; renderPanel(); }); }
    animList=ARANIM.scan(m);
    const on=a.animOn!==false, nOn=animList.filter(g=>ARANIM.isOn(a,g)).length;
    const rows=animList.map((g,i)=>`<label class="ar-chk ar-anim-row" title="${esc(g.path)}"><input type="checkbox" data-anim="${i}" ${ARANIM.isOn(a,g)?'checked':''} ${on?'':'disabled'}>
        <span class="ar-anim-nm">${esc(g.name)}${g.main?'':` · <i>${esc(g.part.replace(/^idle\s+/i,'')||g.part)}</i>`}</span><span class="ar-anim-n">${g.n} ${t('ar_anim_fr')}${g.auto?' ⟳':''} · ×${g.items.length}</span></label>`).join('');
    return `<details class="tp ar-anim" ${animList.length?'open':''}><summary>✨ ${t('ar_anim')} <span class="ar-anim-c">${on?nOn:0}/${animList.length}</span></summary>
        ${animList.length? `<label class="ar-chk"><input type="checkbox" id="apAnimOn" ${on?'checked':''}> ${t('ar_anim_on')}</label><div class="ar-anim-list">${rows}</div><div class="tp-note">${t('ar_anim_h')}</div>`
          : `<div class="tp-note">${miss.length? t('ar_anim_load') : t('ar_anim_none')}</div>`}
      </details>`;
  }
  let scDrag=null;
  function scaleInfo(d){
    const m=state.map, im=HERO.sprite(0,0,null);
    return `${t('ar_scale_map')} ${mapPxW(m)}×${mapPxH(m)} px → <b>BG ${d.Wp}×${d.Hp} px</b> · ${d.tw}×${d.th} ${t('ar_tiles')}`
      + (im? `<br>${t('ar_scale_ref',{w:Math.round(im.w/d.s),h:Math.round(im.hy/d.s)})}` : '');
  }
  function refVisible(){ const a=A(); if(a.refX==null) return false; const x0=cam.x, y0=cam.y, x1=x0+cv.clientWidth/cam.zoom, y1=y0+cv.clientHeight/cam.zoom; return a.refX>x0 && a.refX<x1 && a.refY>y0 && a.refY<y1; }

  /* ---------- export */
  const NIGHT=dark=>({...DEV.D0, exp:-Math.round(dark*1.1), warm:-Math.round(dark*0.7), sat:-Math.round(dark*0.45), con:Math.round(dark*0.1), gam:100});
  async function exportZip(){
    const m=state.map, a=A(), d=dims(), RES=a.resref.toUpperCase(), mod=a.modName||'MiArea';
    if(m.ie){ IESAVEUI.dialog(); return; }             // game areas: saved as override files (ie/ie_save_ui.js)
    if(!/^[A-Z0-9_#-]{1,6}$/.test(RES)){ toast(t('ar_badRes'),true); return; }
    if(d.Wp*d.Hp>1.6e8 && !confirm(t('c_bigExport',{w:d.Wp,h:d.Hp}))) return;
    const files=[], dir=`${mod}/area/`, S=v=>Math.round(v*d.s); let last=0;
    const prog=(stage,p)=>{ const now=performance.now(); if(now-last>250){ last=now; toast(`📦 ${t(stage)} ${Math.round(p*100)}%`); } };
    const yieldUI=()=>new Promise(r=>setTimeout(r,0));
    try{
      const AN=await ARANIM.build(m, a, d, RES, p=>prog('ar_s_anim',p));
      for(const b of AN.bams) files.push({name:dir+b.name, data:b.data});
      if(typeof POR2!=='undefined') await POR2.prepareObjects(m);          // Pool of Radiance objects and doors known and drawn
      if(typeof TOEE!=='undefined') await TOEE.prepareObjects(m);          // ToEE objects
      // doors (map/area_doors.js): the picture all open + all closed, their shapes in each state
      if(typeof NWNDOOR!=='undefined' && a.doorsOn!==false && typeof NWN1!=='undefined' && NWN1.ready) await NWNDOOR.prepare(m, c=>ARDOOR.isOn(a,c));     // the doors of a map made with an NWN tileset: both pictures
      const DOORS= a.doorsOn===false ? [] : ARDOOR.scan(m).filter(c=>ARDOOR.isOn(a,c)).slice(0,99);
      const nwnObjs=DOORS.filter(c=>c.nwn).map(c=>c.o), doorIds=new Set(DOORS.map(c=>c.o.id));          // every door object (before doors that share tiles are joined)
      const scaled=pic=>{ const cv=document.createElement('canvas'); cv.width=d.Wp; cv.height=d.Hp; const x=cv.getContext('2d',{willReadFrequently:true});
        x.fillStyle=m.bgColor||'#000'; x.fillRect(0,0,d.Wp,d.Hp); if(d.s===1) x.drawImage(pic,0,0); else drawScaled(x, pic, d.s); return cv; };
      let padded, paddedC=null; const DS=[];
      if(DOORS.length){
        let back=ARDOOR.setState(DOORS,'open');
        try{ const pic=await renderMapFull(p=>prog('ar_s_render',p*0.5), {skip:AN.skip}); if(!pic) throw new Error('render'); prog('ar_s_scale',0); padded=scaled(pic);
          DOORS.forEach((c,i)=>{ DS[i]={open:ARDOOR.shape(c.o,objWalls)}; }); } finally { back(); }
        back=ARDOOR.setState(DOORS,'closed');
        try{ const pic=await renderMapFull(p=>prog('ar_s_render',0.5+p*0.5), {skip:AN.skip}); if(!pic) throw new Error('render'); paddedC=scaled(pic);
          DOORS.forEach((c,i)=>{ DS[i].closed=ARDOOR.shape(c.o,objWalls); DS[i].cells=ARDOOR.blocked(c.o, DS[i].closed, a, d); if(c.nwn) DS[i].use=NWNDOOR.use(c.o); }); } finally { back(); }
        await yieldUI();
      } else {
        const day=await renderMapFull(p=>prog('ar_s_render',p), {skip:AN.skip}); if(!day) throw new Error('render');
        if(d.s!==1) prog('ar_s_scale',0); padded=scaled(day); await yieldUI();
      }
      // tiles that change between open and closed → alternate (closed) tiles, each given to the door it overlaps most
      const alt={}, altList=[], doorCells=DOORS.map(()=>[]);
      const par=DOORS.map((_,i)=>i), root=i=>{ while(par[i]!==i){ par[i]=par[par[i]]; i=par[i]; } return i; }, join=(i,j)=>{ i=root(i); j=root(j); if(i!==j) par[Math.max(i,j)]=Math.min(i,j); };
      const hull=pts=>{ const P=[]; for(let k=0;k+1<pts.length;k+=2) P.push([pts[k],pts[k+1]]); P.sort((p,q)=>p[0]-q[0]||p[1]-q[1]); if(P.length<3) return pts.slice();
        const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]), lo=[], up=[];
        for(const q of P){ while(lo.length>=2 && cr(lo[lo.length-2],lo[lo.length-1],q)<=0) lo.pop(); lo.push(q); }
        for(let k=P.length-1;k>=0;k--){ const q=P[k]; while(up.length>=2 && cr(up[up.length-2],up[up.length-1],q)<=0) up.pop(); up.push(q); }
        return lo.slice(0,-1).concat(up.slice(0,-1)).flat(); };
      if(DOORS.length){
        const ox=padded.getContext('2d',{willReadFrequently:true}), cx=paddedC.getContext('2d',{willReadFrequently:true});
        const rects=DS.map(D=>{ const rs=[D.open.rect, D.closed.rect]; const x0=Math.min(...rs.map(r=>r.x)), y0=Math.min(...rs.map(r=>r.y)), x1=Math.max(...rs.map(r=>r.x+r.w)), y1=Math.max(...rs.map(r=>r.y+r.h)); return [x0*d.s, y0*d.s, x1*d.s, y1*d.s]; });
        for(let ty=0;ty<d.th;ty++) for(let tx=0;tx<d.tw;tx++){
          const X=tx*64, Y=ty*64; let best=-1, bo=0;
          rects.forEach((r,i)=>{ const w=Math.min(X+64,r[2]+32)-Math.max(X,r[0]-32), h=Math.min(Y+64,r[3]+32)-Math.max(Y,r[1]-32); if(w>0&&h>0&&w*h>bo){ bo=w*h; best=i; } });
          if(best<0) continue;
          const A=ox.getImageData(X,Y,64,64).data, B=cx.getImageData(X,Y,64,64).data; let diff=0, mx=0;
          for(let k=0;k<A.length;k+=4){ const v=Math.abs(A[k]-B[k])+Math.abs(A[k+1]-B[k+1])+Math.abs(A[k+2]-B[k+2]); diff+=v; if(v>mx) mx=v; }
          if(mx<48 && diff<64*64*2) continue;                          // same picture (compression noise)
          const i=ty*d.tw+tx; alt[i]=d.tw*d.th+altList.length; altList.push(i); doorCells[best].push(i);
          // a changed tile over two doors: the engine gives each tile to ONE door → those doors become one
          rects.forEach((r,j)=>{ if(j!==best && Math.min(X+64,r[2]+8)>Math.max(X,r[0]-8) && Math.min(Y+64,r[3]+8)>Math.max(Y,r[1]-8)) join(best,j); });
        }
        // the closed door blocks only the cells under its moving part: footprint cells whose column changes between
        // open and closed (from the door's top down to the cell); the rest of the footprint (frame, posts) blocks always
        DS.forEach((D,i)=>{ const c=D.cells; if(!c.length || DOORS[i].nwn) return;
          const r=rects[i], X0=Math.max(0,Math.floor(r[0])), X1=Math.min(d.Wp,Math.ceil(r[2])), Y0=Math.max(0,Math.floor(r[1]));
          let yMax=0; for(let k=1;k<c.length;k+=2) yMax=Math.max(yMax,(c[k]+1)*12); const Y1=Math.min(d.Hp,Math.max(Y0+1,yMax));
          if(X1<=X0 || Y1<=Y0) return;
          const A=ox.getImageData(X0,Y0,X1-X0,Y1-Y0).data, B=cx.getImageData(X0,Y0,X1-X0,Y1-Y0).data, w=X1-X0, colTo=new Int32Array(w).fill(-1);
          for(let y=0;y<Y1-Y0;y++) for(let x=0;x<w;x++){ const q=(y*w+x)*4; if(Math.abs(A[q]-B[q])+Math.abs(A[q+1]-B[q+1])+Math.abs(A[q+2]-B[q+2])>60) colTo[x]=y; }
          const panel=[], frame=[];
          for(let k=0;k<c.length;k+=2){ const cx0=c[k]*16, cy1=(c[k+1]+1)*12; let ch=false;
            for(let x=Math.max(X0,cx0); x<Math.min(X1,cx0+16) && !ch; x++) if(colTo[x-X0]>=0 && colTo[x-X0]+Y0<=cy1+24) ch=true;   // something changes above / on this cell
            (ch? panel : frame).push(c[k], c[k+1]); }
          if(panel.length){ D.cells=panel; D.frame=frame; }
        });
        // merged doors: one WED + ARE door (tiles, blocked cells and walls together; outline = hull of both)
        const groups=new Map(); DOORS.forEach((c,i)=>{ const r=root(i); if(!groups.has(r)) groups.set(r,[]); groups.get(r).push(i); });
        if(groups.size<DOORS.length){
          const D2=[], DS2=[], C2=[];
          for(const ids of groups.values()){ const f=ids[0], hullOf=k=>hull(ids.flatMap(i=>DS[i][k].outline)), cat=k=>ids.flatMap(i=>DS[i][k].walls);
            const rect=k=>{ const rs=ids.map(i=>DS[i][k].rect), x0=Math.min(...rs.map(r=>r.x)), y0=Math.min(...rs.map(r=>r.y)); return {x:x0, y:y0, w:Math.max(...rs.map(r=>r.x+r.w))-x0, h:Math.max(...rs.map(r=>r.y+r.h))-y0}; };
            D2.push({...DOORS[f], startOpen:ids.every(i=>DOORS[i].startOpen), members:ids.length});
            DS2.push({ open:{walls:cat('open'), outline:hullOf('open'), rect:rect('open'), base:Math.max(...ids.map(i=>DS[i].open.base))},
                       closed:{walls:cat('closed'), outline:hullOf('closed'), rect:rect('closed'), base:Math.max(...ids.map(i=>DS[i].closed.base))}, cells:ids.flatMap(i=>DS[i].cells), frame:ids.flatMap(i=>DS[i].frame||[]), use:DS[f].use });
            C2.push(ids.flatMap(i=>doorCells[i])); }
          DOORS.length=0; DOORS.push(...D2); DS.length=0; DS.push(...DS2); doorCells.length=0; doorCells.push(...C2);
        }
      }
      const variants=[['',padded,paddedC]];
      const nightL= a.flags.night && a.nightLights!==false ? ARLIGHT.detect(m, d.s) : [];
      const toNight=src=>{ const n=document.createElement('canvas'); n.width=d.Wp; n.height=d.Hp; const nx=n.getContext('2d',{willReadFrequently:true}); nx.drawImage(src,0,0);
        const keep=m.develop; m.develop={...NIGHT(a.nightDark)}; try{ for(let y=0;y<d.Hp;y+=256){ const h=Math.min(256,d.Hp-y), im=nx.getImageData(0,y,d.Wp,h); DEV.applyImageData(im.data); nx.putImageData(im,0,y); } } finally { m.develop=keep; }
        if(nightL.length) ARLIGHT.lightNight(n, src, nightL, d.s);
        return n; };
      if(a.flags.night){ prog('ar_s_nightL',0); const n=toNight(padded), nC= paddedC && altList.length ? toNight(paddedC) : null; variants.push(['N',n,nC]); await yieldUI(); }
      // walls: an exported door's own auto walls give way to its door walls (one set per state)
      const WS=w=>({...w, pts:w.pts.map(S), base:w.base?w.base.map(S):null});
      const wedDoors=DOORS.map((c,i)=>({ name:'DOOR'+String(i+1).padStart(2,'0'), isClosed:!c.startOpen, cells:doorCells[i],
        polyOpen:DS[i].open.walls.map(w=>WS({...w, flags:0x89})), polyClosed:DS[i].closed.walls.map(w=>WS({...w, flags:0x89})) }));
      const startClosed= DOORS.some(c=>!c.startOpen), bareW= DOORS.some(c=>c.nwn) && NWNDOOR.walls(), WALLS= bareW? a.walls.filter(w=>!w.nwn).concat(bareW) : a.walls;     // NWN: a leaf that opens leaves no wall behind
      for(const [suf,cvx,cvC] of variants){
        const c=cvx.getContext('2d',{willReadFrequently:true}), tis=IEW.tisStart(d.tw*d.th+altList.length);
        const tileOf=(ctx,tx,ty)=>{ const im=ctx.getImageData(tx*64,ty*64,64,64).data; return new Uint8ClampedArray(im.buffer); };
        for(let ty=0;ty<d.th;ty++){ const row=c.getImageData(0,ty*64,d.Wp,64).data;
          for(let tx=0;tx<d.tw;tx++){ const tile=new Uint8ClampedArray(64*64*4); for(let y=0;y<64;y++) tile.set(row.subarray((y*d.Wp+tx*64)*4,(y*d.Wp+tx*64+64)*4),y*256); IEW.tisTile(tis,tile); }
          prog(suf?'ar_s_tisN':'ar_s_tis',(ty+1)/d.th); await yieldUI(); }
        if(altList.length){ const cc=cvC.getContext('2d',{willReadFrequently:true}); for(const i of altList) IEW.tisTile(tis, tileOf(cc, i%d.tw, (i/d.tw)|0)); }
        files.push({name:dir+RES+suf+'.TIS', data:tis.u});
        files.push({name:dir+RES+suf+'.WED', data:IEW.wed({tilesW:d.tw,tilesH:d.th,tis:RES+suf, walls:WALLS.filter(w=>!(w.auto && doorIds.has(w.objId))).map(WS), alt, doors:wedDoors})});
        const mw=Math.round(d.Wp/6.4), mh=Math.round(d.Hp/6.4), mc=document.createElement('canvas'); mc.width=mw; mc.height=mh; const mx=mc.getContext('2d',{willReadFrequently:true});
        mx.imageSmoothingEnabled=true; mx.imageSmoothingQuality='high'; mx.drawImage(startClosed&&cvC? cvC : cvx,0,0,mw,mh);      // minimap: doors as they start
        files.push({name:dir+RES+suf+'.MOS', data:IEW.mos(mx.getImageData(0,0,mw,mh).data,mw,mh)});
        const blob=await new Promise(r=>(startClosed&&cvC? cvC : cvx).toBlob(r,'image/png')); files.push({name:`${mod}/referencia/${RES}${suf}.png`, data:new Uint8Array(await blob.arrayBuffer())});
        await yieldUI();
      }
      // search map: a door's own cells must be walkable (the engine blocks them while it is closed)
      const srOut=a.sr.slice(), BLOCK=new Set([0,8,10,12,13]);
      if(DOORS.some(c=>c.nwn)) NWNDOOR.floor(srOut, nwnObjs, a, d);
      DS.forEach((D,di)=>{ if(DOORS[di].nwn){ D.cells=D.cells.filter((_,k,c)=>{ const j=k&~1; return !BLOCK.has(srOut[c[j+1]*a.gw+c[j]]); }); return; }     // NWN: the frame is already in the search map
        for(let k=0;k<D.cells.length;k+=2){ const x=D.cells[k], y=D.cells[k+1], i=y*a.gw+x; if(!BLOCK.has(srOut[i])) continue;
        const cnt={}; for(let r=1;r<=4;r++) for(let dy=-r;dy<=r;dy++) for(let dx=-r;dx<=r;dx++){ const X=x+dx, Y=y+dy; if(X<0||Y<0||X>=a.gw||Y>=a.gh) continue; const v=a.sr[Y*a.gw+X]; if(!BLOCK.has(v)) cnt[v]=(cnt[v]||0)+1; }
        const best=Object.entries(cnt).sort((p,q)=>q[1]-p[1])[0]; srOut[i]= best? +best[0] : (BLOCK.has(a.srDefault)? 5 : a.srDefault); }
        for(let k=0;k<(D.frame||[]).length;k+=2) srOut[D.frame[k+1]*a.gw+D.frame[k]]=0; });                  // frame / posts: blocked open or closed
      files.push({name:dir+RES+'SR.BMP', data:IEW.bmp(a.gw,a.gh,4,srOut,IEW.SR_PAL)});
      files.push({name:dir+RES+'HT.BMP', data:IEW.bmp(a.gw,a.gh,4,a.ht,IEW.HT_PAL)});
      files.push({name:dir+RES+'LM.BMP', data:IEW.lightBmp(a.gw,a.gh,a.lm)});
      if(a.flags.night){ const ln=ARLIGHT.nightLM(a.lm, nightL, a, d, a.nightDark);
        files.push({name:dir+RES+'LN.BMP', data:IEW.lightBmp(a.gw,a.gh,ln)}); }
      const cl=v=>Math.max(0,Math.min(65535,Math.round(v*d.s)));     // map pixels → exported (BG) pixels
      // the ARE: every record of the Area editor window (actors, regions, containers, ambients, spawns, notes,
      // traps, variables, songs, rest…) + the doors and animations made from Lionheart objects, written by the
      // same writer as the game areas (ie/ie_save.js), everything moved to the BG scale
      const R=IEAREA.recs(), opts=a.doorOpts||{};
      const toBG=(k,o)=>{ const c=JSON.parse(JSON.stringify(o)); for(const f of ['x','y','dx','dy','useX','useY','launchX','launchY','p1x','p1y','p2x','p2y']) if(c[f]!=null) c[f]=cl(c[f]);
        if(c.pts) c.pts=c.pts.map(cl); delete c.box; if(k==='ambients' && c.radius) c.radius=Math.max(1,Math.round(c.radius*d.s));
        if(k==='anims' && c.height) c.height=Math.round(c.height*d.s); return c; };
      // Planescape: Torment areas (pst/pst.js): the PST BAMs of their animations go along, at BG scale and with new names
      const pstB= a.pst && typeof PSTIMP!=='undefined' && R.anims.length ? await PSTIMP.exportBams(R.anims, d.s, RES, p=>prog('ar_s_anim',p)) : null;
      if(pstB) for(const f of pstB.files) files.push({name:dir+f.name, data:f.data});
      const animBG=o=>{ const c=toBG('anims',o); if(pstB && pstB.rename[String(o.bam||'').toUpperCase()]) c.bam=pstB.rename[String(o.bam).toUpperCase()]; return c; };
      const doorsRec=DOORS.map((c,i)=>{ const D=DS[i], cells=D.cells, O={...(opts[c.o.id]||{})}; let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9; for(let k=0;k<cells.length;k+=2){ x0=Math.min(x0,cells[k]); x1=Math.max(x1,cells[k]); y0=Math.min(y0,cells[k+1]); y1=Math.max(y1,cells[k+1]); }
        const Rc=D.closed.rect, mx=cells.length? (x0+x1+1)*8 : cl(Rc.x+Rc.w/2), top=cells.length? y0*12 : cl(D.closed.base)-12, bot=cells.length? (y1+1)*12 : cl(D.closed.base), fl=O.flags||0; delete O.flags;
        return { cursor:30, ...O, name:(O.name||('Door'+String(i+1).padStart(2,'0'))).slice(0,32), id:wedDoors[i].name, flags:((fl&~1)|(c.startOpen?1:0))>>>0, open:D.open.outline.map(cl), closed:D.closed.outline.map(cl), impOpen:[], impClosed:cells,
          launchX:mx, launchY:Math.round((top+bot)/2), ...(D.use? {p1x:cl(D.use[0]), p1y:cl(D.use[1]), p2x:cl(D.use[2]), p2y:cl(D.use[3])} : {p1x:mx, p1y:Math.min(d.Hp-1,bot+18), p2x:mx, p2y:Math.max(0,top-18)}) }; });
      const ieOut={ header:{...R.header}, songs:R.songs, rest:R.rest, variables:R.variables, tiled:[], explored:'',
        actors:R.actors.map(o=>toBG('actors',o)), triggers:R.triggers.map(o=>toBG('triggers',o)), infos:R.infos.map(o=>toBG('infos',o)), containers:R.containers.map(o=>toBG('containers',o)),
        doors:doorsRec, anims:[...R.anims.map(animBG), ...AN.anims], ambients:R.ambients.map(o=>toBG('ambients',o)), spawns:R.spawns.map(o=>toBG('spawns',o)),
        notes:R.notes.map(o=>toBG('notes',o)), traps:R.traps.map(o=>toBG('traps',o)) };
      const areaOut={ flags:a.flags, rain:a.rain, snow:a.snow, lightning:a.lightning, script:a.script, songDay:a.songDay, songNight:a.songNight,
        travel:a.travel.filter(r=>r.pts.length>=6).map(r=>({name:r.name, pts:r.pts.map(cl), dest:r.dest, entrance:r.entrance, _ie: r._ie? toBG('travel',r._ie) : null})),
        entr:a.entr.map(e=>({name:e.name, x:cl(e.x), y:cl(e.y), orient:e.orient})) };
      const WA=IESAVE.writeAre(ieOut, areaOut, {wed:RES});
      files.push({name:dir+RES+'.ARE', data:WA.bytes});
      AN.says=WA.says; AN.recs=WA.counts;
      // WeiDU: the .tp2 only installs; the area's actions are in lib/RES.tph and every text in the .tra files
      for(const f of weidu(a,RES,mod,WA.says)) files.push(f);
      AN.nightLights=nightL.length; AN.doors=DOORS.length; AN.doorObjs=doorIds.size;
      files.push({name:`${mod}/LEEME.txt`, data:readme(a,RES,mod,d,AN)});
      const zip=await IEW.zip(files,p=>prog('ar_s_zip',p));
      const url=URL.createObjectURL(zip), el=document.createElement('a'); el.href=url; el.download=`${mod}_${RES}.zip`; el.click(); setTimeout(()=>URL.revokeObjectURL(url),8000);
      toast(t('ar_done',{r:RES,n:files.length}));
      return files;
    }catch(e){ console.error(e); toast(t('ar_fail')+' '+(e&&e.message||''),true); }
  }
  // picture resize for «Escala BG»: halves first (each step averages 2×2 pixels), then the last
  // step, so a big reduction stays sharp instead of skipping pixels
  function drawScaled(dst, src, s){
    const W=Math.max(1,Math.round(src.width*s)), H=Math.max(1,Math.round(src.height*s));
    let cur=src, cw=src.width, ch=src.height;
    while(cw/2>=W*1.0001 && ch/2>=H*1.0001){
      const n=document.createElement('canvas'); n.width=Math.max(W,Math.round(cw/2)); n.height=Math.max(H,Math.round(ch/2));
      const x=n.getContext('2d'); x.imageSmoothingEnabled=true; x.imageSmoothingQuality='high'; x.drawImage(cur,0,0,cw,ch,0,0,n.width,n.height);
      cur=n; cw=n.width; ch=n.height; }
    dst.save(); dst.imageSmoothingEnabled=true; dst.imageSmoothingQuality='high'; dst.drawImage(cur,0,0,cw,ch,0,0,W,H); dst.restore();
  }
  // new texts typed in the window (info points, notes, lock texts…) go in with WeiDU SAY at their exact offset
  function weidu(a,RES,mod,says){
    const E=state.lang==='en', CR=x=>x.replace(/\n/g,'\r\n'), name=`${RES}: ${a.modName}`;
    const tp2=`// ${mod} — ${E?'area':'área'} ${RES} · GateForge
// ${E?`This .tp2 only installs: the area is in lib/${RES}.tph and its texts in tra/<language>/.`:`Este .tp2 solo instala: el área está en lib/${RES}.tph y sus textos en tra/<idioma>/.`}
BACKUP ~weidu_external/backup/${mod}~
SUPPORT ~https://github.com/AlleyV-Sc2/GateForge~
VERSION ~v1~

LANGUAGE ~Castellano~ ~spanish~ ~${mod}/tra/spanish/setup.tra~
LANGUAGE ~English~ ~english~ ~${mod}/tra/english/setup.tra~

BEGIN @1
INCLUDE ~%MOD_FOLDER%/lib/${RES}.tph~
LAM ~GF_${RES}~
`;
    const setup=`// ${mod} — ${E?'installer texts':'textos del instalador'} · GateForge
@1 = ${IESAVE.wq(name)}
`;
    const tph=IESAVE.tph(RES, says||[], {title:a.modName, copy:'%MOD_FOLDER%/area', notes: E
      ? [`Copies the area's files (area/) to override${says&&says.length?` and gives its ${says.length} new texts a number in dialog.tlk (tra/<language>/${RES}.tra)`:''}.`,
         `From any mod:  INCLUDE ~%MOD_FOLDER%/lib/${RES}.tph~  then  LAM ~GF_${RES}~`]
      : [`Copia los archivos del área (area/) a override${says&&says.length?` y da número en dialog.tlk a sus ${says.length} textos nuevos (tra/<idioma>/${RES}.tra)`:''}.`,
         `Desde cualquier mod:  INCLUDE ~%MOD_FOLDER%/lib/${RES}.tph~  y luego  LAM ~GF_${RES}~`]});
    const out=[{name:`${mod}/${mod}.tp2`, data:CR(tp2)}, {name:`${mod}/lib/${RES}.tph`, data:tph}];
    for(const L of ['spanish','english']){
      out.push({name:`${mod}/tra/${L}/setup.tra`, data:CR(setup)});
      if(says && says.length) out.push({name:`${mod}/tra/${L}/${RES}.tra`, data:IESAVE.tra(RES, says, L==='english'? 'new texts (translate them here)' : 'textos nuevos')});
    }
    return out;
  }
  // areas opened from Planescape: Torment (pst/pst.js): what came along and what is left to do
  function pstNote(a){
    const R=a.recs||{}, lost=(a.travel||[]).filter(t=>!t.dest && t.pstDest);
    return `

DE PLANESCAPE: TORMENT (${a.pst.res})
· Puertas: ${(a.pst.doors||[]).length}, con sus tiles abiertos y cerrados, polígonos y casillas bloqueadas.
· Animaciones del área: sus BAM de PST van en area/ a escala BG, con nombres nuevos.
· Salidas sin destino (AR0xxx de PST también son áreas de BG2): ${lost.length? lost.map(t=>t.name+' → '+t.pstDest).join(', ') : 'ninguna'}.
  Pon el área de tu mod en cada una (modo Área → Salidas).
· Textos de PST (puntos de información, notas, cerraduras): van como textos nuevos en tra/.
${(R.actors||[]).length?'· Criaturas: apuntan a CRE de PST; tu mod tiene que traerlas convertidas.\n':''}${(R.ambients||[]).length?'· Sonidos: usan los nombres de WAV de PST; cópialos a tu mod (desde el PST del jugador).\n':''}· Los archivos de PST no se reparten: si publicas el mod, cópialos desde el PST del jugador al instalar.`;
  }
  function readme(a,RES,mod,d,AN){
    const nA=AN? AN.anims.length : 0, nB=AN? AN.bams.length : 0;
    const N=a.flags.night;
    return `${mod} — área ${RES} (${d.Wp}×${d.Hp} px, ${d.tw}×${d.th} tiles)
Creada con GateForge.${d.s!==1?`
Escala BG: ${Math.round(d.s*100)} % del mapa de ${a.pst?'Planescape: Torment':'Lionheart'} (${mapPxW()}×${mapPxH()} px). Muros, salidas,
entradas y mapas de búsqueda, altura y luz van ya a esa escala.`:''}${a.pst?pstNote(a):''}

INSTALAR
1. Copia la carpeta «${mod}» dentro de la carpeta del juego (BG2EE / EET / BGEE).
2. Copia también allí setup-${mod}.exe (es el instalador de WeiDU renombrado).
3. Ejecuta setup-${mod}.exe y elige instalar.

ARCHIVOS (van a override)
${RES}.ARE   área (entradas: ${a.entr.length}, salidas: ${a.travel.length})
${RES}.WED   capas y muros (${a.walls.length} polígonos)${AN&&AN.doors?`, ${AN.doors} puertas (sus tiles abiertos y cerrados van en ${RES}.TIS)`:''}
${RES}.TIS   imagen del área en tiles de 64×64
${RES}.MOS   minimapa
${RES}SR.BMP mapa de búsqueda (por dónde se anda)
${RES}HT.BMP mapa de alturas
${RES}LM.BMP mapa de luz${nB?`
${nB>1? AN.bams[0].name+' … '+AN.bams[nB-1].name : AN.bams[0].name}   ${nB} animaciones de objetos (antorchas, fuegos, agua…), puestas ${nA} veces en el área`:''}${N?`
${RES}N.TIS / ${RES}N.WED / ${RES}N.MOS / ${RES}LN.BMP   versión de noche${AN&&AN.nightLights?` (con ${AN.nightLights} luces encendidas)`:''}`:''}

INSTALADOR (WeiDU)
${mod}.tp2                 solo la instalación (idiomas y componente)
lib/${RES}.tph            lo que hace: copia area/ a override${AN&&AN.says&&AN.says.length?' y pone los textos nuevos':''} (macro GF_${RES})
tra/spanish/setup.tra     nombre del componente${AN&&AN.says&&AN.says.length?`
tra/spanish/${RES}.tra    los ${AN.says.length} textos nuevos (notas, puntos de información…)`:''}
tra/english/              lo mismo para traducir al inglés

PARA LLEGAR AL ÁREA
· Desde la consola de depuración (Ctrl+Espacio): C:MoveToArea("${RES}")
· O añade una salida (región de viaje) en otra área que apunte a ${RES} y a una de sus entradas.
`.replace(/\n/g,'\r\n');
  }
  function setOverlay(v){ ovAlpha=Math.max(0,Math.min(1,v)); syncBar(); markDirty(); }
  // for the game-area inspector (ie/ie_area.js)
  const selInfo=()=>{ const it=item(sel); return it? {kind:sel.kind, it} : null; };
  function setSel(s){ sel=s; if(s) VIEW[s.kind==='wall'?'walls':s.kind]=true; renderPanel(); markDirty(); }
  function refresh(){ sel=null; draft=null; gridDirty=true; syncBar(); renderPanel(); markDirty(); }
  // the BG character has been read from the game: the bar and the scale note again
  function heroReady(){ if(state.mode==='area'){ syncBar(); renderPanel(); } }
  return { heroReady, walkAt:(x,y)=>{ walkPlace(x,y,0); markDirty(); }, get mates(){ return mates; }, A, dims, prefix, setPrefix, nextRes, markRes, cleanPfx, serialize, load, undoApply, refresh, drawOverlay, key, syncBar, renderPanel, setTool, setOverlay, VIEW, selInfo, setSel, pushUndo, snap, othersToo, removeSel, get tool(){ return tool; }, get dest(){ return destVal; }, MATC:MAT.map(m=>m[2]), get walker(){ return walker; }, walkClick, walkGrid, autoWalls, objWalls, autoSR, autoLM, edgeExit, fromLH, setDest:v=>{ destVal=String(v||'').toUpperCase(); }, exportZip, contours, simplify, orientOf, typeWord, MAT,
    get tool(){ return tool; } };
})();
