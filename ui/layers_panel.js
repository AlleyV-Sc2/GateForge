"use strict";
/* ============================================================ LAYERS panel (objects + groups) */
const obj = id => state.map.objects.find(o=>o.id===id);
const group = gid => state.map.groups.find(g=>g.id===gid);
function effVisible(o){
  if(o.visible===false) return false;
  if(o.groupId!=null){ const g=group(o.groupId); if(g && g.visible===false) return false; }
  return true;
}
const selSet=new Set();   // MULTI-SELECTION: marked ids; state.selObj = primary (resize handles)
function selection(){ const out=state.map.objects.filter(o=>selSet.has(o.id)); if(out.length) return out; const o=obj(state.selObj); return o?[o]:[]; }
function refreshSelRows(){ document.querySelectorAll('.objrow').forEach(n=>{ const id=+n.dataset.id; n.dataset.sel=(id===state.selObj||selSet.has(id))?'1':'0'; }); OLIT.sync(); }
function selectObject(id, add){
  if(add){                                        // Ctrl/Shift+click: toggle within the set
    if(state.selObj!=null) selSet.add(state.selObj);
    if(selSet.has(id)){ selSet.delete(id); state.selObj=selSet.size?[...selSet][selSet.size-1]:null; }
    else { selSet.add(id); state.selObj=id; }
  } else { selSet.clear(); selSet.add(id); state.selObj=id; }
  markDirty(); refreshSelRows();
  const row=document.querySelector(`.objrow[data-id="${id}"]`); if(row) row.scrollIntoView({block:'nearest'});
  updateStatus();
}
function selectMany(ids, add){
  if(!add) selSet.clear();
  for(const i of ids) selSet.add(i);
  state.selObj = ids.length ? ids[ids.length-1] : (selSet.size?[...selSet][selSet.size-1]:null);
  markDirty(); refreshSelRows(); updateStatus();
}
function deselect(){ state.selObj=null; selSet.clear(); markDirty(); document.querySelectorAll('.objrow[data-sel="1"]').forEach(n=>n.dataset.sel='0'); OLIT.sync(); }
function deleteSelection(){
  const ids=new Set(selection().map(o=>o.id)); if(!ids.size) return;
  if(typeof POR2!=='undefined'){ const rooms=selection().filter(o=>POR2.isPiece(o)); if(rooms.length) for(const o of POR2.objectsIn(rooms)) ids.add(o.id); }   // a room takes its objects
  pushUndo();
  state.map.objects=state.map.objects.filter(o=>!ids.has(o.id));
  deselect(); renderObjList(); markDirty(); renderMinimap();
}

let reorderId=null, reorderGid=null;   // dragging an object / a whole FOLDER
function clearMarks(){ document.querySelectorAll('.dz-above,.dz-below,.dz-into').forEach(n=>n.classList.remove('dz-above','dz-below','dz-into')); }

