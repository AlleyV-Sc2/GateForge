"use strict";
/* ============================================================ IMAGE CACHE */
function getImage(key){
  if(state.imgCache.has(key)) return state.imgCache.get(key);
  if(state.pending.has(key)) return null;
  const info=state.files.get(key) || (typeof NWNI!=='undefined' && (NWNI.ensure(key) || NWNP.ensure(key))); if(!info) return null;
  state.pending.add(key);
  if((info.nwi || info.nwp) && typeof NWNI!=='undefined'){   // NWN interior piece → drawn from the game
    (info.nwp? NWNP : NWNI).picture(key).then(cv=>{ if(cv){ state.imgCache.set(key,cv); IMIP.prepare(cv); } state.pending.delete(key); markDirty(); renderMinimap(); refreshThumbs(key); })
      .catch(e=>{ console.error(e); state.pending.delete(key); });
    return null;
  }
  if(info.mcz && typeof POR2!=='undefined'){                 // Pool of Radiance room → decode its 130 JPEG squares
    POR2.decode(key).then(cv=>{ if(cv){ cv._mipOk=true; state.imgCache.set(key,cv); IMIP.prepare(cv); } state.pending.delete(key); markDirty(); renderMinimap(); refreshThumbs(key); })
      .catch(()=>state.pending.delete(key));
    return null;
  }
  if(isFrm16Key(key)){                                       // FRM16 → decode to canvas
    info.file.arrayBuffer().then(buf=>{
      try{ const cv=FRM16.decode(new Uint8Array(buf)); if(cv) state.imgCache.set(key,cv); }catch(e){}
      state.pending.delete(key); markDirty(); renderMinimap(); onTexLoaded(key); refreshThumbs(key);
    }).catch(()=>state.pending.delete(key));
    return null;
  }
  const img=new Image();
  img.onload=()=>{ state.imgCache.set(key,img); state.pending.delete(key); IMIP.prepare(img); markDirty(); renderMinimap(); onTexLoaded(key); refreshThumbs(key); };
  img.onerror=()=>state.pending.delete(key);
  img.src=URL.createObjectURL(info.file);
  return null;
}
function ensureLoaded(keys){
  const proms=[];
  for(const key of keys){
    if(state.imgCache.has(key)) continue;
    const info=state.files.get(key) || (typeof NWNI!=='undefined' && (NWNI.ensure(key) || NWNP.ensure(key))); if(!info) continue;
    if(info.mcz && typeof POR2!=='undefined'){ proms.push(POR2.decode(key).then(cv=>{ if(cv) state.imgCache.set(key,cv); }).catch(()=>{})); continue; }
    if((info.nwi || info.nwp) && typeof NWNI!=='undefined'){ proms.push((info.nwp? NWNP : NWNI).picture(key).then(cv=>{ if(cv) state.imgCache.set(key,cv); }).catch(()=>{})); continue; }
    if(isFrm16Key(key)){
      proms.push(info.file.arrayBuffer().then(buf=>{ try{ const cv=FRM16.decode(new Uint8Array(buf)); if(cv) state.imgCache.set(key,cv); }catch(e){} }).catch(()=>{}));
      continue;
    }
    proms.push(new Promise(res=>{ const img=new Image();
      img.onload=()=>{ state.imgCache.set(key,img); res(); };
      img.onerror=()=>res(); img.src=URL.createObjectURL(info.file); }));
  }
  return Promise.all(proms);
}

