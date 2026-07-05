"use strict";
/* ============================================================ FOLDER LOADING */
$('folderInput').addEventListener('change', e=> loadFolder(e.target.files));
$('btnFolder').onclick = ()=> $('folderInput').click();
$('btnFolder2').onclick = ()=> $('folderInput').click();

function loadFolder(fileList){
  const files=[...fileList].filter(f=>/\.(png|mdl16|frm16|seq16)$/i.test(f.name));
  if(!files.length){ toast(t('t_noPng'), true); return; }
  state.files.clear(); state.imgCache.clear(); mdlData.clear(); mdlPix.clear();
  for(const f of files){
    let rel=f.webkitRelativePath||f.name;
    const idx=rel.toLowerCase().indexOf('cache/');
    if(idx>=0) rel=rel.slice(idx);
    const isMdl=/\.mdl16$/i.test(f.name), isFrm=/\.frm16$/i.test(f.name), isSeq=/\.seq16$/i.test(f.name);
    state.files.set(toBack(rel), { file:f, kind:classify(rel), name:f.name.replace(/\.(png|mdl16|frm16|seq16)$/i,''), rel, mdl:isMdl, frm16:isFrm, seq16:isSeq });
  }
  buildTree(); renderTree();
  $('empty').style.display='none';
  toast(t('t_loaded',{n:state.files.size}));
  markDirty(); renderMinimap();
}

