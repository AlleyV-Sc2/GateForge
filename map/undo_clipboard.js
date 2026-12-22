"use strict";
/* ============================================================ UNDO / CLIPBOARD */
function snapshot(){ return JSON.stringify({terrain:state.map.terrain,objects:state.map.objects,groups:state.map.groups,nextId:state.map.nextId,nextGroupId:state.map.nextGroupId,gridW:state.map.gridW,gridH:state.map.gridH,pxW:state.map.pxW||null,pxH:state.map.pxH||null}); }
function restore(s){ const d=JSON.parse(s);
  state.map.terrain=d.terrain; state.map.objects=d.objects; state.map.groups=d.groups||[]; state.map.nextId=d.nextId; state.map.nextGroupId=d.nextGroupId||1; state.map.gridW=d.gridW; state.map.gridH=d.gridH;
  if(d.pxW) state.map.pxW=d.pxW; else delete state.map.pxW; if(d.pxH) state.map.pxH=d.pxH; else delete state.map.pxH;
  for(const id of [...selSet]) if(!obj(id)) selSet.delete(id);
  if(!obj(state.selObj)) deselect();
  renderObjList(); markDirty(); renderMinimap(); }
function pushUndo(){ state.undo.push(snapshot()); if(state.undo.length>80) state.undo.shift(); state.redo.length=0; }
$('btnUndo').onclick=()=>{ if(!state.undo.length)return; const e=state.undo.pop();
  if(typeof e==='string'){ state.redo.push(snapshot()); restore(e); }
  else if(e){ const inv=terrUndoApply(e); if(inv) state.redo.push(inv); } };
$('btnRedo').onclick=()=>{ if(!state.redo.length)return; const e=state.redo.pop();
  if(typeof e==='string'){ state.undo.push(snapshot()); restore(e); }
  else if(e){ const inv=terrUndoApply(e); if(inv) state.undo.push(inv); } };
$('btnCopy').onclick=()=>{ const s=selection(); if(s.length){ state.clipboard=s.map(o=>({...o})); toast(t('t_copied')+(s.length>1?` ×${s.length}`:'')); } };
$('btnCut').onclick =()=>{ const s=selection(); if(s.length){ state.clipboard=s.map(o=>({...o})); deleteSelection(); toast(t('t_cut')+(s.length>1?` ×${s.length}`:'')); } };
$('btnPaste').onclick=()=>{ let cb=state.clipboard; if(!cb)return; if(!Array.isArray(cb)) cb=[cb];   // compat with old single-object copies
  pushUndo(); const ids=[];
  for(const src of cb){ const o={...src,id:state.map.nextId++,x:src.x+24,y:src.y+24}; state.map.objects.push(o); ids.push(o.id); }
  if(typeof POR2!=='undefined') POR2.objsMoved(ids.map(id=>obj(id)));
  if(typeof TOEE!=='undefined') TOEE.objsMoved(ids.map(id=>obj(id)));
  if(typeof NWNI!=='undefined') NWNI.objsMoved(ids.map(id=>obj(id))); if(typeof NWNP!=='undefined') NWNP.objsMoved(ids.map(id=>obj(id)));
  selectMany(ids,false); renderObjList(); markDirty(); renderMinimap(); };

