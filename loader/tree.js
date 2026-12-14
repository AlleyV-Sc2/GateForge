"use strict";
/* ============================================================ TREE */
function buildTree(){
  const root={name:'Cache',dirs:new Map(),files:[],path:'Cache'};
  for(const [key,info] of state.files){
    const parts=(info.treePath||key).split('\\'); let node=root;
    for(let i=1;i<parts.length-1;i++){
      const seg=parts[i];
      if(!node.dirs.has(seg)) node.dirs.set(seg,{name:seg,dirs:new Map(),files:[],path:parts.slice(0,i+1).join('\\')});
      node=node.dirs.get(seg);
    }
    node.files.push({name:parts[parts.length-1], key, kind:state.files.get(key).kind});
  }
  state.tree=root;
}
function renderTree(filter){
  const host=$('tree'); host.innerHTML='';
  if(!state.tree){ const d=document.createElement('div'); d.className='terr-empty'; d.textContent=t('tree_empty'); host.appendChild(d); return; }
  if(countFiles(state.tree)===0){ const d=document.createElement('div'); d.className='terr-empty'; d.textContent = state.mode==='paint' ? t('tree_empty_tex') : t('tree_empty_obj'); host.appendChild(d); return; }
  host.appendChild(renderNode(state.tree, 0, (filter||'').trim().toLowerCase(), true));
}
// Which files each mode shows: Terrain → Textures folder · Objects → Models/Environments folder
function modeShows(fl){
  const p='/'+(fl.key||'').replace(/\\/g,'/').toLowerCase();
  if(state.mode!=='paint'){ const i=state.files.get(fl.key)||{}; if(i.mcz || i.p2m || i.tem) return true; }      // Pool of Radiance rooms and objects, ToEE models
  return state.mode==='paint' ? p.includes('/textures/') : p.includes('/environments/');
}
function renderNode(node, depth, filter, isRoot){
  const frag=document.createDocumentFragment();
  const dirs=[...node.dirs.values()].sort((a,b)=>a.name.localeCompare(b.name));
  for(const d of dirs){
    if(countFiles(d)===0) continue;
    if(filter && !subtreeMatches(d,filter)) continue;
    const wrap=document.createElement('div');
    const row=document.createElement('div'); row.className='tfolder';
    if(filter||isRoot) row.classList.add('open');
    row.innerHTML=`<span class="arr">▶</span><span class="fname">📁 ${esc(d.name)}</span><span class="badge">${countFiles(d)}</span>`;
    const kids=document.createElement('div'); kids.className='tchildren';
    if(!(filter||isRoot)) kids.style.display='none';
    kids.appendChild(renderNode(d, depth+1, filter, false));
    row.onclick=()=>{ const open=row.classList.toggle('open'); kids.style.display=open?'':'none'; };
    wrap.appendChild(row); wrap.appendChild(kids); frag.appendChild(wrap);
  }
  const files=[...node.files].sort((a,b)=>a.name.localeCompare(b.name));
  for(const fl of files){
    if(!modeShows(fl)) continue;
    if(filter && !fl.name.toLowerCase().includes(filter)) continue;
    const el=document.createElement('div'); el.className='tfile'; el.draggable=true; el.dataset.key=fl.key;
    el.innerHTML=`<span class="dot ${fl.kind==='tex'?'tex':'obj'}"></span><span class="lbl">${esc(fl.name.replace(/\.(png|mcz)$/i,''))}</span>`;
    el.onclick=()=>selectFile(fl.key, el);
    el.ondragstart=ev=>{ ev.dataTransfer.setData('text/path', fl.key); ev.dataTransfer.effectAllowed='copy'; };
    frag.appendChild(el);
  }
  const box=document.createElement('div'); box.appendChild(frag); return box;
}
function subtreeMatches(node,filter){
  for(const fl of node.files) if(modeShows(fl) && fl.name.toLowerCase().includes(filter)) return true;
  for(const d of node.dirs.values()) if(subtreeMatches(d,filter)) return true;
  return false;
}
function countFiles(node){
  let n=0; for(const fl of node.files) if(modeShows(fl)) n++;
  for(const d of node.dirs.values()) n+=countFiles(d); return n;
}
$('search').addEventListener('input', e=> renderTree(e.target.value));

