"use strict";
/* ============================================================ NEVERWINTER NIGHTS · interior tiles as loose pieces (v12.4)
   The tiles of NWN:EE's interior tilesets (city interior, castle, crypt, dungeon, mines and caverns, ruins, sewers,
   beholder caves, drow, illithid…) as objects to place on any ground, made by nwn/nwn_piece.js and drawn with the
   same camera and light as the NWN maps and the NWN2 renders (nwn/nwn_render.js): without the black fill, the front
   wall whole, cut at half height or taken away, in 4 turns; the floor by itself (caves and tiles with depth keep it:
   they are the depths; a house or a flat room leaves it out, only the shadows on it), kept or left out.
   · Files → «NWN · Interiores» → one folder per tileset, one entry per tile (drawn when it is looked at or placed).
   · On the map: «,» «.» or R / Shift+R turn it 90° · W / Shift+W the front wall: half height → whole → taken away;
     F / Shift+F the floor: by itself → kept → left out;
     the arrow keys move it a whole tile (Shift: 1 px). Dragged near other pieces it fits on their grid (10 m:
     400 × 300 px), so the pieces join as in the game.
   · Drawn before the other objects (they are the room: the floor and walls behind what is placed in it).
   · Key of a placed piece: NWNI\<tileset>\<tile model>\<turn 0-3><wall e|m|q><floor a|p|q>. The picture is drawn again from the game
     when the map is opened (the NWN folder must be loaded: GFSTART.needs). */
