"use strict";
/* ============================================================ DRAG-DROP place */
stage.addEventListener('dragover', e=>{ e.preventDefault(); e.dataTransfer.dropEffect='copy'; });
stage.addEventListener('drop', e=>{
  e.preventDefault();
  const key=e.dataTransfer.getData('text/path'); if(!key) return;
  const r=cv.getBoundingClientRect(), wx=s2wX(e.clientX-r.left), wy=s2wY(e.clientY-r.top);
  const info=state.files.get(key); if(!info) return;
  if(info.kind==='tex'){
    let L=state.map.terrainLayers.find(x=>x.texKey===key);
    if(!L){ L=addTerrLayer(key); } else { state.map.activeTerr=L.id; renderTerrList(); }
    if(L){ pushTerrUndo(L); lastPaint=null; brushStamp(wx,wy); terrDirty=true; markDirty(); renderMinimap();
      if(state.mode!=='paint') setMode('paint'); }
    return;
  }
  placeObject(key, wx, wy);
});
function placeObject(key, wx, wy){
  const info=state.files.get(key); if(!info) return; pushUndo();
  if(isMdlKey(key)){
    ensureMdl(key).then(e=>{
      if(!e || !e.frames.length){ toast('Ese MDL16 no tiene capas de imagen',true); return; }
      const li=0; const cv=mdlPixCanvas(key,li,e.frames[li].shift);
      const iw=cv?cv.width:e.frames[li].width, ih=cv?cv.height:e.frames[li].height;   // caja lógica = frame principal
      const o={id:state.map.nextId++,path:key,x:Math.round(wx-iw/2),y:Math.round(wy-ih/2),w:iw,h:ih,visible:true,groupId:null,layer:null,shift:e.frames[li].shift};
      state.map.objects.push(o); selectObject(o.id); renderObjList(); markDirty(); renderMinimap();
    });
    return;
  }
  const img=getImage(key);
  const finish=(iw,ih)=>{ const o={id:state.map.nextId++,path:key,x:Math.round(wx-iw/2),y:Math.round(wy-ih/2),w:iw,h:ih,visible:true,groupId:null};
    state.map.objects.push(o); selectObject(o.id); renderObjList(); markDirty(); renderMinimap(); };
  if(img) finish(img.naturalWidth||img.width, img.naturalHeight||img.height);
  else if(isFrm16Key(key)){ info.file.arrayBuffer().then(buf=>{ const cv=FRM16.decode(new Uint8Array(buf)); if(cv){ state.imgCache.set(key,cv); finish(cv.width,cv.height); } else finish(128,128); }).catch(()=>finish(128,128)); }
  else { const p=new Image(); p.onload=()=>finish(p.naturalWidth,p.naturalHeight); p.onerror=()=>finish(128,128); p.src=URL.createObjectURL(info.file); }
}

