"use strict";
/* ============================================================ NEVERWINTER NIGHTS: ENHANCED EDITION → 2D MAPS
   The game folder is read as it is (nwn/nwn_res.js: its keys and BIFs, the campaigns data/nwm, the premium modules
   data/mod, their haks, ovr and the texts of lang/<language>). 👁 dialog: pick a module and one of its areas, see a
   small picture, choose the options and:
   · «Abrir como mapa nuevo»: a new map whose ground is the area drawn with the BG camera (terrain layer kind
     'nwnground'): orthographic, 48.6°, 40 px per metre (BG size, like the NWN2 renders), sun from the upper left with
     shadows (nwn/nwn_scene.js + nwn/nwn_render.js). The picture is drawn again from the game when the map is opened
     (the map file keeps only which area and which options), so the NWN folder must be loaded to see it.
   · «Guardar PNG»: the same picture as a file.
   This first tool only makes the picture; the search map, walls and doors from the game come later. */
const NWN1=(()=>{
  const T=(es,en)=>state.lang==='en'? en : es;
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const OPT_KEY='gf.nwnopt', OPT_DEF={ppm:40, shadows:true, obj:true, lowWalls:true, northTop:false};
  const opts=()=>{ try{ return {...OPT_DEF, ...JSON.parse(localStorage.getItem(OPT_KEY)||'{}')}; }catch(_e){ return {...OPT_DEF}; } };
  const saveOpts=o=>{ try{ localStorage.setItem(OPT_KEY, JSON.stringify(o)); }catch(_e){} };
  let R=null, ready=false, modNames=new Map(), areaCache=new Map(), queue=Promise.resolve(), curMod=null;
  const EL=48.6*Math.PI/180;

  /* ---------- the game folder: only what is needed is kept (keys, BIFs, modules, haks, override, texts) */
  const KEEP=/(^|\/)(data\/[^\/]+\.(key|bif)|data\/(nwm|mod|hk)\/[^\/]+\.(nwm|mod|hak)|ovr\/[^\/]+\.[a-z0-9]{3}|lang\/[a-z]{2}\/data\/dialog\.tlk)$/i;
  const keep=p=>KEEP.test(String(p).replace(/\\/g,'/'));
  async function load(fileList){
    const files=[...fileList].filter(f=>keep(f.webkitRelativePath||f.name));
    if(!files.some(f=>/(^|\/)data\/nwn_base\.key$/i.test(f.webkitRelativePath||f.name))){
      toast(T('⚠ No encuentro data/nwn_base.key: elige la carpeta de Neverwinter Nights: Enhanced Edition (la que tiene data, lang y ovr)','⚠ No data/nwn_base.key found: pick the Neverwinter Nights: Enhanced Edition folder (the one with data, lang and ovr)'),true); return; }
    toast(T('👁 Leyendo Neverwinter Nights…','👁 Reading Neverwinter Nights…'));
    try{
      const r=NWNResources();
      const info=await r.load(files.map(f=>({path:f.webkitRelativePath||f.name, src:r.fileSrc(f)})), {lang: state.lang==='en'? 'en' : 'es'});
      R=r; ready=true; modNames=new Map(); areaCache=new Map(); curMod=null;
      toast(T(`👁 Neverwinter Nights: ${info.modules} módulos listos`,`👁 Neverwinter Nights: ${info.modules} modules ready`));
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); return; }
    for(const L of (state.map.terrainLayers||[])) if(L.kind==='nwnground' && !L._ready){ L._warned=false; NWN_ensure(L); }
    const md=$('mdlToolModal'); if(md && md.classList.contains('show') && $('nwBody')) dialog();
  }

  /* ---------- modules and areas */
  const modules=()=> R? R.modules : [];
  async function modName(m){
    if(modNames.has(m.file)) return modNames.get(m.file);
    let n=m.file;
    try{ const list=await NWNF.erfIndex(m.src), e=list.find(x=>x.name==='module' && x.type===NWNF.TYPE_ID.ifo);
      if(e){ const ifo=NWNF.parseGff(await m.src.read(e.off,e.size)); n=R.name(ifo.Mod_Name)||m.file; } }catch(_e){}
    modNames.set(m.file,n); return n;
  }
  // one job at a time (opening a module changes where resources come from)
  const job=fn=>{ const p=queue.then(fn,fn); queue=p.catch(()=>{}); return p; };
  async function useModule(file){
    if(curMod===file && R.module) return R.module;
    const i=modules().findIndex(m=>m.file.toLowerCase()===String(file).toLowerCase());
    if(i<0) throw new Error(T(`El módulo ${file} no está en esta carpeta de Neverwinter Nights`,`Module ${file} is not in this Neverwinter Nights folder`));
    const mod=await R.openModule(i); curMod=file; return mod;
  }
  function areas(file){
    if(areaCache.has(file)) return areaCache.get(file);
    const p=job(async()=>{ await useModule(file); return R.areas(); });
    areaCache.set(file,p); p.catch(()=>areaCache.delete(file)); return p;
  }
  // the size of the picture for an area: width = W·10 m, height = H·10 m seen at 48.6°
  const sizeOf=(a,ppm)=>({w:Math.round(a.w*10*ppm), h:Math.round(a.h*10*Math.sin(EL)*ppm)});

  /* ---------- drawing an area */
  function render(file, res, o, extra){
    o={...OPT_DEF, ...(o||{})};
    return job(async()=>{
      await useModule(file);
      const sc=await NWNSCENE.build(R, res, {placeables:o.obj, doors:o.obj, hideFade: o.lowWalls? null : false});
      const r=await NWNRENDER.render(sc, R, {ppm:o.ppm, shadows:o.shadows, northTop:o.northTop, ...(extra||{})});
      r.scene=sc; return r;
    });
  }

  /* ---------- the ground layer ('nwnground') */
  async function ensure(L){
    if(!ready) throw new Error(T('Carga Neverwinter Nights para ver este mapa','Load Neverwinter Nights to see this map'));
    toast(T(`👁 Dibujando ${L.name.replace(/^👁\s*/,'')}…`,`👁 Drawing ${L.name.replace(/^👁\s*/,'')}…`));
    const r=await render(L.module, L.area, L.opt, {bg:'#000000'});
    L._cv=r.canvas; L._ready=true; return 0;
  }
  function toCanvas(L,x0,y0,ow,oh,k){
    const out=document.createElement('canvas'); out.width=ow; out.height=oh;
    if(!L._cv) return out;
    const c=out.getContext('2d'); c.imageSmoothingEnabled=true; c.imageSmoothingQuality= k>1.5? 'medium' : 'high';
    // the part of the picture that falls in the region (the picture starts at the map's 0,0)
    const sx=Math.max(0,x0), sy=Math.max(0,y0), ex=Math.min(L._cv.width, x0+ow*k), ey=Math.min(L._cv.height, y0+oh*k);
    if(ex>sx && ey>sy) c.drawImage(L._cv, sx, sy, ex-sx, ey-sy, (sx-x0)/k, (sy-y0)/k, (ex-sx)/k, (ey-sy)/k);
    return out;
  }
  function serialize(L){ return {kind:'nwnground', id:L.id, name:L.name, module:L.module, area:L.area, opt:{...L.opt}, w:L.w, h:L.h, opacity:L.opacity, visible:L.visible!==false, blend:L.blend||'source-over', locked:!!L.locked}; }
  function deserialize(d){ return {kind:'nwnground', id:d.id, name:d.name, module:d.module, area:d.area, opt:{...OPT_DEF, ...(d.opt||{})}, w:d.w, h:d.h, opacity:d.opacity==null?1:d.opacity, visible:d.visible!==false, blend:d.blend||'source-over', locked:!!d.locked}; }

  /* ---------- an area → a new map */
  async function openArea(file, a, o){
    o={...OPT_DEF, ...(o||{})};
    const md=$('mdlToolModal'); if(md) md.classList.remove('show');
    let r;
    try{
      toast(T(`👁 Dibujando ${a.name}… (puede tardar unos segundos)`,`👁 Drawing ${a.name}… (it may take a few seconds)`));
      r=await render(file, a.res, o, {bg:'#000000', onProgress:t=>toast('👁 '+a.name+' · '+t)});
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); return null; }
    const W=r.w, H=r.h, m=newMap(Math.ceil(W/TILE), Math.ceil(H/TILE));
    m.pxW=W; m.pxH=H; m.source={kind:'nwn', name:'NWN_'+a.res, module:file, area:a.res}; m.bgColor='#000000';
    state.map=m; state.undo.length=0; state.redo.length=0; deselect();
    if(typeof AREA!=='undefined') AREA.load(m,null);
    if(typeof IEAREA!=='undefined') IEAREA.load(m,null);
    const L={id:m.nextTerrId++, kind:'nwnground', name:'👁 '+a.name, module:file, area:a.res, opt:{ppm:o.ppm, shadows:o.shadows, obj:o.obj, lowWalls:o.lowWalls, northTop:o.northTop},
      w:W, h:H, opacity:1, visible:true, blend:'source-over', locked:true, _cv:r.canvas, _ready:true};
    m.terrainLayers.push(L); m.activeTerr=L.id;
    if(typeof AREA!=='undefined'){ const A=AREA.A(), fl=a.flags|0, inside=!!(fl&1), under=!!(fl&2), natural=!!(fl&4);
      Object.assign(A.flags,{outdoor:!inside && !under, daynight:false, weather:!inside && !under, city:!inside && !under && !natural, forest:!inside && natural, dungeon:under, night:false});
      A.rain=0; A.snow=0; A.lightning=0; A.scale=1;
      A.modName=('NWN_'+a.res).replace(/[^A-Za-z0-9_]+/g,'_').slice(0,24); AREA.A(); }
    const em=$('empty'); if(em) em.style.display='none';
    if(typeof GFSTART!=='undefined' && GFSTART.visible) GFSTART.hide();
    compositeTerrain(); renderTerrList(); renderTerrProps();
    fitView(); if(state.mode!=='place') setMode('place');
    renderObjList(); markDirty(); renderMinimap(); updateStatus();
    toast(T(`👁 ${a.name}: ${W}×${H} px · ${r.scene.objects.length} objetos del juego dibujados en el suelo`,`👁 ${a.name}: ${W}×${H} px · ${r.scene.objects.length} game objects drawn on the ground`));
    return m;
  }
  async function savePng(file, a, o){
    try{
      toast(T(`👁 Dibujando ${a.name}…`,`👁 Drawing ${a.name}…`));
      const r=await render(file, a.res, o, {bg:null});
      const blob=await new Promise(ok=>r.canvas.toBlob(ok,'image/png'));
      const url=URL.createObjectURL(blob), el=document.createElement('a'); el.href=url; el.download=`${a.res}.png`;
      document.body.appendChild(el); el.click(); el.remove(); setTimeout(()=>URL.revokeObjectURL(url),4000);
      toast(T(`💾 ${a.res}.png (${r.w}×${r.h} px)`,`💾 ${a.res}.png (${r.w}×${r.h} px)`));
      return r;
    }catch(e){ console.error(e); toast('⚠ '+(e&&e.message||e),true); return null; }
  }

  /* ---------- the dialog */
  let D={file:null, area:null, list:[], prevTok:0};
  async function dialog(){
    const body=mdlModal('👁 Neverwinter Nights → '+T('mapa 2D','2D map'), `<div id="nwBody" class="iex" style="font-size:13.5px"></div>`), box=body.querySelector('#nwBody');
    if(!ready){
      box.innerHTML=`
        <div class="iex-hint">${T('Convierte las áreas de <i>Neverwinter Nights: Enhanced Edition</i> en mapas 2D con la cámara de Baldur\'s Gate (vista desde arriba en diagonal, 40 px por metro, sol y sombras).','Turns the areas of <i>Neverwinter Nights: Enhanced Edition</i> into 2D maps with the Baldur\'s Gate camera (seen from above at an angle, 40 px per metre, sun and shadows).')}</div>
        <div class="iex-card plain"><div class="iex-lab">${T('Elige la carpeta del juego (la que tiene <code>data</code>, <code>lang</code> y <code>ovr</code>). No se copia nada: se lee donde está.','Choose the game folder (the one with <code>data</code>, <code>lang</code> and <code>ovr</code>). Nothing is copied: it is read where it is.')}</div>
          <div class="iex-btns"><button class="iex-btn big" id="nwPick">📁 ${T('Elegir la carpeta de Neverwinter Nights…','Choose the Neverwinter Nights folder…')}</button></div></div>`;
      box.querySelector('#nwPick').onclick=()=>$('nwnInput').click();
      return;
    }
    const o=opts(), mods=modules();
    if(!D.file || !mods.some(m=>m.file===D.file)) D.file=(mods.find(m=>/^chapter1$/i.test(m.file))||mods[0]||{}).file||null;
    box.innerHTML=`
      <div class="iex-hint">${T('Elige un módulo y un área. El dibujo sale con la cámara de BG: lo que ves abajo es una muestra pequeña.','Pick a module and an area. The picture comes out with the BG camera: below is a small sample.')}</div>
      <div class="iex-card plain">
        <div class="iex-row"><label>${T('Módulo','Module')}</label><div class="iex-val"><select class="iex-in" id="nwMod">${mods.map(m=>`<option value="${esc(m.file)}">${esc(m.file)}</option>`).join('')}</select></div></div>
        <div style="display:flex;gap:10px;align-items:stretch;margin-top:8px">
          <select id="nwArea" size="14" class="iex-in" style="width:46%;min-width:220px;height:auto"></select>
          <div style="flex:1;display:flex;flex-direction:column;gap:6px;min-width:0">
            <div id="nwPrevBox" style="flex:1;min-height:220px;max-height:46vh;overflow:auto;border:1px solid #2c333c;border-radius:6px;background:#000;display:flex;align-items:center;justify-content:center"><canvas id="nwPrev" style="display:block;max-width:100%"></canvas></div>
            <div class="iex-ro" id="nwInfo" style="min-height:2.6em"></div>
          </div>
        </div>
      </div>
      <div class="iex-card plain">
        <div class="iex-row"><label>${T('Escala','Scale')}</label><div class="iex-val"><select class="iex-in" id="nwPpm">
          <option value="40">${T('40 px por metro (tamaño BG)','40 px per metre (BG size)')}</option><option value="30">30 px ${T('por metro','per metre')}</option><option value="20">20 px ${T('por metro','per metre')}</option></select></div></div>
        <div class="iex-row"><label></label><div class="iex-val" style="display:flex;flex-wrap:wrap;gap:6px 18px">
          <label style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="nwSh" ${o.shadows?'checked':''}> ${T('Sombras','Shadows')}</label>
          <label style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="nwObj" ${o.obj?'checked':''}> ${T('Muebles y puertas del área','The area\'s furniture and doors')}</label>
          <label style="display:flex;gap:6px;align-items:center;cursor:pointer" title="${esc(T('En interiores, NWN esconde lo alto de las paredes para ver dentro','Indoors, NWN hides the top of the walls to see inside'))}"><input type="checkbox" id="nwLow" ${o.lowWalls?'checked':''}> ${T('Interiores: paredes bajas','Interiors: low walls')}</label>
          <label style="display:flex;gap:6px;align-items:center;cursor:pointer" title="${esc(T('Sin marcar, el dibujo acaba en el borde norte del área, como en BG','Unticked, the picture ends at the north edge of the area, as in BG'))}"><input type="checkbox" id="nwTop" ${o.northTop?'checked':''}> ${T('Ver lo alto del borde norte','Show what rises above the north edge')}</label>
        </div></div>
        <div class="iex-btns"><button class="iex-btn" id="nwOpen" disabled>🗺 ${T('Abrir como mapa nuevo','Open as a new map')}</button><button class="iex-btn" id="nwPng" disabled>💾 ${T('Guardar PNG','Save PNG')}</button></div>
      </div>`;
    const selM=box.querySelector('#nwMod'), selA=box.querySelector('#nwArea'), cv=box.querySelector('#nwPrev'), info=box.querySelector('#nwInfo');
    const ppm=box.querySelector('#nwPpm'), bOpen=box.querySelector('#nwOpen'), bPng=box.querySelector('#nwPng');
    ppm.value=String(o.ppm);
    const cur=()=>({ppm:+ppm.value||40, shadows:box.querySelector('#nwSh').checked, obj:box.querySelector('#nwObj').checked, lowWalls:box.querySelector('#nwLow').checked, northTop:box.querySelector('#nwTop').checked});
    const area=()=>D.list.find(a=>a.res===selA.value)||null;
    const showInfo=()=>{ const a=area(); bOpen.disabled=bPng.disabled=!a; if(!a){ info.textContent=''; return; }
      const s=sizeOf(a,cur().ppm), big=s.w*s.h>60e6;
      info.innerHTML=`<b>${esc(a.name)}</b> · ${a.w}×${a.h} ${T('casillas de NWN','NWN tiles')} · ${esc(a.tileset)} · ${(a.flags&1)? T('interior','interior') : T('exterior','exterior')}<br>${T('Dibujo','Picture')}: ${s.w} × ${s.h} px`
        +(big? ` · <span style="color:#e8b54b">${T('⚠ muy grande: mejor a 30 o 20 px por metro','⚠ very big: better at 30 or 20 px per metre')}</span>` : ''); };
    const preview=async()=>{ const a=area(); showInfo(); if(!a) return; const tok=++D.prevTok; cv.dataset.res='';
      const o2=cur(), k=Math.min(8, 520/(a.w*10));
      try{ const r=await render(D.file, a.res, {...o2, ppm:k}, {bg:'#000000', shadowMax:2048, chunk:1024});
        if(tok!==D.prevTok || !document.body.contains(cv)) return;
        cv.width=r.w; cv.height=r.h; cv.getContext('2d').drawImage(r.canvas,0,0); cv.dataset.res=a.res;
        if(r.missing && r.missing.length) info.innerHTML+=`<br><span style="color:#e8b54b">${T('Faltan texturas','Missing textures')}: ${esc(r.missing.slice(0,6).join(', '))}${r.missing.length>6?'…':''}</span>`;
      }catch(e){ console.error(e); if(tok===D.prevTok) info.innerHTML+=`<br><span style="color:#e06c6c">⚠ ${esc(e&&e.message||e)}</span>`; } };
    const fillAreas=async()=>{
      selA.innerHTML=`<option disabled>${T('Leyendo…','Reading…')}</option>`;
      try{ D.list=(await areas(D.file)).slice().sort((x,y)=>x.name.localeCompare(y.name,undefined,{numeric:true})); }
      catch(e){ console.error(e); D.list=[]; selA.innerHTML=`<option disabled>⚠ ${esc(e&&e.message||e)}</option>`; return; }
      selA.innerHTML=D.list.map(a=>`<option value="${esc(a.res)}">${(a.flags&1)?'🏠':'🌲'} ${esc(a.name)} — ${a.w}×${a.h}</option>`).join('');
      // the last one chosen, else the biggest outdoor area
      const big=D.list.filter(a=>!(a.flags&1)).sort((x,y)=>y.w*y.h-x.w*x.h)[0];
      const pick=D.list.find(a=>a.res===D.area)||big||D.list[0];
      if(pick){ selA.value=pick.res; D.area=pick.res; preview(); } else showInfo();
    };
    selM.value=D.file||''; selM.onchange=()=>{ D.file=selM.value; D.area=null; fillAreas(); };
    selA.onchange=()=>{ D.area=selA.value; preview(); };
    for(const id of ['nwSh','nwObj','nwLow','nwTop']) box.querySelector('#'+id).onchange=()=>{ saveOpts(cur()); preview(); };
    ppm.onchange=()=>{ saveOpts(cur()); showInfo(); };
    bOpen.onclick=()=>{ const a=area(); if(a){ saveOpts(cur()); openArea(D.file, a, cur()); } };
    bPng.onclick=()=>{ const a=area(); if(a){ saveOpts(cur()); savePng(D.file, a, cur()); } };
    fillAreas();
    // module names (read from each module): put in the list as they come
    (async()=>{ for(const m of mods){ const n=await modName(m); const op=[...selM.options].find(x=>x.value===m.file); if(op && n!==m.file) op.textContent=`${n} — ${m.file}`; } })();
  }

  return { load, dialog, render, ensure, toCanvas, serialize, deserialize, openArea, savePng, areas, modules, modName, sizeOf, keep,
    get ready(){ return ready; }, get R(){ return R; }, has:m=>!!(m && m.source && m.source.kind==='nwn'),
    get counts(){ return {modules:modules().length}; } };
})();
// draw the picture of an NWN ground once, then refresh everything that shows it
function NWN_ensure(L){
  if(L._ready || L._pend) return L._pend;
  if(!NWN1.ready){ if(!L._warned){ L._warned=true; toast(state.lang==='en'?'👁 Load Neverwinter Nights (the eye button) to see this map\'s picture':'👁 Carga Neverwinter Nights (botón del ojo) para ver el dibujo de este mapa',true); } return null; }
  L._pend=NWN1.ensure(L).then(miss=>{ L._pend=null; TV.dropLayer(L); compositeTerrain(); renderMinimap(); renderTerrList(); markDirty(); return miss; })
    .catch(e=>{ L._pend=null; L._ready=false; console.error(e); toast('⚠ '+(e&&e.message||e),true); });
  return L._pend;
}
if(typeof window!=='undefined') window.NWN1=NWN1;
if(typeof document!=='undefined' && document.getElementById('btnNwn')){
  $('btnNwn').onclick=()=>NWN1.dialog();
  $('nwnInput').addEventListener('change',e=>{ NWN1.load(e.target.files); e.target.value=''; });
}
