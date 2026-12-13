"use strict";
/* ===== Content viewer — browse EVERYTHING inside the Data folder ===== */
let viewerSel=null, viewerFileKey=null;
function vCountAll(node){ let n=node.files.length; for(const d of node.dirs.values()) n+=vCountAll(d); return n; }
function openViewer(){
  if(!state.tree || vCountAll(state.tree)===0){ toast(state.lang==='en'?'Load the Data folder first':'Carga primero la carpeta Data', true); return; }
  $('viewerTitle').textContent = state.lang==='en' ? '🔭 Content viewer' : '🔭 Visualizador de contenido';
  $('viewerSearch').placeholder = state.lang==='en' ? 'Search file…  (type to filter across Data)' : 'Buscar archivo…  (escribe para filtrar en todo Data)';
  $('viewerSearch').value='';
  $('vLightbox').classList.remove('show');
  $('viewerModal').classList.add('show');
  renderViewerTree();
  selectViewerFolder(state.tree);
}
function renderViewerTree(){ const host=$('viewerTree'); host.innerHTML=''; host.appendChild(viewerNode(state.tree,0)); }
function viewerNode(node, depth){
  const frag=document.createDocumentFragment();
  const dirs=[...node.dirs.values()].sort((a,b)=>a.name.localeCompare(b.name));
  for(const d of dirs){
    const cnt=vCountAll(d); if(cnt===0) continue;
    const hasKids=[...d.dirs.values()].some(x=>vCountAll(x)>0);
    const row=document.createElement('div'); row.className='vtf'; row.style.paddingLeft=(8+depth*14)+'px';
    row.innerHTML=`<span class="varr">${hasKids?'▶':''}</span><span>📁 ${esc(d.name)}</span><span class="vbadge">${cnt}</span>`;
    const kids=document.createElement('div'); kids.style.display='none';
    if(hasKids) kids.appendChild(viewerNode(d, depth+1));
    row.onclick=()=>{
      document.querySelectorAll('#viewerTree .vtf[data-active="1"]').forEach(n=>n.dataset.active='0');
      row.dataset.active='1';
      selectViewerFolder(d);
      if(hasKids){ const open=row.dataset.open!=='1'; row.dataset.open=open?'1':'0'; kids.style.display=open?'':'none'; }
    };
    frag.appendChild(row); frag.appendChild(kids);
  }
  return frag;
}
function viewerCard(fl){
  const card=document.createElement('div'); card.className='vcard';
  const cv=document.createElement('canvas'); cv.width=108; cv.height=96; cv.className='thumb'; cv.dataset.key=fl.key;
  drawThumb(cv, fl.key);
  const nm=document.createElement('div'); nm.className='vn'; nm.textContent=fl.name;
  card.append(cv,nm);
  card.onclick=()=>{ viewerFileKey=fl.key; viewerLightbox(fl.key, fl.name); };
  return card;
}
function viewerFill(list){
  const grid=$('viewerGrid'); grid.innerHTML='';
  if(!list.length){ const h=document.createElement('div'); h.className='viewer-hint'; h.style.gridColumn='1/-1'; h.textContent=state.lang==='en'?'Nothing here. Open a subfolder.':'Aquí no hay archivos. Abre una subcarpeta.'; grid.appendChild(h); return; }
  const cap=600;
  list.slice(0,cap).forEach(fl=> grid.appendChild(viewerCard(fl)));
  if(list.length>cap){ const h=document.createElement('div'); h.className='viewer-hint'; h.style.gridColumn='1/-1'; h.textContent=(state.lang==='en'?`… and ${list.length-cap} more (showing ${cap}).`:`… y ${list.length-cap} más (mostrando ${cap}).`); grid.appendChild(h); }
}
function selectViewerFolder(node){ viewerSel=node; viewerFill([...node.files].sort((a,b)=>a.name.localeCompare(b.name))); }
function viewerSearch(q){
  q=(q||'').trim().toLowerCase();
  if(!q){ selectViewerFolder(viewerSel||state.tree); return; }
  const res=[]; const walk=n=>{ for(const fl of n.files) if(fl.name.toLowerCase().includes(q)) res.push(fl); for(const d of n.dirs.values()) walk(d); };
  walk(state.tree); res.sort((a,b)=>a.name.localeCompare(b.name)); viewerFill(res);
}
function viewerLightbox(key, name){
  const lb=$('vLightbox'), c=$('vlCanvas'); $('vlName').textContent=name;
  const draw=im=>{ if(!im)return; const iw=im.naturalWidth||im.width, ih=im.naturalHeight||im.height; if(!iw||!ih)return; c.width=iw; c.height=ih; c.getContext('2d').drawImage(im,0,0); };
  c.width=1; c.height=1;
  if(isMdlKey(key)){ const im=mdlData.has(key)&&mdlMergedCanvas(key,null); if(im) draw(im); else ensureMdl(key).then(()=>{ const c=mdlMergedCanvas(key,null); if(c) draw(c); }); }
  else { const im=getImage(key); if(im) draw(im); else { const iv=setInterval(()=>{ const im2=state.imgCache.get(key); if(im2){ clearInterval(iv); draw(im2); } },120); setTimeout(()=>clearInterval(iv),5000); } }
  lb.classList.add('show');
}
$('btnViewer').onclick=openViewer;
$('viewerClose').onclick=()=> $('viewerModal').classList.remove('show');
$('viewerModal').addEventListener('click', e=>{ if(e.target===$('viewerModal')) $('viewerModal').classList.remove('show'); });
$('vlClose').onclick=()=> $('vLightbox').classList.remove('show');
$('vlToBam').onclick=()=>{
  const info=viewerFileKey && state.files.get(viewerFileKey);
  if(!info || !(info.mdl||info.frm16||info.seq16||/\.(mdl16|frm16|seq16)$/i.test(info.name))){ toast(t('t_bamNeedMdl'),true); return; }
  $('vLightbox').classList.remove('show'); $('viewerModal').classList.remove('show');
  showBamTool(viewerFileKey);
};
$('vLightbox').addEventListener('click', e=>{ if(e.target===$('vLightbox')) $('vLightbox').classList.remove('show'); });
$('viewerSearch').addEventListener('input', e=> viewerSearch(e.target.value));
$('modalClose').onclick=()=> $('modal').classList.remove('show');
$('modal').addEventListener('click', e=>{ if(e.target===$('modal')) $('modal').classList.remove('show'); });
document.querySelectorAll('.mtab').forEach(tb=>tb.onclick=()=>{
  document.querySelectorAll('.mtab').forEach(x=>x.dataset.active='0'); tb.dataset.active='1';
  const tab=tb.dataset.tab; document.querySelectorAll('[data-pane]').forEach(p=>p.classList.toggle('hidden', p.dataset.pane!==tab));
});
$('dlDecoder').onclick=()=>{ const src=DECODER_SRC;
  const blob=new Blob([src],{type:'text/x-python'}); const a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download='lionheart_frm16_decoder.py'; a.click(); URL.revokeObjectURL(a.href); };

