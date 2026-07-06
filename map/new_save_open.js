"use strict";
/* ============================================================ NEW / SAVE / OPEN */
$('btnNew').onclick=()=>{
  const v=prompt(t('p_new')+'  (máx 40 × 30 — límite de BG2 EE)', `${Math.min(40,state.map.gridW)} x ${Math.min(30,state.map.gridH)}`); if(!v) return;
  const mt=v.match(/(\d+)\s*[x×]\s*(\d+)/i); if(!mt){ toast(t('t_badSize'), true); return; }
  const gw=Math.max(1,Math.min(40,+mt[1])), gh=Math.max(1,Math.min(30,+mt[2]));
  state.map=newMap(gw,gh); state.undo.length=0; state.redo.length=0; deselect();
  cam.x=-200; cam.y=-120; cam.zoom=0.5; renderObjList(); markDirty(); renderMinimap(); toast(t('t_newMap',{w:gw,h:gh}));
};
$('btnSave').onclick=()=>{
  const data={ format:'lionheart-map', version:4, tileSize:TILE, gridW:state.map.gridW, gridH:state.map.gridH,
    terrainLayers:state.map.terrainLayers.map(L=>({ id:L.id, texKey:L.texKey, name:L.name, opacity:(L.opacity==null?1:L.opacity), visible:L.visible!==false, mask:L._mask.toDataURL() })),
    activeTerr:state.map.activeTerr, nextTerrId:state.map.nextTerrId,
    objects:state.map.objects.map(o=>({path:o.path,x:o.x,y:o.y,w:o.w,h:o.h,visible:o.visible!==false,groupId:o.groupId??null,flipH:!!o.flipH,flipV:!!o.flipV,layer:(o.layer==null?null:o.layer),shift:(o.shift==null?null:o.shift)})),
    groups:state.map.groups.map(g=>({id:g.id,name:g.name,collapsed:!!g.collapsed,visible:g.visible!==false})),
    nextGroupId:state.map.nextGroupId };
  const blob=new Blob([JSON.stringify(data,null,1)],{type:'application/json'});
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='mapa.json'; a.click(); URL.revokeObjectURL(a.href);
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
  const gw=d.gridW, gh=d.gridH, m=newMap(gw,gh); m.tileSize=d.tileSize||TILE;
  let missing=0;
  const resolve=p=>{ if(p==null)return null; if(state.files.has(p))return p;
    const target=norm(p); for(const k of state.files.keys()) if(norm(k)===target) return k; missing++; return p; };
  if(d.terrain) for(let r=0;r<gh;r++) for(let c=0;c<gw;c++){ m.terrain[r][c]=resolve((d.terrain[r]||[])[c]??null); }
  let id=1; for(const o of (d.objects||[])){ m.objects.push({id:id++,path:resolve(o.path),x:o.x,y:o.y,w:o.w||128,h:o.h||128,visible:o.visible!==false,groupId:o.groupId??null,flipH:!!o.flipH,flipV:!!o.flipV,layer:(o.layer==null?null:o.layer),shift:(o.shift==null?null:o.shift)}); }
  m.groups=(d.groups||[]).map(g=>({id:g.id,name:g.name||'Carpeta',collapsed:!!g.collapsed,visible:g.visible!==false}));
  m.nextGroupId=d.nextGroupId||(m.groups.reduce((mx,g)=>Math.max(mx,g.id),0)+1);
  m.nextId=id; state.map=m; state.undo.length=0; state.redo.length=0; deselect();
  // ---- terrain layers ----
  m.terrainLayers=[]; m.nextTerrId=d.nextTerrId||1; m.activeTerr=d.activeTerr??null;
  if(d.terrainLayers && d.terrainLayers.length){
    let pending=d.terrainLayers.length;
    const done=()=>{ if(--pending<=0){ compositeTerrain(); markDirty(); renderMinimap(); renderTerrList(); } };
    for(const sl of d.terrainLayers){
      const L={ id:sl.id, texKey:resolve(sl.texKey), name:sl.name||texLabel(sl.texKey), opacity:(sl.opacity==null?1:sl.opacity), visible:sl.visible!==false, _mask:makeMaskCanvas(), _rendered:makeMaskCanvas() };
      m.terrainLayers.push(L);
      if(sl.mask){ const img=new Image(); img.onload=()=>{ L._mask.getContext('2d').drawImage(img,0,0,L._mask.width,L._mask.height); renderTerrLayer(L); done(); }; img.onerror=done; img.src=sl.mask; }
      else { renderTerrLayer(L); done(); }
    }
  } else if(d.terrain){ gridToLayers(m, d.terrain, resolve); rebuildAllTerr(); }
  if(m.activeTerr==null && m.terrainLayers.length) m.activeTerr=m.terrainLayers[m.terrainLayers.length-1].id;
  if(m.nextTerrId<=1) m.nextTerrId=m.terrainLayers.reduce((mx,L)=>Math.max(mx,L.id),0)+1;
  renderTerrList();
  $('empty').style.display='none'; renderObjList(); markDirty(); renderMinimap();
  toast(missing? t('t_mapLoadedMiss',{n:missing}) : t('t_mapLoaded'), missing>0);
}

