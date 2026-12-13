"use strict";
/* ============================================================ THE TEMPLE OF ELEMENTAL EVIL MAPS (ToEE)
   ToEE draws every map as one big picture (256-px JPEG squares inside its .dat archives) with 3D
   characters on top. Here:
   · the user picks the game folder; the .dat archives are read where they are (toee/toee_dat.js);
   · 🏛 dialog: pick a map of the game, drag over its picture what you want → a new map whose ground
     is that part of the picture (terrain layer kind 'toeeground', drawn 1:1 from the JPEG squares);
   · ⚙️ Automatic (the 🤖 buttons of the search map and the walls do the same): search map from the
     game's walking tiles and floor materials, walls from its clipping meshes (toee/toee_auto.js).
   New ToEE areas are exported at 120 % (a ToEE person is about 52 px tall, a BG one about 63). */
const TOEE=(()=>{
  const T=(es,en)=>state.lang==='en'? en : es;
  const TS=256, PS=12, SCALE=1.2;
  let ready=false, DB=null, maps=[], ground=new Map(), busy=false, _redraw=null;
  const C={prev:new Map(), secs:new Map(), clips:new Map()};
  const rd=async k=>{ const r=DB&&DB.idx.get(String(k).toLowerCase()); return r? TOEEDAT.read(r.arc,r.e) : null; };
  const txt=async k=>{ const b=await rd(k); return b? TOEEF.latin(b) : ''; };

  /* ---------- the game folder */
  async function load(fileList){
    const L=[...fileList]; if(!L.length) return;
    const files=new Map();
    for(const f of L){ const rel=String(f.webkitRelativePath||f.name).replace(/\\/g,'/').toLowerCase(), p=rel.split('/');
      for(let i=0;i<p.length;i++){ const sub=p.slice(i).join('/'); if(TOEEDAT.ORDER.includes(sub)){ files.set(sub,f); break; } } }
    if(!files.has('toee1.dat')){ toast(T('⚠ No encuentro los .dat de ToEE: elige la carpeta del juego (la que tiene ToEE.exe y ToEE1.dat)','⚠ No ToEE .dat files found: pick the game folder (the one with ToEE.exe and ToEE1.dat)'),true); return; }
    toast(T('🏛 Leyendo los .dat de The Temple of Elemental Evil…','🏛 Reading The Temple of Elemental Evil .dat files…'));
    try{
      DB=await TOEEDAT.index(files);
      // every ground picture: folder → Map('x,y' → path)
      ground=new Map();
      for(const k of DB.idx.keys()){ const m=k.match(/^art\/ground\/([^/]+)\/([0-9a-f]{4})([0-9a-f]{4})\.jpg$/); if(!m) continue;
        if(!ground.has(m[1])) ground.set(m[1],new Map()); ground.get(m[1]).set(parseInt(m[3],16)+','+parseInt(m[2],16),k); }
      const gm=TOEEF.mes(await txt('art/ground/ground.mes')), names=TOEEF.mes(await txt('mes/map_names.mes'));
      maps=[];
      for(const e of TOEEF.mapList(await txt('rules/maplist.mes'))){
        const pb=await rd(`maps/${e.folder}/map.prp`); if(!pb) continue;
        const P=TOEEF.prp(pb), g=gm.get(P.art), tiles=g&&ground.get(g.toLowerCase()); if(!tiles||!tiles.size) continue;
        let x0=1e9,y0=1e9,x1=-1,y1=-1; for(const k of tiles.keys()){ const [x,y]=k.split(',').map(Number); x0=Math.min(x0,x); y0=Math.min(y0,y); x1=Math.max(x1,x); y1=Math.max(y1,y); }
        const ng=gm.get(P.art+1000);
        maps.push({...e, name:(names.get(e.id)||'').trim()||e.folder, art:P.art, gname:g.toLowerCase(), tiles, x0,y0,x1,y1, night:ng&&ground.has(ng.toLowerCase())? ng.toLowerCase() : null}); }
      maps.sort((a,b)=>a.id-b.id);
      ready=true;
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); return; }
    toast(T(`🏛 ToEE: ${maps.length} mapas listos`,`🏛 ToEE: ${maps.length} maps ready`));
    for(const Ly of (state.map.terrainLayers||[])) if(Ly.kind==='toeeground' && !Ly._ready){ Ly._warned=false; TOEE_ensure(Ly); }
    if($('mdlToolModal') && $('mdlToolModal').classList.contains('show') && $('teBody')) dialog();
  }

  /* ---------- pictures of the squares */
  async function tileBitmap(key,size){
    const b=await rd(key); if(!b) return null; const blob=new Blob([b],{type:'image/jpeg'});
    return size? createImageBitmap(blob,{resizeWidth:size,resizeHeight:size,resizeQuality:'medium'}) : createImageBitmap(blob);
  }
  async function pool(list,n,fn){ let i=0; const run=async()=>{ while(i<list.length){ const j=i++; await fn(list[j],j); } }; await Promise.all(Array.from({length:n},run)); }
  // small picture of a whole map (PS px per square) for the dialog
  function preview(mp){
    if(C.prev.has(mp.folder)) return C.prev.get(mp.folder);
    const cv=document.createElement('canvas'); cv.width=(mp.x1-mp.x0+1)*PS; cv.height=(mp.y1-mp.y0+1)*PS;
    const x=cv.getContext('2d'); x.fillStyle='#000'; x.fillRect(0,0,cv.width,cv.height);
    const E={cv, done:false}; C.prev.set(mp.folder,E);
    let n=0; const list=[...mp.tiles];
    pool(list,8,async([k,key])=>{ const [tx,ty]=k.split(',').map(Number); const bm=await tileBitmap(key,PS).catch(()=>null);
      if(bm){ x.drawImage(bm,(tx-mp.x0)*PS,(ty-mp.y0)*PS); bm.close&&bm.close(); }
      if(++n%24===0 && _redraw) _redraw(); }).then(()=>{ E.done=true; if(_redraw) _redraw(); });
    return E;
  }

  /* ---------- the ground layer ('toeeground'): the squares of the chosen part, 1:1 */
  const mapOf=folder=>maps.find(m=>m.folder.toLowerCase()===String(folder).toLowerCase());
  async function ensure(L){
    const mp=mapOf(L.map); if(!mp) throw new Error(T(`El mapa ${L.map} no está en esta carpeta de ToEE`,`Map ${L.map} is not in this ToEE folder`));
    const tiles=ground.get(L.gname)||mp.tiles, img=new Map(), list=[];
    for(let y=L.ty0;y<L.ty0+L.th;y++) for(let x=L.tx0;x<L.tx0+L.tw;x++){ const key=tiles.get(x+','+y); if(key) list.push([x,y,key]); }
    let n=0; await pool(list,8,async([x,y,key])=>{ const bm=await tileBitmap(key).catch(()=>null); if(bm) img.set(x+','+y,bm);
      if(++n%40===0) toast(T(`🏛 Cargando el dibujo… ${Math.round(n/list.length*100)} %`,`🏛 Loading the picture… ${Math.round(n/list.length*100)} %`)); });
    L._img=img; L._ready=true; return list.length-img.size;
  }
  function toCanvas(L,x0,y0,ow,oh,k){
    const out=document.createElement('canvas'); out.width=ow; out.height=oh; const c=out.getContext('2d'); c.imageSmoothingEnabled=true;
    if(!L._img) return out;
    const tx0=Math.max(0,Math.floor(x0/TS)), ty0=Math.max(0,Math.floor(y0/TS)), tx1=Math.min(L.tw-1,Math.floor((x0+ow*k-1)/TS)), ty1=Math.min(L.th-1,Math.floor((y0+oh*k-1)/TS));
    for(let ty=ty0;ty<=ty1;ty++) for(let tx=tx0;tx<=tx1;tx++){ const bm=L._img.get((L.tx0+tx)+','+(L.ty0+ty)); if(!bm) continue;
      const dx=(tx*TS-x0)/k, dy=(ty*TS-y0)/k, dx1=((tx+1)*TS-x0)/k, dy1=((ty+1)*TS-y0)/k;
      c.drawImage(bm, Math.round(dx), Math.round(dy), Math.round(dx1)-Math.round(dx), Math.round(dy1)-Math.round(dy)); }
    return out;
  }
  function serialize(L){ return {kind:'toeeground', id:L.id, name:L.name, map:L.map, gname:L.gname, tx0:L.tx0, ty0:L.ty0, tw:L.tw, th:L.th, opacity:L.opacity, visible:L.visible!==false, blend:L.blend||'source-over', locked:!!L.locked}; }
  function deserialize(d){ return {kind:'toeeground', id:d.id, name:d.name, map:d.map, gname:d.gname, tx0:d.tx0, ty0:d.ty0, tw:d.tw, th:d.th, opacity:d.opacity==null?1:d.opacity, visible:d.visible!==false, blend:d.blend||'source-over', locked:!!d.locked}; }

  /* ---------- a part of a game map → a new map */
  function openRegion(mp,x0,y0,x1,y1){
    const tw=x1-x0+1, th=y1-y0+1, m=newMap(tw*TS/TILE, th*TS/TILE);
    m.source={kind:'toee', map:mp.folder, id:mp.id, gx0:x0*TS, gy0:y0*TS}; m.bgColor='#000000';
    state.map=m; state.undo.length=0; state.redo.length=0; deselect();
    if(typeof AREA!=='undefined') AREA.load(m,null);
    if(typeof IEAREA!=='undefined') IEAREA.load(m,null);
    const L={id:m.nextTerrId++, kind:'toeeground', name:'🏛 '+mp.name, map:mp.folder, gname:mp.gname, tx0:x0, ty0:y0, tw, th, opacity:1, visible:true, blend:'source-over', locked:true};
    m.terrainLayers.push(L); m.activeTerr=L.id;
    if(typeof AREA!=='undefined'){ const a=AREA.A();
      Object.assign(a.flags,{outdoor:!!mp.outdoor, daynight:false, weather:!!mp.outdoor, city:false, forest:false, dungeon:!mp.outdoor, night:false});
      a.rain=0; a.snow=0; a.lightning=0; a.srDefault=0; a.scale=SCALE;
      a.modName=String(mp.folder).replace(/[^A-Za-z0-9_]+/g,'_').slice(0,24)||'ToEE'; AREA.A(); }
    const em=$('empty'); if(em) em.style.display='none';
    compositeTerrain(); renderTerrList(); renderTerrProps();
    fitView(); if(state.mode!=='place') setMode('place');
    renderObjList(); markDirty(); renderMinimap(); updateStatus();
    TOEE_ensure(L);
    toast(T(`🏛 ${mp.name}: ${tw}×${th} cuadros (${tw*TS}×${th*TS} px). En Área, ⚙️ Automático saca el mapa de búsqueda y los muros.`,`🏛 ${mp.name}: ${tw}×${th} squares (${tw*TS}×${th*TS} px). In Area mode, ⚙️ Automatic makes the search map and the walls.`));
    return m;
  }
  const has=m=>!!(m && m.source && m.source.kind==='toee');

  /* ---------- ⚙️ automatic */
  async function sectors(folder){
    const k0=folder.toLowerCase(); if(C.secs.has(k0)) return C.secs.get(k0);
    const out=new Map(), pre=`maps/${k0}/`;
    for(const k of DB.idx.keys()){ if(!k.startsWith(pre)) continue; const m=k.slice(pre.length).match(/^(\d+)\.sec$/); if(!m) continue;
      const [x,y]=TOEEF.secXY(m[1]); out.set(x+','+y, TOEEF.sector(await rd(k))); }
    C.secs.set(k0,out); return out;
  }
  async function clips(folder){
    const k0=folder.toLowerCase(); if(C.clips.has(k0)) return C.clips.get(k0);
    const cg=await rd(`maps/${k0}/clipping.cgf`), ci=await rd(`maps/${k0}/clipping.cif`), out=[];
    if(cg && ci){ const names=TOEEF.cgf(cg), meshes=[];
      for(const n of names){ const b=await rd(n); meshes.push(b? TOEEF.dag(b) : null); }
      for(const o of TOEEF.cif(ci)) if(meshes[o.mesh]) out.push({inst:o, mesh:meshes[o.mesh]}); }
    C.clips.set(k0,out); return out;
  }
  async function auto(){
    const m=state.map; if(!has(m)) return null;
    if(!ready){ toast(T('⚠ Carga antes la carpeta de ToEE (botón del templo en la barra)','⚠ Load the ToEE folder first (the temple button on the toolbar)'),true); return null; }
    if(busy) return null; busy=true;
    const tick=()=>new Promise(r=>setTimeout(r,0));
    try{
      const S=m.source, R={gx0:S.gx0, gy0:S.gy0};
      toast(T('⚙️ Automático: leyendo el mapa del juego…','⚙️ Automatic: reading the game map…')); await tick();
      const secs=await sectors(S.map), cl=await clips(S.map);
      const a=AREA.A(), d=AREA.dims(), indoor= a.flags.dungeon || !a.flags.outdoor; AREA.pushUndo();
      toast(T('⚙️ Automático: zona transitable…','⚙️ Automatic: walkable area…')); await tick();
      const r=TOEEAUTO.srGrid(R,secs,a.gw,a.gh,d.cw,d.ch,indoor); a.sr=r.sr;
      toast(T('⚙️ Automático: muros…','⚙️ Automatic: walls…')); await tick();
      const occ=TOEEAUTO.occGrid(R,secs,cl,mapPxW(m),mapPxH(m),4), W=POR2AUTO.wallPolys(occ,32);
      const Hm=mapPxH(m)-1, cy=y=>Math.max(0,Math.min(Hm,y));
      a.walls=a.walls.filter(w=>!w.toee).concat(W.map(w=>({id:a.nextId++, pts:w.pts, base:[w.base[0],cy(w.base[1]),w.base[2],cy(w.base[3])], flags:13, auto:true, toee:true})));
      if(state.mode==='area') AREA.setTool('sr');
      AREA.renderPanel(); markDirty();
      toast(T(`✅ Automático: ${Math.round(r.walk/a.sr.length*100)} % transitable · ${W.length} muros`,`✅ Automatic: ${Math.round(r.walk/a.sr.length*100)} % walkable · ${W.length} walls`));
      return {walk:r.walk/a.sr.length, walls:W.length, clips:cl.length};
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); return null; }
    finally{ busy=false; }
  }

  /* ---------- the dialog */
  function dialog(){
    const body=mdlModal('🏛 The Temple of Elemental Evil', `<div id="teBody" class="iex" style="font-size:13.5px"></div>`), box=body.querySelector('#teBody');
    _redraw=null;
    if(!ready){
      box.innerHTML=`
        <div class="iex-hint">${T('Monta áreas para BG con los mapas de <i>The Temple of Elemental Evil</i>: eliges un mapa, marcas el trozo que quieres y el botón <b>Automático</b> saca el mapa de búsqueda y los muros de los datos del propio juego.','Build BG areas from the maps of <i>The Temple of Elemental Evil</i>: pick a map, mark the part you want, and the <b>Automatic</b> button makes the search map and the walls from the game\'s own data.')}</div>
        <div class="iex-card plain"><div class="iex-lab">${T('Elige la carpeta del juego (la que tiene <code>ToEE.exe</code>, <code>ToEE1.dat</code> y <code>modules</code>). No se copia nada: se lee de ahí.','Pick the game folder (the one with <code>ToEE.exe</code>, <code>ToEE1.dat</code> and <code>modules</code>). Nothing is copied: it is read from there.')}</div>
          <div class="iex-btns"><button class="iex-btn big" id="tePick">📁 ${T('Elegir la carpeta de The Temple of Elemental Evil…','Choose The Temple of Elemental Evil folder…')}</button></div></div>`;
      box.querySelector('#tePick').onclick=()=>$('toeeInput').click();
      return;
    }
    box.innerHTML=`
      <div class="iex-hint">${T(`${maps.length} mapas del juego. Elige uno y arrastra sobre su dibujo el trozo que quieres (cada cuadro son 256 px). Luego, en modo Área, <b>⚙️ Automático</b>.`,`${maps.length} maps of the game. Pick one and drag over its picture the part you want (each square is 256 px). Then, in Area mode, <b>⚙️ Automatic</b>.`)}</div>
      <div class="iex-card plain">
        <div class="iex-row"><label>${T('Mapa','Map')}</label><div class="iex-val"><select class="iex-in" id="teMap">${maps.map(mp=>`<option value="${esc(mp.folder)}">${esc(mp.name)} — ${esc(mp.folder)}</option>`).join('')}</select></div></div>
        <div style="overflow:auto;max-height:52vh;border:1px solid #2c333c;border-radius:6px;background:#000"><canvas id="tePrev" style="display:block;cursor:crosshair"></canvas></div>
        <div class="iex-btns"><button class="iex-btn" id="teOpen" disabled>🏛 ${T('Abrir lo marcado','Open the marked part')}</button><span class="iex-ro" id="teSel"></span></div></div>`;
    const sel=box.querySelector('#teMap'), cvp=box.querySelector('#tePrev'), info=box.querySelector('#teSel'), openB=box.querySelector('#teOpen');
    let cur=null, R=null, drag=null, P=null;
    const draw=()=>{ if(!cur||!P) return; if(cvp.width!==P.cv.width){ cvp.width=P.cv.width; cvp.height=P.cv.height; }
      const x=cvp.getContext('2d'); x.drawImage(P.cv,0,0);
      x.strokeStyle='rgba(255,255,255,.07)'; x.lineWidth=1;
      for(let c=0;c<=cur.x1-cur.x0+1;c++){ x.beginPath(); x.moveTo(c*PS+.5,0); x.lineTo(c*PS+.5,cvp.height); x.stroke(); }
      for(let r=0;r<=cur.y1-cur.y0+1;r++){ x.beginPath(); x.moveTo(0,r*PS+.5); x.lineTo(cvp.width,r*PS+.5); x.stroke(); }
      if(R){ x.fillStyle='rgba(232,181,75,.18)'; x.fillRect((R.c0-cur.x0)*PS,(R.r0-cur.y0)*PS,(R.c1-R.c0+1)*PS,(R.r1-R.r0+1)*PS);
        x.strokeStyle='#e8b54b'; x.lineWidth=2; x.strokeRect((R.c0-cur.x0)*PS+1,(R.r0-cur.y0)*PS+1,(R.c1-R.c0+1)*PS-2,(R.r1-R.r0+1)*PS-2); x.lineWidth=1; }
      const w=R? R.c1-R.c0+1 : 0, h=R? R.r1-R.r0+1 : 0;
      info.textContent= R? T(`${w}×${h} cuadros · ${w*TS}×${h*TS} px · en BG (${Math.round(SCALE*100)} %): ${Math.round(w*TS*SCALE)}×${Math.round(h*TS*SCALE)} px`,`${w}×${h} squares · ${w*TS}×${h*TS} px · in BG (${Math.round(SCALE*100)} %): ${Math.round(w*TS*SCALE)}×${Math.round(h*TS*SCALE)} px`)
        +(w*h>600? T(' · ⚠ muy grande: mejor por partes',' · ⚠ very big: better in parts') : '') : '';
      openB.disabled=!R; };
    _redraw=draw;
    const cellAt=e=>{ const b=cvp.getBoundingClientRect(); return {c:cur.x0+Math.max(0,Math.min(cur.x1-cur.x0,Math.floor((e.clientX-b.left)/PS))), r:cur.y0+Math.max(0,Math.min(cur.y1-cur.y0,Math.floor((e.clientY-b.top)/PS)))}; };
    cvp.onmousedown=e=>{ if(!cur) return; const p=cellAt(e); drag=p; R={c0:p.c,r0:p.r,c1:p.c,r1:p.r}; draw(); window.addEventListener('mouseup',()=>{ drag=null; },{once:true}); };
    cvp.onmousemove=e=>{ if(!drag) return; const p=cellAt(e); R={c0:Math.min(drag.c,p.c),r0:Math.min(drag.r,p.r),c1:Math.max(drag.c,p.c),r1:Math.max(drag.r,p.r)}; draw(); };
    sel.onchange=()=>{ cur=mapOf(sel.value); if(!cur) return; P=preview(cur);
      const w=cur.x1-cur.x0+1, h=cur.y1-cur.y0+1; R= w*h<=600 ? {c0:cur.x0,r0:cur.y0,c1:cur.x1,r1:cur.y1} : null; draw(); };
    openB.onclick=()=>{ if(!cur||!R) return; $('mdlToolModal').classList.remove('show'); openRegion(cur,R.c0,R.r0,R.c1,R.r1); };
    const pref=maps.find(mp=>/temple-interior/i.test(mp.folder))||maps[0]; if(pref){ sel.value=pref.folder; sel.onchange(); }
  }
  return { load, dialog, ensure, toCanvas, serialize, deserialize, openRegion, has, auto, preview, sectors, clips,
    get ready(){ return ready; }, get maps(){ return maps; }, mapOf, SCALE, TS };
})();
// load the squares of a ToEE ground once, then refresh everything that shows it
function TOEE_ensure(L){
  if(L._ready || L._pend) return L._pend;
  if(!TOEE.ready){ if(!L._warned){ L._warned=true; toast(state.lang==='en'?'🏛 Load the ToEE folder (the temple button) to see this map\'s picture':'🏛 Carga la carpeta de ToEE (botón del templo) para ver el dibujo de este mapa',true); } return null; }
  L._pend=TOEE.ensure(L).then(miss=>{ L._pend=null; TV.dropLayer(L); compositeTerrain(); renderMinimap(); renderTerrList(); markDirty(); return miss; })
    .catch(e=>{ L._pend=null; L._ready=false; console.error(e); toast('⚠ '+(e&&e.message||e),true); });
  return L._pend;
}
if(typeof window!=='undefined') window.TOEE=TOEE;
if(typeof document!=='undefined' && document.getElementById('btnToee')){
  $('btnToee').onclick=()=>TOEE.dialog();
  $('toeeInput').addEventListener('change',e=>{ TOEE.load(e.target.files); e.target.value=''; });
}
