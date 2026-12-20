"use strict";
/* ============================================================ THE TEMPLE OF ELEMENTAL EVIL MAPS (ToEE)
   ToEE draws every map as one big picture (256-px JPEG squares inside its .dat archives) with 3D
   characters on top. Here:
   · the user picks the game folder; the .dat archives are read where they are (toee/toee_dat.js);
   · 🏛 dialog: pick a map of the game, drag over its picture what you want → a new map whose ground
     is that part of the picture (terrain layer kind 'toeeground', drawn 1:1 from the JPEG squares);
   · ⚙️ Automatic (the 🤖 buttons of the search map and the walls do the same): search map from the
     game's walking tiles and floor materials, walls from its clipping meshes (toee/toee_auto.js);
   · 🌳 the 3D objects of the map (trees, furniture, doors, chests…) come in as editor objects, drawn with
     the game's camera where they stand (toee/toee_models.js); they block walking and make walls.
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
      objReset(); ready=true; library();
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); return; }
    toast(T(`🏛 ToEE: ${maps.length} mapas listos`,`🏛 ToEE: ${maps.length} maps ready`));
    for(const Ly of (state.map.terrainLayers||[])) if(Ly.kind==='toeeground' && !Ly._ready){ Ly._warned=false; TOEE_ensure(Ly); }
    if(state.map.objects.some(isObj)) markDirty();                       // objects of a saved map: now they can be drawn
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
    try{ await bakeWater(L,mp,img); }catch(e){ console.error('ToEE water', e); }
    L._img=img; L._ready=true; return list.length-img.size;
  }
  /* the map's water (its flat loose meshes: rivers, ponds, moats, lava) drawn into the ground squares, see-through
     like in the game (the alpha of its texture) and hidden under what the clipping meshes put in front (bridges, docks) */
  const isWaterName=n=>/\/water\//i.test(n||'');
  async function bakeWater(L,mp,img){
    const list=(await mapObjects(mp.folder)).filter(e=>e.type==='gmesh' && isWaterName(e.name)); if(!list.length) return 0;
    const S={map:mp.folder, gx0:L.tx0*TS, gy0:L.ty0*TS}, W=L.tw*TS, H=L.th*TS, cd=await clipDepthFor(S,W,H), ws=[];
    for(const e of list){ const me=await metaOf(objPath(e)); if(!me || !me.flat) continue;
      ws.push({me, pl:{X:e.X,Z:e.Z,h:e.h,rot:e.rot,scale:e.scale}, mats:me.M.mats.map(m=>({...m, alpha:true}))}); }
    if(!ws.length) return 0;
    let n=0;
    for(const [k,bm] of [...img]){ const [tx,ty]=k.split(',').map(Number), ox=(tx-L.tx0)*TS, oy=(ty-L.ty0)*TS;
      let cv=null, g=null, D=null;
      for(const w of ws){ const r=TOEEM.render(w.me.M.S, w.pl, {gx0:S.gx0+ox, gy0:S.gy0+oy}, w.mats, p=>w.me.M.tex[p]||null, (x,y)=>cd(ox+x,oy+y), null, [0,0,TS-1,TS-1]);
        if(!r || !r.cov) continue;
        if(!cv){ cv=document.createElement('canvas'); cv.width=cv.height=TS; g=cv.getContext('2d',{willReadFrequently:true}); g.drawImage(bm,0,0); D=g.getImageData(0,0,TS,TS); }
        const d=D.data, s=r.rgba;
        for(let y=0;y<r.h;y++) for(let x=0;x<r.w;x++){ const q=(y*r.w+x)*4, A=s[q+3]/255; if(!A) continue; const o=((r.y+y)*TS+r.x+x)*4;
          d[o]=s[q]*A+d[o]*(1-A); d[o+1]=s[q+1]*A+d[o+1]*(1-A); d[o+2]=s[q+2]*A+d[o+2]*(1-A); } }
      if(cv){ g.putImageData(D,0,0); if(bm.close) bm.close(); img.set(k,cv); n++; } }
    return n;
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
  function serialize(L){ return {kind:'toeeground', id:L.id, name:L.name, map:L.map, gname:L.gname, tx0:L.tx0, ty0:L.ty0, tw:L.tw, th:L.th, ox:L.ox||0, oy:L.oy||0, opacity:L.opacity, visible:L.visible!==false, blend:L.blend||'source-over', locked:!!L.locked}; }
  function deserialize(d){ return {kind:'toeeground', id:d.id, name:d.name, map:d.map, gname:d.gname, tx0:d.tx0, ty0:d.ty0, tw:d.tw, th:d.th, ox:+d.ox||0, oy:+d.oy||0, opacity:d.opacity==null?1:d.opacity, visible:d.visible!==false, blend:d.blend||'source-over', locked:!!d.locked}; }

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
    if(objOn()) addObjects(m).then(n=>{ if(n) toast(T(`🌳 ${n} objetos del juego puestos (árboles, muebles, puertas…). En Área, ⚙️ Automático.`,`🌳 ${n} game objects placed (trees, furniture, doors…). In Area mode, ⚙️ Automatic.`)); })
      .catch(e=>{ console.error(e); toast('⚠ '+(e&&e.message||e),true); });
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
      // objects: drawn where they stand; a solid one blocks the floor under it (its shape at knee height)
      await prepareObjects(m); await tick();
      const objs=m.objects.filter(o=>effVisible(o) && isObj(o)); let blocked=0;
      for(const o of objs){ const me=OBJ.meta.get(o.path); if(!me || me.flat || me.noBlock) continue; const F=footprint(o); if(!F) continue;
        let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity; for(const [x,y] of F){ x0=Math.min(x0,x); y0=Math.min(y0,y); x1=Math.max(x1,x); y1=Math.max(y1,y); }
        for(let gy=Math.max(0,Math.floor(y0/d.ch));gy<=Math.min(a.gh-1,Math.floor(y1/d.ch));gy++) for(let gx=Math.max(0,Math.floor(x0/d.cw));gx<=Math.min(a.gw-1,Math.floor(x1/d.cw));gx++){
          const px=(gx+.5)*d.cw, py=(gy+.5)*d.ch; let inside=false;
          for(let i=0,j=F.length-1;i<F.length;j=i++){ const [xi,yi]=F[i], [xj,yj]=F[j]; if((yi>py)!==(yj>py) && px<(xj-xi)*(py-yi)/(yj-yi)+xi) inside=!inside; }
          const k=gy*a.gw+gx; if(inside && a.sr[k]!==0){ if(a.sr[k]!==8) r.walk--; a.sr[k]=0; blocked++; } } }
      toast(T('⚙️ Automático: muros…','⚙️ Automatic: walls…')); await tick();
      const occ=TOEEAUTO.occGrid(R,secs,cl,mapPxW(m),mapPxH(m),4), W=POR2AUTO.wallPolys(occ,32);
      // walls of the objects: their outline as drawn (covered parts left out), baseline at their foot
      for(const o of objs){ const me=OBJ.meta.get(o.path); if(!me || me.flat || me.hpx<40) continue; for(const w of objWalls(o)) W.push({...w, obj:true}); }
      const Hm=mapPxH(m)-1, cy=y=>Math.max(0,Math.min(Hm,y));
      a.walls=a.walls.filter(w=>!w.toee).concat(W.map(w=>({id:a.nextId++, pts:w.pts, base:[w.base[0],cy(w.base[1]),w.base[2],cy(w.base[3])], flags:13, auto:true, toee:true})));
      if(state.mode==='area') AREA.setTool('sr');
      AREA.renderPanel(); markDirty();
      const nO=W.filter(w=>w.obj).length;
      toast(T(`✅ Automático: ${Math.round(r.walk/a.sr.length*100)} % transitable · ${W.length} muros (${nO} de objetos)`,`✅ Automatic: ${Math.round(r.walk/a.sr.length*100)} % walkable · ${W.length} walls (${nO} from objects)`));
      return {walk:r.walk/a.sr.length, walls:W.length, clips:cl.length, objWalls:nO, objects:objs.length, blocked};
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); return null; }
    finally{ busy=false; }
  }

  /* ---------- objects: what the game draws in 3D on top (trees, furniture, doors, chests…), toee/toee_models.js
     An object is an editor object with path «ToEEobj\<turn>_<size %>_<height>\<model n>\<name>»; it stands on
     its foot (the floor point under it) and is drawn for where it stands: the clipping meshes of the map
     in front of it cover it, as in the game. Model 0 = a model given by its file («…\0\art/meshes/…»):
     the loose scenery of the maps (gmesh: water, signs) and the models of the 🏛 ToEE list.
     They can stand on any map (Lionheart, new…): there they are drawn without clipping meshes. */
  const OBJ={protos:null, meshes:null, models:new Map(), tex:new Map(), list:new Map(), meta:new Map(), metaP:new Map(), img:new Map(), last:new Map(), pend:new Set(), clipD:new Map(), prev:new Map()};
  function objReset(){ OBJ.protos=null; OBJ.meshes=null; for(const k of ['models','tex','list','meta','metaP','img','last','clipD','prev']) OBJ[k].clear(); OBJ.pend.clear(); }
  const objOn=()=>{ try{ return localStorage.getItem('gf.toeeobj')!=='0'; }catch(_e){ return true; } };
  const isObjPath=p=>/^ToEEobj\\/.test(p||''), isObj=o=>!!(o && isObjPath(o.path));
  // «_n» at the end of the numbers: an object people walk through (grass, cabbages…: OF_NO_BLOCK)
  const objPath=e=>`ToEEobj\\${(+e.rot).toFixed(4)}_${Math.round(e.scale*100)}_${Math.round(e.h)}${(e.flags&TOEEM.PFLAG.OF_NO_BLOCK)?'_n':''}\\${e.mesh||0}\\${e.mesh? String(e.name||'').split(/[\\/]/).pop() : String(e.name||'').replace(/\\/g,'/')}`;
  const parsePath=p=>{ const m=String(p||'').match(/^ToEEobj\\(-?[\d.]+)_(\d+)_(-?\d+)(_n)?\\(\d+)\\(.*)$/); return m? {rot:+m[1], scale:+m[2]/100, h:+m[3], nb:!!m[4], mesh:+m[5], name:m[6]} : null; };
  async function protoTables(){ if(!OBJ.protos){ OBJ.protos=TOEEM.protos(await txt('rules/protos.tab')); OBJ.meshes=TOEEF.mes(await txt('art/meshes/meshes.mes')); } }
  // the objects of a game map that it draws (static ones of the sectors + mobile ones): scenery, doors, chests
  async function mapObjects(folder){
    const k0=folder.toLowerCase(); if(OBJ.list.has(k0)) return OBJ.list.get(k0);
    await protoTables(); const pre=`maps/${k0}/`, raw=[], out=[];
    for(const k of DB.idx.keys()){ if(!k.startsWith(pre)) continue;
      try{ if(/\.sec$/.test(k)) raw.push(...TOEEM.sectorObjects(await rd(k))); else if(/\.mob$/.test(k)) raw.push(TOEEM.readObject(await rd(k),0).o); }catch(e){ console.warn('ToEE object', k, e); } }
    for(const o of raw){ if(!['scenery','portal','container'].includes(o.type)) continue; const P=OBJ.protos.get(o.proto);
      if(!TOEEM.drawn(o,P)) continue; const pl=TOEEM.place(o,P); if(!pl||!pl.mesh||!OBJ.meshes.has(pl.mesh)) continue;
      out.push({...pl, name:OBJ.meshes.get(pl.mesh).replace(/\\/g,'/'), type:o.type, flags:TOEEM.flagsOf(o,P)}); }
    out.push(...await gmeshObjects(k0));
    OBJ.list.set(k0,out); return out;
  }
  // the loose 3D scenery of a map (gmesh): water of the rivers and ponds, signs… People walk through it.
  async function gmeshObjects(k0){
    const out=[]; try{
      const gf=await rd(`maps/${k0}/gmesh.gmf`), gi=await rd(`maps/${k0}/gmesh.gmi`); if(!gf || !gi) return out;
      const names=TOEEF.gmf(gf);
      for(const it of TOEEF.gmi(gi)){ const nm=names[it.mesh]; if(!nm) continue; const base=nm.replace(/\.sk[am]$/i,'');
        if(!DB.idx.has(base.toLowerCase()+'.skm')) continue;                   // floor_clipping: nothing to draw
        out.push({X:it.px+GM_OFF, Z:it.pz+GM_OFF, h:it.py, rot:it.rot, scale:it.sx||1, mesh:0, name:base, type:'gmesh', flags:TOEEM.PFLAG.OF_NO_BLOCK}); }
    }catch(e){ console.warn('ToEE gmesh', k0, e); }
    return out;
  }
  const GM_OFF=0;                                             // gmesh positions are world inches already
  async function texLoad(p){ const k=String(p||'').toLowerCase(); if(!k) return null; if(!OBJ.tex.has(k)) OBJ.tex.set(k,(async()=>{ const b=await rd(k); return b? TOEEM.tga(b) : null; })()); return OBJ.tex.get(k); }
  function modelOf(P){
    const id=P.mesh>0? P.mesh : 'n:'+String(P.name).toLowerCase();
    if(!OBJ.models.has(id)) OBJ.models.set(id,(async()=>{ await protoTables(); const nm=P.mesh>0? OBJ.meshes.get(P.mesh) : P.name; if(!nm) return null;
      const b=await rd(P.mesh>0? 'art/meshes/'+nm.replace(/\\/g,'/')+'.skm' : nm+'.skm'); if(!b) return null;
      const S=TOEEM.skm(b), mats=[], tex={};
      for(const mp of S.mats){ const t=await rd(mp); const md=t? TOEEM.mdf(TOEEF.latin(t)) : {tex:null}; mats.push(md); if(md.tex) tex[md.tex]=await texLoad(md.tex); }
      return {S, mats, tex, name:nm}; })());
    return OBJ.models.get(id);
  }
  // what a path needs: the model, its box from the foot (map px) and its height in px
  function metaOf(path){
    if(OBJ.meta.has(path)) return Promise.resolve(OBJ.meta.get(path));
    if(!OBJ.metaP.has(path)) OBJ.metaP.set(path,(async()=>{ const P=parsePath(path), M=P&&await modelOf(P); if(!M){ OBJ.meta.set(path,null); return null; }
      const R={gx0:TOEEF.gX(0,0), gy0:TOEEF.gY(0,0,0)}, Ly=TOEEM.layout(M.S,{X:0,Z:0,h:P.h,rot:P.rot,scale:P.scale},R);
      let lo=Infinity,hi=-Infinity; for(let i=1;i<Ly.P.length;i+=4){ if(Ly.P[i]<lo) lo=Ly.P[i]; if(Ly.P[i]>hi) hi=Ly.P[i]; }
      let ylo=Infinity,yhi=-Infinity; for(let i=1;i<M.S.V.length;i+=3){ const y=M.S.V[i]; if(y<ylo) ylo=y; if(y>yhi) yhi=y; }
      const r={P, M, box:Ly.box, hpx:hi-lo, flat:hi-lo<14 || (yhi-ylo)*P.scale<4, noBlock:P.nb, empty:!M.mats.some(t=>!t.add && !t.overlay)};   // empty: only highlights (exit markers)
      OBJ.meta.set(path,r); return r; })());
    return OBJ.metaP.get(path);
  }
  const footOf=o=>{ const me=OBJ.meta.get(o.path); if(!me) return [o.x+o.w/2, o.y+o.h]; return [o.x-me.box[0], o.y-me.box[1]]; };
  // nearest clipping mesh per 2 px of the map (a depth), for objects standing behind walls
  const clipDepth=m=>clipDepthFor(m.source, mapPxW(m), mapPxH(m));
  async function clipDepthFor(S,W,H){
    const key=S.map.toLowerCase()+'@'+S.gx0+','+S.gy0+'#'+W+'x'+H; if(OBJ.clipD.has(key)) return OBJ.clipD.get(key);
    const p=(async()=>{ const CL=await clips(S.map), gw=Math.ceil(W/2), gh=Math.ceil(H/2), D=new Float32Array(gw*gh).fill(NaN), w3=[0,0,0];
      for(const C of CL){ const {V,I}=C.mesh, n=V.length/3, Q=new Float32Array(n*3);
        for(let i=0;i<n;i++){ TOEEF.clipWorld(V[i*3],V[i*3+1],V[i*3+2],C.inst,w3); Q[i*3]=(TOEEF.gX(w3[0],w3[2])-S.gx0)/2; Q[i*3+1]=(TOEEF.gY(w3[0],w3[2],w3[1])-S.gy0)/2; Q[i*3+2]=TOEEM.DZ(w3[0],w3[2],w3[1]); }
        for(let t=0;t<I.length;t+=3){ const a=I[t]*3,b=I[t+1]*3,c=I[t+2]*3, den=(Q[b+1]-Q[c+1])*(Q[a]-Q[c])+(Q[c]-Q[b])*(Q[a+1]-Q[c+1]); if(Math.abs(den)<1e-9) continue;
          const ya=Math.max(0,Math.floor(Math.min(Q[a+1],Q[b+1],Q[c+1]))), yb=Math.min(gh-1,Math.ceil(Math.max(Q[a+1],Q[b+1],Q[c+1]))), xa=Math.max(0,Math.floor(Math.min(Q[a],Q[b],Q[c]))), xb=Math.min(gw-1,Math.ceil(Math.max(Q[a],Q[b],Q[c])));
          for(let y=ya;y<=yb;y++) for(let x=xa;x<=xb;x++){ const l0=((Q[b+1]-Q[c+1])*(x+.5-Q[c])+(Q[c]-Q[b])*(y+.5-Q[c+1]))/den, l1=((Q[c+1]-Q[a+1])*(x+.5-Q[c])+(Q[a]-Q[c])*(y+.5-Q[c+1]))/den, l2=1-l0-l1;
            if(l0<0||l1<0||l2<0) continue; const d=l0*Q[a+2]+l1*Q[b+2]+l2*Q[c+2], k=y*gw+x; if(!(D[k]<=d)) D[k]=d; } } }
      return (x,y)=>{ x=x>>1; y=y>>1; return x<0||y<0||x>=gw||y>=gh? NaN : D[y*gw+x]; }; })();
    OBJ.clipD.set(key,p); return p;
  }
  async function renderObj(o){
    const m=state.map, me=await metaOf(o.path); if(!me) return null;
    const [fU,fV]=footOf(o), S=has(m)? m.source : {gx0:0, gy0:0}, w=[0,0]; TOEEF.fromGround(S.gx0+fU, S.gy0+fV, w);
    const cd=has(m)? await clipDepth(m) : null, r=TOEEM.render(me.M.S,{X:w[0],Z:w[1],h:me.P.h,rot:me.P.rot,scale:me.P.scale},S,me.M.mats,p=>me.M.tex[p]||null,cd);
    const cv=document.createElement('canvas');
    if(!r || !r.cov){ cv.width=cv.height=1; cv._cov=0; return cv; }                // hidden behind the walls: nothing to draw
    cv.width=o.w; cv.height=o.h; const g=cv.getContext('2d'), t=document.createElement('canvas'); t.width=r.w; t.height=r.h;
    t.getContext('2d').putImageData(new ImageData(r.rgba,r.w,r.h),0,0); g.drawImage(t, r.x-o.x, r.y-o.y); cv._cov=r.cov; return cv;
  }
  const imgKey=o=>o.path+'@'+o.x+','+o.y+'#'+((state.map.source||{}).gx0)+','+((state.map.source||{}).gy0);
  function objImage(o){
    if(!ready) return null; const key=imgKey(o);
    if(OBJ.img.has(key)){ const cv=OBJ.img.get(key); if(cv) OBJ.last.set(o.id,cv); return cv; }
    if(!OBJ.pend.has(key)){ OBJ.pend.add(key);
      renderObj(o).then(cv=>{ if(OBJ.img.size>3000) OBJ.img.clear(); OBJ.img.set(key,cv); OBJ.pend.delete(key); markDirty(); })
        .catch(e=>{ console.error(e); OBJ.img.set(key,null); OBJ.pend.delete(key); }); }
    return OBJ.last.get(o.id)||null;
  }
  async function prepareObjects(m){
    m=m||state.map; if(!ready || !m.objects.some(isObj)) return;
    for(const o of m.objects){ if(!effVisible(o) || !isObj(o)) continue; await metaOf(o.path); const key=imgKey(o);
      if(!OBJ.img.has(key) || OBJ.pend.has(key)){ OBJ.pend.add(key); try{ OBJ.img.set(key, await renderObj(o)); }catch(e){ console.error(e); OBJ.img.set(key,null); } OBJ.pend.delete(key); } }
  }
  const settle=o=>{ const me=OBJ.meta.get(o.path); if(!me) return; const [,fV]=footOf(o); o.sortY=(me.flat? -1e8 : 0)+fV; };
  function objsMoved(list){ for(const o of list||[]) if(isObj(o)) settle(o); }
  const dragSnap=items=>{ for(const it of items||[]) if(isObj(it.o)) settle(it.o); };
  // the game map's objects standing in this map → editor objects, in one layers folder
  async function addObjects(m){
    m=m||state.map; if(!has(m) || !ready) return 0; const S=m.source, W=mapPxW(m), H=mapPxH(m), list=await mapObjects(S.map), add=[];
    let n=0;
    for(const e of list){ if(e.type==='gmesh' && isWaterName(e.name)) continue;            // the water is drawn in the ground
      const fU=TOEEF.gX(e.X,e.Z)-S.gx0, fV=TOEEF.gY(e.X,e.Z,0)-S.gy0; if(fU<-800||fV<-200||fU>W+800||fV>H+1200) continue;
      const path=objPath(e), me=await metaOf(path); if(!me || me.empty) continue;
      // only what shows on this map: at least a quarter of its picture inside
      const bx0=fU+me.box[0], by0=fV+me.box[1], bx1=fU+me.box[2], by1=fV+me.box[3], ov=Math.max(0,Math.min(W,bx1)-Math.max(0,bx0))*Math.max(0,Math.min(H,by1)-Math.max(0,by0));
      if(ov<(bx1-bx0)*(by1-by0)/4) continue;
      add.push({path, x:Math.round(fU)+me.box[0], y:Math.round(fV)+me.box[1], w:me.box[2]-me.box[0]+1, h:me.box[3]-me.box[1]+1, visible:true, sortY:(me.flat? -1e8 : 0)+fV, door:e.type==='portal'||undefined});
      if(++n%20===0) toast(T(`🌳 Objetos del mapa… ${n}`,`🌳 Map objects… ${n}`)); }
    if(state.map!==m || !add.length) return add.length;
    const gid=m.nextGroupId++; m.groups.push({id:gid, name:T('🌳 Objetos de ToEE','🌳 ToEE objects'), collapsed:true, visible:true});
    for(const o of add){ o.id=m.nextId++; o.groupId=gid; delete o.door; m.objects.push(o); }
    renderObjList(); markDirty(); renderMinimap(); return add.length;
  }
  // wall outlines of an object as drawn (baseline at its foot), and the floor it blocks (its shape cut at knee height)
  function objWalls(o){
    const cv=OBJ.img.get(imgKey(o)), out=[]; if(!cv || !cv._cov) return out;
    const w=cv.width, h=cv.height, d=cv.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data, CELL=4, gw=Math.ceil(w/CELL), gh=Math.ceil(h/CELL), G=new Uint8Array(gw*gh);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(d[(y*w+x)*4+3]) G[((y/CELL)|0)*gw+((x/CELL)|0)]=1;
    const [,fV]=footOf(o);
    for(const loop of POR2AUTO.contours(G,gw,gh)){
      let ar=0; for(let i=0,j=loop.length-2;i<loop.length;j=i,i+=2) ar+=loop[j]*loop[i+1]-loop[i]*loop[j+1]; if(Math.abs(ar)/2<8) continue;
      let eps=1.2, sp=POR2AUTO.simplify(loop,eps); while(sp.length/2>40 && eps<8){ eps*=1.4; sp=POR2AUTO.simplify(loop,eps); } if(sp.length<6) sp=loop;
      const pts=sp.map((v,i)=> i%2? o.y+v*CELL : o.x+v*CELL); let x0=Infinity,x1=-Infinity; for(let i=0;i<pts.length;i+=2){ x0=Math.min(x0,pts[i]); x1=Math.max(x1,pts[i]); }
      if(x1>x0) out.push({pts, base:[x0,Math.round(fV),x1,Math.round(fV)]}); }
    return out;
  }
  function footprint(o){
    const me=OBJ.meta.get(o.path); if(!me) return null; const [fU,fV]=footOf(o), {V,F}=me.M.S, P=me.P, th=P.rot-2.3561945, c=Math.cos(th), s=Math.sin(th), pts=[], ZP=20;
    const wp=i=>{ const x=-V[i*3]*P.scale, y=V[i*3+1]*P.scale+P.h, z=V[i*3+2]*P.scale; return [x*c+z*s, y, -x*s+z*c]; };
    for(let f=0;f<F.length;f+=4){ const q=[wp(F[f+1]),wp(F[f+2]),wp(F[f+3])];
      for(let k=0;k<3;k++){ const a=q[k], b=q[(k+1)%3]; if((a[1]-ZP)*(b[1]-ZP)<0){ const t=(ZP-a[1])/(b[1]-a[1]), X=a[0]+t*(b[0]-a[0]), Z=a[2]+t*(b[2]-a[2]);
        pts.push([fU+TOEEF.KX*(Z-X), fV+TOEEF.KY*(X+Z)]); } } }
    if(pts.length<3) return null;
    pts.sort((a,b)=>a[0]-b[0]||a[1]-b[1]); const cr=(o2,a,b)=>(a[0]-o2[0])*(b[1]-o2[1])-(a[1]-o2[1])*(b[0]-o2[0]), lo=[], up=[];
    for(const q of pts){ while(lo.length>=2 && cr(lo[lo.length-2],lo[lo.length-1],q)<=0) lo.pop(); lo.push(q); }
    for(let i=pts.length-1;i>=0;i--){ const q=pts[i]; while(up.length>=2 && cr(up[up.length-2],up[up.length-1],q)<=0) up.pop(); up.push(q); }
    return lo.slice(0,-1).concat(up.slice(0,-1));
  }
  const label=o=>{ const P=parsePath(o&&o.path); return P? `${P.name.split('/').pop()} · ToEE`+(Math.abs(P.rot-DEF_ROT)>0.01? ` · ${T('giro','turn')} ${Math.round(((P.rot-DEF_ROT)*180/Math.PI%360+360)%360)}°` : '') : null; };

  /* ---------- 🏛 ToEE list: the game's loose models (trees, chests, barrels, doors…) to drag onto any map */
  const DEF_ROT=0.7854;                                       // turned like most of the game's objects
  const LIB={foliage:['Árboles y plantas','Trees and plants'], containers:['Cofres y barriles','Chests and barrels'], portals:['Puertas','Doors'],
    secret_doors:['Puertas secretas','Secret doors'], misc:['Varios','Misc'], platinum_pillar:['Varios','Misc'], water:['Agua','Water']};
  function library(){
    for(const [k,v] of [...state.files]) if(v.tem){ state.files.delete(k); state.imgCache.delete(k); }
    const seen=new Set(); let n=0;
    const add=(file,cat)=>{ const base=file.replace(/\.skm$/i,''), low=base.toLowerCase(); if(seen.has(low)) return; seen.add(low);
      const name=base.split('/').pop(), lab=LIB[cat]||LIB.misc, folder=state.lang==='en'? lab[1] : lab[0];
      const key=`Cache\\🏛 ToEE\\${folder}\\${name}`;
      state.files.set(key,{kind:'obj', name, rel:key, tem:true, toeeModel:base, treePath:key}); n++; };
    for(const [k,r] of DB.idx){ const m=k.match(/^art\/meshes\/scenery\/(.+)\.skm$/); if(!m) continue;
      const parts=m[1].split('/'); if(parts.includes('main menu') || parts[0]==='water') continue;   // the water goes in the ground of its map
      add(r.e.path.replace(/\\/g,'/'), parts.length>1? parts[parts.length-2] : 'misc'); }
    if(typeof buildTree==='function'){ buildTree(); if(typeof renderTree==='function') renderTree($('search')&&$('search').value); }
    return n;
  }
  const libPath=info=>objPath({rot:DEF_ROT, scale:1, h:0, mesh:0, name:info.toeeModel, flags:/\/water\//i.test(info.toeeModel)? TOEEM.PFLAG.OF_NO_BLOCK : 0});
  // the picture of a model in the list
  function libPreview(key){
    const info=state.files.get(key); if(!info || !info.tem) return Promise.resolve(null);
    if(!OBJ.prev.has(key)) OBJ.prev.set(key,(async()=>{ const me=await metaOf(libPath(info)); if(!me) return null;
      const r=TOEEM.render(me.M.S,{X:0,Z:0,h:me.P.h,rot:me.P.rot,scale:me.P.scale},{gx0:TOEEF.gX(0,0)-400, gy0:TOEEF.gY(0,0,0)-400},me.M.mats,p=>me.M.tex[p]||null,null);
      if(!r || !r.cov) return null; const cv=document.createElement('canvas'); cv.width=r.w; cv.height=r.h; cv.getContext('2d').putImageData(new ImageData(r.rgba,r.w,r.h),0,0); return cv; })());
    return OBJ.prev.get(key);
  }
  // a model dragged from the list: its foot is where it is dropped
  async function dropModel(key,wx,wy){
    const info=state.files.get(key); if(!info || !info.tem) return null;
    if(!ready){ toast(T('🏛 Carga antes la carpeta de ToEE (botón del templo)','🏛 Load the ToEE folder first (the temple button)'),true); return null; }
    const m=state.map, path=libPath(info), me=await metaOf(path);
    if(!me || me.empty){ toast(T(`⚠ No puedo dibujar ${info.name}`,`⚠ Can't draw ${info.name}`),true); return null; }
    if(state.map!==m) return null;
    const fU=Math.round(wx), fV=Math.round(wy);
    const o={id:m.nextId++, path, x:fU+me.box[0], y:fV+me.box[1], w:me.box[2]-me.box[0]+1, h:me.box[3]-me.box[1]+1, visible:true, groupId:null, sortY:(me.flat? -1e8 : 0)+fV};
    m.objects.push(o); selectObject(o.id); renderObjList(); markDirty(); renderMinimap(); updateStatus();
    return o;
  }
  // turn (R / Shift+R) the selected ToEE objects about their foot
  async function rotateSel(sel,deg){
    let last=null;
    for(const o of sel||[]){ if(!isObj(o)) continue; const P=parsePath(o.path); await metaOf(o.path); const [fU,fV]=footOf(o);
      let r=P.rot+deg*Math.PI/180; r=((r%(2*Math.PI))+2*Math.PI)%(2*Math.PI);
      const np=objPath({rot:r, scale:P.scale, h:P.h, mesh:P.mesh, name:P.name, flags:P.nb? TOEEM.PFLAG.OF_NO_BLOCK : 0}), me=await metaOf(np); if(!me) continue;
      o.path=np; o.x=Math.round(fU)+me.box[0]; o.y=Math.round(fV)+me.box[1]; o.w=me.box[2]-me.box[0]+1; o.h=me.box[3]-me.box[1]+1; settle(o); last=r; }
    if(last!=null){ toast(T(`↻ Giro: ${Math.round(((last-DEF_ROT)*180/Math.PI%360+360)%360)}°  (R / Shift+R)`,`↻ Turn: ${Math.round(((last-DEF_ROT)*180/Math.PI%360+360)%360)}°  (R / Shift+R)`)); markDirty(); updateStatus(); }
    return last;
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
        <div class="iex-row"><label></label><div class="iex-val"><label style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="teObj" ${objOn()?'checked':''}> 🌳 ${T('Con los objetos del juego (árboles, muebles, puertas, cofres…)','With the game objects (trees, furniture, doors, chests…)')}</label></div></div>
        <div class="iex-btns"><button class="iex-btn" id="teOpen" disabled>🏛 ${T('Abrir lo marcado','Open the marked part')}</button><span class="iex-ro" id="teSel"></span></div></div>
      ${has(state.map) && !state.map.objects.some(isObj) ? `<div class="iex-card plain"><div class="iex-lab">${T('El mapa abierto es de ToEE y no tiene sus objetos (se abrió con GateForge v2).','The open map is from ToEE and has no objects (it was opened with GateForge v2).')}</div>
        <div class="iex-btns"><button class="iex-btn" id="teAddObj">🌳 ${T('Poner los objetos del juego en este mapa','Put the game objects on this map')}</button></div></div>` : ''}`;
    const sel=box.querySelector('#teMap'), cvp=box.querySelector('#tePrev'), info=box.querySelector('#teSel'), openB=box.querySelector('#teOpen');
    box.querySelector('#teObj').onchange=e=>{ try{ localStorage.setItem('gf.toeeobj', e.target.checked?'1':'0'); }catch(_e){} };
    const addB=box.querySelector('#teAddObj');
    if(addB) addB.onclick=()=>{ $('mdlToolModal').classList.remove('show'); pushUndo();
      addObjects(state.map).then(n=>toast(n? T(`🌳 ${n} objetos del juego puestos`,`🌳 ${n} game objects placed`) : T('Este trozo del mapa no tiene objetos','This part of the map has no objects')))
        .catch(e=>{ console.error(e); toast('⚠ '+(e&&e.message||e),true); }); };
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
    isObj, isObjPath, objImage, prepareObjects, addObjects, objWalls, footprint, label, dragSnap, objsMoved, parsePath, metaOf, footOf, OBJ, objectsOn:objOn,
    mapObjects, library, libPreview, dropModel, rotateSel, isModelKey:k=>{ const i=state.files.get(k); return !!(i && i.tem); },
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
