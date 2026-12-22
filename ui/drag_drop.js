"use strict";
/* ============================================================ DRAG-DROP place */
stage.addEventListener('dragover', e=>{ e.preventDefault(); e.dataTransfer.dropEffect='copy'; });
stage.addEventListener('drop', e=>{
  e.preventDefault();
  const key=e.dataTransfer.getData('text/path'); if(!key) return;
  dropFile(key, e.clientX, e.clientY);
});
// a file of the list left on the map at a point of the window
function dropFile(key, cx, cy){
  const r=cv.getBoundingClientRect(), wx=s2wX(cx-r.left), wy=s2wY(cy-r.top);
  const info=state.files.get(key); if(!info){ toast('⚠ '+(state.lang==='en'? 'That file is not loaded any more: load its folder again in Dependencies' : 'Ese archivo ya no está cargado: vuelve a cargar su carpeta en Dependencias'),true); return; }
  if(info.kind==='tex'){
    // dropping a texture = new texture layer (the first one of a map fills it as the base)
    state.paintTexture=key; const L=addTerrLayer(key);
    if(L && state.mode!=='paint') setMode('paint');
    if(L && !L.mask.isFull()) toast(t('t_newLayerHint'));
    return;
  }
  const n0=state.map.objects.length, m0=state.map;
  try{ placeObject(key, wx, wy); }catch(err){ console.error('[drop]',err); toast('⚠ '+(state.lang==='en'? 'Could not place it: ' : 'No se ha podido colocar: ')+(err&&err.message||err),true); return; }
  dropCheck(m0, n0, info);
}
/* Dragging from Files (v13): done by the editor itself with the mouse, not with the browser's own drag and drop. That
   one belongs to the browser and the system: when it got stuck nothing could be dropped any more, not even after
   closing and opening the page. Esc or the right button cancels. Double click: placed in the middle of the view. */
const FILEDRAG=(()=>{
  let d=null;
  function end(){ if(!d) return; if(d.ghost) d.ghost.remove(); stage.classList.remove('dropping'); document.body.classList.remove('filedrag');
    d=null; for(const [t,f] of EV) removeEventListener(t,f,true); }
  const over=e=>{ const r=stage.getBoundingClientRect(); if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) return false;
    const el=document.elementFromPoint(e.clientX,e.clientY); return !!el && stage.contains(el); };
  function move(e){ if(!d || e.pointerId!==d.id) return;
    if(!(e.buttons&1)){ end(); return; }                                        // let go outside the window
    if(!d.ghost){ if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<5) return;
      d.ghost=document.createElement('div'); d.ghost.className='file-ghost'; d.ghost.textContent=d.label; document.body.appendChild(d.ghost); document.body.classList.add('filedrag'); }
    d.ghost.style.transform=`translate(${e.clientX+12}px,${e.clientY+10}px)`; const ok=over(e); d.ghost.classList.toggle('no',!ok); stage.classList.toggle('dropping',ok);
    e.preventDefault(); }
  function up(e){ if(!d || e.pointerId!==d.id) return; const {key,ghost}=d, ok=ghost && over(e);
    if(ghost) addEventListener('click',eat,{capture:true,once:true}), setTimeout(()=>removeEventListener('click',eat,true),0);
    end(); if(ok) dropFile(key, e.clientX, e.clientY); }
  const eat=e=>{ e.stopPropagation(); e.preventDefault(); };
  const key=e=>{ if(e.key==='Escape' && d && d.ghost){ end(); e.stopPropagation(); e.preventDefault(); } };
  const EV=[['pointermove',move],['pointerup',up],['pointercancel',end],['blur',e=>{ if(e.target===window) end(); }],['keydown',key],['contextmenu',end]];
  function start(e, k, label){ if(e.button!==0) return; end();
    d={id:e.pointerId, x:e.clientX, y:e.clientY, key:k, label, ghost:null}; for(const [t,f] of EV) addEventListener(t,f,true); }
  function centre(k){ const r=cv.getBoundingClientRect(); dropFile(k, r.left+r.width/2, r.top+r.height/2); }
  return { start, centre, get on(){ return !!(d&&d.ghost); } };
})();
/* After a drop (v12.9): never leave the user guessing. If nothing was added, say it; if it was added but nothing of it
   is seen because it stands behind something, say that. */
async function dropCheck(m, n0, info){
  const en=state.lang==='en', nap=ms=>new Promise(r=>setTimeout(r,ms)), T0=Date.now();
  while(Date.now()-T0<8000 && state.map===m && m.objects.length<=n0) await nap(60);
  if(state.map!==m) return;
  if(m.objects.length<=n0){ toast(en? `⚠ «${info.name}» was not added: its file could not be read. Load its folder again in Dependencies` : `⚠ «${info.name}» no se ha añadido: no se puede leer su archivo. Vuelve a cargar su carpeta en Dependencias`,true); return; }
  const o=m.objects[m.objects.length-1];
  while(Date.now()-T0<8000 && !state.imgCache.has(o.path) && !isMdlKey(o.path) && state.files.has(o.path)) await nap(80);
  if(state.map!==m || dragMode || !m.objects.includes(o) || !effVisible(o)) return;
  if(objHidden(o)) toast(en? `«${info.name}» was added, but it stands behind another object: press + to bring it forward` : `«${info.name}» se ha añadido, pero queda detrás de otro objeto: pulsa + para traerlo delante`,true);
}
// true when taking the object away changes nothing on screen (and it is on screen)
function objHidden(o){
  const dpr=window.devicePixelRatio||1, x0=Math.max(0,w2sX(o.x)*dpr), y0=Math.max(0,w2sY(o.y)*dpr), x1=Math.min(cv.width,w2sX(o.x+o.w)*dpr), y1=Math.min(cv.height,w2sY(o.y+o.h)*dpr);
  const w=Math.floor(x1-x0), h=Math.floor(y1-y0); if(w<3 || h<3) return false;
  const vis=o.visible, so=state.selObj, ss=[...selSet], shot=()=>{ draw(); return ctx.getImageData(x0,y0,w,h).data; };
  let n=0;
  try{ state.selObj=null; selSet.clear(); const a=shot(); o.visible=false; const b=shot();
    for(let i=0;i<a.length && n<8;i+=4) if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]) n++; }
  finally{ o.visible=vis; state.selObj=so; for(const i of ss) selSet.add(i); markDirty(); }
  return n<8;
}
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
  if(info.nwp && typeof NWNP!=='undefined'){ NWNP.drop(key,wx,wy); return; }   // NWN placeable: its foot where it is dropped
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

