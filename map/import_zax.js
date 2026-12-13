"use strict";
/* ============================================================ IMPORT .zax (original Lionheart maps)
   A .zax is the text dump of a CLayerSaveData (see map/zax_parser.js):
     · Width / Height ............ real map size in px (no 128-px rounding, no IE cap)
     · Plasma Ground ............. ground: textures + selector/light vertex grids (terrain/lh_ground.js)
     · Tree List › Level Part .... every placed object: Model=<path under Cache/Models>, Position X/Y
   Placement = the engine's: the entity shows its "Cur Sequence" (objects/mdl_seq.js); the frame's
   top-left = Position − stored hotspot, raised by "Rendering Height" (torches on walls, pots on
   boxes, chimney smoke: anchored on the ground for sorting, drawn higher). Draw order: sequences
   marked "Render On Ground" first (decals, rugs, floor traps), then everything else by
   Position Y + the sequence's "Sorting Y Offset" (painter's), file order on ties. */
Object.assign(T.es,{
  z_title:'📜 Importar mapa original (.zax)', z_pick:'Elegir archivo .zax…', z_filter:'Filtrar mapas…',
  z_nolist:'No hay mapas en la carpeta cargada. Selecciona la carpeta <code>Data</code> completa (contiene <code>Levels</code> y <code>Cache</code>) o elige un .zax suelto.',
  z_opts:'Qué importar', z_o_ground:'Suelo (texturas + luz del mapa)', z_o_polys:'Polígonos de suelo (agua, suelos, sombras)',
  z_o_env:'Escenario (Environments)', z_o_fx:'Efectos especiales (fuego, humo…)', z_o_ed:'Marcadores del editor (spawns, triggers…)', z_o_hidden:'Incluir objetos ocultos (Visible=0)',
  z_loaded:'Mapa {name} · {w}×{h} px · {n} objetos · {t} texturas de suelo', z_models_only:'{n} objetos colocados (carga la carpeta Data para ver las imágenes)',
  z_bad:'No parece un .zax válido (falta Width/Height)', z_loading:'Cargando mapa .zax…', z_anchoring:'Colocando modelos… {d}/{n}',
  z_missing:'Faltan {n} archivos del mapa (texturas o modelos) en la carpeta cargada', z_noPaint:'El suelo importado no se pinta: añade una capa de terreno encima (➕)',
  z_groundTip:'Suelo original de Lionheart · {n} texturas · Blending {b}{m}', g_env:'Escenario', g_fx:'Efectos', g_ed:'Marcadores',
  p_newHint:'(sin límite · BG2 EE admite hasta 40 × 30)',
  cred_lmt_role:'Formato .zax y convención de hotspot',
  cred_lmt_desc:'Su documentación del formato de mapas (.zax, CPlasmaTileMap, hotspot de los sprites) sirvió de punto de partida; el suelo se rehízo desde el ejecutable y se verificó bit a bit contra su propio código.',
});
Object.assign(T.en,{
  z_title:'📜 Import original map (.zax)', z_pick:'Choose a .zax file…', z_filter:'Filter maps…',
  z_nolist:'No maps in the loaded folder. Select the whole <code>Data</code> folder (it holds <code>Levels</code> and <code>Cache</code>) or pick a loose .zax.',
  z_opts:'What to import', z_o_ground:'Ground (textures + map lighting)', z_o_polys:'Ground polygons (water, floors, shadows)',
  z_o_env:'Scenery (Environments)', z_o_fx:'Special effects (fire, smoke…)', z_o_ed:'Editor markers (spawns, triggers…)', z_o_hidden:'Include hidden objects (Visible=0)',
  z_loaded:'Map {name} · {w}×{h} px · {n} objects · {t} ground textures', z_models_only:'{n} objects placed (load the Data folder to see the images)',
  z_bad:'Not a valid .zax (missing Width/Height)', z_loading:'Loading .zax map…', z_anchoring:'Placing models… {d}/{n}',
  z_missing:'{n} map files (textures or models) are missing from the loaded folder', z_noPaint:'The imported ground is not paintable: add a terrain layer on top (➕)',
  z_groundTip:'Original Lionheart ground · {n} textures · Blending {b}{m}', g_env:'Scenery', g_fx:'Effects', g_ed:'Markers',
  p_newHint:'(no limit · BG2 EE takes up to 40 × 30)',
  cred_lmt_role:'.zax format and hotspot convention',
  cred_lmt_desc:'Their map-format documentation (.zax, CPlasmaTileMap, sprite hotspots) was the starting point; the ground was then rebuilt from the executable and verified bit-for-bit against its own code.',
});