/* ---- render the layer tree (top z first) ---- */
function renderObjList(){
  const host=$('objList'); host.innerHTML=''; OLIT.sync();
  const objs=state.map.objects;
  $('objCount').textContent = objs.length ? `${objs.length}` : '';
  const shown=new Set();
  for(let i=objs.length-1;i>=0;i--){
    const o=objs[i];
    if(o.groupId!=null && group(o.groupId)){
      const g=group(o.groupId);
      if(shown.has(g.id)) continue;
      shown.add(g.id);
      host.appendChild(makeGroupRow(g, objs));
    } else {
      host.appendChild(makeObjRow(o));
    }
  }
  // empty groups (no members yet) shown at the top so you can drag images into them
  for(const g of state.map.groups){ if(!shown.has(g.id)){ host.insertBefore(makeGroupRow(g,objs), host.firstChild); shown.add(g.id); } }
}
function makeObjRow(o){
  const info=state.files.get(o.path);
  const row=document.createElement('div'); row.className='objrow'; row.dataset.id=o.id; row.draggable=true;
  if(o.id===state.selObj||selSet.has(o.id)) row.dataset.sel='1';
  if(!effVisible(o)) row.classList.add('hid');
  const eye=document.createElement('span'); eye.className='eye'+(o.visible===false?' off':''); eye.textContent='👁';
  eye.title='Mostrar / ocultar'; eye.onclick=ev=>{ ev.stopPropagation(); toggleObjVis(o.id); };
  const thumb=document.createElement('canvas'); thumb.width=24; thumb.height=24; thumb.className='thumb'; thumb.dataset.key=o.path; drawThumb(thumb,o.path);
  const name=document.createElement('div'); name.className='on'; name.textContent=info?info.name:o.path.split('\\').pop();
  const del=document.createElement('button'); del.className='del'; del.textContent='🗑';
  del.onclick=ev=>{ ev.stopPropagation(); deleteObject(o.id); };
  const lit=document.createElement('span'); lit.className='ofx'; lit.textContent='☀'; lit.hidden=!o.fx; lit.title= state.lang==='en'? 'With its own light and colour' : 'Con su propia luz y color';
  row.append(eye,thumb,name,lit,del);
  row.onclick=ev=>selectObject(o.id, ev.ctrlKey||ev.metaKey||ev.shiftKey);
  row.ondblclick=()=>centerOnObject(o.id);
  row.ondragstart=ev=>{ reorderId=o.id; ev.dataTransfer.effectAllowed='move'; ev.dataTransfer.setData('text/plain',''); row.classList.add('dragging'); ev.stopPropagation(); };
  row.ondragend=()=>{ reorderId=null; row.classList.remove('dragging'); clearMarks(); };
  row.ondragover=ev=>{ if(reorderGid==null && (reorderId==null||reorderId===o.id))return; ev.preventDefault(); ev.dataTransfer.dropEffect='move';
    const r=row.getBoundingClientRect(); const after=(ev.clientY-r.top)>r.height/2; clearMarks(); row.classList.add(after?'dz-below':'dz-above'); };
  row.ondrop=ev=>{ if(reorderGid==null && reorderId==null)return; ev.preventDefault(); ev.stopPropagation();
    const r=row.getBoundingClientRect(); const after=(ev.clientY-r.top)>r.height/2; clearMarks();
    if(reorderGid!=null){ moveGroupBlock(reorderGid,{objId:o.id},after); return; }
    dropOnObject(reorderId,o.id,after); };
  return row;
}
function makeGroupRow(g, objs){
  const wrap=document.createElement('div'); wrap.className='grp';
  const head=document.createElement('div'); head.className='grp-head'+(g.collapsed?' col':'')+(g.visible===false?' hid':''); head.dataset.gid=g.id;
  const arr=document.createElement('span'); arr.className='arr'; arr.textContent='▾';
  arr.onclick=ev=>{ ev.stopPropagation(); toggleCollapse(g.id); };
  const eye=document.createElement('span'); eye.className='eye'+(g.visible===false?' off':''); eye.textContent='👁';
  eye.title='Mostrar / ocultar carpeta'; eye.onclick=ev=>{ ev.stopPropagation(); toggleGroupVis(g.id); };
  const ico=document.createElement('span'); ico.textContent='📁'; ico.style.flex='none';
  const name=document.createElement('span'); name.className='gname'; name.textContent=g.name;
  name.title= state.lang==='en'? 'Double-click to rename' : 'Doble clic para renombrar'; name.ondblclick=ev=>{ ev.stopPropagation(); editGroupName(name,g); };
  const del=document.createElement('button'); del.className='del'; del.textContent='🗑'; del.title= state.lang==='en'? 'Remove the folder (keeps its objects)' : 'Quitar la carpeta (conserva sus objetos)';
  del.onclick=ev=>{ ev.stopPropagation(); deleteGroup(g.id); };
  const nuke=document.createElement('button'); nuke.className='del'; nuke.textContent='❌'; nuke.title= state.lang==='en'? 'Delete the folder AND what is in it' : 'Eliminar la carpeta Y lo que tiene dentro';
  nuke.onclick=ev=>{ ev.stopPropagation();
    const n=state.map.objects.filter(o=>o.groupId===g.id).length;
    if(confirm(`¿Eliminar la carpeta «${g.name}» y sus ${n} imágenes?`)) deleteGroupWithContents(g.id); };
  head.append(arr,eye,ico,name,del,nuke);
  // The whole FOLDER can be dragged to reposition it (moves its object block in z)
  head.draggable=true;
  head.ondragstart=ev=>{ reorderGid=g.id; ev.dataTransfer.effectAllowed='move'; ev.dataTransfer.setData('text/plain',''); head.classList.add('dragging'); ev.stopPropagation(); };
  head.ondragend=()=>{ reorderGid=null; head.classList.remove('dragging'); clearMarks(); };
  // drop: image → put it inside the folder · another folder → reorder above/below
  head.ondragover=ev=>{
    if(reorderGid!=null && reorderGid!==g.id){ ev.preventDefault(); ev.dataTransfer.dropEffect='move';
      const r=head.getBoundingClientRect(); const after=(ev.clientY-r.top)>r.height/2; clearMarks(); head.classList.add(after?'dz-below':'dz-above'); return; }
    if(reorderId==null)return; ev.preventDefault(); ev.dataTransfer.dropEffect='move'; clearMarks(); head.classList.add('dz-into'); };
  head.ondragleave=()=>head.classList.remove('dz-into');
  head.ondrop=ev=>{
    if(reorderGid!=null && reorderGid!==g.id){ ev.preventDefault(); ev.stopPropagation();
      const r=head.getBoundingClientRect(); const after=(ev.clientY-r.top)>r.height/2; clearMarks(); moveGroupBlock(reorderGid,{gid:g.id},after); return; }
    if(reorderId==null)return; ev.preventDefault(); ev.stopPropagation(); head.classList.remove('dz-into'); setObjGroup(reorderId, g.id); };
  wrap.appendChild(head);
  if(!g.collapsed){
    const body=document.createElement('div'); body.className='grp-body';
    for(let i=objs.length-1;i>=0;i--) if(objs[i].groupId===g.id) body.appendChild(makeObjRow(objs[i]));
    wrap.appendChild(body);
  }
  return wrap;
}

