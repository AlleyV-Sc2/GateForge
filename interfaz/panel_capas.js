"use strict";
/* ============================================================ LAYERS panel (objects + groups) */
const obj = id => state.map.objects.find(o=>o.id===id);
const group = gid => state.map.groups.find(g=>g.id===gid);
function effVisible(o){
  if(o.visible===false) return false;
  if(o.groupId!=null){ const g=group(o.groupId); if(g && g.visible===false) return false; }
  return true;
}
function selectObject(id){
  state.selObj=id; markDirty();
  document.querySelectorAll('.objrow[data-sel="1"]').forEach(n=>n.dataset.sel='0');
  const row=document.querySelector(`.objrow[data-id="${id}"]`); if(row){ row.dataset.sel='1'; row.scrollIntoView({block:'nearest'}); }
  updateStatus();
}
function deselect(){ state.selObj=null; markDirty(); document.querySelectorAll('.objrow[data-sel="1"]').forEach(n=>n.dataset.sel='0'); }

let reorderId=null;
function clearMarks(){ document.querySelectorAll('.dz-above,.dz-below,.dz-into').forEach(n=>n.classList.remove('dz-above','dz-below','dz-into')); }

/* ---- render the layer tree (top z first) ---- */
function renderObjList(){
  const host=$('objList'); host.innerHTML='';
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
  if(o.id===state.selObj) row.dataset.sel='1';
  if(!effVisible(o)) row.classList.add('hid');
  const eye=document.createElement('span'); eye.className='eye'+(o.visible===false?' off':''); eye.textContent='👁';
  eye.title='Mostrar / ocultar'; eye.onclick=ev=>{ ev.stopPropagation(); toggleObjVis(o.id); };
  const thumb=document.createElement('canvas'); thumb.width=24; thumb.height=24; thumb.className='thumb'; thumb.dataset.key=o.path; drawThumb(thumb,o.path);
  const name=document.createElement('div'); name.className='on'; name.textContent=info?info.name:o.path.split('\\').pop();
  const del=document.createElement('button'); del.className='del'; del.textContent='🗑';
  del.onclick=ev=>{ ev.stopPropagation(); deleteObject(o.id); };
  row.append(eye,thumb,name,del);
  row.onclick=()=>selectObject(o.id);
  row.ondblclick=()=>centerOnObject(o.id);
  row.ondragstart=ev=>{ reorderId=o.id; ev.dataTransfer.effectAllowed='move'; ev.dataTransfer.setData('text/plain',''); row.classList.add('dragging'); ev.stopPropagation(); };
  row.ondragend=()=>{ reorderId=null; row.classList.remove('dragging'); clearMarks(); };
  row.ondragover=ev=>{ if(reorderId==null||reorderId===o.id)return; ev.preventDefault(); ev.dataTransfer.dropEffect='move';
    const r=row.getBoundingClientRect(); const after=(ev.clientY-r.top)>r.height/2; clearMarks(); row.classList.add(after?'dz-below':'dz-above'); };
  row.ondrop=ev=>{ if(reorderId==null)return; ev.preventDefault(); ev.stopPropagation();
    const r=row.getBoundingClientRect(); const after=(ev.clientY-r.top)>r.height/2; clearMarks(); dropOnObject(reorderId,o.id,after); };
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
  name.title='Doble clic para renombrar'; name.ondblclick=ev=>{ ev.stopPropagation(); editGroupName(name,g); };
  const del=document.createElement('button'); del.className='del'; del.textContent='🗑'; del.title='Quitar carpeta (conserva las imágenes)';
  del.onclick=ev=>{ ev.stopPropagation(); deleteGroup(g.id); };
  head.append(arr,eye,ico,name,del);
  // drop target: drop an image here to put it in this folder
  head.ondragover=ev=>{ if(reorderId==null)return; ev.preventDefault(); ev.dataTransfer.dropEffect='move'; clearMarks(); head.classList.add('dz-into'); };
  head.ondragleave=()=>head.classList.remove('dz-into');
  head.ondrop=ev=>{ if(reorderId==null)return; ev.preventDefault(); ev.stopPropagation(); head.classList.remove('dz-into'); setObjGroup(reorderId, g.id); };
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
// Reconstruir el panel DENTRO del evento drop (innerHTML='') destruye el elemento que maneja
// el evento y el origen del arrastre en pleno drag → Chromium puede colapsar. Lo aplazamos un tick:
// el drag termina sobre el DOM existente (dragend limpia reorderId) y luego se reconstruye.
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
$('btnNewGroup').onclick=newGroup;

function drawThumb(canvas, key){
  const c=canvas.getContext('2d');
  const paint=(im)=>{ if(!im)return; const iw=im.naturalWidth||im.width, ih=im.naturalHeight||im.height; if(!iw||!ih)return;
    const s=Math.min(canvas.width/iw, canvas.height/ih), w=iw*s, h=ih*s;
    c.clearRect(0,0,canvas.width,canvas.height); c.drawImage(im,(canvas.width-w)/2,(canvas.height-h)/2,w,h); };
  if(isMdlKey(key)){                       // MDL16 → decodificador de objetos (capa más densa)
    const im=mdlObjImage({path:key, layer:0, shift:null});
    if(im) paint(im); else ensureMdl(key).then(()=>{ const im2=mdlObjImage({path:key, layer:0, shift:null}); if(im2) paint(im2); });
    return;
  }
  const img=getImage(key);                 // FRM16 → canvas · PNG → Image (ambos cacheados; refreshThumbs repinta al cargar)
  if(img) paint(img);
}
// Repinta las miniaturas (panel de capas y visualizador) que usan esta clave al terminar de cargar/decodificar
function refreshThumbs(key){
  document.querySelectorAll('canvas.thumb').forEach(cv=>{ if(cv.dataset.key===key) drawThumb(cv,key); });
}
function deleteObject(id){
  pushUndo();
  state.map.objects=state.map.objects.filter(o=>o.id!==id);
  if(state.selObj===id) deselect();
  renderObjList(); markDirty(); renderMinimap();
}
function centerOnObject(id){
  const o=obj(id); if(!o) return;
  cam.x=(o.x+o.w/2)-(cv.clientWidth/cam.zoom)/2; cam.y=(o.y+o.h/2)-(cv.clientHeight/cam.zoom)/2;
  markDirty(); renderMinimap();
}

