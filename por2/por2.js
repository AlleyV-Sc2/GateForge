"use strict";
/* ============================================================ POOL OF RADIANCE ROOMS (PoR2)
   Rooms of Pool of Radiance: Ruins of Myth Drannor as building pieces:
   · the user picks the game's Data folder; every piece that can be joined to others (same camera,
     floor at the same height, its own collision) shows in Files → «Pool of Radiance»;
   · a piece is 1664×1280 px and always sits on that grid (dragging and arrow keys move it by whole pieces);
   · the seams between pieces are coloured: green = fits, amber = something is cut, red = a corridor
     runs into a wall;
   · 🎲 random dungeon like the game's own (any «unit» room fits next to any other, with the border frame),
     or a part of a game map (the giant dungeons cut into areas of the size wanted);
   · ⚙️ Automatic: search map and wall polygons worked out from each piece's depth and collision
     (por2/por2_auto.js).
   The picture of a piece is decoded when it is first drawn (por2/por2_formats.js). */
const POR2=(()=>{
  const T=(es,en)=>state.lang==='en'? en : es;
  const PW=1664, PH=1280, TPW=PW/TILE, TPH=PH/TILE;
  const FAMS=[
    {p:'unit', es:'Salas aleatorias', en:'Random rooms'}, {p:'dung', es:'Bordes de mazmorra', en:'Dungeon borders'},
    {p:'dwl1', es:'Enanos · nivel 1', en:'Dwarves · level 1'}, {p:'dwl2', es:'Enanos · nivel 2', en:'Dwarves · level 2'},
    {p:'dwl3', es:'Enanos · nivel 3', en:'Dwarves · level 3'}, {p:'dwl4', es:'Enanos · nivel 4', en:'Dwarves · level 4'},
    {p:'elv1', es:'Elfos · nivel 1', en:'Elves · level 1'}, {p:'elv2', es:'Elfos · nivel 2', en:'Elves · level 2'},
    {p:'elv3', es:'Elfos · nivel 3', en:'Elves · level 3'}, {p:'elv4', es:'Elfos · nivel 4', en:'Elves · level 4'},
    {p:'cstl', es:'Castillo', en:'Castle'}, {p:'kche', es:'Escondite', en:'Hideout'}, {p:'lztn', es:'Túneles de los lagartos', en:'Lizard tunnels'},
    {p:'trap', es:'Trampas', en:'Traps'}, {p:'tmbl', es:'Derrumbe', en:'Tumble'}, {p:'drbr', es:'Túmulo', en:'Barrow'},
    {p:'tut1', es:'Tutorial · sala 1', en:'Tutorial · room 1'}, {p:'tut2', es:'Tutorial · sala 2', en:'Tutorial · room 2'} ];
  /* the maps drawn as one picture (por2/por2_world.js): the surface of Myth Drannor and the places under or in it.
     Their pieces go in folders by map; names from the game's own texts where they are sure. */
  const GMAPS={
    surface:{es:'Myth Drannor · exterior', en:'Myth Drannor · outdoors'},
    cc1:{es:'Cuevas del castillo · 1', en:'Castle caves · 1'}, cc2:{es:'Cuevas del castillo · 2', en:'Castle caves · 2'}, cc3:{es:'Cuevas del castillo · 3', en:'Castle caves · 3'},
    h_twr1:{es:'Torre · planta 1', en:'Tower · floor 1'}, h_twr2:{es:'Torre · planta 2', en:'Tower · floor 2'}, h_twr3:{es:'Torre · planta 3', en:'Tower · floor 3'},
    hgint1:{es:'Interior (hgint1)', en:'Interior (hgint1)'}, hgint2:{es:'Interior (hgint2)', en:'Interior (hgint2)'},
    how:{es:'Junto a Speculum Grounds (how)', en:'By the Speculum Grounds (how)'}, nr_shrine:{es:'Santuario (nr_shrine)', en:'Shrine (nr_shrine)'},
    pcav:{es:'Cueva (pcav)', en:'Cave (pcav)'}, tut:{es:'Tutorial · exterior', en:'Tutorial · outside'} };
  // the game maps of the surface: the part of it each one is (names from the game's own texts)
  const ZONES={castle:'Castle Cormanthor', cp:'Windrider Glade', spec:'Speculum Grounds', swruins:'Nightingale Court', marshes:'Sullymarsh'};
  const home=new Map();                     // piece of a one-picture map → {W (world), R (layout rows), cols, c, r}
  let nGp=0;                                // how many of those pieces are in the user's folder
  const famOf=n=>FAMS.find(f=>n.startsWith(f.p))||null;
  const files=new Map();                    // lower-case file name → File
  const keyOf=new Map();                    // piece name → key in state.files
  const C={depth:new Map(), floor:new Map(), wmc:new Map(), edges:new Map(), seam:new Map(), wmd:new Map(), inkCv:new Map()};
  let ready=false, nfo=null, busy=false;
  const keyFor=n=>'PoR2\\'+n+'.mcz';
  const isKey=k=>{ const i=state.files.get(k); return !!(i && i.mcz); };
  const isPiece=o=>!!(o && isKey(o.path));
  const isG=n=>home.has(n) && !(famOf(n) && files.has(n+'.wmc'));       // a piece of a map drawn as one picture
  const nameOf=k=>{ const i=state.files.get(k); return i && i.por2 || null; };
  const bytes=async name=>{ const f=files.get(name); return f? new Uint8Array(await f.arrayBuffer()) : null; };

  /* ---------- the game's folder */
  async function load(fileList){
    const L=[...fileList]; if(!L.length) return;
    files.clear(); keyOf.clear(); for(const k of Object.keys(C)) C[k].clear(); objReset();
    for(const [k,v] of [...state.files]) if(v.mcz || v.p2m){ state.files.delete(k); state.imgCache.delete(k); }
    for(const f of L){ const n=f.name.toLowerCase(); if(/\.(mcz|wmc|wmd|ink|cnk|txt|nfo|nat|lmm|mrk|cnb)$/.test(n)) files.set(n,f); }
    let n=0, nG=0; home.clear();
    for(const W of Object.values(POR2W.WORLDS)){ const f=files.get(W.layout+'.wmd'); if(!f || !W.wmc.some(x=>files.has(x+'.wmc'))) continue;
      try{ const L=POR2F.wmd(new Uint8Array(await f.arrayBuffer())); C.wmd.set(W.layout,L);
        for(let r=0;r<L.rows;r++) for(let c=0;c<L.cols;c++){ const nm=L.at(c,r); if(nm && !home.has(nm)) home.set(nm,{W, R:L.rows, cols:L.cols, c, r}); } }catch(_e){} }
    for(const [fn,f] of files){ const m=fn.match(/^(.+)\.mcz$/); if(!m) continue; const name=m[1], F=famOf(name), key=keyFor(name);
      if(F && files.has(name+'.wmc')){                                 // rooms that join: same camera + their own collision
        const lab=state.lang==='en'? F.en : F.es;
        state.files.set(key,{file:f, kind:'obj', name, rel:key, mcz:true, por2:name, treePath:'PoR2\\Pool of Radiance\\'+lab+'\\'+name+'.mcz'});
        keyOf.set(name,key); n++; continue; }
      const h=home.get(name); if(!h) continue;                         // a piece of a map drawn as one picture
      const g=GMAPS[h.W.id]||{es:h.W.id,en:h.W.id}, lab=T('Mapas del juego','Game maps')+'\\'+(state.lang==='en'? g.en : g.es);
      state.files.set(key,{file:f, kind:'obj', name, rel:key, mcz:true, por2:name, p2g:true, treePath:'PoR2\\Pool of Radiance\\'+lab+'\\'+name+'.mcz'});
      keyOf.set(name,key); nG++; }
    n+=nG; nGp=nG;
    if(!n){ toast(T('⚠ No encuentro salas de Pool of Radiance: elige la carpeta Data del juego (la que tiene MCZ y WMC dentro)','⚠ No Pool of Radiance rooms found: pick the game\'s Data folder (the one with MCZ and WMC inside)'),true); return; }
    ready=true;
    // the objects of the game, one by one (dragged onto the map like any other object)
    const odir=T('Pool of Radiance · Objetos','Pool of Radiance · Objects'), other=T('Otros','Other'); let nM=0;
    for(const [fn,f] of files){ const m=fn.match(/^(.+)\.nat$/); if(!m || hiddenModel(m[1])) continue; const name=m[1], K=kindOf(name), key=modelKey(name);
      state.files.set(key,{file:f, kind:'obj', name, rel:key, p2m:true, por2m:name, treePath:'PoR2\\'+odir+'\\'+(K? (state.lang==='en'? K.en : K.es) : other)+'\\'+name}); nM++; }
    OBJ.nModels=nM;
    try{ const t=files.get('unit.nfo'); nfo= t? POR2F.unitNfo(await t.text()) : null; }catch(_e){ nfo=null; }
    buildTree(); renderTree($('search')?$('search').value:''); const em=$('empty'); if(em) em.style.display='none';
    toast(T(`Pool of Radiance: ${n-nG} salas, ${nG} piezas de mapas del juego (exterior de Myth Drannor, cuevas, torres…) y ${nM} objetos · Archivos → Pool of Radiance`,`Pool of Radiance: ${n-nG} rooms, ${nG} pieces of game maps (Myth Drannor outdoors, caves, towers…) and ${nM} objects · Files → Pool of Radiance`));
    markDirty(); renderMinimap();
    if($('mdlToolModal') && $('mdlToolModal').classList.contains('show') && $('p2Body')) dialog();
  }
  /* ---------- pieces: picture, depth, collision */
  async function colorsOf(n){
    if(!C.col) C.col=new Map(); if(C.col.has(n)) return C.col.get(n);
    try{ const key=keyOf.get(n); let cv=state.imgCache.get(key); if(!cv){ cv=await decode(key); if(cv) state.imgCache.set(key,cv); } if(!cv) return null;
      const s=document.createElement('canvas'); s.width=PW>>3; s.height=PH>>3; const x=s.getContext('2d',{willReadFrequently:true}); x.drawImage(cv,0,0,s.width,s.height);
      const d=x.getImageData(0,0,s.width,s.height).data; C.col.set(n,d); return d; }catch(_e){ return null; }
  }
  async function decode(key){ const n=nameOf(key); const b=n&&await bytes(n+'.mcz'); return b? POR2F.mczCanvas(b) : null; }
  async function depthOf(n){ if(!C.depth.has(n)) C.depth.set(n,(async()=>{ const b=await bytes(n+'.mcz'); return b? POR2F.mczDepth(b) : null; })()); return C.depth.get(n); }
  async function wmcOf(n){ if(!C.wmc.has(n)) C.wmc.set(n,(async()=>{ const b=await bytes(n+'.wmc'); return b? POR2F.wmc(b) : null; })()); return C.wmc.get(n); }
  async function edgesOf(n){ if(!C.edges.has(n)) C.edges.set(n,(async()=>{ const b=await bytes(n+'.mcz'); return b? POR2F.mczEdges(b) : null; })()); return C.edges.get(n); }
  // where the grid of pieces starts on the map: 0,0 — or, on a map cut by «Recortar», where its old corner is now
  const org=m=>{ m=m||state.map; const o=m&&m.p2o; return o? [+o.x||0, +o.y||0] : [0,0]; };
  // the pieces of a map: the top one of every grid cell
  function pieces(m){
    m=m||state.map; const by=new Map(), [ox,oy]=org(m);
    for(const o of m.objects){ if(!effVisible(o) || !isPiece(o)) continue; const c=Math.round((o.x-ox)/PW), r=Math.round((o.y-oy)/PH); if(c<0||r<0) continue; by.set(c+','+r,{o,c,r,name:nameOf(o.path)}); }
    return [...by.values()];
  }
  const has=m=>pieces(m).length>0;
  /* ---------- the grid */
  function snapObj(o){
    const m=state.map, [ox,oy]=org(m), cmin=Math.max(0,Math.floor(-ox/PW)), rmin=Math.max(0,Math.floor(-oy/PH));
    const cmax=Math.max(cmin, ox? Math.ceil((mapPxW(m)-ox)/PW)-1 : Math.floor(mapPxW(m)/PW)-1), rmax=Math.max(rmin, oy? Math.ceil((mapPxH(m)-oy)/PH)-1 : Math.floor(mapPxH(m)/PH)-1);
    o.w=PW; o.h=PH; o.x=Math.min(cmax,Math.max(cmin,Math.round((o.x-ox)/PW)))*PW+ox; o.y=Math.min(rmax,Math.max(rmin,Math.round((o.y-oy)/PH)))*PH+oy;
  }
  const dragLast=new WeakMap();
  function dragSnap(items){
    const sel=new Set(items.map(it=>it.o));
    for(const it of items) if(isPiece(it.o)){ const prev=dragLast.get(it)||{x:it.ox,y:it.oy}; snapObj(it.o);
      if(prev.x!==it.o.x || prev.y!==it.o.y){ pieceMoved(it.o,prev.x,prev.y,sel); dragLast.set(it,{x:it.o.x,y:it.o.y}); } }
      else if(isObj(it.o)) settle(it.o,false);                       // an object dragged on its own: in front of / behind by its foot
  }
  /* ---------- seams: drawn over the map in Objects mode */
  function seamOf(a,b,dir){
    if(isG(a) || isG(b)) return null;                                 // the pieces of a game map are not joined by hand
    const k=a+'|'+b+'|'+dir; if(C.seam.has(k)) return C.seam.get(k);
    C.seam.set(k,null);
    Promise.all([edgesOf(a),edgesOf(b)]).then(([ea,eb])=>{ C.seam.set(k, ea&&eb? POR2AUTO.seamInfo(ea,eb,dir) : {level:'none'}); markDirty(); }).catch(()=>C.seam.set(k,{level:'none'}));
    return null;
  }
  const COL={green:'rgba(80,220,110,.95)', amber:'rgba(240,190,60,.95)', red:'rgba(240,70,60,.95)'};
  function drawOverlay(c){
    if(!ready || state.mode!=='place') return;
    const P=pieces(); if(!P.length) return;
    const m=state.map, by=new Map(P.map(p=>[p.c+','+p.r,p])), mw=mapPxW(m), mh=mapPxH(m);
    c.save();
    // the grid of pieces
    c.strokeStyle='rgba(214,178,92,.35)'; c.lineWidth=1; c.setLineDash([6,6]); c.beginPath();
    const [ox,oy]=org(m);
    for(let x=ox%PW;x<=mw;x+=PW){ if(x<0) continue; c.moveTo(w2sX(x),w2sY(0)); c.lineTo(w2sX(x),w2sY(mh)); }
    for(let y=oy%PH;y<=mh;y+=PH){ if(y<0) continue; c.moveTo(w2sX(0),w2sY(y)); c.lineTo(w2sX(mw),w2sY(y)); }
    c.stroke(); c.setLineDash([]);
    const lw=Math.max(3,Math.min(8,10*cam.zoom));
    for(const p of P){
      const R=by.get((p.c+1)+','+p.r), D=by.get(p.c+','+(p.r+1));
      if(R){ const s=seamOf(p.name,R.name,'h'); if(s && COL[s.level]){ c.strokeStyle=COL[s.level]; c.lineWidth=lw; c.beginPath(); const x=w2sX((p.c+1)*PW+ox); c.moveTo(x,w2sY(p.r*PH+oy+6)); c.lineTo(x,w2sY((p.r+1)*PH+oy-6)); c.stroke(); } }
      if(D){ const s=seamOf(p.name,D.name,'v'); if(s && COL[s.level]){ c.strokeStyle=COL[s.level]; c.lineWidth=lw; c.beginPath(); const y=w2sY((p.r+1)*PH+oy); c.moveTo(w2sX(p.c*PW+ox+6),y); c.lineTo(w2sX((p.c+1)*PW+ox-6),y); c.stroke(); } }
    }
    c.restore();
  }
  /* ---------- new maps */
  function fitCam(){ const m=state.map, W=cv.clientWidth||1200, H=cv.clientHeight||800, z=Math.min(1,0.92*Math.min(W/mapPxW(m),H/mapPxH(m)));
    cam.zoom=Math.max(0.05,z); cam.x=mapPxW(m)/2-W/cam.zoom/2; cam.y=mapPxH(m)/2-H/cam.zoom/2; }
  function makeMap(cols,rows,cells,title,kind){
    const m=newMap(cols*TPW, rows*TPH); m.source={kind:'por2', name:title}; m.bgColor='#000000';
    state.map=m; state.undo.length=0; state.redo.length=0; deselect();
    if(typeof AREA!=='undefined') AREA.load(m,null);
    if(typeof IEAREA!=='undefined') IEAREA.load(m,null);
    let miss=0;
    for(const q of cells){ const key=keyOf.get(q.name); if(!key){ miss++; continue; }
      m.objects.push({id:m.nextId++, path:key, x:q.c*PW, y:q.r*PH, w:PW, h:PH, visible:true, groupId:null, sortY:-1e9}); }
    if(typeof AREA!=='undefined'){ const a=AREA.A();
      Object.assign(a.flags,{outdoor:false,daynight:false,weather:false,city:false,forest:false,dungeon:true,night:false});
      if(kind==='outdoor') Object.assign(a.flags,{outdoor:true,dungeon:false,weather:true});            // the surface of Myth Drannor
      else if(kind==='indoor') a.flags.dungeon=false;                                                  // towers, halls
      a.rain=0; a.snow=0; a.lightning=0; a.srDefault=0; a.scale=0.7;
      a.modName=String(title||'PoR2').replace(/[^A-Za-z0-9_]+/g,'_').slice(0,24)||'PoR2'; AREA.A(); }
    compositeTerrain(); renderTerrList(); renderTerrProps();
    fitCam(); if(state.mode!=='place') setMode('place');
    renderObjList(); markDirty(); renderMinimap(); updateStatus();
    for(const o of m.objects) getImage(o.path);
    if(objOn()) addObjects(m.objects.filter(isPiece)).then(n=>{ if(n) toast(T(`🏛 ${n} objetos puestos en sus salas`,`🏛 ${n} objects placed in their rooms`)); });
    toast(T(`Mapa de ${cols}×${rows} salas (${cols*PW}×${rows*PH} px)`,`Map of ${cols}×${rows} rooms (${cols*PW}×${rows*PH} px)`)+(miss? T(` · ${miss} salas no están en tu carpeta`,` · ${miss} rooms are not in your folder`) : ''), !!miss);
    return m;
  }
  function randomMap(cols,rows,frame,seed){
    let s=(seed==null? (Math.random()*2**31)|0 : seed)>>>0; const rnd=()=>{ s=(s*1103515245+12345)>>>0; return (s>>>8)/16777216; };
    const pool=(nfo&&nfo.length? nfo : [...keyOf.keys()].filter(n=>n.startsWith('unit')).map(name=>({name,weight:1}))).filter(u=>u.weight>0 && keyOf.has(u.name));
    if(!pool.length){ toast(T('⚠ Faltan las salas «unit» del juego','⚠ The game\'s «unit» rooms are missing'),true); return null; }
    const tot=pool.reduce((a,u)=>a+u.weight,0), pick=()=>{ let x=rnd()*tot; for(const u of pool){ x-=u.weight; if(x<0) return u.name; } return pool[pool.length-1].name; };
    const cells=[], o=frame?1:0, W=cols+2*o, H=rows+2*o;
    for(let r=0;r<H;r++) for(let c=0;c<W;c++){
      let n;
      if(!frame) n=pick();
      else if((r===0||r===H-1)&&(c===0||c===W-1)) n='dungblak';
      else if(r===0) n='dungtop1'; else if(r===H-1) n='dungbtm1'; else if(c===0) n='dunglft1'; else if(c===W-1) n='dungrgt1'; else n=pick();
      cells.push({c,r,name:n}); }
    return makeMap(W,H,cells,'PoR2_aleatoria');
  }
  async function levels(){
    const out=[];
    for(const [fn,f] of files){ const m=fn.match(/^(.+)\.wmd$/); if(!m) continue;
      if(!C.wmd.has(m[1])) C.wmd.set(m[1], POR2F.wmd(new Uint8Array(await f.arrayBuffer())));
      const L=C.wmd.get(m[1]); let n=0; for(let i=0;i<L.cells.length;i++){ const k=L.cells[i]; if(k>=0 && keyOf.has(L.names[k])) n++; }
      if(!n) continue;
      const W=POR2W.worldOfLevel(m[1]), lab= ZONES[m[1]] || (W && GMAPS[W.id] && W.id!=='surface' ? (state.lang==='en'? GMAPS[W.id].en : GMAPS[W.id].es) : '');
      let zone=null; if(W && files.has(m[1]+'.wmc')){ try{ const w=await wmcOf(m[1]); zone=w && POR2W.zoneCells(W,L.rows,L.cols,w); }catch(_e){} }
      out.push({name:m[1], cols:L.cols, rows:L.rows, n, L, W, label:lab, zone}); }
    // the game maps of rooms first (as before), then the ones drawn as one picture
    return out.sort((a,b)=>(!!a.W-!!b.W) || a.name.localeCompare(b.name));
  }
  function importLevel(lv,c0,r0,c1,r1){
    const cells=[]; for(let r=r0;r<=r1;r++) for(let c=c0;c<=c1;c++){ const n=lv.L.at(c,r); if(n) cells.push({c:c-c0,r:r-r0,name:n}); }
    return makeMap(c1-c0+1,r1-r0+1,cells,`${lv.name}_${c0}_${r0}`, lv.W? lv.W.kind : null);
  }
  /* ---------- small pictures (INK) for the level preview */
  function inkCanvas(n){
    if(C.inkCv.has(n)) return C.inkCv.get(n);
    C.inkCv.set(n,null); const f=files.get(n+'.ink');
    if(f) f.arrayBuffer().then(b=>{ const k=POR2F.ink(new Uint8Array(b)); if(!k) return; const c=document.createElement('canvas'); c.width=k.w; c.height=k.h; c.getContext('2d').putImageData(new ImageData(k.data,k.w,k.h),0,0); C.inkCv.set(n,c); if(_redrawPrev) _redrawPrev(); });
    return null;
  }
  let _redrawPrev=null;
  /* ---------- objects (pillars, arches, bookcases…): drawn with the game's camera (por2/por2_objects.js)
     An object is an editor object with path «PoR2obj\<turn>_<height>\<model>»; its picture depends on
     where it stands (the room in front of it covers it), so it is drawn for its place and redrawn when moved. */
  const OBJ={model:new Map(), tex:new Map(), meta:new Map(), metaP:new Map(), img:new Map(), last:new Map(), pend:new Set(), cat:null, catP:null, light:new Map(), prev:new Map(), anims:null};
  const DOOR=/^(door\d*|dwdoor\d*|hogdoor\d*|hogdrext|icedoor|wagndoor|jailbars|sedoor|specdoor|specgate|theatrdr)$/;
  /* every object of the game, by kind, in Files → «Pool of Radiance · Objetos». Left out: markers the
     player never sees (dummy*, trns*…), flames and glows (animated textures: still to do) and the ones
     whose textures are not in the game's Data (they would come out grey). */
  const HIDE=new Set(['ca_tor','dummytot','dummytra','eggsac','g_hide','g_mythan','glyphm_b','glyphm_r','glyphm_y','headpole','lampflam','omyrmrkr','orrypole',
    'pcavfx','poolcav','ringarm','slug01','soulhole','spawnh2o','stream','trapbox','trnsbook','trnscave','trnsmirr','trnsmoss','trnsprtr','vineladr','wallflam']);
  const hiddenModel=n=>HIDE.has(n) || /^(orhover|orplanet|orrise)\d*$/.test(n);
  const KINDS=[
    {re:/^(door\d*|dwdoor\d*|hogdoor\d*|hogdrext|icedoor|wagndoor|sedoor|specdoor|specgate|theatrdr|jailbars|wallfake)$/, es:'Puertas', en:'Doors'},
    {re:/^(pillar\d*|pillarsf|archt|beam\d*|obelsk|spire|spnspire|soulclmn)$/, es:'Columnas y arcos', en:'Pillars and arches'},
    {re:/^(bkcase\d*|bkcsgld\d*|shelf\d*|shlfgld\d*|rackt)$/, es:'Librerías y estantes', en:'Bookcases and shelves'},
    {re:/^(bed|bedgold|bench\d*|chair|stool|table\d*|tablrect)$/, es:'Muebles', en:'Furniture'},
    {re:/^(ruglrg|rugsml|tapestry|flag|scrnlrg1|scrnsml1|screenst|chevron)$/, es:'Alfombras, tapices y biombos', en:'Rugs, tapestries and screens'},
    {re:/^(lamp|lampwall|torch|furnace)$/, es:'Luces', en:'Lights'},
    {re:/^(chestm|chestw|orychest|coffin|cofnopen|sarcoph|barrel|barlgold|beerkeg|boxsm|boxtall|cratehz|cratevt)$/, es:'Cofres, ataúdes y cajas', en:'Chests, coffins and boxes'},
    {re:/^(well\d*|niadwell|niadwatr|fountan\d*|h_water\d*|s_water\d*|poolgrn|spawnanm)$/, es:'Agua y pozos', en:'Water and wells'},
    {re:/^(boulder|rocks\d*|rockj|mossdead|mosslive|cavnbubl|treeramp|eggbody|rhongice|rhonice2)$/, es:'Rocas y naturaleza', en:'Rocks and nature'},
    {re:/^(stairs|stairind|walkway|br_platform|cpbridge|drawbrdg|platfrm\d*|rhonglen)$/, es:'Escaleras, puentes y plataformas', en:'Stairs, bridges and platforms'},
    {re:/^(emerald|sapphire|gemhide|rhntran\d*|rhon[a-z]+)$/, es:'Gemas y cristales', en:'Gems and crystals'},
    {re:/^(g_\w+|r_\w+)$/, es:'Glifos y runas', en:'Glyphs and runes'},
    {re:/^(trap\w*)$/, es:'Trampas', en:'Traps'},
    {re:/^(hogstatu|nagaidol|orcidol|spdridol|cultstnd|gshrine|ironmdn|pyramid|wizseal|soulvesl|scmirror|swrdbaro|portal|orrery\w*|orycage|signmrk\w|marker\d*|dwrvmrkr)$/, es:'Estatuas, ídolos y altares', en:'Statues, idols and altars'} ];
  const kindOf=n=>KINDS.find(k=>k.re.test(n))||null;
  const modelKey=n=>'PoR2m\\'+n;
  function objReset(){ for(const k of Object.keys(OBJ)) if(OBJ[k] instanceof Map || OBJ[k] instanceof Set) OBJ[k].clear(); OBJ.cat=null; OBJ.catP=null; OBJ.anims=null; }
  // every animation of the objects (CNB files): «door1_open.nab» → its bytes
  function anims(){
    if(!OBJ.anims) OBJ.anims=(async()=>{ const out=new Map();
      for(const [fn,f] of files) if(/\.cnb$/.test(fn) && f.size>8){ const m=POR2OBJ.cnb(new Uint8Array(await f.arrayBuffer())); for(const [k,v] of m) if(!out.has(k)) out.set(k,v); }
      return out; })();
    return OBJ.anims;
  }
  const isObjPath=p=>/^PoR2obj\\/.test(p||''), isObj=o=>!!(o && isObjPath(o.path));
  const objPath=e=>`PoR2obj\\${e.rot}_${Math.round(e.z)}\\${e.name}`;
  const parsePath=p=>{ const m=String(p||'').match(/^PoR2obj\\(-?\d+)_(-?\d+)\\(.+)$/); return m? {rot:+m[1], z:+m[2], name:m[3]} : null; };
  const objOn=()=>{ try{ return localStorage.getItem('gf.p2obj')!=='0'; }catch(_e){ return true; } };
  function modelOf(n){ if(!OBJ.model.has(n)) OBJ.model.set(n,(async()=>{ const f=files.get(n+'.nat'); return f? POR2OBJ.parseNat(await f.text()) : null; })()); return OBJ.model.get(n); }
  // a texture: its INK, or the first INK inside its CNK (flag, portal…)
  function texLoad(n){ if(!OBJ.tex.has(n)) OBJ.tex.set(n,(async()=>{ let b=await bytes(n+'.ink');
    if(!b){ const c=await bytes(n+'.cnk'); if(c) b=[...POR2OBJ.cnb(c).values()][0]||null; }
    return b? POR2OBJ.inkTex(b) : null; })()); return OBJ.tex.get(n); }
  // what an object path needs to be drawn: model, its box (map px from the foot), and for doors the open pose
  function metaOf(path){
    if(OBJ.meta.has(path)) return Promise.resolve(OBJ.meta.get(path));
    if(!OBJ.metaP.has(path)) OBJ.metaP.set(path,(async()=>{
      const P=parsePath(path), M=P&&await modelOf(P.name); if(!M){ OBJ.meta.set(path,null); return null; }
      const pm=POR2OBJ.placeModel(M,P.rot), h=POR2OBJ.height(M), r={P, M, box:pm.box, h, ground:h<=16, door:false, z0:Infinity, z1:-Infinity};
      for(const sg of M.segs) for(let i=2;i<sg.V.length;i+=3){ if(sg.V[i]<r.z0) r.z0=sg.V[i]; if(sg.V[i]>r.z1) r.z1=sg.V[i]; }
      const pts=[]; for(const q of pm.segs) for(let i=0;i<q.P.length;i+=3) pts.push([q.P[i],q.P[i+1]]); r.plan=hull(pts);
      const op=(await anims()).get(P.name+'_open.nab'), rots=op&&POR2OBJ.nabFinal(op);
      if(rots && [...rots.values()].some(e=>e.some(v=>Math.abs(v)>1))){ r.Mo=POR2OBJ.pose(M,rots); r.boxO=POR2OBJ.placeModel(r.Mo,P.rot).box; r.door=DOOR.test(P.name); }
      await Promise.all([...new Set(M.segs.flatMap(sg=>sg.parts.map(q=>q.tex)))].map(texLoad));
      OBJ.meta.set(path,r); return r; })());
    return OBJ.metaP.get(path);
  }
  const isOpen=o=>String(o.seq||'').toLowerCase()==='open';
  const boxOf=(me,o)=> isOpen(o) && me.boxO ? me.boxO : me.box;
  // a door of the area: a door model with an «open» animation that can be seen (not one buried in rock or under a roof)
  const isDoor=o=>{ if(!isObj(o)) return false; const me=OBJ.meta.get(o.path); if(me===undefined) metaOf(o.path).then(markDirty);
    if(!(me && me.door)) return false; const im=OBJ.img.get(imgKey(o)); return !(im!==undefined && (!im || (im._cov||0)<150)); };
  // a door opened or closed: the same foot, the box of the new state
  function setDoorState(o,name){
    const me=OBJ.meta.get(o.path); if(!me || !me.door) return false;
    const [fU,fV]=footOf(o); o.seq= /^open/i.test(name)? 'Open' : 'Closed'; const b=boxOf(me,o);
    o.x=Math.round(fU)+b[0]; o.y=Math.round(fV)+b[1]; o.w=b[2]-b[0]+1; o.h=b[3]-b[1]+1; return true;
  }
  // wall polygons of an object as it is drawn now (its covered parts left out), baseline at its foot
  function objWalls(o){
    const cv=OBJ.img.get(imgKey(o)), out=[]; if(!cv || !cv._cov) return out;
    const w=cv.width, h=cv.height, d=cv.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data, CELL=4, gw=Math.ceil(w/CELL), gh=Math.ceil(h/CELL), G=new Uint8Array(gw*gh);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(d[(y*w+x)*4+3]) G[((y/CELL)|0)*gw+((x/CELL)|0)]=1;
    const fV=floorV(o);
    for(const loop of POR2AUTO.contours(G,gw,gh)){
      let ar=0; for(let i=0,j=loop.length-2;i<loop.length;j=i,i+=2) ar+=loop[j]*loop[i+1]-loop[i]*loop[j+1]; if(Math.abs(ar)/2<8) continue;
      let eps=1.2, sp=POR2AUTO.simplify(loop,eps); while(sp.length/2>40 && eps<8){ eps*=1.4; sp=POR2AUTO.simplify(loop,eps); } if(sp.length<6) sp=loop;
      const pts=sp.map((v,i)=> i%2? o.y+v*CELL : o.x+v*CELL); let x0=Infinity,x1=-Infinity; for(let i=0;i<pts.length;i+=2){ x0=Math.min(x0,pts[i]); x1=Math.max(x1,pts[i]); }
      if(x1>x0) out.push({pts, base:[x0,Math.round(fV),x1,Math.round(fV)], area:Math.abs(ar)/2*CELL*CELL}); }
    return out;
  }
  // convex hull of [x,y] points (flat list x0,y0,x1,y1…)
  function hull(P){
    P=P.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]); const cr=(o2,a,b)=>(a[0]-o2[0])*(b[1]-o2[1])-(a[1]-o2[1])*(b[0]-o2[0]), lo=[], up=[];
    for(const q of P){ while(lo.length>=2 && cr(lo[lo.length-2],lo[lo.length-1],q)<=0) lo.pop(); lo.push(q); }
    for(let i=P.length-1;i>=0;i--){ const q=P[i]; while(up.length>=2 && cr(up[up.length-2],up[up.length-1],q)<=0) up.pop(); up.push(q); }
    return lo.slice(0,-1).concat(up.slice(0,-1)).flat();
  }
  // the floor a closed object stands on (map px): its shape cut at knee height, as a hull
  function footprint(o){
    const me=OBJ.meta.get(o.path); if(!me) return null;
    const {K:k, FLOOR:fl}=POR2OBJ, sg=POR2OBJ.slice(me.M,me.P.rot,me.P.z,fl+30); if(sg.length<4) return null;
    const [fU]=footOf(o), fV=floorV(o), P=[]; for(let i=0;i<sg.length;i+=2) P.push([fU+sg[i]*k, fV-k*0.5*sg[i+1]]);
    return hull(P);
  }
  // objects of every room: game maps (WMD + LMM) and the random rooms (MRK)
  function catalog(){
    if(OBJ.catP) return OBJ.catP;
    OBJ.catP=(async()=>{ const cat=new Map(), names=[...files.keys()].filter(n=>/\.wmd$/.test(n)).sort();
      for(const fn of names){ const base=fn.slice(0,-4), lm=files.get(base+'.lmm'); if(!lm || POR2W.worldOfLevel(base)) continue;
        if(!C.wmd.has(base)) C.wmd.set(base, POR2F.wmd(new Uint8Array(await files.get(fn).arrayBuffer())));
        const bp=POR2OBJ.byPiece(C.wmd.get(base), POR2OBJ.records(new Uint8Array(await lm.arrayBuffer())));
        for(const [n,list] of bp) if(!cat.has(n)) cat.set(n,list); }
      for(const [fn,f] of files){ const m=fn.match(/^(unit\d+)\.mrk$/); if(!m) continue; cat.set(m[1], POR2OBJ.unitObjects(POR2OBJ.records(new Uint8Array(await f.arrayBuffer())))); }
      OBJ.cat=cat; return cat; })();
    return OBJ.catP;
  }
  // a folder (layers panel) for a room and its objects: they move and go away together
  function roomGroup(m,po){
    if(po.groupId!=null && m.groups.some(g=>g.id===po.groupId)) return po.groupId;
    const id=m.nextGroupId++; m.groups.push({id, name:'🧱 '+nameOf(po.path), collapsed:true, visible:true}); po.groupId=id; return id;
  }
  // put the objects of these rooms on the map (doors are left for later)
  async function addObjects(pieceObjs){
    const cat=await catalog(), m=state.map, add=[];
    for(const po of pieceObjs){ const name=nameOf(po.path), list=cat.get(name)||[];
      const gid= list.length? roomGroup(m,po) : po.groupId;
      for(const e of list){
        const path=objPath(e), me=await metaOf(path); if(!me) continue;
        const fU=Math.round(po.x+e.fu), fV=Math.round(po.y+e.fv);
        const o={path, x:fU+me.box[0], y:fV+me.box[1], w:me.box[2]-me.box[0]+1, h:me.box[3]-me.box[1]+1, visible:true, groupId:gid??null, sortY:(me.ground? -1e8 : 0)+fV+KC*(e.z-POR2OBJ.FLOOR)};
        if(me.door){ o.seq='Closed'; o.door=true; }
        add.push(o); } }
    if(state.map!==m) return 0;                               // another map was opened meanwhile
    for(const o of add){ o.id=m.nextId++; m.objects.push(o); }   // all at once: one change
    for(const o of add) if(parsePath(o.path).z>FLOOR_Z+2) settle(o,false);   // a lamp on a table: after the table
    if(add.length){ renderObjList(); markDirty(); renderMinimap(); }
    return add.length;
  }
  // foot of an object (map px): exact when its model is known, else the middle of its bottom edge
  const footOf=o=>{ const me=OBJ.meta.get(o.path); if(!me) return [o.x+o.w/2, o.y+o.h]; const b=boxOf(me,o); return [o.x-b[0], o.y-b[1]]; };
  // the point of the floor right under it (an object raised over the floor, on a table or on a wall, meets the floor lower on the screen)
  const KC=POR2OBJ.K*POR2OBJ.C;
  const floorV=o=>{ const [,fV]=footOf(o), P=parsePath(o.path); return fV + (P? KC*(P.z-POR2OBJ.FLOOR) : 0); };
  // the layout of rooms (an object's picture depends on the rooms around it)
  let sigT=0, sigV='';
  function layoutSig(){ const now=performance.now(); if(now-sigT>40){ sigT=now; sigV=pieces().map(p=>p.name+'@'+p.c+','+p.r).join('|'); } return sigV; }
  function cellMap(){ const by=new Map(); for(const p of pieces()) by.set(p.c+','+p.r,p); return by; }
  async function lightOf(name){
    if(!OBJ.light.has(name)) OBJ.light.set(name,(async()=>{
      const key=keyOf.get(name), dep=await depthOf(name); if(!key||!dep) return null;
      let cv=state.imgCache.get(key); if(!cv){ cv=await decode(key); if(cv) state.imgCache.set(key,cv); } if(!cv) return null;
      const x=cv.getContext('2d',{willReadFrequently:true}), px=x.getImageData(0,0,PW,PH).data;
      return POR2OBJ.lightMap(px,dep,PW,PH); })());
    return OBJ.light.get(name);
  }
  async function renderObj(o){
    const me=await metaOf(o.path); if(!me) return null;
    const [fU,fV]=footOf(o), by=cellMap(), need=new Set();
    const [ox,oy]=org();
    for(let c=Math.floor((o.x-ox)/PW); c<=Math.floor((o.x+o.w-ox)/PW); c++) for(let r=Math.floor((o.y-oy)/PH); r<=Math.floor((o.y+o.h-oy)/PH); r++){ const p=by.get(c+','+r); if(p) need.add(p); }
    for(const p of [...by.values()]) if(Math.abs((p.c+0.5)*PW+ox-fU)<PW && Math.abs((p.r+0.5)*PH+oy-fV)<PH) need.add(p);
    const D=new Map(), Lm=new Map();
    for(const p of need){ D.set(p.c+','+p.r, await depthOf(p.name)); Lm.set(p.c+','+p.r, await lightOf(p.name)); }
    const depthAt=(U,V)=>{ U-=ox; V-=oy; const c=Math.floor(U/PW), r=Math.floor(V/PH), d=D.get(c+','+r); if(!d) return NaN; const v=d[Math.floor(V-r*PH)*PW+Math.floor(U-c*PW)]; return v===0xFFFF? NaN : v; };
    const lightAt=(U,V)=>{ U-=ox; V-=oy; const c=Math.floor(U/PW), r=Math.floor(V/PH), l=Lm.get(c+','+r); return l? l.at(U-c*PW,V-r*PH) : 1; };
    const tex={}; for(const sg of me.M.segs) for(const q of sg.parts) if(!(q.tex in tex)) tex[q.tex]=await texLoad(q.tex);
    const R=POR2OBJ.render({M: isOpen(o)&&me.Mo? me.Mo : me.M, rot:me.P.rot, z:me.P.z, footU:Math.round(fU), footV:Math.round(fV)}, depthAt, lightAt, n=>tex[n]||null);
    const cv=document.createElement('canvas'); cv.width=R.w; cv.height=R.h; cv.getContext('2d').putImageData(new ImageData(R.rgba,R.w,R.h),0,0); cv._cov=R.cov;
    return cv;
  }
  const imgKey=o=>o.path+(isOpen(o)?'^O':'')+'@'+o.x+','+o.y+'#'+layoutSig();
  function objImage(o){
    const key=imgKey(o);
    if(OBJ.img.has(key)){ const cv=OBJ.img.get(key); if(cv) OBJ.last.set(o.id,cv); return cv; }
    if(!OBJ.pend.has(key)){ OBJ.pend.add(key);
      renderObj(o).then(cv=>{ if(OBJ.img.size>4000) OBJ.img.clear(); OBJ.img.set(key,cv); OBJ.pend.delete(key); markDirty(); })
        .catch(e=>{ console.error(e); OBJ.img.set(key,null); OBJ.pend.delete(key); }); }
    return OBJ.last.get(o.id)||null;                          // while it is redrawn, the last picture
  }
  // every object drawn for where it stands now (export, automatic)
  async function prepareObjects(m){
    m=m||state.map;
    for(const o of m.objects){ if(!effVisible(o) || !isObj(o)) continue; await metaOf(o.path); const key=imgKey(o);
      if(!OBJ.img.has(key) || OBJ.pend.has(key)){ OBJ.pend.add(key); try{ OBJ.img.set(key, await renderObj(o)); }catch(e){ console.error(e); OBJ.img.set(key,null); } OBJ.pend.delete(key); } }
  }
  // the objects of a room: those in its folder (maps without folders: those standing in its cell)
  function roomObjects(p, at){
    const m=state.map, own= p.groupId!=null && m.groups.some(g=>g.id===p.groupId);
    if(own) return m.objects.filter(o=>o!==p && o.groupId===p.groupId && isObj(o));
    const [fx,fy]=at||[p.x,p.y];
    return m.objects.filter(o=>{ if(!isObj(o)) return false; const [u,v]=footOf(o); return u>=fx && u<fx+PW && v>=fy && v<fy+PH; });
  }
  // a room moved from (fx, fy): its objects go with it
  function pieceMoved(p,fx,fy,skip){
    const dx=p.x-fx, dy=p.y-fy; if(!dx && !dy) return;
    for(const o of roomObjects(p,[fx,fy])){ if(skip&&skip.has(o)) continue; o.x+=dx; o.y+=dy; if(o.sortY!=null) o.sortY+=dy; }
  }
  // objects of these rooms (when the rooms are deleted)
  const objectsIn=rooms=>[...new Set(rooms.flatMap(p=>roomObjects(p)))];
  /* ---------- objects one by one: from Files → «Pool of Radiance · Objetos», moved and turned freely */
  const FLOOR_Z=Math.round(POR2OBJ.FLOOR);
  // the folder of the room a point stands in (null when there is no room there)
  function groupAt(m,U,V){ const [ox,oy]=org(m), p=pieces(m).find(q=>q.c===Math.floor((U-ox)/PW) && q.r===Math.floor((V-oy)/PH)); return p? roomGroup(m,p.o) : null; }
  const isRoomGroup=(m,gid)=> gid==null || pieces(m).some(p=>p.o.groupId===gid);
  // after a move: drawn in front of / behind by its foot, and (when asked) into the folder of the room it now stands in
  function settle(o,regroup){
    const me=OBJ.meta.get(o.path); if(!me) return; const [fU]=footOf(o), fV=floorV(o), m=state.map;
    o.sortY=(me.ground? -1e8 : 0)+onTopOf(o,fU,fV);
    if(regroup && isRoomGroup(m,o.groupId)) o.groupId=groupAt(m,fU,fV);    // a folder made by the user is left alone
  }
  // an object raised over the floor and standing over another one (a lamp on a table, a box on a crate) is drawn after it
  const inPoly=(x,y,P)=>{ let c=false; for(let i=0,j=P.length-2;i<P.length;j=i,i+=2){ const yi=P[i+1], yj=P[j+1]; if((yi>y)!==(yj>y) && x<(P[j]-P[i])*(y-yi)/(yj-yi)+P[i]) c=!c; } return c; };
  function onTopOf(o,fU,fV){
    const P=parsePath(o.path); if(!P || P.z<=FLOOR_Z+2) return fV; let s=fV; const k=POR2OBJ.K;
    for(const q of state.map.objects){ if(q===o || !isObj(q) || !effVisible(q) || q.sortY==null) continue; const mq=OBJ.meta.get(q.path), Q=parsePath(q.path); if(!mq || !Q || !mq.plan || mq.plan.length<6) continue;
      const top=Q.z+mq.z1; if(top>P.z+4 || top<FLOOR_Z+5) continue;                       // its top is at or under this one's foot
      const [qU]=footOf(q), qV=floorV(q), pl=mq.plan.map((v,i)=> i%2? qV-k*0.5*v : qU+k*v);
      if(inPoly(fU,fV,pl)) s=Math.max(s, (q.sortY>-5e7? q.sortY : q.sortY+1e8)+0.5); }
    return s;
  }
  function objsMoved(list){ let n=0; for(const o of list||[]) if(o && isObj(o)){ settle(o,true); n++; } if(n) renderObjList(); }
  const dragEnd=items=>objsMoved((items||[]).map(it=>it.o));
  // turn an object (degrees; the game turns them freely) or raise it (game units; a tapestry or a lamp on a wall,
  // something on a table): it keeps standing over the same point of the floor, with a new picture
  const want=new WeakMap();
  function retarget(o,step,dz){
    const P=parsePath(o.path); if(!P) return null;
    const w=want.get(o)||{rot:P.rot, z:P.z}; let r=((((w.rot+step)%360)+360)%360); if(r>180) r-=360;
    const t={rot:r, z:Math.max(FLOOR_Z-300, Math.min(FLOOR_Z+600, w.z+dz))}; want.set(o,t);
    const np=objPath({rot:t.rot, z:t.z, name:P.name});
    metaOf(np).then(me=>{ if(!me || want.get(o)!==t || !state.map.objects.includes(o)) return;
      const [fU,fV]=footOf(o), oz=parsePath(o.path).z, nV=fV-KC*(t.z-oz); o.path=np; want.delete(o); const b=boxOf(me,o);
      o.x=Math.round(fU)+b[0]; o.y=Math.round(nV)+b[1]; o.w=b[2]-b[0]+1; o.h=b[3]-b[1]+1; settle(o,false);
      markDirty(); renderMinimap(); updateStatus(); });
    return t;
  }
  const rotate=(o,step)=>{ const t=retarget(o,step,0); return t&&t.rot; };
  function retargetSel(sel,step,dz){
    let last=null; for(const o of sel) if(isObj(o)) last=retarget(o,step,dz);
    if(last) toast(dz? T(`↕ Altura: ${last.z-FLOOR_Z}  (Re Pág / Av Pág)`,`↕ Height: ${last.z-FLOOR_Z}  (PgUp / PgDn)`) : T(`↻ Giro: ${last.rot}°  (R / Shift+R)`,`↻ Turn: ${last.rot}°  (R / Shift+R)`));
    return last;
  }
  const rotateSel=(sel,step)=>retargetSel(sel,step,0);
  const raiseSel=(sel,dz)=>retargetSel(sel,0,dz);
  // an object dragged from the list: it stands where it is dropped, turned like in the list's preview
  async function dropModel(key,wx,wy){
    const info=state.files.get(key), name=info&&info.por2m; if(!name) return null;
    const m=state.map; let path=objPath({rot:0, z:FLOOR_Z, name}), me=await metaOf(path);
    if(me && me.z1<5 && me.z0<-3){ path=objPath({rot:0, z:Math.round(POR2OBJ.FLOOR-me.z0), name}); me=await metaOf(path); }
    if(!me){ toast(T(`⚠ No puedo leer el modelo ${name}`,`⚠ Can't read the model ${name}`),true); return null; }
    if(state.map!==m) return null;
    const fU=Math.round(wx), fV=Math.round(wy-KC*(me.P.z-POR2OBJ.FLOOR));        // the floor under it is where it was dropped
    const o={id:m.nextId++, path, x:fU+me.box[0], y:fV+me.box[1], w:me.box[2]-me.box[0]+1, h:me.box[3]-me.box[1]+1, visible:true, groupId:groupAt(m,fU,Math.round(wy)), sortY:(me.ground? -1e8 : 0)+Math.round(wy)};
    if(me.door){ o.seq='Closed'; o.door=true; }
    const gr=o.groupId!=null && m.groups.find(g=>g.id===o.groupId); if(gr && gr.visible===false) o.groupId=null;   // its room's folder is hidden: outside it, so it is seen
    m.objects.push(o); selectObject(o.id); renderObjList(); markDirty(); renderMinimap(); updateStatus();
    return o;
  }
  // the picture of a model in the list (no room around it)
  function preview(key){
    const info=state.files.get(key), name=info&&info.por2m; if(!name) return Promise.resolve(null);
    if(!OBJ.prev.has(name)) OBJ.prev.set(name,(async()=>{ const me=await metaOf(objPath({rot:0, z:FLOOR_Z, name})); if(!me) return null;
      const tex={}; for(const sg of me.M.segs) for(const q of sg.parts) if(!(q.tex in tex)) tex[q.tex]=await texLoad(q.tex);
      const R=POR2OBJ.render({M:me.M, rot:0, z:me.P.z, footU:0, footV:0}, ()=>NaN, ()=>1, n=>tex[n]||null); if(!R.cov) return null;
      const cv=document.createElement('canvas'); cv.width=R.w; cv.height=R.h; cv.getContext('2d').putImageData(new ImageData(R.rgba,R.w,R.h),0,0); cv._cov=R.cov; cv._door=me.door; return cv; })());
    return OBJ.prev.get(name);
  }
  // «pillar1 · 45°» for the status bar
  const label=o=>{ const P=parsePath(o&&o.path); return P? `${P.name} · ${T('giro','turn')} ${P.rot}°`+(P.z!==FLOOR_Z? ` · ${T('altura','height')} ${P.z-FLOOR_Z}` : '') : null; };
  /* ---------- ⚙️ automatic: search map + wall polygons */
  async function auto(){
    const m=state.map; let P=pieces(m);
    if(!P.length){
      const gone=m.objects.some(o=>/^PoR2\\/.test(o.path||''));
      toast(gone? T('⚠ Carga antes la carpeta Data de Pool of Radiance (botón de la sala en la barra)','⚠ Load the Pool of Radiance Data folder first (the room button on the toolbar)')
        : T('Este mapa no tiene salas de Pool of Radiance','This map has no Pool of Radiance rooms'),true); return null; }
    if(busy) return null; busy=true;
    const tick=()=>new Promise(r=>setTimeout(r,0));
    try{
      const PG=P.filter(p=>isG(p.name)); P=P.filter(p=>!isG(p.name));            // pieces of maps drawn as one picture / rooms
      toast(T(`⚙️ Automático: leyendo ${P.length+PG.length} piezas…`,`⚙️ Automatic: reading ${P.length+PG.length} pieces…`)); await tick();
      const [ox,oy]=org(m), cols=Math.ceil((mapPxW(m)-ox)/PW), rows=Math.ceil((mapPxH(m)-oy)/PH), L={cols, rows, pieces:[]};
      for(const p of P){ const [depth,wmc]=await Promise.all([depthOf(p.name),wmcOf(p.name)]);
        if(!C.floor.has(p.name) && depth){ C.floor.set(p.name, POR2AUTO.floorMask(depth)); await tick(); }
        L.pieces.push({c:p.c, r:p.r, depth, floor:C.floor.get(p.name)||null, wmc}); }
      // objects: drawn where they stand, they block walking (their shape cut at knee and chest height)
      await prepareObjects(m); await tick();
      const objs=m.objects.filter(o=>effVisible(o) && isObj(o) && !isDoor(o)), metas=new Map();
      for(const o of objs) metas.set(o, await metaOf(o.path));
      const {K:k, C:cc, S:ss, FLOOR:fl}=POR2OBJ;
      const blockers=({mark,fill,rows})=>{ for(const o of objs){ const me=metas.get(o); if(!me || me.h<10) continue;
        const [fU,fV]=footOf(o), wx=(fU-ox)/k, wy=((rows*PH-(fV-oy))/k-cc*me.P.z)/ss;
        for(const zp of [fl+20, fl+50]){ const sg=POR2OBJ.slice(me.M,me.P.rot,me.P.z,zp); if(!sg.length) continue;
          const w=sg.map((v,i)=> i%2? v+wy : v+wx); for(let i=0;i<w.length;i+=4) mark(w[i],w[i+1],w[i+2],w[i+3]); fill(w); } } };
      toast(T('⚙️ Automático: zona transitable…','⚙️ Automatic: walkable area…')); await tick();
      const st= P.length? POR2AUTO.build(L,{blockers}) : null; await tick();
      toast(T('⚙️ Automático: muros…','⚙️ Automatic: walls…')); await tick();
      const Wm=mapPxW(m), Hmm=mapPxH(m);
      const W= P.length? POR2AUTO.wallPolys(POR2AUTO.occGrid(st,L,4),32).map(w=>({...w, pts:w.pts.map((v,i)=>i%2? v+oy : v+ox), base:[w.base[0]+ox,w.base[1]+oy,w.base[2]+ox,w.base[3]+oy]}))
        .filter(w=>{ let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity; for(let i=0;i<w.pts.length;i+=2){ x0=Math.min(x0,w.pts[i]); x1=Math.max(x1,w.pts[i]); y0=Math.min(y0,w.pts[i+1]); y1=Math.max(y1,w.pts[i+1]); } return x1>0 && y1>0 && x0<Wm && y0<Hmm; }) : []; await tick();
      // walls of the objects: their outline as drawn (covered parts left out), baseline at their foot
      for(const o of objs){ const me=metas.get(o); if(!me || me.ground || me.h<40) continue; for(const w of objWalls(o)) W.push({...w, obj:true}); }
      const a=AREA.A(), d=AREA.dims();
      const mat= a.flags.dungeon || !a.flags.outdoor ? 4 : 7;
      const sr= st? POR2AUTO.srGrid(st,a.gw,a.gh,d.cw,d.ch,mat,0,ox,oy) : new Uint8Array(a.gw*a.gh);
      // the maps drawn as one picture: their own collision, in the world they were drawn in
      if(PG.length){ const by=new Map();
        for(const p of PG){ const h=home.get(p.name); if(!by.has(h.W.id)) by.set(h.W.id,{W:h.W, R:h.R, list:[]}); by.get(h.W.id).list.push({name:p.name, mc:p.c, mr:p.r, hc:h.c, hr:h.r, p}); }
        const CELL=4, ow=Math.ceil(mapPxW(m)/CELL), oh=Math.ceil(mapPxH(m)/CELL), occ={G:new Uint8Array(ow*oh), F:new Float32Array(ow*oh), gw:ow, gh:oh, CELL};
        for(const {W:Wd,R,list} of by.values()){
          const wmcs=(await Promise.all(Wd.wmc.filter(nm=>files.has(nm+'.wmc')).map(nm=>wmcOf(nm)))).filter(Boolean);
          if(!wmcs.length) continue;
          for(const q of list){ q.depth=await depthOf(q.name); q.col= a.flags.outdoor ? await colorsOf(q.name) : null; }
          await tick();
          const sg=POR2W.build(Wd,R,list,wmcs); if(!sg) continue; await tick();
          // outdoors: grass where the ground is green, stone elsewhere
          const matOf=(q,u,v)=>{ if(!q.col) return mat; const i=((v>>3)*(PW>>3)+(u>>3))*4, r=q.col[i], g=q.col[i+1], b=q.col[i+2]; return g>r*1.04 && g>b*1.12 ? 5 : mat; };
          POR2W.srFill(sg,sr,a.gw,a.gh,d.cw,d.ch,matOf,ox,oy); await tick();
          POR2W.occFill(sg,occ,ox,oy); await tick(); }
        for(const w of POR2AUTO.wallPolys(occ,32,{fit:true, minCells:40})) W.push(w); }
      AREA.pushUndo();
      a.sr=sr;
      const Hm=mapPxH(m)-1, cl=y=>Math.max(0,Math.min(Hm,y));          // a foot past the bottom edge stays on the map
      a.walls=a.walls.filter(w=>!w.por2).concat(W.map(w=>({id:a.nextId++, pts:w.pts, base:[w.base[0],cl(w.base[1]),w.base[2],cl(w.base[3])], flags:13, auto:true, por2:true})));
      let walk=0; for(let i=0;i<a.sr.length;i++) if(a.sr[i]) walk++;
      if(state.mode==='area') AREA.setTool('sr');
      AREA.renderPanel(); markDirty();
      const nO=W.filter(w=>w.obj).length;
      toast(T(`✅ Automático: ${Math.round(walk/a.sr.length*100)} % transitable · ${W.length} muros (${nO} de objetos)`,`✅ Automatic: ${Math.round(walk/a.sr.length*100)} % walkable · ${W.length} walls (${nO} from objects)`));
      return {walk:walk/a.sr.length, walls:W.length, objWalls:nO, objects:objs.length};
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); return null; }
    finally{ busy=false; }
  }
  /* ---------- the dialog */
  function dialog(){
    const body=mdlModal('🏰 Pool of Radiance', `<div id="p2Body" class="iex" style="font-size:13.5px"></div>`), box=body.querySelector('#p2Body');
    _redrawPrev=null;
    if(!ready){
      box.innerHTML=`
        <div class="iex-hint">${T('Monta mapas para el IE con las salas de <i>Pool of Radiance: Ruins of Myth Drannor</i>. Las salas encajan solas en una rejilla y el botón <b>Automático</b> saca el mapa de búsqueda y los muros.','Build IE maps with the rooms of <i>Pool of Radiance: Ruins of Myth Drannor</i>. Rooms snap to a grid and the <b>Automatic</b> button works out the search map and the walls.')}</div>
        <div class="iex-card plain"><div class="iex-lab">${T('Elige la carpeta <b>Data</b> del juego (la que tiene dentro <code>MCZ</code>, <code>WMC</code>, <code>WMD</code> y <code>Rand</code>).','Pick the game\'s <b>Data</b> folder (the one with <code>MCZ</code>, <code>WMC</code>, <code>WMD</code> and <code>Rand</code> inside).')}</div>
          <div class="iex-btns"><button class="iex-btn big" id="p2Pick">📁 ${T('Elegir la carpeta Data de Pool of Radiance…','Choose the Pool of Radiance Data folder…')}</button></div></div>`;
      box.querySelector('#p2Pick').onclick=()=>$('por2Input').click();
      return;
    }
    const nU=[...keyOf.keys()].filter(n=>n.startsWith('unit')).length;
    box.innerHTML=`
      <div class="iex-hint">${T(`${keyOf.size-nGp} salas listas en <b>Archivos → Pool of Radiance</b>: arrástralas al mapa y encajan solas. Las juntas se pintan: <b style="color:#5fdc6e">verde</b> encaja · <b style="color:#f0be3c">amarillo</b> algo queda cortado · <b style="color:#f0463c">rojo</b> un pasillo choca con una pared.`,`${keyOf.size-nGp} rooms ready in <b>Files → Pool of Radiance</b>: drag them onto the map and they snap. Seams are coloured: <b style="color:#5fdc6e">green</b> fits · <b style="color:#f0be3c">amber</b> something is cut · <b style="color:#f0463c">red</b> a corridor runs into a wall.`)}</div>
      ${nGp? `<div class="iex-hint">🗺 ${T(`Y los mapas que el juego dibuja de una pieza: <b>el exterior de Myth Drannor</b> (Castle Cormanthor, Windrider Glade, Nightingale Court, Speculum Grounds, Sullymarsh…), <b>las cuevas del castillo, la torre, los interiores, el santuario, la cueva y el tutorial</b> (${nGp} piezas, en <b>Archivos → Pool of Radiance → Mapas del juego</b>). Ábrelos abajo, en <b>Parte de un mapa del juego</b>; <b>Automático</b> saca su mapa de búsqueda y sus muros del choque del propio juego.`,`And the maps the game draws as one picture: <b>the outdoors of Myth Drannor</b> (Castle Cormanthor, Windrider Glade, Nightingale Court, Speculum Grounds, Sullymarsh…), <b>the castle caves, the tower, the interiors, the shrine, the cave and the tutorial</b> (${nGp} pieces, in <b>Files → Pool of Radiance → Game maps</b>). Open them below, in <b>Part of a game map</b>; <b>Automatic</b> makes their search map and walls from the game's own collision.`)}</div>`:''}
      ${OBJ.nModels? `<div class="iex-hint">🏛 ${T(`${OBJ.nModels} objetos sueltos en <b>Archivos → Pool of Radiance · Objetos</b>: arrástralos donde quieras (se quedan de pie donde los sueltas). <b>R</b> / <b>Shift+R</b> los gira; <b>Re Pág</b> / <b>Av Pág</b> los sube o los baja (a una mesa, a una pared).`,`${OBJ.nModels} single objects in <b>Files → Pool of Radiance · Objects</b>: drag them anywhere (they stand where you drop them). <b>R</b> / <b>Shift+R</b> turn them; <b>PgUp</b> / <b>PgDn</b> raise or lower them (onto a table, a wall).`)}</div>` : ''}
      <div class="iex-card plain"><div class="iex-lab">🧱 <b>${T('Mapa nuevo de salas','New map of rooms')}</b></div>
        <div class="iex-row"><label>${T('Tamaño en salas','Size in rooms')}</label><div class="iex-val" style="display:flex;gap:6px;align-items:center"><input class="iex-in mono" id="p2W" type="number" min="1" max="8" value="3" style="width:70px"> × <input class="iex-in mono" id="p2H" type="number" min="1" max="8" value="3" style="width:70px"> <span class="iex-ro" id="p2Px"></span></div></div>
        <div class="iex-btns"><button class="iex-btn" id="p2New">🧱 ${T('Crear vacío','Create empty')}</button>
          <button class="iex-btn" id="p2Rand" ${nU?'':'disabled'}>🎲 ${T('Mazmorra aleatoria (como el juego)','Random dungeon (like the game)')}</button>
          <label class="iex-check" style="margin-left:6px"><input type="checkbox" id="p2Frame" checked> ${T('con borde','with border')}</label></div>
        <label class="iex-check" style="margin-top:6px"><input type="checkbox" id="p2Obj" ${objOn()?'checked':''}> 🏛 ${T('Cada sala trae sus objetos (columnas, arcos, estanterías, rocas… y sus puertas, que se abren y cierran en el juego)','Every room brings its objects (pillars, arches, bookcases, rocks… and its doors, which open and close in the game)')}</label></div>
      <div class="iex-card plain"><div class="iex-lab">🏰 <b>${T('Parte de un mapa del juego','Part of a game map')}</b> — ${T('elige el mapa y arrastra sobre la cuadrícula lo que quieres (las mazmorras gigantes se sacan a trozos)','pick the map and drag over the grid what you want (the giant dungeons come out in parts)')}</div>
        <div class="iex-row"><label>${T('Mapa','Map')}</label><div class="iex-val"><select class="iex-in" id="p2Lv"><option>…</option></select></div></div>
        <div style="overflow:auto;max-height:46vh;border:1px solid #2c333c;border-radius:6px;background:#0c0e11"><canvas id="p2Prev" style="display:block;cursor:crosshair"></canvas></div>
        <div class="iex-btns"><button class="iex-btn" id="p2Open" disabled>🏰 ${T('Abrir lo marcado','Open the marked part')}</button><span class="iex-ro" id="p2Sel"></span></div></div>
      ${has()?`<div class="iex-card plain"><div class="iex-lab">⚙️ <b>${T('Automático','Automatic')}</b> — ${T('mapa de búsqueda y muros de este mapa, sacados de la profundidad y del choque de cada sala','search map and walls of this map, from each room\'s depth and collision')}</div>
        <div class="iex-btns"><button class="iex-btn" id="p2Auto">⚙️ ${T('Automático','Automatic')}</button></div></div>`:''}`;
    box.querySelector('#p2Obj').onchange=e=>{ try{ localStorage.setItem('gf.p2obj', e.target.checked?'1':'0'); }catch(_e){} };
    const W=box.querySelector('#p2W'), H=box.querySelector('#p2H'), px=()=>{ box.querySelector('#p2Px').textContent=`${(+W.value||1)*PW}×${(+H.value||1)*PH} px`; }; px();
    W.oninput=H.oninput=px;
    const sz=v=>Math.max(1,Math.min(8,Math.round(+v||1)));
    box.querySelector('#p2New').onclick=()=>{ $('mdlToolModal').classList.remove('show'); makeMap(sz(W.value),sz(H.value),[],'PoR2_mapa'); };
    box.querySelector('#p2Rand').onclick=()=>{ $('mdlToolModal').classList.remove('show'); const f=box.querySelector('#p2Frame').checked; randomMap(Math.max(1,sz(W.value)-(f?2:0)),Math.max(1,sz(H.value)-(f?2:0)),f); };
    const au=box.querySelector('#p2Auto'); if(au) au.onclick=async()=>{ $('mdlToolModal').classList.remove('show'); if(state.mode!=='area') setMode('area'); await auto(); };
    // part of a game map
    const sel=box.querySelector('#p2Lv'), cvp=box.querySelector('#p2Prev'), info=box.querySelector('#p2Sel'), openB=box.querySelector('#p2Open');
    let LV=[], cur=null, R=null, drag=null; const CW=52, CH=40;
    const draw=()=>{ if(!cur) return; const L=cur.L; cvp.width=L.cols*CW; cvp.height=L.rows*CH; const x=cvp.getContext('2d'); x.fillStyle='#0c0e11'; x.fillRect(0,0,cvp.width,cvp.height);
      for(let r=0;r<L.rows;r++) for(let c=0;c<L.cols;c++){ const n=L.at(c,r); if(!n) continue; const k=keyOf.has(n), im=inkCanvas(n);
        if(im) x.drawImage(im,c*CW,r*CH,CW,CH); else { x.fillStyle=k?'#2a3038':'#3a1d1d'; x.fillRect(c*CW+1,r*CH+1,CW-2,CH-2); }
        if(!k){ x.strokeStyle='#c04040'; x.beginPath(); x.moveTo(c*CW+4,r*CH+4); x.lineTo((c+1)*CW-4,(r+1)*CH-4); x.stroke(); } }
      x.strokeStyle='rgba(255,255,255,.08)'; for(let c=0;c<=L.cols;c++){ x.beginPath(); x.moveTo(c*CW+.5,0); x.lineTo(c*CW+.5,cvp.height); x.stroke(); } for(let r=0;r<=L.rows;r++){ x.beginPath(); x.moveTo(0,r*CH+.5); x.lineTo(cvp.width,r*CH+.5); x.stroke(); }
      if(R){ x.fillStyle='rgba(232,181,75,.18)'; x.fillRect(R.c0*CW,R.r0*CH,(R.c1-R.c0+1)*CW,(R.r1-R.r0+1)*CH); x.strokeStyle='#e8b54b'; x.lineWidth=2; x.strokeRect(R.c0*CW+1,R.r0*CH+1,(R.c1-R.c0+1)*CW-2,(R.r1-R.r0+1)*CH-2); x.lineWidth=1; }
      const w=R? R.c1-R.c0+1 : 0, h=R? R.r1-R.r0+1 : 0;
      let nIn=0; if(R) for(let r=R.r0;r<=R.r1;r++) for(let c=R.c0;c<=R.c1;c++){ const n=L.at(c,r); if(n && keyOf.has(n)) nIn++; }
      info.textContent= R? T(`${w}×${h} salas · ${nIn} con imagen · ${w*PW}×${h*PH} px`,`${w}×${h} rooms · ${nIn} with a picture · ${w*PW}×${h*PH} px`)+(w*h>16? T(' · ⚠ muy grande: mejor 3×3 o 4×4',' · ⚠ very big: 3×3 or 4×4 is better') : '') : '';
      openB.disabled=!R || !nIn; };
    _redrawPrev=draw;
    const cellAt=e=>{ const b=cvp.getBoundingClientRect(); return {c:Math.max(0,Math.min(cur.L.cols-1,Math.floor((e.clientX-b.left)/CW))), r:Math.max(0,Math.min(cur.L.rows-1,Math.floor((e.clientY-b.top)/CH)))}; };
    cvp.onmousedown=e=>{ if(!cur) return; const p=cellAt(e); drag=p; R={c0:p.c,r0:p.r,c1:p.c,r1:p.r}; draw(); window.addEventListener('mouseup',()=>{ drag=null; },{once:true}); };
    cvp.onmousemove=e=>{ if(!drag) return; const p=cellAt(e); R={c0:Math.min(drag.c,p.c),r0:Math.min(drag.r,p.r),c1:Math.max(drag.c,p.c),r1:Math.max(drag.r,p.r)}; draw(); };
    sel.onchange=()=>{ cur=LV.find(l=>l.name===sel.value)||null; if(!cur) return; const L=cur.L;
      // a part of the surface: where that map is (its collision); small maps: all of it
      R= cur.zone ? {...cur.zone} : L.cols*L.rows<=16 ? {c0:0,r0:0,c1:L.cols-1,r1:L.rows-1} : {c0:0,r0:0,c1:Math.min(2,L.cols-1),r1:Math.min(2,L.rows-1)}; draw();
      const y=R.r0*CH; if(cvp.parentElement) cvp.parentElement.scrollTop=Math.max(0,y-20); };
    openB.onclick=()=>{ if(!cur||!R) return; $('mdlToolModal').classList.remove('show'); importLevel(cur,R.c0,R.r0,R.c1,R.r1); };
    levels().then(L=>{ LV=L; const grp=(W,t)=>{ const g=L.filter(l=>!!l.W===W); return g.length? `<optgroup label="${esc(t)}">`+g.map(l=>`<option value="${esc(l.name)}">${esc(l.name)}${l.label? ' · '+esc(l.label) : ''} — ${l.cols}×${l.rows}${l.zone? ' · '+T('zona','zone')+' '+(l.zone.c1-l.zone.c0+1)+'×'+(l.zone.r1-l.zone.r0+1) : ''}</option>`).join('')+'</optgroup>' : ''; };
      sel.innerHTML=grp(false,T('Mazmorras (salas)','Dungeons (rooms)'))+grp(true,T('Exterior, cuevas, torres… (dibujados de una pieza)','Outdoors, caves, towers… (drawn as one picture)'));
      const pref=L.find(l=>l.name==='dwlvl3')||L[0]; if(pref){ sel.value=pref.name; sel.onchange(); } });
  }
  return { load, dialog, decode, isKey, isPiece, snapObj, dragSnap, drawOverlay, pieces, has, auto, makeMap, randomMap, importLevel, levels, seamOf, depthOf, wmcOf,
    isObj, objImage, prepareObjects, addObjects, pieceMoved, objectsIn, catalog, metaOf, footOf, OBJ, objectsOn:objOn,
    isDoor, setDoorState, objWalls, footprint,
    isModelKey:k=>{ const i=state.files.get(k); return !!(i && i.p2m); }, dropModel, preview, rotate, rotateSel, raiseSel, floorV, objsMoved, dragEnd, label, parsePath,
    get ready(){ return ready; }, PW, PH, keyOf };
})();
if(typeof window!=='undefined') window.POR2=POR2;
if(typeof document!=='undefined' && document.getElementById('btnPor2')){
  $('btnPor2').onclick=()=>POR2.dialog();
  $('por2Input').addEventListener('change',e=>{ POR2.load(e.target.files); e.target.value=''; });
}