/* ---- layer / group operations ---- */
function newGroup(){
  pushUndo();
  const gid=state.map.nextGroupId++;
  state.map.groups.push({id:gid, name:t('grp_name')+' '+gid, collapsed:false, visible:true});
  renderObjList();
}
function toggleObjVis(id){ const o=obj(id); if(!o)return; pushUndo(); o.visible=o.visible===false; renderObjList(); markDirty(); renderMinimap(); }
function toggleGroupVis(gid){ const g=group(gid); if(!g)return; pushUndo(); g.visible=g.visible===false; renderObjList(); markDirty(); renderMinimap(); }
function toggleCollapse(gid){ const g=group(gid); if(!g)return; g.collapsed=!g.collapsed; renderObjList(); }
function deleteGroup(gid){
  pushUndo();
  for(const o of state.map.objects) if(o.groupId===gid) o.groupId=null;   // keep the images, just drop the folder
  state.map.groups=state.map.groups.filter(g=>g.id!==gid);
  renderObjList(); markDirty();
}
// Deletes the folder AND every object inside it
function deleteGroupWithContents(gid){
  pushUndo();
  for(const o of state.map.objects) if(o.groupId===gid){ selSet.delete(o.id); if(state.selObj===o.id) state.selObj=null; }
  state.map.objects=state.map.objects.filter(o=>o.groupId!==gid);
  state.map.groups=state.map.groups.filter(g=>g.id!==gid);
  renderObjList(); markDirty(); renderMinimap();
}
function setObjGroup(objId, gid){
  const arr=state.map.objects, o=arr.find(x=>x.id===objId); if(!o)return;
  pushUndo();
  o.groupId=gid;
  if(gid!=null){
    const members=arr.filter(x=>x!==o && x.groupId===gid);
    arr.splice(arr.indexOf(o),1);
    if(members.length) arr.splice(arr.indexOf(members[members.length-1])+1,0,o);
    else arr.push(o);
  }
  markDirty(); renderMinimap(); deferRenderObjList();
}
function editGroupName(span, g){
  span.contentEditable='true'; span.focus();
  const range=document.createRange(); range.selectNodeContents(span);
  const sel=window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
  const done=()=>{ span.contentEditable='false'; g.name=(span.textContent.trim()||g.name); span.textContent=g.name; span.onblur=null; };
  span.onblur=done;
  span.onkeydown=ev=>{ ev.stopPropagation(); if(ev.key==='Enter'){ ev.preventDefault(); span.blur(); } else if(ev.key==='Escape'){ span.textContent=g.name; span.blur(); } };
}

