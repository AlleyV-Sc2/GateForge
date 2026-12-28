"use strict";
/* ============================================================ MODES */
function setModeHint(){ const el=$('modeHint'); if(el) el.textContent = state.mode==='paint' ? ((typeof CURB!=='undefined' && CURB.modeHint()) || t('hint_paint')) : state.mode==='area' ? t('hint_area') : t('hint_place'); }
function setMode(m){
  if(typeof NWNBUILD!=='undefined' && NWNBUILD.on) NWNBUILD.stop();        // the tileset builder works by itself
  state.mode=m; stage.dataset.mode=m;
  $('btnModePaint').dataset.active = m==='paint'?'1':'0';
  $('btnModePlace').dataset.active = m==='place'?'1':'0';
  $('btnModeArea').dataset.active = m==='area'?'1':'0';
  const paint = m==='paint', area = m==='area', place = m==='place';
  $('areaBar').style.display = area?'flex':'none';
  $('areaHead').style.display = area?'flex':'none';
  $('areaPanel').style.display = area?'block':'none';
  $('brushBar').style.display = paint?'flex':'none';
  for(const id of ['terrHead','terrTools']) $(id).style.display = paint?'flex':'none';
  for(const id of ['terrList','terrProps']) $(id).style.display = paint?'block':'none';
  $('objHead').style.display  = place?'flex':'none';
  $('objList').style.display  = place?'block':'none'; OLIT.sync();
  if(paint){ deselect(); renderTerrList(); } else { brushWX=brushWY=null; }
  if(area){ AREA.syncBar(); AREA.renderPanel(); }
  if(typeof AREAWIN!=='undefined') AREAWIN.place();          // the Area editor window shows only in area mode
  setModeHint(); renderTree($('search').value); updateStatus(); markDirty();
}
$('btnModePaint').onclick=()=>setMode('paint');
$('btnModePlace').onclick=()=>setMode('place');
$('btnModeArea').onclick=()=>{ if(state.mode==='area' && typeof AREAWIN!=='undefined' && AREAWIN.state.hidden){ AREAWIN.show(true); return; } setMode('area'); };
$('btnExportArea').onclick=()=>AREA.exportZip();
$('btnIeOpen').onclick=()=>IEAREA.openDialog();
$('btnIeOpen2').onclick=()=>IEAREA.openDialog();
// ---- terrain layer toolbar (the brush bar itself is wired by PAINT.wireUI) ----
$('btnAddTerr').onclick=()=>addTerrLayer(state.paintTexture);
$('btnAddColor').onclick=()=>addColorLayer();
$('btnAddCover').onclick=()=>addCoverLayer();
$('btnAddCurb').onclick=()=>addCurbLayer();
$('btnDupTerr').onclick=()=>duplicateTerrLayer();
$('btnDelTerr').onclick=()=>{ const L=activeTerrLayer(); if(L) delTerr(L.id); };
function flipSel(axis){ const o=obj(state.selObj); if(!o) return;
  if(typeof NWNI!=='undefined' && (NWNI.isObj(o)||NWNP.isObj(o))){ toast(state.lang==='en'? 'NWN pieces are not mirrored (the shadow would fall the other way): turn them with R' : 'Las piezas de NWN no se voltean (la sombra caería al otro lado): gíralas con R', true); return; }
  if(typeof NWN2!=='undefined' && NWN2.isObj(o)){ toast(state.lang==='en'? 'NWN2 renders are not mirrored (the shadow would fall the other way): turn them with R' : 'Los renders de NWN2 no se voltean (la sombra caería al otro lado): gíralos con R',true); return; } pushUndo(); if(axis==='h') o.flipH=!o.flipH; else o.flipV=!o.flipV; markDirty(); renderMinimap(); }
$('btnFlipH').onclick=()=>flipSel('h');
$('btnBg').onclick=()=>{ bgMode = bgMode==='dark'?'checker':(bgMode==='checker'?'light':'dark'); markDirty(); };

