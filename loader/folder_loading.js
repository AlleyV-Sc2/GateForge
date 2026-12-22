"use strict";
/* ============================================================ FOLDER LOADING */
$('folderInput').addEventListener('change', e=> loadFolder(e.target.files));
$('btnFolder').onclick = ()=> $('folderInput').click();
$('btnFolder2').onclick = ()=> $('folderInput').click();

function loadFolder(fileList){
  // original maps (.zax, under Data/Levels) are listed by the .zax importer
  const zax=[...fileList].filter(f=>/\.zax$/i.test(f.name));
  if(zax.length){ state.zaxFiles=new Map(); for(const f of zax){ let rel=(f.webkitRelativePath||f.name).replace(/\\/g,'/'); const i=rel.toLowerCase().indexOf('levels/'); if(i>=0) rel=rel.slice(i+7); state.zaxFiles.set(rel.replace(/\.zax$/i,''), f); } }
  const files=[...fileList].filter(f=>/\.(png|mdl16|frm16|seq16)$/i.test(f.name));
  if(!files.length){ toast(t('t_noPng'), true); return; }
  for(const [k,v] of [...state.files]) if(!v.mcz && !v.p2m && !v.tem && !v.nwn && !v.nwi && !v.nwp && !v.cus && !v.por2){ state.files.delete(k); state.imgCache.delete(k); }   // Pool of Radiance rooms and objects, ToEE models, NWN2 renders and my folder stay
  mdlData.clear(); mdlPix.clear();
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
  if(typeof zaxRelink==='function') zaxRelink();         // a .zax imported before the folder: resolve its assets now
  markDirty(); renderMinimap();
}