/* reorder in z (and inherit drop target's folder) */
// Rebuilding the panel INSIDE the drop event (innerHTML='') destroys the element handling
// the event and the drag source mid-drag → Chromium can crash. We defer it one tick:
// the drag finishes over the existing DOM (dragend clears reorderId) and then it rebuilds.
let _reRObj=0;
function deferRenderObjList(){ if(_reRObj) return; _reRObj=setTimeout(()=>{ _reRObj=0; renderObjList(); },0); }
function dropOnObject(dragId, targetId, after){
  if(dragId===targetId) return;
  const arr=state.map.objects;
  const dragged=arr.find(o=>o.id===dragId), target=arr.find(o=>o.id===targetId);
  if(!dragged||!target) return;
  pushUndo();
  dragged.groupId = target.groupId;
  arr.splice(arr.indexOf(dragged),1);
  const ti=arr.indexOf(target);
  arr.splice(after?ti:ti+1, 0, dragged);     // "after"=below target visually=lower z
  markDirty(); renderMinimap(); deferRenderObjList();
}
// Moves the folder gid's WHOLE block next to the target (object or folder), keeping
// its internal order. 'after' = visually BELOW the target = lower z index (objects = z asc,
// the list is painted in reverse). If the target object sits inside a folder, the effective
// target is that folder's block (no block ever gets split).
function moveGroupBlock(gid, target, after){
  const arr=state.map.objects;
  const block=arr.filter(o=>o.groupId===gid);
  if(!block.length) return;                                    // empty folder: nothing in z
  const rest=arr.filter(o=>o.groupId!==gid);
  let lo=-1, hi=-1;
  if(target.gid!=null){
    rest.forEach((o,i)=>{ if(o.groupId===target.gid){ if(lo<0)lo=i; hi=i; } });
  } else {
    const i=rest.findIndex(o=>o.id===target.objId);
    if(i>=0){ const t=rest[i];
      if(t.groupId!=null){ rest.forEach((o,k)=>{ if(o.groupId===t.groupId){ if(lo<0)lo=k; hi=k; } }); }
      else { lo=hi=i; } }
  }
  pushUndo();
  if(lo<0) rest.push(...block);
  else rest.splice(after? lo : hi+1, 0, ...block);
  state.map.objects=rest;
  markDirty(); renderMinimap(); deferRenderObjList();
}
$('btnNewGroup').onclick=newGroup;

function drawThumb(canvas, key){
  const c=canvas.getContext('2d');
  const paint=(im)=>{ if(!im)return; const iw=im.naturalWidth||im.width, ih=im.naturalHeight||im.height; if(!iw||!ih)return;
    const s=Math.min(canvas.width/iw, canvas.height/ih), w=iw*s, h=ih*s;
    c.clearRect(0,0,canvas.width,canvas.height); c.drawImage(im,(canvas.width-w)/2,(canvas.height-h)/2,w,h); };
  if(isMdlKey(key)){                       // MDL16 → the model as the game shows it (default state + parts)
    const im=mdlData.has(key) && mdlMergedCanvas(key,null);
    if(im) paint(im); else ensureMdl(key).then(()=>paint(mdlMergedCanvas(key,null)));
    return;
  }
  if(typeof POR2!=='undefined' && /^PoR2obj\\/.test(key)){      // Pool of Radiance object: its picture on the map
    const o=state.map.objects.find(x=>x.path===key), im=o&&POR2.objImage(o);
    if(im) paint(im); else setTimeout(()=>{ const im2=o&&POR2.objImage(o); if(im2) paint(im2); },900);
    return;
  }
  if(typeof TOEE!=='undefined' && TOEE.isObjPath(key)){        // ToEE object: its picture on the map
    const o=state.map.objects.find(x=>x.path===key), im=o&&TOEE.objImage(o);
    if(im) paint(im); else setTimeout(()=>{ const im2=o&&TOEE.objImage(o); if(im2) paint(im2); },900);
    return;
  }
  const img=getImage(key);                 // FRM16 → canvas · PNG → Image (both cached; refreshThumbs repaints on load)
  if(img) paint(img);
}
// Repaints thumbnails (layers panel and viewer) using this key once loading/decoding finishes
function refreshThumbs(key){
  document.querySelectorAll('canvas.thumb').forEach(cv=>{ if(cv.dataset.key===key) drawThumb(cv,key); });
}
function deleteObject(id){
  pushUndo();
  state.map.objects=state.map.objects.filter(o=>o.id!==id);
  selSet.delete(id);
  if(state.selObj===id) deselect();
  renderObjList(); markDirty(); renderMinimap();
}
function centerOnObject(id){
  const o=obj(id); if(!o) return;
  cam.x=(o.x+o.w/2)-(cv.clientWidth/cam.zoom)/2; cam.y=(o.y+o.h/2)-(cv.clientHeight/cam.zoom)/2;
  markDirty(); renderMinimap();
}

