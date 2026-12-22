"use strict";
/* ============================================================ TREE */
function buildTree(){
  const root={name:'Cache',dirs:new Map(),files:[],path:'Cache'};
  for(const [key,info] of state.files){
    if(info.hide) continue;                                   // e.g. NWN2: only the first picture of each group is listed
    const parts=(info.treePath||key).split('\\'); let node=root;
    for(let i=1;i<parts.length-1;i++){
      const seg=parts[i];
      if(!node.dirs.has(seg)) node.dirs.set(seg,{name:seg,dirs:new Map(),files:[],path:parts.slice(0,i+1).join('\\')});
      node=node.dirs.get(seg);
    }
    // what each mode shows, worked out once (it was redone for every file on every redraw)
    const lp='/'+key.replace(/\\/g,'/').toLowerCase(), name=parts[parts.length-1];
    node.files.push({name, key, kind:info.kind, lname:name.toLowerCase(), label:name.replace(/\.(png|mcz|jpe?g|webp|gif|bmp)$/i,''),
      tex:lp.includes('/textures/'), env:lp.includes('/environments/'), sp:!!(info.mcz || info.p2m || info.tem || info.nwn || info.nwi || info.nwp || info.cusObj)});
  }
  for(const n of allNodes(root)) n.files.sort((a,b)=>a.name.localeCompare(b.name));
  state.tree=root;
}
function allNodes(n, out=[]){ out.push(n); for(const d of n.dirs.values()) allNodes(d,out); return out; }

/* The file list draws only what you can see: the children of a folder are made when it opens, a folder
   with many files shows them TREE_STEP at a time («Mostrar más»), and the search draws at most
   TREE_MAX matches. With Lionheart's 23 000 files the page kept ~90 000 elements and every change of
   mode or search rebuilt them all (a third of a second or more each time). */
const TREE_STEP=300, TREE_MAX=400, TREE_BUDGET=1500;
const TREE={ open:new Set(), shut:new Set(), budget:Infinity };     // opened folders · first-level folders closed by hand (they start open)
// Which files each mode shows: Terrain → Textures folder · Objects / Area → Models/Environments folder (+ PoR2 / ToEE objects)
const treeKey=()=> state.mode==='paint'? 'p' : 'o';
function shows(fl){ return state.mode==='paint'? fl.tex : (fl.sp || fl.env); }
function modeShows(fl){ return fl && fl.tex!==undefined? shows(fl) : (()=>{ const p='/'+(fl.key||'').replace(/\\/g,'/').toLowerCase();
  if(state.mode!=='paint'){ const i=state.files.get(fl.key)||{}; if(i.mcz || i.p2m || i.tem || i.nwi || i.nwp || i.cusObj) return true; }
  return state.mode==='paint' ? p.includes('/textures/') : p.includes('/environments/'); })(); }
