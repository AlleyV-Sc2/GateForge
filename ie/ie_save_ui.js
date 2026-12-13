"use strict";
/* ============================================================ SAVE A GAME AREA: the dialog
   The user picks a folder (File System Access API: Chrome / Edge) and the area is written there as
   loose override files; they then decide what goes into their mod. Without that API → one ZIP.
   Only the files that changed are ticked (fingerprints taken when the area was opened). */
const IESAVEUI = (()=>{
  const T=(es,e)=>state.lang==='en'? e : es;
  let dirHandle=null;
  const TL=()=>state.map && state.map.terrainLayers.find(x=>x.kind==='ietiles');
  /* ---------- fingerprints: what changed since the area was opened */
  function h32(u, h){ h=h==null?0x811c9dc5:h; const b= u instanceof Uint8Array ? u : u && u.buffer ? new Uint8Array(u.buffer,u.byteOffset,u.byteLength) : new TextEncoder().encode(JSON.stringify(u)); for(let i=0;i<b.length;i++){ h^=b[i]; h=Math.imul(h,16777619)>>>0; } return h; }
  function fingerprint(m){
    m=m||state.map; const a=m.area, L=m.terrainLayers.find(x=>x.kind==='ietiles'), ie=m.ie;
    const walls=(a.walls||[]).map(w=>[w.pts,w.base,w.flags]);
    return { SR:h32(a.sr), HT:h32(a.ht), LM:h32(a.lm), LN:a.ln?h32(a.ln):0,
      tiles: L? h32(L.wmask,h32(L.alt,h32(L.prim))) ^ h32(L.door) ^ h32([L.doors.map(d=>d.closedIndex),L.subs,(L.extra||[]).length]) : 0,
      wed: h32([walls, ie&&ie.wedDoors, L&&L.doors.map(d=>d.name)]) };
  }
  /* ---------- what to write */
  function plan(res){
    const m=state.map, ie=m.ie, a=m.area, L=TL(), now=fingerprint(m), was=ie.hash||{}, renamed=res!==ie.res;
    const ch=k=> renamed || was[k]==null || was[k]!==now[k];
    const tilesCh=ch('tiles'), wedCh=ch('wed')||tilesCh, extras=L&&L.extra? L.extra.length : 0, night=!!ie.hasNight;
    const dayTis=(L&&(L.dayTis||L.tis))||ie.res;
    const P=[];
    const add=(name,kind,on,why)=>P.push({name,kind,on,why});
    add(res+'.ARE','are',true,T('siempre','always'));
    let nNew=0; JSON.stringify([ie,a.travel],(k,v)=>{ if(/_new$/.test(k) && v) nNew++; return v; });
    if(nNew){ P.push({name:res+'.tph', kind:'tph', on:true, fixed:true, why:T(`instala los ${nNew} textos nuevos (WeiDU)`,`installs the ${nNew} new texts (WeiDU)`)});
      P.push({name:res+'.tra', kind:'tra', on:true, fixed:true, why:T(`los ${nNew} textos nuevos`,`the ${nNew} new texts`)}); }
    add(res+'.WED','wed',wedCh,wedCh?T('tiles, muros o puertas cambiados','tiles, walls or doors changed'):T('sin cambios','unchanged'));
    if(night) add(res+'N.WED','wedN',wedCh,wedCh?T('versión de noche','night version'):T('sin cambios','unchanged'));
    for(const k of ['SR','HT','LM','LN']){ if(k==='LN' && !a.ln) continue; const c=ch(k); add(res+k+'.BMP','map:'+k,c,c?T('cambiado','changed'):T('sin cambios','unchanged')); }
    if(extras){ add(dayTis+'.TIS','tis',true,T(`${extras} tiles nuevos (+ páginas PVRZ nuevas)`,`${extras} new tiles (+ new PVRZ pages)`));
      if(night) add(dayTis+'N.TIS','tisN',true,T('tiles nuevos de noche (oscurecidos)','new night tiles (darkened)')); }
    add(res+'.MOS','mos',tilesCh,tilesCh?T('minimapa con los tiles nuevos','minimap with the new tiles'):T('sin cambios','unchanged'));
    if(night && renamed && IERES.has(ie.res+'N','MOS')) add(res+'N.MOS','mosN',true,T('copia del minimapa de noche','copy of the night minimap'));
    return P;
  }
  /* ---------- build the files */
  const canvasRGBA=c=>{ const x=c.getContext('2d'); return new Uint8ClampedArray(x.getImageData(0,0,c.width,c.height).data); };
  function nightTile(rgba){ const o=new Uint8ClampedArray(rgba); for(let i=0;i<o.length;i+=4){ o[i]=o[i]*0.5; o[i+1]=o[i+1]*0.55; o[i+2]=Math.min(255,o[i+2]*0.7+8); } return o; }
  async function build(res, P, onStep){
    const m=state.map, ie=m.ie, a=m.area, L=TL(), files=[], notes=[], on=k=>P.some(p=>p.kind===k&&p.on);
    const wedName= on('wed') ? res : (ie.header.wed||ie.res);
    // ARE
    onStep('ARE'); const AR=IESAVE.writeAre(ie, a, {wed:wedName});
    files.push({name:res+'.ARE', data:AR.bytes});
    if(AR.says.length){
      files.push({name:res+'.tph', data:IESAVE.tph(res, AR.says, {title:T('textos nuevos del área','new texts of the area'), notes:[
        T(`Pon este archivo en lib/ de tu mod y ${res}.tra en tra/<idioma>/ (una copia en cada idioma de tu LANGUAGE).`,`Put this file in your mod's lib/ and ${res}.tra in tra/<language>/ (one copy per LANGUAGE of your mod).`),
        T(`En tu .tp2, después de copiar ${res}.ARE a override:  INCLUDE ~%MOD_FOLDER%/lib/${res}.tph~  y luego  LAM ~GF_${res}~`,`In your .tp2, after copying ${res}.ARE to override:  INCLUDE ~%MOD_FOLDER%/lib/${res}.tph~  then  LAM ~GF_${res}~`)]})});
      files.push({name:res+'.tra', data:IESAVE.tra(res, AR.says)});
    }
    if(AR.warn.includes('tiled')) notes.push(T('⚠ El área tiene objetos de tiles con celdas propias: revisa que funcionen.','⚠ The area has tiled objects with their own cells: check they work.'));
    if(AR.warn.includes('trapfx')) notes.push(T('⚠ Alguna trampa de proyectil tenía efectos que este mapa (guardado con una versión anterior) no conserva: vuelve a abrir el área del juego para no perderlos.','⚠ Some projectile trap effects were not kept by this map (saved by an older version): reopen the area from the game to keep them.'));
    // the night tileset may not have as many tiles as the day one: new tiles then get other numbers at night
    const dayTis=L.dayTis||L.tis, baseN=L.baseN, extras=(L.extra||[]).length;
    let nightN=baseN; const tisNbytes= (on('tisN')||on('wedN')) && extras ? await IERES.get(dayTis+'N','TIS') : null;
    if(tisNbytes) nightN=IEF.parseTis(tisNbytes).n;
    const shiftN=Math.max(0,nightN-baseN), remapN= shiftN ? (t=> t>=baseN ? t+shiftN : t) : null;
    // WED (+N)
    if(on('wed')||on('wedN')){ onStep('WED');
      const meta=ie.wedOverlays||[]; const subs=L.subs.map(s=>s&&s.tis);
      if(on('wed')) files.push({name:res+'.WED', data:IESAVE.writeWed(L, dayTis, a.walls, ie.wedDoors||[], meta, subs)});
      if(on('wedN')) files.push({name:res+'N.WED', data:IESAVE.writeWed(L, dayTis+'N', a.walls, ie.wedDoors||[], meta, subs, remapN)}); }
    // maps
    const mp=IESAVE.writeMaps(a, ie.mapSizes||null);
    for(const k of ['SR','HT','LM','LN']) if(on('map:'+k) && mp[k]) files.push({name:res+k+'.BMP', data:mp[k]});
    // TIS (+N) with the new tiles
    if(on('tis')||on('tisN')){ onStep('TIS');
      const tiles=(L.extra||[]).map(canvasRGBA);
      if(on('tis')){ const b=await IERES.get(dayTis,'TIS'); if(!b) throw new Error(dayTis+'.TIS '+T('no está en la carpeta cargada','is not in the loaded folder'));
        const r=await IESAVE.tisAppend(b, tiles, dayTis); files.push({name:dayTis+'.TIS', data:r.tis}); for(const p of r.pvrz) files.push({name:p.name+'.PVRZ', data:p.bytes}); }
      if(on('tisN')){ const b=tisNbytes;
        if(b){ const pad=[]; for(let i=nightN;i<baseN;i++) pad.push(new Uint8ClampedArray(64*64*4).fill(255).map((v,k)=>k%4===3?255:0));   // fewer night tiles: fill the gap
          const r=await IESAVE.tisAppend(b, pad.concat(tiles.map(nightTile)), dayTis+'N'); files.push({name:dayTis+'N.TIS', data:r.tis}); for(const p of r.pvrz) files.push({name:p.name+'.PVRZ', data:p.bytes});
          notes.push(T('🌙 Los tiles nuevos de noche son los de día oscurecidos.','🌙 The new night tiles are the day ones, darkened.')); } } }
    // minimap
    if(on('mos')){ onStep('MOS');
      const W=L.w*64, H=L.h*64, [mw,mh]=ie.mosSize||[Math.floor(W/6.4),Math.floor(H/6.4)];
      const c=IETILES.toCanvas(L,0,0,mw,mh,W/mw); files.push({name:res+'.MOS', data:IEW.mos(canvasRGBA(c),mw,mh)});
      if(ie.hasNight) notes.push(T('🌙 El minimapa de noche no se rehace.','🌙 The night minimap is not remade.')); }
    if(on('mosN')){ const b=await IERES.get(ie.res+'N','MOS'); if(b) files.push({name:res+'N.MOS', data:b}); }
    // check what was written
    try{ const back=IEF.parseAre(AR.bytes); if(back.actors.length!==ie.actors.length || back.doors.length!==ie.doors.length) throw 0; }catch(e){ throw new Error(T('El ARE escrito no se lee bien','The written ARE does not read back')); }
    for(const f of files) if(/\.WED$/i.test(f.name)){ try{ IEF.parseWed(f.data); }catch(e){ throw new Error(f.name+': '+T('no se lee bien','does not read back')); } }
    return {files, notes, says:AR.says.length};
  }
  /* ---------- writing */
  async function writeToDir(dir, files){
    for(const f of files){ const fh=await dir.getFileHandle(f.name,{create:true}), w=await fh.createWritable();
      await w.write(typeof f.data==='string'? new Blob([f.data]) : f.data); await w.close(); }
  }
  /* ---------- dialog */
  function dialog(){
    const m=state.map, ie=m&&m.ie; if(!ie) return;
    const L=TL(); if(!L || !L._ready){ toast(T('⚠ Carga la carpeta del juego para guardar el área (hacen falta sus tiles)','⚠ Load the game folder to save the area (its tiles are needed)'),true); return; }
    if(ie.night){ toast(T('🌙 Vuelve a «Ver de día» antes de guardar','🌙 Switch back to «Show day» before saving'),true); return; }
    const canDir= typeof window.showDirectoryPicker==='function';
    let res=ie.res, P=plan(res);
    const body=mdlModal('💾 '+T('Guardar el área','Save the area'), `<div id="svBody" class="iex" style="font-size:13.5px"></div>`);
    const box=body.querySelector('#svBody');
    const draw=()=>{
      box.innerHTML=`
        <div class="iex-hint">${T('Se guardan como archivos sueltos (como en <b>override</b>) en la carpeta que elijas. Luego tú decides qué meter en tu mod.','They are saved as loose files (as in <b>override</b>) in the folder you choose. Then you decide what goes into your mod.')}</div>
        <div class="iex-row"><label>${T('Nombre del área','Area name')}</label><div class="iex-val"><input class="iex-in mono" id="svRes" maxlength="6" value="${esc(res)}" spellcheck="false"></div></div>
        ${res!==ie.res?`<div class="iex-hint warn">${T('Nombre nuevo: se escriben todos sus archivos con ese nombre. Los tiles siguen siendo los de ','New name: every file of the area is written with it. The tiles stay those of ')+esc(L.dayTis||L.tis)}.TIS</div>`:''}
        <div class="iex-row"><label>${T('Carpeta','Folder')}</label><div class="iex-val"><div class="iex-pt">${canDir?`<button class="iex-btn" id="svDir">📁 ${T('Elegir carpeta…','Choose folder…')}</button><span class="iex-ro" id="svDirName">${dirHandle?esc(dirHandle.name):T('ninguna','none')}</span>`
          : `<span class="iex-ro">${T('Tu navegador no deja elegir carpeta: se descargará un ZIP','Your browser can\'t pick folders: a ZIP will be downloaded')}</span>`}</div></div></div>
        <div class="iex-card plain"><div class="iex-lab">${T('Archivos','Files')}</div>
          ${P.map((p,i)=>`<label class="iex-check" style="margin:7px 0"><input type="checkbox" data-sv="${i}" ${p.on?'checked':''} ${p.kind==='are'||p.fixed?'disabled':''}> <b class="mono" style="min-width:140px;display:inline-block;font-family:ui-monospace,monospace">${esc(p.name)}</b> <i style="margin-left:6px">${esc(p.why)}</i></label>`).join('')}
        </div>
        <div class="iex-btns"><button class="iex-btn big" id="svGo" style="font-weight:600">💾 ${canDir? T('Guardar en la carpeta','Save into the folder') : T('Descargar ZIP','Download ZIP')}</button></div>
        <div id="svOut"></div>`;
      box.querySelector('#svRes').onchange=e=>{ const v=String(e.target.value).toUpperCase().replace(/[^A-Z0-9_#-]/g,'').slice(0,6); if(v){ res=v; P=plan(res); draw(); } };
      box.querySelectorAll('[data-sv]').forEach(cb=>cb.onchange=()=>{ P[+cb.dataset.sv].on=cb.checked; });
      const dirB=box.querySelector('#svDir'); if(dirB) dirB.onclick=async()=>{ try{ dirHandle=await window.showDirectoryPicker({id:'gf-ie-area', mode:'readwrite'}); draw(); }catch(e){ /* cancelled */ } };
      box.querySelector('#svGo').onclick=go;
    };
    const go=async()=>{
      const out=box.querySelector('#svOut');
      if(canDir && !dirHandle){ out.innerHTML=`<div class="iex-hint warn">${T('Elige antes una carpeta.','Choose a folder first.')}</div>`; return; }
      try{
        const r=await build(res,P,s=>{ out.innerHTML=`<div class="iex-hint">⏳ ${s}…</div>`; });
        if(canDir){ if(dirHandle.requestPermission && (await dirHandle.requestPermission({mode:'readwrite'}))!=='granted') throw new Error(T('Sin permiso para escribir en la carpeta','No permission to write into the folder'));
          await writeToDir(dirHandle, r.files); }
        else { const z=await IEW.zip(r.files.map(f=>({name:f.name, data:f.data}))); const a=document.createElement('a'); a.href=URL.createObjectURL(z); a.download=res+'_override.zip'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000); }
        out.innerHTML=`<div class="iex-card plain"><div class="iex-lab">✅ ${T('Guardado','Saved')} ${canDir? T('en','in')+' <b>'+esc(dirHandle.name)+'</b>' : ''} · ${r.files.length} ${T('archivos','files')}</div>
          ${r.files.map(f=>`<div class="iex-li"><span style="font-family:ui-monospace,monospace">${esc(f.name)}</span><em>${Math.max(1,Math.round((f.data.length||f.data.byteLength||0)/1024))} KB</em></div>`).join('')}
          ${r.says?`<div class="iex-hint" style="margin-top:10px">💬 ${T(`Hay ${r.says} textos nuevos: van en ${res}.tra y los instala WeiDU con ${res}.tph. En tu mod: ${res}.tph en lib/, ${res}.tra en tra/<idioma>/ y en tu .tp2 «INCLUDE ~%MOD_FOLDER%/lib/${res}.tph~» y «LAM ~GF_${res}~». Sin eso, esos campos quedan con su texto anterior.`,`There are ${r.says} new texts: they are in ${res}.tra and WeiDU installs them with ${res}.tph. In your mod: ${res}.tph in lib/, ${res}.tra in tra/<language>/, and in your .tp2 «INCLUDE ~%MOD_FOLDER%/lib/${res}.tph~» and «LAM ~GF_${res}~». Without it, those fields keep their previous text.`)}</div>`:''}
          ${r.notes.map(n=>`<div class="iex-hint">${esc(n)}</div>`).join('')}
          <div class="iex-hint">${T('Para probarlo en el juego: copia estos archivos a la carpeta override del juego (o mételos en tu mod).','To try it in the game: copy these files to the game\'s override folder (or put them in your mod).')}</div></div>`;
        toast('💾 '+res+': '+r.files.length+' '+T('archivos guardados','files saved'));
      }catch(e){ console.error(e); out.innerHTML=`<div class="iex-hint warn">⚠ ${esc(e&&e.message||String(e))}</div>`; }
    };
    draw();
  }
  return { fingerprint, plan, build, dialog, writeToDir, get dir(){ return dirHandle; }, set dir(v){ dirHandle=v; } };
})();
