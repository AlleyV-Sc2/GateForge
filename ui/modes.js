"use strict";
/* ============================================================ MODES */
function setModeHint(){ const el=$('modeHint'); if(el) el.textContent = state.mode==='paint' ? t('hint_paint') : t('hint_place'); }
function setMode(m){
  state.mode=m; stage.dataset.mode=m;
  $('btnModePaint').dataset.active = m==='paint'?'1':'0';
  $('btnModePlace').dataset.active = m==='place'?'1':'0';
  const paint = m==='paint';
  $('brushBar').style.display = paint?'flex':'none';
  $('terrHead').style.display = paint?'flex':'none';
  $('terrList').style.display = paint?'block':'none';
  $('objHead').style.display  = paint?'none':'flex';
  $('objList').style.display  = paint?'none':'block';
  if(paint){ deselect(); renderTerrList(); } else { brushWX=brushWY=null; }
  setModeHint(); renderTree($('search').value); updateStatus(); markDirty();
}
$('btnModePaint').onclick=()=>setMode('paint');
$('btnModePlace').onclick=()=>setMode('place');
// ---- brush bar ----
$('bbBrush').onclick =()=>{ brush.tool='brush';  $('bbBrush').dataset.active='1'; $('bbEraser').dataset.active='0'; markDirty(); };
$('bbEraser').onclick=()=>{ brush.tool='eraser'; $('bbEraser').dataset.active='1'; $('bbBrush').dataset.active='0'; markDirty(); };
document.querySelectorAll('#bbShapes .bb-tool').forEach(b=>{ b.onclick=()=>{ brush.shape=b.dataset.shape;
  document.querySelectorAll('#bbShapes .bb-tool').forEach(x=>x.dataset.active = x===b?'1':'0'); markDirty(); }; });
$('bbSize').oninput=e=>{ brush.size=+e.target.value; $('bbSizeV').textContent=e.target.value; markDirty(); };
$('bbSoft').oninput=e=>{ brush.soft=e.target.value/100; $('bbSoftV').textContent=e.target.value+'%'; markDirty(); };
$('bbFlow').oninput=e=>{ brush.flow=Math.max(0.04,e.target.value/100); $('bbFlowV').textContent=e.target.value+'%'; };
$('btnAddTerr').onclick=()=>addTerrLayer(state.paintTexture);
$('bbFill').onclick=()=>{ const L=activeTerrLayer(); if(!L){ toast(t('t_needLayer'),true); return; } pushTerrUndo(L); const mc=L._mask.getContext('2d'); mc.save(); mc.globalCompositeOperation='source-over'; mc.globalAlpha=1; mc.fillStyle='#fff'; mc.fillRect(0,0,L._mask.width,L._mask.height); mc.restore(); renderTerrLayer(L); compositeTerrain(); markDirty(); renderMinimap(); };
$('bbClear').onclick=()=>{ const L=activeTerrLayer(); if(!L){ toast(t('t_needLayer'),true); return; } pushTerrUndo(L); L._mask.getContext('2d').clearRect(0,0,L._mask.width,L._mask.height); renderTerrLayer(L); compositeTerrain(); markDirty(); renderMinimap(); };
function flipSel(axis){ const o=obj(state.selObj); if(!o) return; pushUndo(); if(axis==='h') o.flipH=!o.flipH; else o.flipV=!o.flipV; markDirty(); renderMinimap(); }
$('btnFlipH').onclick=()=>flipSel('h');
$('btnBg').onclick=()=>{ bgMode = bgMode==='dark'?'checker':(bgMode==='checker'?'light':'dark'); markDirty(); };