function countFiles(node){
  const k=treeKey(); if(!node._c) node._c={};
  if(node._c[k]==null){ let n=0; for(const fl of node.files) if(shows(fl)) n++; for(const d of node.dirs.values()) n+=countFiles(d); node._c[k]=n; }
  return node._c[k];
}
function subtreeMatches(node,filter){
  for(const fl of node.files) if(shows(fl) && fl.lname.includes(filter)) return true;
  for(const d of node.dirs.values()) if(subtreeMatches(d,filter)) return true;
  return false;
}
function renderTree(filter){
  const host=$('tree'); host.innerHTML='';
  if(!state.tree){ const d=document.createElement('div'); d.className='terr-empty'; d.textContent=t('tree_empty'); host.appendChild(d); return; }
  if(countFiles(state.tree)===0){ const d=document.createElement('div'); d.className='terr-empty'; d.textContent = state.mode==='paint' ? t('tree_empty_tex') : t('tree_empty_obj'); host.appendChild(d); return; }
  const q=(filter||'').trim().toLowerCase();
  if(q) return renderSearch(host, q);
  TREE.budget=TREE_BUDGET;
  host.appendChild(folderList(state.tree));
}
function folderRow(d, open, onToggle){
  const wrap=document.createElement('div');
  const row=document.createElement('div'); row.className='tfolder'+(open?' open':''); row.dataset.path=d.path;
  row.innerHTML=`<span class="arr">▶</span><span class="fname">📁 ${esc(d.name)}</span><span class="badge">${countFiles(d)}</span>`;
  const kids=document.createElement('div'); kids.className='tchildren'; if(!open) kids.style.display='none';
  row.onclick=()=>onToggle(row, kids);
  wrap.appendChild(row); wrap.appendChild(kids); return [wrap, kids];
}
function fileRow(fl){
  const el=document.createElement('div'); el.className='tfile'; el.dataset.key=fl.key;
  if(fl.key===state.selectedPath) el.dataset.sel='1';
  el.innerHTML=`<span class="dot ${fl.kind==='tex'?'tex':'obj'}"></span><span class="lbl">${esc(fl.label)}</span>`;
  el.onclick=()=>selectFile(fl.key, el);
  el.onpointerdown=ev=>FILEDRAG.start(ev, fl.key, fl.label);                         // ui/drag_drop.js
  el.ondblclick=()=>{ if(fl.kind!=='tex') FILEDRAG.centre(fl.key); };
  return el;
}
function moreRow(n, onClick){
  const m=document.createElement('div'); m.className='tmore';
  m.textContent= state.lang==='en'? `Show ${Math.min(n,TREE_STEP)} more (${n} left)` : `Mostrar ${Math.min(n,TREE_STEP)} más (quedan ${n})`;
  m.onclick=onClick; return m;
}
// a folder's content: its sub-folders (each made when it opens) and its files, TREE_STEP at a time
const isOpen=(d,top)=> top? !TREE.shut.has(d.path) : TREE.open.has(d.path);
function setOpen(d,top,o){ if(top){ if(o) TREE.shut.delete(d.path); else TREE.shut.add(d.path); } else { if(o) TREE.open.add(d.path); else TREE.open.delete(d.path); } }
function folderList(node){
  const box=document.createElement('div'), top=node===state.tree;
  for(const d of [...node.dirs.values()].sort((a,b)=>a.name.localeCompare(b.name))){
    if(countFiles(d)===0) continue;
    const open=isOpen(d,top);
    const [wrap,kids]=folderRow(d, open, (row,k)=>{
      const o=!row.classList.contains('open'); row.classList.toggle('open',o); k.style.display=o?'':'none';
      setOpen(d,top,o); if(o && !k.firstChild) k.appendChild(folderList(d)); });
    if(open) kids.appendChild(folderList(d));
    box.appendChild(wrap);
  }
  const files=node.files.filter(shows); let shown=0;
  const more=first=>{ const step= first? Math.min(TREE_STEP, Math.max(0,TREE.budget)) : TREE_STEP;   // a drawing makes TREE_BUDGET rows at most; «Mostrar más» goes on
    const end=Math.min(files.length, shown+step), frag=document.createDocumentFragment();
    if(first) TREE.budget-=end-shown;
    for(;shown<end;shown++) frag.appendChild(fileRow(files[shown]));
    if(shown<files.length) frag.appendChild(moreRow(files.length-shown, e=>{ e.currentTarget.remove(); more(false); }));
    box.appendChild(frag); };
  more(true);
  return box;
}
// search: the folders with matches, open, and at most TREE_MAX files
function renderSearch(host, q){
  let left=TREE_MAX, total=0;
  const walk=node=>{
    const box=document.createElement('div'); let any=false;
    for(const d of [...node.dirs.values()].sort((a,b)=>a.name.localeCompare(b.name))){
      if(!subtreeMatches(d,q)) continue;
      const [wrap,kids]=folderRow(d, true, (row,k)=>{ const o=!row.classList.contains('open'); row.classList.toggle('open',o); k.style.display=o?'':'none'; });
      const sub=walk(d); if(!sub) continue; kids.appendChild(sub); box.appendChild(wrap); any=true;
    }
    for(const fl of node.files){ if(!shows(fl) || !fl.lname.includes(q)) continue; total++; if(left>0){ box.appendChild(fileRow(fl)); left--; any=true; } }
    return any? box : null;
  };
  const res=walk(state.tree);
  if(res) host.appendChild(res);
  if(total>TREE_MAX){ const m=document.createElement('div'); m.className='terr-empty';
    m.textContent= state.lang==='en'? `${total} matches: showing ${TREE_MAX}. Type more letters to narrow it.` : `${total} resultados: se ven ${TREE_MAX}. Escribe más letras para afinar.`; host.prepend(m); }
  else if(!res){ const m=document.createElement('div'); m.className='terr-empty'; m.textContent= state.lang==='en'? 'Nothing found' : 'No hay resultados'; host.appendChild(m); }
}
// typing in the search box redraws a moment after the last key, not on every key
{ let tq=0; $('search').addEventListener('input', e=>{ clearTimeout(tq); const v=e.target.value; tq=setTimeout(()=>renderTree(v), v.trim()? 140 : 0); }); }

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
  if(info.nwn && typeof NWN2!=='undefined' && NWN2.preview(key, box)) return;   // NWN2: the variation and turn the next drop brings
  if(info.nwp && typeof NWNP!=='undefined' && NWNP.preview(key, box)) return;   // NWN placeable
  if(info.nwi && typeof NWNI!=='undefined' && NWNI.preview(key, box)) return;   // NWN interior piece: drawn from the game, with its turn and wall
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
  if(!state.tree) return;
  TREE.open.clear(); TREE.shut.clear();
  // «open all»: level by level while the list stays reasonable (Lionheart has ~2 700 folders and 23 000 files)
  if(open){ let rows=0, q=[...state.tree.dirs.values()];
    while(q.length){ const next=[];
      for(const d of q){ if(countFiles(d)===0) continue; const own=d.files.filter(shows).length, kids=[...d.dirs.values()].filter(x=>countFiles(x)>0);
        if(rows+1+Math.min(own,TREE_STEP)+kids.length>TREE_BUDGET) continue;
        rows+=1+Math.min(own,TREE_STEP)+kids.length; TREE.open.add(d.path); next.push(...kids); }
      q=next; } }
  else { for(const d of state.tree.dirs.values()) TREE.shut.add(d.path); }
  renderTree($('search').value);
}
$('treeOpenAll').onclick =()=>setAllTreeFolders(true);
$('treeCloseAll').onclick=()=>setAllTreeFolders(false);