function selectFile(key, el){
  state.selectedPath=key;
  document.querySelectorAll('.tfile[data-sel="1"]').forEach(n=>n.dataset.sel='0');
  if(el) el.dataset.sel='1';
  const info=state.files.get(key); showPreview(key);
  if(info && info.kind==='tex') state.paintTexture=key;
  updateStatus();
}
function showPreview(key){
  const info=state.files.get(key); if(!info) return;
  const box=$('preview'); box.innerHTML='';
  $('previewName').textContent = info.kind==='tex' ? t('prev_tex',{n:info.name}) : t('prev_obj',{n:info.name});
  if(info.tem && typeof TOEE!=='undefined'){                     // ToEE model: drawn with the game's camera
    box.textContent='…'; TOEE.libPreview(key).then(cv=>{ if(state.selectedPath!==key) return; box.innerHTML='';
      if(!cv){ box.textContent=TOEE.ready? (state.lang==='en'? 'Nothing to see' : 'No se ve nada') : (state.lang==='en'? 'Load the ToEE folder' : 'Carga la carpeta de ToEE'); return; }
      cv.style.maxWidth='100%'; cv.style.maxHeight='100%'; box.appendChild(cv); $('previewName').textContent=`${info.name} · ${cv.width}×${cv.height} · ToEE`; }).catch(()=>{ box.textContent='⚠'; });
    return;
  }
  if(info.p2m && typeof POR2!=='undefined'){                    // Pool of Radiance object: drawn with the game's camera
    box.textContent='…'; POR2.preview(key).then(cv=>{ if(state.selectedPath!==key) return; box.innerHTML='';
      if(!cv){ box.textContent=state.lang==='en'? 'Nothing to see' : 'No se ve nada'; return; }
      const c2=document.createElement('canvas'); c2.width=cv.width; c2.height=cv.height; c2.getContext('2d').drawImage(cv,0,0); c2.style.maxWidth='100%'; c2.style.maxHeight='100%'; box.appendChild(c2);
      $('previewName').textContent=`${info.name} · ${cv.width}×${cv.height}`+(cv._door? (state.lang==='en'? ' · door' : ' · puerta') : ''); }).catch(()=>{ box.textContent='⚠'; });
    return;
  }
  if(isMdlKey(key)){
    ensureMdl(key).then(e=>{
      if(state.selectedPath!==key) return;
      const cv=e && mdlMergedCanvas(key,null);
      if(!cv){ box.textContent='MDL16 sin capas'; return; }
      if(cv){ const c2=cropCanvas(cv); c2.style.maxWidth='100%'; c2.style.imageRendering='pixelated'; box.appendChild(c2); }
      const sq=e.seqs&&e.seqs.length ? ` · ${e.seqs.filter(q=>!q.isShadow).map(q=>q.name).join(', ')}` : '';
      $('previewName').textContent = `${info.name} · ${e.frames.length} capa(s)${sq}`;
    });
    return;
  }
  if(isFrm16Key(key)){
    info.file.arrayBuffer().then(buf=>{
      if(state.selectedPath!==key) return;
      const cv=FRM16.decode(new Uint8Array(buf));
      if(cv){ state.imgCache.set(key,cv); cv.style.maxWidth='100%'; cv.style.maxHeight='100%'; cv.style.imageRendering='pixelated'; box.appendChild(cv); $('previewName').textContent=`${info.name} · ${cv.width}×${cv.height}`; }
      else box.textContent='FRM16 no reconocido';
    }).catch(()=>{ box.textContent='Error al leer FRM16'; });
    return;
  }
  const img=document.createElement('img'); img.src=URL.createObjectURL(info.file);
  img.onload=()=>URL.revokeObjectURL(img.src); box.appendChild(img);
}


// Expand / collapse every folder in the tree
function setAllTreeFolders(open){
  document.querySelectorAll('#tree .tfolder').forEach(row=>{
    row.classList.toggle('open',open);
    const kids=row.nextElementSibling;
    if(kids && kids.classList.contains('tchildren')) kids.style.display=open?'':'none';
  });
}
$('treeOpenAll').onclick =()=>setAllTreeFolders(true);
$('treeCloseAll').onclick=()=>setAllTreeFolders(false);