const NWNI=(()=>{
  const X=(es,en)=> state.lang==='en'? en : es;
  const PRE='NWNI\\', PPM=40, SE=Math.sin(48.6*Math.PI/180), PITCH=[10*PPM, 10*SE*PPM];   // 400 × 300.04 px
  const WALL={m:['media altura','half height'], e:['entera','whole'], q:['quitada','taken away']};
  const FLOOR={a:['automático','by itself'], p:['puesto','kept'], q:['quitado','left out']};
  // the caves: their ground is part of the place (the depths), kept by itself
  const CAVES=new Set(['tdm01','tib01','tii01']);                  // mines and caverns, beholder caves, illithid
  const S={ ready:false, sets:[], bySet:new Map(), meta:new Map(), metaP:new Map(), tex:new Map(), dark:new Map(), last:{turn:0, wall:'m', floor:'a'}, n:0 };
  try{ const l=JSON.parse(localStorage.getItem('gf.nwni')||'null'); if(l && l.wall in WALL) S.last={turn:(l.turn|0)&3, wall:l.wall, floor: l.floor in FLOOR? l.floor : 'a'}; }catch(_e){}
  const saveLast=()=>{ try{ localStorage.setItem('gf.nwni', JSON.stringify(S.last)); }catch(_e){} };
  const R=()=> typeof NWN1!=='undefined' && NWN1.ready? NWN1.R : null;
  const keyOf=(set, model, turn, wall, floor)=>`${PRE}${set}\\${model}\\${turn&3}${wall}${floor||'a'}`;
  const parse=k=>{ const m=/^NWNI\\([^\\]+)\\([^\\]+)\\([0-3])([emq])([apq])$/.exec(String(k||'')); return m? {set:m[1], model:m[2], turn:+m[3], wall:m[4], floor:m[5]} : null; };
  const isKey=k=>!!parse(k), isObj=o=>!!(o && isKey(o.path));

  /* ---------------------------------------------------------------- the catalog (when NWN is loaded) */
  async function catalog(){
    const r=R(); if(!r) return;
    for(const [k,v] of [...state.files]) if(v.nwi){ state.files.delete(k); state.imgCache.delete(k); }
    S.sets=[]; S.bySet.clear(); S.meta.clear(); S.metaP.clear(); S.tex.clear(); S.dark.clear(); S.n=0;
    const t=NWNF.TYPE_ID.set, names=new Set();
    for(const k of r.S.keys) for(const key of k.map.keys()) if(key.endsWith('.'+t)) names.add(key.slice(0,key.lastIndexOf('.')));
    for(const sn of [...names].sort()){
      let set=null; try{ const d=await r.get(sn,'set'); if(d) set=NWNF.parseSet(d); }catch(_e){}
      if(!set || !set.interior || !set.tiles.length) continue;
      const tiles=[...new Set(set.tiles.map(x=>String(x.model||'').toLowerCase()).filter(m=>m && r.has(m,'mdl')))];
      if(!tiles.length) continue;
      const name=(r.tlk(+set.displayName)||set.name||sn).trim()||sn, E={res:sn, name, tiles, cave:CAVES.has(sn)};
      S.sets.push(E); S.bySet.set(sn,E);
    }
    S.sets.sort((a,b)=>a.name.localeCompare(b.name));
    const root=X('NWN · Interiores','NWN · Interiors');
    for(const E of S.sets) for(const m of E.tiles){ const k=keyOf(E.res,m,0,'m','a');
      state.files.set(k,{kind:'obj', name:m, nwi:parse(k), treePath:`NWNI\\${root}\\${E.name} (${E.res})\\${m}`}); S.n++; }
    S.ready=true;
    // a map already open with pieces: their pictures can be drawn now
    for(const o of (state.map && state.map.objects)||[]) if(isObj(o)) ensure(o.path);
    if(typeof buildTree==='function'){ buildTree(); renderTree($('search')? $('search').value : ''); }
    markDirty();
    toast('🏰 '+X(`NWN · Interiores: ${S.sets.length} tipos · ${S.n} casillas`,`NWN · Interiors: ${S.sets.length} kinds · ${S.n} tiles`));
  }
  // a key not listed (another turn or wall, a saved map): its entry, hidden from the list
  function ensure(key){
    if(state.files.has(key)) return state.files.get(key);
    const p=parse(key); if(!p || !S.ready) return null;
    const info={kind:'obj', name:p.model, nwi:p, hide:true, treePath:'NWNI\\-\\'+key.slice(PRE.length)};
    state.files.set(key,info); return info;
  }

  /* ---------------------------------------------------------------- textures (read once) and black fill */
  function tex(name){
    const k=String(name||'').toLowerCase(); if(!k) return Promise.resolve(null);
    if(!S.tex.has(k)){ if(S.tex.size>160) S.tex.clear(); S.tex.set(k, NWNTEX.load(R(), k).catch(()=>null)); }
    return S.tex.get(k);
  }
  async function isDark(name){
    const k=String(name||'').toLowerCase(); if(S.dark.has(k)) return S.dark.get(k);
    const t=await tex(k); let d;
    if(!t) d=/black|blk|grad/.test(k);                                        // not in this folder: by its name
    else { let s=0, n=0; for(let i=0;i<t.rgba.length;i+=16){ if(t.rgba[i+3]<128) continue; s+=t.rgba[i]+t.rgba[i+1]+t.rgba[i+2]; n++; } d= n? s/n/3<10 : false; }
    S.dark.set(k,d); return d;
  }

  /* ---------------------------------------------------------------- a piece: geometry, frame, picture */
  function meta(key){
    if(S.meta.has(key)) return Promise.resolve(S.meta.get(key));
    if(!S.metaP.has(key)) S.metaP.set(key,(async()=>{
      const p=parse(key), r=R(); if(!p || !r) return null;
      let m=null; try{ const d=await r.get(p.model,'mdl'); if(d) m=NWNMDL.parse(d); }catch(e){ console.warn('NWNI', key, e); }
      if(!m){ S.metaP.delete(key); return null; }
      const D=new Set(); for(const N of m.nodes){ const tx=N.mesh && N.mesh.tex; if(tx && !D.has(tx.toLowerCase()) && await isDark(tx)) D.add(tx.toLowerCase()); }
      const E=S.bySet.get(p.set), b=NWNPIECE.build(m,{turn:p.turn, wall:p.wall, floor:p.floor, cave:!!(E? E.cave : CAVES.has(p.set)), ppm:PPM, dark:t=>D.has(String(t).toLowerCase())});
      const me={key, p, b, W:b.frame.W, H:b.frame.H, foot:b.foot, empty:b.empty};
      S.meta.set(key,me); S.metaP.delete(key); return me; })());
    return S.metaP.get(key);
  }
  // one picture at a time (each uses the GPU)
  let chain=Promise.resolve();
  function picture(key){
    const run=chain.then(async()=>{
      const me=await meta(key), r=R(); if(!me || !r) return null;
      if(me.empty){ const c=document.createElement('canvas'); c.width=me.W; c.height=me.H; c._mipOk=true; return c; }
      const out=await NWNRENDER.render(NWNPIECE.scene(me.b), r, {frame:me.b.frame, ppm:PPM, tex});
      const cv=out.canvas; cv._mipOk=true; return cv; });
    chain=run.catch(()=>{}); return run;
  }

  /* ---------------------------------------------------------------- on the map */
  const footOf=o=>{ const me=S.meta.get(o.path); const s= me? o.w/me.W : 1; return me? [o.x+me.foot[0]*s, o.y+me.foot[1]*s] : [o.x+o.w/2, o.y+o.h/2]; };
  const settle=o=>{ const [,fy]=footOf(o); o.sortY=-1e8+fy; };        // the room: before the objects placed in it
  async function place(o, key, fx, fy){
    const me=await meta(key); if(!me) return false; ensure(key);
    const s= o.path && S.meta.get(o.path)? o.w/S.meta.get(o.path).W : 1;
    o.path=key; o.w=Math.round(me.W*s); o.h=Math.round(me.H*s); o.x=Math.round(fx-me.foot[0]*s); o.y=Math.round(fy-me.foot[1]*s); settle(o);
    getImage(key); return true;
  }
  async function drop(key, wx, wy){
    const p=parse(key); if(!p) return;
    const k=keyOf(p.set, p.model, S.last.turn, S.last.wall, S.last.floor), me=await meta(k); if(!me) return;
    if(me.empty) toast(X('Esta casilla solo tiene suelo: no queda nada que poner','This tile is only floor: nothing is left to place'), true);
    const o={id:state.map.nextId++, path:'', x:0, y:0, w:0, h:0, visible:true, groupId:null};
    const [sx,sy]=snapFoot(wx, wy, new Set());
    await place(o, k, sx, sy); state.map.objects.push(o); selectObject(o.id); renderObjList(); markDirty(); renderMinimap(); updateStatus();
  }
  // the grid of the pieces already on the map (their feet are 400 × 300 px apart)
  function snapFoot(fx, fy, skip){
    let best=null, bd=1e9;
    for(const q of state.map.objects){ if(!isObj(q) || skip.has(q) || !effVisible(q) || !S.meta.has(q.path)) continue;
      const [qx,qy]=footOf(q), i=Math.round((fx-qx)/PITCH[0]), j=Math.round((fy-qy)/PITCH[1]);
      const gx=qx+i*PITCH[0], gy=qy+Math.round(j*PITCH[1]), d=Math.hypot(gx-fx, gy-fy);
      if(d<bd){ bd=d; best=[Math.round(gx), Math.round(gy)]; } }
    return best && bd<90? best : [Math.round(fx), Math.round(fy)];
  }
  function dragSnap(items){
    const mine=(items||[]).filter(it=>isObj(it.o) && S.meta.has(it.o.path)); if(!mine.length) return;
    const skip=new Set((items||[]).map(it=>it.o)), lead=mine[0].o, [fx,fy]=footOf(lead), [sx,sy]=snapFoot(fx,fy,skip), dx=sx-fx, dy=sy-fy;
    for(const it of items) it.o.x=Math.round(it.o.x+dx), it.o.y=Math.round(it.o.y+dy);
    for(const it of mine) settle(it.o);
  }
  const objsMoved=list=>{ for(const o of list||[]) if(isObj(o)) settle(o); };

  // turn / wall of the selected pieces, keeping their foot
  let q=Promise.resolve();
  const queue=fn=>(q=q.then(fn).catch(e=>console.warn('NWNI',e)));
  function change(list, f){ return queue(async()=>{ let msg='';
    for(const o of list){ const p=parse(o.path); if(!p) continue; const n=f(p); const [fx,fy]=footOf(o);
      await place(o, keyOf(p.set,p.model,n.turn,n.wall,n.floor), fx, fy); S.last={turn:n.turn, wall:n.wall, floor:n.floor}; msg=label(o); }
    saveLast(); after(msg); }); }
  const turn=(list,d)=>change(list,p=>({...p, turn:(p.turn+d+4)&3}));
  const wall=(list,d)=>change(list,p=>{ const W=NWNPIECE.WALLS, i=W.indexOf(p.wall); return {...p, wall:W[(i+d+W.length)%W.length]}; });
  const floor=(list,d)=>change(list,p=>{ const F=NWNPIECE.FLOORS, i=F.indexOf(p.floor); return {...p, floor:F[(i+d+F.length)%F.length]}; });
  // the floor as it came out: «automático (puesto)»
  const floorText=(f,me)=> X(...FLOOR[f]) + (f==='a' && me? ' ('+X(...FLOOR[me.b.keepFloor?'p':'q'])+')' : '');
  function after(msg){ markDirty(); renderMinimap(); updateStatus(); if(typeof renderObjList==='function') renderObjList(); if(msg) toast(msg); }

  function label(o){
    const p=isObj(o) && parse(o.path); if(!p) return null; const E=S.bySet.get(p.set);
    return `${p.model} · ${E? E.name : p.set} · NWN · ${X('giro','turn')} ${p.turn+1}/4 (${p.turn*90}°) · ${X('pared delantera','front wall')}: ${X(...WALL[p.wall])} · ${X('suelo','floor')}: ${floorText(p.floor, S.meta.get(o.path))}`;
  }

  /* ---------------------------------------------------------------- the preview in Files (with its turn and wall) */
  function preview(key, box){
    const p=parse(key); if(!p) return false;
    const k=keyOf(p.set,p.model,S.last.turn,S.last.wall,S.last.floor), E=S.bySet.get(p.set);
    box.innerHTML=`<div class="nwi-prev"><div class="nwi-pic">…</div><div class="nwi-bar">
      <button class="tb-btn" data-t="-1" title="${X('Girar a la izquierda («,»)','Turn left («,»)')}">⟲</button>
      <button class="tb-btn" data-t="1" title="${X('Girar a la derecha («.» o R)','Turn right («.» or R)')}">⟳</button>
      <select data-s="wall" title="${X('La pared de delante (W)','The front wall (W)')}">${NWNPIECE.WALLS.map(w=>`<option value="${w}" ${w===S.last.wall?'selected':''}>${X('Pared','Wall')}: ${X(...WALL[w])}</option>`).join('')}</select>
      <select data-s="floor" title="${X('El suelo (F): automático = lo dejan las cuevas y las casillas con profundidad, lo quitan las casas','The floor (F): by itself = caves and tiles with depth keep it, houses leave it out')}">${NWNPIECE.FLOORS.map(f=>`<option value="${f}" ${f===S.last.floor?'selected':''}>${X('Suelo','Floor')}: ${X(...FLOOR[f])}</option>`).join('')}</select></div></div>`;
    const pic=box.querySelector('.nwi-pic');
    box.querySelectorAll('button[data-t]').forEach(b=>b.onclick=()=>{ S.last.turn=(S.last.turn+(+b.dataset.t)+4)&3; saveLast(); preview(key,box); });
    box.querySelectorAll('select[data-s]').forEach(sel=>sel.onchange=e=>{ S.last[sel.dataset.s]=e.target.value; saveLast(); preview(key,box); });
    $('previewName').textContent=`${p.model} · ${E? E.name : p.set} · ${X('giro','turn')} ${S.last.turn+1}/4 · NWN`;
    if(!R()){ pic.textContent=X('Carga Neverwinter Nights','Load Neverwinter Nights'); return true; }
    ensure(k);
    const show=cv=>{ if(state.selectedPath!==key || !box.contains(pic)) return; pic.innerHTML=''; const me=S.meta.get(k);
      if(!cv || (me && me.empty)){ pic.textContent=X('Solo suelo: no queda nada','Only floor: nothing left'); return; }
      pic.appendChild(cv); $('previewName').textContent=`${p.model} · ${E? E.name : p.set} · ${cv.width}×${cv.height} · ${X('giro','turn')} ${S.last.turn+1}/4 · ${X('suelo','floor')}: ${floorText(S.last.floor, me)} · NWN`; };
    const ready=state.imgCache.get(k);
    if(ready) show(ready);
    else picture(k).then(cv=>{ if(cv && !state.imgCache.has(k)){ state.imgCache.set(k,cv); if(typeof IMIP!=='undefined') IMIP.prepare(cv); } show(cv); }).catch(e=>{ console.error(e); pic.textContent='⚠'; });
    return true;
  }
  // Games ▸ NWN: show the interiors in Files
  function reveal(){
    if(!S.ready){ toast(X('Carga primero Neverwinter Nights','Load Neverwinter Nights first'), true); return; }
    if(state.mode!=='place') setMode('place');
    const root='NWNI\\'+X('NWN · Interiores','NWN · Interiors');
    if(typeof TREE!=='undefined'){ TREE.shut.delete(root); renderTree(''); const s=$('search'); if(s) s.value=''; }
    const r=[...document.querySelectorAll('#tree .tfolder')].find(x=>x.dataset.path===root); if(r) r.scrollIntoView({block:'start'});
    toast(X('Arrastra una casilla al mapa · «,» «.» o R girar · W pared delantera · F suelo · encajan solas','Drag a tile onto the map · «,» «.» or R turn · W front wall · F floor · they fit together'));
  }

  /* ---------------------------------------------------------------- picking and drawing order */
  const masks=new Map();
  function solidAt(o, wx, wy){
    const img=state.imgCache.get(o.path); if(!img) return true;
    let m=masks.get(o.path);
    if(!m){ const W=img.naturalWidth||img.width, H=img.naturalHeight||img.height, k=4, w=Math.max(1,Math.ceil(W/k)), h=Math.max(1,Math.ceil(H/k));
      const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d',{willReadFrequently:true}); x.drawImage(img,0,0,w,h);
      const d=x.getImageData(0,0,w,h).data, a=new Uint8Array(w*h); for(let i=0;i<a.length;i++) a[i]=d[i*4+3]>110?1:0; m={w,h,a}; if(masks.size>400) masks.clear(); masks.set(o.path,m); }
    const u=Math.floor((wx-o.x)/o.w*m.w), v=Math.floor((wy-o.y)/o.h*m.h);
    for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const X_=u+dx, Y=v+dy; if(X_>=0&&Y>=0&&X_<m.w&&Y<m.h&&m.a[Y*m.w+X_]) return true; }
    return false;
  }
  // the object drawn on top under the pointer, in the order paintObjects draws them (by sortY, an object without one
  // takes the one before it, then by place in the list); a piece only where its picture is solid
  if(typeof hitObject==='function'){ const h0=hitObject;
    hitObject=function(wx, wy){
      const L=state.map.objects; if(!L.some(isObj)) return h0(wx,wy);
      const others=L.filter(o=>!isObj(o)); let ho=null;
      if(others.length){ state.map.objects=others; try{ ho=h0(wx,wy); } finally { state.map.objects=L; } }
      let last=-Infinity, best=null, bk=-Infinity, bi=-1, hk=-Infinity, hi=-1;
      for(let i=0;i<L.length;i++){ const b=L[i]; let k; if(b.sortY!=null){ k=b.sortY; last=k; } else k=last;
        if(b===ho){ hk=k; hi=i; }
        if(!isObj(b) || !effVisible(b) || wx<b.x || wx>b.x+b.w || wy<b.y || wy>b.y+b.h || !solidAt(b,wx,wy)) continue;
        if(k>bk || (k===bk && i>bi)){ best=b; bk=k; bi=i; } }
      if(!best) return ho; if(!ho) return best;
      return (hk>bk || (hk===bk && hi>bi))? ho : best; }; }
  if(typeof paintObjects==='function'){ const p0=paintObjects;
    paintObjects=function(c, list){ for(const o of list) if(isObj(o)){ ensure(o.path); if(S.meta.has(o.path)) settle(o); else if(o.sortY==null) o.sortY=-1e8+o.y+o.h/2; } return p0.apply(this, arguments); }; }

  // NWN loaded → the catalog
  if(typeof NWN1!=='undefined'){ const l0=NWN1.load;
    NWN1.load=async function(...a){ const r=await l0.apply(this,a); if(NWN1.ready){ try{ await catalog(); }catch(e){ console.error(e); } } return r; }; }

  return { catalog, ensure, isKey, isObj, parse, keyOf, meta, picture, drop, turn, wall, floor, label, CAVES, preview, reveal, dragSnap, objsMoved, footOf, snapFoot,
    PITCH, S, get ready(){ return S.ready; }, get sets(){ return S.sets; } };
})();
