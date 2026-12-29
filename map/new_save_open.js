"use strict";
/* ============================================================ NEW / SAVE / OPEN */
$('btnNew').onclick=()=>{
  // no size cap: BG2 EE areas go up to 40 × 30 tiles, but Lionheart maps are much bigger
  const v=prompt(t('p_new')+'  '+t('p_newHint'), `${state.map.gridW} x ${state.map.gridH}`); if(!v) return;
  const mt=v.match(/(\d+)\s*[x×]\s*(\d+)/i); if(!mt){ toast(t('t_badSize'), true); return; }
  const gw=Math.max(1,Math.min(512,+mt[1])), gh=Math.max(1,Math.min(512,+mt[2]));
  state.map=newMap(gw,gh); state.undo.length=0; state.redo.length=0; deselect();
  if(typeof AREA!=='undefined') AREA.load(state.map,null);
  if(typeof IEAREA!=='undefined') IEAREA.load(state.map,null);
  compositeTerrain(); renderTerrList(); renderTerrProps();
  cam.x=-200; cam.y=-120; cam.zoom=0.5; renderObjList(); markDirty(); renderMinimap(); updateStatus(); toast(t('t_newMap',{w:gw,h:gh}));
};
function serializeMap(){
  const m=state.map;
  return { format:'lionheart-map', version:9, tileSize:TILE, gridW:m.gridW, gridH:m.gridH,
    pxW:m.pxW||null, pxH:m.pxH||null, source:m.source||null, bgColor:m.bgColor||'#000000', develop:m.develop||null, ...(m.shade===false? {shade:false} : {}), ...(m.lighting? {lighting:m.lighting} : {}),
    maskScale:maskScaleFor(m),
    terrainLayers:m.terrainLayers.map(L=> L.type==='curb' ? CURB.serialize(L) : L.kind==='lhground' ? LHG.serialize(L) : L.kind==='ietiles' ? IETILES.serialize(L) : L.kind==='toeeground' ? TOEE.serialize(L) : L.kind==='nwnground' ? NWN1.serialize(L)
      : ({ id:L.id, type:L.type||'texture', name:L.name, visible:L.visible!==false, locked:!!L.locked, opacity:(L.opacity==null?1:L.opacity), blend:L.blend||'source-over',
           texKey:L.texKey||null, tex:L.tex||null, adj:L.adj||null, ...(L.over? {over:true} : {}), color:L.color||null, mask:L.mask?L.mask.serialize():'full' })),
    activeTerr:m.activeTerr, nextTerrId:m.nextTerrId,
    objects:m.objects.map(o=>{ const r={path:o.path,x:o.x,y:o.y,w:o.w,h:o.h,visible:o.visible!==false,groupId:o.groupId??null,flipH:!!o.flipH,flipV:!!o.flipV};
      if(o.ax!=null){ r.ax=o.ax; r.ay=o.ay; r.anchored=!!o.anchored; } if(o.cat) r.cat=o.cat;
      for(const k of ['seq','rh','zi','sortY','zo','ground','edOnly','coll','door','ns']) if(o[k]!=null) r[k]=o[k];
      if(o.fx) r.fx={...o.fx};                                   // its light and colour (v14.1)
      return r; }),
    groups:m.groups.map(g=>({id:g.id,name:g.name,collapsed:!!g.collapsed,visible:g.visible!==false})),
    nextGroupId:m.nextGroupId, lhPolys:m.lhPolys||null, lhSpawns:m.lhSpawns||null, p2o:m.p2o||null,
    nwnStyles:(typeof NWNSTYLE!=='undefined'? NWNSTYLE.forMap(m) : (m.nwnStyles||null)),   // the NWN texture styles it uses (v12.5)
    area:(typeof AREA!=='undefined'? AREA.serialize(m) : (m.area||null)),
    ie:(typeof IEAREA!=='undefined'? IEAREA.serialize(m) : (m.ie||null)) };
}
$('btnSave').onclick=()=>{
  toast(t('t_saving'));
  const data=serializeMap();
  const blob=new Blob([JSON.stringify(data,null,1)],{type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=(state.map.source&&state.map.source.name? state.map.source.name.replace(/[^\w\- ]+/g,'_') : 'mapa')+'.json'; a.click(); URL.revokeObjectURL(a.href);
  toast(t('t_saved'));
};
$('btnOpen').onclick=()=>$('mapInput').click();
$('mapInput').addEventListener('change', e=>{
  const f=e.target.files[0]; if(!f) return;
  const rd=new FileReader(); rd.onload=()=>{ try{ loadMap(JSON.parse(rd.result)); }catch(err){ toast(t('t_badJson'), true); } };
  rd.readAsText(f); e.target.value='';
});
function loadMap(d){
  if(d.format!=='lionheart-map'){ toast(t('t_notMap'), true); return; }
  if(d.nwnStyles && typeof NWNSTYLE!=='undefined') NWNSTYLE.adopt(d.nwnStyles);           // its NWN texture styles join the library
  setTimeout(()=>{ if(typeof GFSTART!=='undefined' && GFSTART.forMap) GFSTART.forMap(state.map); }, 0);   // load only the games this map uses
  const gw=d.gridW, gh=d.gridH, m=newMap(gw,gh); m.tileSize=d.tileSize||TILE;
  if(d.pxW) m.pxW=d.pxW; if(d.pxH) m.pxH=d.pxH; if(d.source) m.source=d.source;
  let missing=0;
  const resolve=p=>{ if(p==null)return null; if(state.files.has(p))return p;
    const target=norm(p); for(const k of state.files.keys()) if(norm(k)===target) return k; missing++; return p; };
  if(d.terrain) for(let r=0;r<gh;r++) for(let c=0;c<gw;c++){ m.terrain[r][c]=resolve((d.terrain[r]||[])[c]??null); }
  let id=1; for(const o of (d.objects||[])){ const n={id:id++,path:resolve(o.path),x:o.x,y:o.y,w:o.w||128,h:o.h||128,visible:o.visible!==false,groupId:o.groupId??null,flipH:!!o.flipH,flipV:!!o.flipV};
    // saves up to v7 could keep an old frame "layer" (keys «,» «.»): dropped, the object shows the real model again
    if(o.layer!=null) n._oldLayer=true;
    if(o.ax!=null){ n.ax=o.ax; n.ay=o.ay; n.anchored=!!o.anchored; } if(o.cat) n.cat=o.cat;
    for(const k of ['seq','rh','zi','sortY','zo','ground','edOnly','coll','door','ns']) if(o[k]!=null) n[k]=o[k];
    const fx=OLIT.norm(o.fx); if(fx) n.fx=fx;
    // saves before v7 anchored imported objects on the most opaque frame of the WHOLE file: re-anchor
    // them on their sequence, keeping any manual move (the offset from the old anchor is preserved)
    if(n.ax!=null && (d.version||0)<7){ n._legacy=true; n.anchored=false; if(n.zi==null) n.zi=id; }
    m.objects.push(n); }
  m.groups=(d.groups||[]).map(g=>({id:g.id,name:g.name||'Carpeta',collapsed:!!g.collapsed,visible:g.visible!==false}));
  m.nextGroupId=d.nextGroupId||(m.groups.reduce((mx,g)=>Math.max(mx,g.id),0)+1);
  m.lhPolys=Array.isArray(d.lhPolys)? d.lhPolys : null;
  m.lhSpawns=Array.isArray(d.lhSpawns)? d.lhSpawns : null;
  if(d.p2o && Number.isFinite(+d.p2o.x)) m.p2o={x:+d.p2o.x, y:+d.p2o.y};                 // a map cut by «Recortar»: where the Pool of Radiance grid starts
  m.nextId=id; state.map=m; state.undo.length=0; state.redo.length=0; deselect();
  // ---- terrain layers ----
  m.terrainLayers=[]; m.nextTerrId=d.nextTerrId||1; m.activeTerr=d.activeTerr??null;
  if(d.shade===false) m.shade=false; if(d.lighting && d.lighting.C) m.lighting=d.lighting;
  m.bgColor=d.bgColor || '#000000'; m.develop=d.develop||null; if(d.maskScale) m.maskScale=d.maskScale;
  if(d.terrainLayers && d.terrainLayers.length){
    let pending=d.terrainLayers.length;
    const done=()=>{ if(--pending<=0 && state.map===m){ compositeTerrain(); markDirty(); renderMinimap(); renderTerrList(); } };
    for(const sl of d.terrainLayers){
      if(sl.type==='curb'){ m.terrainLayers.push(CURB.deserialize(sl)); done(); continue; }
      if(sl.kind==='lhground'){ const G=LHG.deserialize(sl, resolve); m.terrainLayers.push(G); LHG_ensure(G).then(done); continue; }
      if(sl.kind==='ietiles'){ const G=IETILES.deserialize(sl); m.terrainLayers.push(G); done(); continue; }
      if(sl.kind==='nwnground'){ const G=NWN1.deserialize(sl); m.terrainLayers.push(G); done(); continue; }          // picture drawn again from the NWN folder (NWN_ensure on first draw)
      if(sl.kind==='toeeground'){ const G=TOEE.deserialize(sl); m.terrainLayers.push(G); done(); continue; }       // squares come from the ToEE folder (TOEE_ensure on first draw)        // tiles come from the game folder (IET_ensure on first draw)
      // v6 layer, or v4/v5 texture layer (low-res white×alpha mask → upscaled into the full-resolution mask)
      const L={ id:sl.id, type:sl.type||'texture', texKey:resolve(sl.texKey), name:sl.name||texLabel(sl.texKey), visible:sl.visible!==false, locked:!!sl.locked,
        opacity:(sl.opacity==null?1:sl.opacity), blend:sl.blend||'source-over', tex:{...TEX0,...(sl.tex||{})}, adj:{...ADJ0,...(sl.adj||{})}, color:sl.color||'#6b5a3e', mask:TiledMask.forMap(m) };
      if(L.type==='color') L.texKey=null; if(sl.over) L.over=true;
      m.terrainLayers.push(L);
      if(sl.mask && typeof sl.mask==='object' && sl.mask.raw){ L.mask.fromRaw(sl.mask); done(); }      // from an autosave (ui/document.js)
      else if(sl.mask==='full' || sl.mask==null && (d.version||0)>=6) { L.mask.fill(255); done(); }
      else if(sl.mask==='empty' || !sl.mask) done();
      else { const img=new Image(); img.onload=()=>{ L.mask.fromImage(img); L.mask.compact(); done(); }; img.onerror=done; img.src=sl.mask; }
      if(L.texKey) getImage(L.texKey);
    }
  } else if(d.terrain){ gridToLayers(m, d.terrain, resolve); rebuildAllTerr(); }
  if(typeof AREA!=='undefined') AREA.load(m, d.area||null); else m.area=d.area||null;
  if(typeof IEAREA!=='undefined') IEAREA.load(m, d.ie||null); else m.ie=d.ie||null;
  if(m.activeTerr==null && m.terrainLayers.length) m.activeTerr=m.terrainLayers[m.terrainLayers.length-1].id;
  if(m.nextTerrId<=1) m.nextTerrId=m.terrainLayers.reduce((mx,L)=>Math.max(mx,L.id),0)+1;
  renderTerrList();
  $('empty').style.display='none'; renderObjList(); markDirty(); renderMinimap();
  if(m.objects.some(o=>o.ax!=null && !o.anchored)) anchorZaxObjects();
  if(m.objects.some(o=>o._oldLayer)) mdlFixLegacyLayers(m);
  if((d.version||0)<9 && (d.version||0)>=7 && m.objects.some(o=>o.ax!=null && o.anchored)) zaxResort(m);
  toast(missing? t('t_mapLoadedMiss',{n:missing}) : t('t_mapLoaded'), missing>0);
}