const zaxTexKey   = p => 'Cache\\Textures\\' + p.replace(/\//g,'\\') + '.frm16';
const zaxModelKey = p => 'Cache\\Models\\'   + p.replace(/\//g,'\\') + '.mdl16';
// "Animated Texture" names a sequence ("Sewage Water", "Force Field"): found by file name in the loaded Data
function zaxAnimKey(name){
  const want=String(name).toLowerCase().split('/').pop(); let best=null;
  for(const [k,info] of state.files){ const m=/([^\\/]+)\.(seq16|mdl16|frm16)$/i.exec(k); if(!m || m[1].toLowerCase()!==want) continue;
    const score=(/animated/i.test(k)?2:0)+(/\.seq16$/i.test(k)?1:0); if(!best || score>best.s) best={k,s:score}; }
  return best? best.k : 'Cache\\Animated Textures\\'+String(name).replace(/\//g,'\\')+'.seq16';
}
let _normIdx=null, _normIdxFor=null;
function resolveKey(key){
  if(state.files.has(key)) return key;
  if(_normIdxFor!==state.files || !_normIdx || _normIdx.size!==state.files.size){ _normIdx=new Map(); for(const k of state.files.keys()) _normIdx.set(norm(k),k); _normIdxFor=state.files; }
  return _normIdx.get(norm(key)) || key;                // keep the path even if Data is not loaded yet
}

/* ---------- dialog: maps found in the loaded Data folder + options */
const ZAX_OPT_DEF={ground:true, polys:true, env:true, fx:false, ed:false, hidden:false};
function zaxOpts(){ try{ return {...ZAX_OPT_DEF, ...JSON.parse(localStorage.getItem('gf.zaxopts')||'{}')}; }catch(_e){ return {...ZAX_OPT_DEF}; } }
function saveZaxOpts(o){ try{ localStorage.setItem('gf.zaxopts', JSON.stringify(o)); }catch(_e){} }
$('btnZax').onclick=()=>{
  const o=zaxOpts(), list=state.zaxFiles?[...state.zaxFiles.keys()].sort((a,b)=>a.localeCompare(b)):[];
  const chk=(k,lbl)=>`<label style="display:flex;gap:8px;align-items:center;padding:3px 0;cursor:pointer"><input type="checkbox" data-zo="${k}" ${o[k]?'checked':''} style="accent-color:var(--gold)"> ${t(lbl)}</label>`;
  const body=mdlModal(t('z_title'), `
    <div style="display:grid;grid-template-columns:minmax(0,1fr) 250px;gap:18px;min-height:0">
      <div style="display:flex;flex-direction:column;gap:8px;min-width:0">
        <div style="display:flex;gap:8px">
          <input id="zaxFilter" type="text" placeholder="${t('z_filter')}" style="flex:1;background:var(--panel2);border:1px solid var(--line);border-radius:6px;padding:7px 10px;color:var(--ink)">
          <button class="tb-btn" id="zaxPick">📂 ${t('z_pick')}</button>
        </div>
        <div id="zaxList" style="height:min(52vh,460px);overflow:auto;border:1px solid var(--line);border-radius:6px;background:#0e1115;padding:4px"></div>
      </div>
      <div><div style="color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.6px;margin-bottom:6px">${t('z_opts')}</div>
        ${chk('ground','z_o_ground')}${chk('polys','z_o_polys')}${chk('env','z_o_env')}${chk('fx','z_o_fx')}${chk('ed','z_o_ed')}${chk('hidden','z_o_hidden')}
        <button class="tb-btn" id="zaxRep" style="margin-top:14px;width:100%">${t('zr_btn')}</button>
      </div>
    </div>`);
  const read=()=>{ const r={}; body.querySelectorAll('[data-zo]').forEach(c=>r[c.dataset.zo]=c.checked); saveZaxOpts(r); return r; };
  body.querySelectorAll('[data-zo]').forEach(c=>c.onchange=read);
  $('zaxPick').onclick=()=>$('zaxInput').click();
  $('zaxRep').onclick=()=>showZaxReport();
  const box=$('zaxList');
  const paint=()=>{
    const q=($('zaxFilter').value||'').toLowerCase(); box.innerHTML='';
    if(!list.length){ box.innerHTML=`<div style="color:var(--muted);padding:18px;line-height:1.6">${t('z_nolist')}</div>`; return; }
    let lastDir=null;
    for(const k of list){ if(q && !k.toLowerCase().includes(q)) continue;
      const i=k.lastIndexOf('/'), dir=i>=0?k.slice(0,i):'', nm=i>=0?k.slice(i+1):k;
      if(dir!==lastDir){ const h=document.createElement('div'); h.textContent='📁 '+(dir||'Levels'); h.style.cssText='color:var(--gold);font-size:11px;padding:8px 8px 3px;font-weight:600'; box.appendChild(h); lastDir=dir; }
      const r=document.createElement('div'); r.className='vtf'; r.textContent='🗺 '+nm; r.style.paddingLeft='18px';
      r.onclick=()=>{ const f=state.zaxFiles.get(k); const opts=read(); $('mdlToolModal').classList.remove('show');
        f.arrayBuffer().then(b=>importZax(LHZ.latin1(new Uint8Array(b)), k, opts)); };
      box.appendChild(r);
    }
  };
  $('zaxFilter').oninput=paint; paint(); setTimeout(()=>$('zaxFilter').focus(),30);
};
$('zaxInput').addEventListener('change', e=>{
  const f=e.target.files[0]; if(!f) return; e.target.value='';
  const opts=zaxOpts(); const m=$('mdlToolModal'); if(m) m.classList.remove('show');
  f.arrayBuffer().then(b=>importZax(LHZ.latin1(new Uint8Array(b)), f.name.replace(/\.zax$/i,''), opts));
});

/* ---------- import */
function zaxCategory(model){
  const top=model.split('/')[0].toLowerCase();
  return top==='environments'?'env' : top==='special effects'?'fx' : top==='editor'?'ed' : null;
}
// does a parsed part hold an object of this type anywhere inside (e.g. a CDoorAI in its Activity)?
function zaxHas(node, type){
  if(!node || !node.f) return false;
  for(const kv of node.f){ const v=kv[1]; if(v && typeof v==='object'){ if(v.type===type || zaxHas(v,type)) return true; } }
  return false;
}
function importZax(text, name, opts){
  const R=zaxRepStart(name||'?');
  try{ importZax_(text, name, opts, R); }
  catch(err){ console.error('[zax]',err); zaxLog('Importación: '+(err&&err.stack||err)); toast(t('zr_fail',{m:err&&err.message||err}), true); showZaxReport(); }
}
function importZax_(text, name, opts, R){
  opts=opts||zaxOpts();
  let root; try{ root=LHZ.parse(text); }catch(e){ zaxLog('El .zax no se pudo leer: '+(e&&e.message||e)); toast(t('z_bad'), true); return; }
  const W=Math.round(LHZ.num(LHZ.get(root,'Width'),0)), H=Math.round(LHZ.num(LHZ.get(root,'Height'),0));
  if(!(W>0&&H>0)){ zaxLog('Falta Width/Height'); toast(t('z_bad'), true); return; }
  R.w=W; R.h=H;
  toast(t('z_loading'));
  const map=newMap(Math.ceil(W/TILE), Math.ceil(H/TILE));
  map.pxW=W; map.pxH=H; map.source={name:(name||'').split('/').pop(), path:name, kind:'zax'};
  // ---- level parts
  const tree=LHZ.get(root,'Tree List'), parts=LHZ.isNode(tree)? LHZ.all(tree,'Level Part').filter(LHZ.isNode) : [];
  const placed=[], polys=[], lhPolys=[], lhSpawns=[];
  R.parts=parts.length;
  parts.forEach((p,i)=>{ try{
    if(p.type==='CRenderablePolygon'){ if(opts.polys){ const P=LHG.polyFromPart(p, n=>resolveKey(zaxTexKey(n)), zaxAnimKey); if(P){ polys.push(P); R.polyTypes[P.type]=(R.polyTypes[P.type]||0)+1; } } return; }
    // free polygons: «Collideable=1» blocks walking (walls, cliffs, buildings); the others are triggers
    // (e.g. «transition poly to …» = exit to another map). Kept for the area mode.
    if(p.type==='CFreeRangePoly'){ const raw=String(LHZ.get(p,'Polygon')||'').split(',').map(parseFloat).filter(Number.isFinite);
      if(raw.length>=6) lhPolys.push({name:String(LHZ.get(p,'Name')||''), coll:LHZ.get(p,'Collideable')==='1', vis:LHZ.get(p,'Visible')!=='0', pts:raw.slice(0,raw.length&~1)});
      return; }
    const model=LHZ.get(p,'Model'); if(typeof model!=='string' || !model) return;
    // spawn points («Start Here», «From Camp»…) = where the party arrives → BG entrances (kept for the area mode)
    if(/^Editor\/Spawn Point/i.test(model)){ const sx=LHZ.num(LHZ.get(p,'Position X'),NaN), sy=LHZ.num(LHZ.get(p,'Position Y'),NaN);
      if(Number.isFinite(sx) && Number.isFinite(sy)) lhSpawns.push({name:String(LHZ.get(p,'Name')||'').trim(), x:sx, y:sy}); }
    const cat=zaxCategory(model); if(!cat || !opts[cat]) return;
    const px=LHZ.num(LHZ.get(p,'Position X'),NaN), py=LHZ.num(LHZ.get(p,'Position Y'),NaN); if(!Number.isFinite(px)||!Number.isFinite(py)) return;
    const vis=LHZ.get(p,'Visible')!=='0'; if(!vis && !opts.hidden) return;
    let rh=LHZ.num(LHZ.get(p,'Rendering Height Float'),NaN); if(!Number.isFinite(rh)) rh=LHZ.num(LHZ.get(p,'Rendering Height'),0);
    const seq=String(LHZ.get(p,'Cur Sequence')||'').trim()||null;
    placed.push({model, cat, px, py, vis, i, rh, seq, coll:LHZ.get(p,'Collideable')==='1', door:zaxHas(p,'CDoorAI')});
  }catch(err){ zaxLog(`Parte ${i} (${p.type||'?'}): ${err&&err.message||err}`); } });
  R.polys=polys.length; R.objects=placed.length; map.lhPolys=lhPolys; map.lhSpawns=lhSpawns;
  placed.sort((a,b)=>a.py-b.py || a.i-b.i);                      // provisional order until the sequences are known
  const gid={};
  for(const [cat,lbl] of [['env','g_env'],['fx','g_fx'],['ed','g_ed']]) if(placed.some(o=>o.cat===cat)){
    gid[cat]=map.nextGroupId++; map.groups.push({id:gid[cat], name:t(lbl), collapsed:true, visible:true}); }
  for(const o of placed){
    map.objects.push({ id:map.nextId++, path:resolveKey(zaxModelKey(o.model)), x:Math.round(o.px)-64, y:Math.round(o.py-o.rh)-64, w:128, h:128,
      ax:o.px, ay:o.py, anchored:false, visible:o.vis, groupId:gid[o.cat]??null, flipH:false, flipV:false, cat:o.cat,
      seq:o.seq, rh:o.rh, zi:o.i, sortY:o.py, ground:false, coll:o.coll, door:o.door });
  }
  // ---- ground
  let G=null;
  if(opts.ground){ try{ G=LHG.fromZax(root,{texKey:n=>resolveKey(zaxTexKey(n)), name:t('z_o_ground').split(' (')[0]}); }catch(err){ G=null; zaxLog('Suelo: '+(err&&err.message||err)); }
    if(G){ G.id=map.nextTerrId++; G.polys=polys; G._rendered=null; map.terrainLayers.push(G); map.activeTerr=G.id; } }
  // ---- swap in
  for(const L of state.map.terrainLayers) if(L.kind==='lhground') TV.dropLayer(L);
  state.map=map; state.undo.length=0; state.redo.length=0; deselect();
  $('empty').style.display='none';
  try{ if(G) renderTerrLayer(G); }catch(err){ zaxLog('Suelo (dibujo): '+(err&&err.message||err)); }
  compositeTerrain(); renderTerrList(); fitView(); renderObjList(); markDirty(); renderMinimap(); updateStatus();
  R.tParse=performance.now()-R.t0;
  const nTex=G?G.texKeys.length:0;
  if(!state.files.size){ toast(t('z_models_only',{n:map.objects.length}), true); return; }
  toast(t('z_loaded',{name:map.source.name, w:W, h:H, n:map.objects.length, t:nTex}));
  const tA=performance.now();
  anchorZaxObjects().catch(err=>{ console.error('[zax]',err); zaxLog('Colocación: '+(err&&err.stack||err)); }).then(()=>{
    if(state.map!==map) return;
    R.tAnchor=performance.now()-tA; R.done=true;
    const c=zaxReportCount();
    if(c.hard){ toast(t('zr_warn',{n:c.warn}), true); showZaxReport(); }
    else if(reportZaxMissing()){ /* toast already says what is missing */ }
    else if(c.warn) toast(t('zr_warn',{n:c.warn}), true);
    else toast(t('z_loaded',{name:map.source.name, w:W, h:H, n:map.objects.length, t:nTex}));
  });
}

/* ---------- place every imported object on its real hotspot once its MDL16 is decoded */
async function anchorZaxObjects(){
  const m=state.map, todo=m.objects.filter(o=>o.ax!=null && !o.anchored);
  if(!todo.length || !state.files.size) return;
  const byKey=new Map(); for(const o of todo){ if(!byKey.has(o.path)) byKey.set(o.path,[]); byKey.get(o.path).push(o); }
  const keys=[...byKey.keys()]; let done=0, last=0;
  const R=ZAXREP.cur;
  const one=async key=>{
    let e=null; try{ e=await ensureMdl(key); }catch(_e){ e=null; }
    if(state.map!==m) return;
    for(const o of byKey.get(key)){ try{
      const S= e ? mdlSprite(key, o.seq) : null, f=S && S.main, q=S && S.seq;
      let dx=0, dy=0, keepBox=false;
      if(o._legacy && e && e.frames[0]){ const f0=e.frames[0];                     // v≤6 anchor = most opaque frame
        dx=o.x-Math.round(o.ax+(f0.posX||0)); dy=o.y-Math.round(o.ay+(f0.posY||0)); keepBox= o.w!==f0.width || o.h!==f0.height; }
      if(f){ if(!keepBox){ o.w=f.width; o.h=f.height; } o.x=Math.round(o.ax+(f.posX||0))+dx; o.y=Math.round(o.ay+(f.posY||0)-(o.rh||0))+dy; }
      delete o._legacy;
      o.sortY=o.ay+(e&&e.sortY||0)+(q&&q.sortY||0); o.ground=!!(q&&q.onGround);   // position + model sort + sequence sort
      if(q&&q.editorOnly){ o.edOnly=true; o.visible=false; }          // editor-only sequences are not drawn by the game
      if(R && e && state.files.has(key)){
        if(!f) R.noImg.add(key);
        if(o.seq && q && q.name.trim().toLowerCase()!==o.seq.toLowerCase()){ const mk=key+'|'+o.seq, v=R.seqMiss.get(mk); if(v) v.n++; else R.seqMiss.set(mk,{want:o.seq, got:q.name, n:1}); }
      }
    }catch(err){ mdlIssue(key,'colocación: '+(err&&err.message||err)); }
      o.anchored=true;
    }
    done++; const now=performance.now(); if(now-last>250){ last=now; markDirty(); toast(t('z_anchoring',{d:done,n:keys.length})); }
  };
  for(let i=0;i<keys.length;i+=12){ await Promise.all(keys.slice(i,i+12).map(one)); await new Promise(r=>setTimeout(r,0)); }
  if(state.map!==m) return;
  sortZaxObjects(m);
  markDirty(); renderMinimap(); renderObjList();
}
// Saves before v9 stored the sort position without the model's own sort offset: recompute it
// (positions untouched, so manual moves are kept) and re-sort.
async function zaxResort(m){
  const imp=m.objects.filter(o=>o.ax!=null && o.anchored && isMdlKey(o.path)); if(!imp.length) return;
  await Promise.all([...new Set(imp.map(o=>o.path))].map(k=>ensureMdl(k).catch(()=>null)));
  if(state.map!==m) return;
  for(const o of imp){ const e=mdlData.get(o.path), S=e && mdlSprite(o.path,o.seq), q=S&&S.seq;
    o.sortY=o.ay+(e&&e.sortY||0)+(q&&q.sortY||0); }
  sortZaxObjects(m); markDirty(); renderObjList();
}
// the engine's draw order: "Render On Ground" sequences first, then Position Y + model + sequence offset
function sortZaxObjects(m){
  const imp=m.objects.filter(o=>o.zi!=null), rest=m.objects.filter(o=>o.zi==null);
  imp.sort((a,b)=>(a.ground===b.ground?0:a.ground?-1:1) || (a.sortY??a.ay)-(b.sortY??b.ay) || a.zi-b.zi);
  m.objects=[...imp,...rest];
}
function reportZaxMissing(){
  const m=state.map; let miss=0;
  for(const L of m.terrainLayers) if(L.kind==='lhground') miss+=L.texKeys.filter(k=>!state.files.has(k)).length;
  const seen=new Set(); for(const o of m.objects) if(o.ax!=null && !seen.has(o.path)){ seen.add(o.path); if(!state.files.has(o.path)) miss++; }
  if(miss) toast(t('z_missing',{n:miss}), true);
  return miss;
}
// Data folder loaded AFTER the .zax: resolve paths again, reload ground textures, place models
function zaxRelink(){
  const m=state.map; let any=false;
  for(const o of m.objects) if(o.ax!=null){ const k=resolveKey(o.path); if(k!==o.path){ o.path=k; o.anchored=false; } if(!o.anchored) any=true; }
  for(const L of m.terrainLayers) if(L.kind==='lhground'){
    L.texKeys=L.texKeys.map(resolveKey); for(const P of L.polys) if(P.texKey) P.texKey=resolveKey(P.texKey);
    L._tex=null; L._loading=null; TV.dropLayer(L); LHG_ensure(L);
  }
  if(any) anchorZaxObjects().then(()=>reportZaxMissing());
  renderObjList();
}

// frame the whole map in view
function fitView(){
  const mapW=mapPxW(), mapH=mapPxH();
  const W=cv.clientWidth||800, H=cv.clientHeight||600;
  cam.zoom=Math.max(0.05, Math.min(1, Math.min(W/mapW, H/mapH)*0.95));
  cam.x = -(W/cam.zoom - mapW)/2;
  cam.y = -(H/cam.zoom - mapH)/2;
}
