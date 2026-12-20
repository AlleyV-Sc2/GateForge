"use strict";
/* ============================================================ DRAG-DROP place */
stage.addEventListener('dragover', e=>{ e.preventDefault(); e.dataTransfer.dropEffect='copy'; });
stage.addEventListener('drop', e=>{
  e.preventDefault();
  const key=e.dataTransfer.getData('text/path'); if(!key) return;
  const r=cv.getBoundingClientRect(), wx=s2wX(e.clientX-r.left), wy=s2wY(e.clientY-r.top);
  const info=state.files.get(key); if(!info) return;
  if(info.kind==='tex'){
    // dropping a texture = new texture layer (the first one of a map fills it as the base)
    state.paintTexture=key; const L=addTerrLayer(key);
    if(L && state.mode!=='paint') setMode('paint');
    if(L && !L.mask.isFull()) toast(t('t_newLayerHint'));
    return;
  }
  placeObject(key, wx, wy);
});
function placeObject(key, wx, wy){
  const info=state.files.get(key); if(!info) return; pushUndo();
  if(isMdlKey(key)){
    ensureMdl(key).then(e=>{
      const mc=e && mdlMergedCanvas(key,null);
      if(!mc){ toast(state.lang==='en'? 'That MDL16 has no image layers' : 'Ese MDL16 no tiene capas de imagen',true); return; }
      const iw=mc._mw, ih=mc._mh;                                   // logical box = main frame of the default sequence
      const o={id:state.map.nextId++,path:key,x:Math.round(wx-iw/2),y:Math.round(wy-ih/2),w:iw,h:ih,visible:true,groupId:null};
      state.map.objects.push(o); selectObject(o.id); renderObjList(); markDirty(); renderMinimap();
    });
    return;
  }
  if(info.p2m && typeof POR2!=='undefined'){ POR2.dropModel(key,wx,wy); return; }   // Pool of Radiance object: stands where it is dropped
  if(info.tem && typeof TOEE!=='undefined'){ TOEE.dropModel(key,wx,wy); return; }
  if(info.nwn && typeof NWN2!=='undefined'){ NWN2.drop(key,wx,wy); return; }
  if(info.nwi && typeof NWNI!=='undefined'){ NWNI.drop(key,wx,wy); return; }   // NWN interior piece: its centre where it is dropped, on the grid of the others   // NWN2 render: its foot where it is dropped   // ToEE model: its foot where it is dropped
  if(info.mcz && typeof POR2!=='undefined'){                 // Pool of Radiance room: always on the grid of rooms
    const o={id:state.map.nextId++,path:key,x:Math.round(wx-POR2.PW/2),y:Math.round(wy-POR2.PH/2),w:POR2.PW,h:POR2.PH,visible:true,groupId:null,sortY:-1e9};
    POR2.snapObj(o); getImage(key); state.map.objects.push(o); selectObject(o.id); renderObjList(); markDirty(); renderMinimap();
    if(POR2.objectsOn()) POR2.addObjects([o]);                         // its pillars, arches, bookcases… come with it
    return;
  }
  const img=getImage(key);
  const finish=(iw,ih)=>{ const o={id:state.map.nextId++,path:key,x:Math.round(wx-iw/2),y:Math.round(wy-ih/2),w:iw,h:ih,visible:true,groupId:null};
    state.map.objects.push(o); selectObject(o.id); renderObjList(); markDirty(); renderMinimap(); };
  if(img) finish(img.naturalWidth||img.width, img.naturalHeight||img.height);
  else if(isFrm16Key(key)){ info.file.arrayBuffer().then(buf=>{ const cv=FRM16.decode(new Uint8Array(buf)); if(cv){ state.imgCache.set(key,cv); finish(cv.width,cv.height); } else finish(128,128); }).catch(()=>finish(128,128)); }
  else { const p=new Image(); p.onload=()=>finish(p.naturalWidth,p.naturalHeight); p.onerror=()=>finish(128,128); p.src=URL.createObjectURL(info.file); }
}

