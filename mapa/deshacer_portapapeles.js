"use strict";
/* ============================================================ UNDO / CLIPBOARD */
function snapshot(){ return JSON.stringify({terrain:state.map.terrain,objects:state.map.objects,groups:state.map.groups,nextId:state.map.nextId,nextGroupId:state.map.nextGroupId,gridW:state.map.gridW,gridH:state.map.gridH}); }
function restore(s){ const d=JSON.parse(s);
  state.map.terrain=d.terrain; state.map.objects=d.objects; state.map.groups=d.groups||[]; state.map.nextId=d.nextId; state.map.nextGroupId=d.nextGroupId||1; state.map.gridW=d.gridW; state.map.gridH=d.gridH;
  if(!obj(state.selObj)) deselect();
  renderObjList(); markDirty(); renderMinimap(); }
function pushUndo(){ state.undo.push(snapshot()); if(state.undo.length>80) state.undo.shift(); state.redo.length=0; }
$('btnUndo').onclick=()=>{ if(!state.undo.length)return; const e=state.undo.pop();
  if(typeof e==='string'){ state.redo.push(snapshot()); restore(e); }
  else if(e&&e.kind==='terr'){ const L=state.map.terrainLayers.find(x=>x.id===e.layerId); if(L){ state.redo.push(terrUndoEntry(L)); loadMaskDataURL(L,e.before); } } };
$('btnRedo').onclick=()=>{ if(!state.redo.length)return; const e=state.redo.pop();
  if(typeof e==='string'){ state.undo.push(snapshot()); restore(e); }
  else if(e&&e.kind==='terr'){ const L=state.map.terrainLayers.find(x=>x.id===e.layerId); if(L){ state.undo.push(terrUndoEntry(L)); loadMaskDataURL(L,e.before); } } };
$('btnCopy').onclick=()=>{ const o=obj(state.selObj); if(o){ state.clipboard={...o}; toast(t('t_copied')); } };
$('btnCut').onclick =()=>{ const o=obj(state.selObj); if(o){ state.clipboard={...o}; deleteObject(o.id); toast(t('t_cut')); } };
$('btnPaste').onclick=()=>{ if(!state.clipboard)return; pushUndo();
  const o={...state.clipboard,id:state.map.nextId++,x:state.clipboard.x+24,y:state.clipboard.y+24};
  state.map.objects.push(o); selectObject(o.id); renderObjList(); markDirty(); renderMinimap(); };

