"use strict";
/* ============================================================ DOCUMENT (v8): the map file you work on
   · Its name in the menu bar (and the window title), with a dot while it has changes not saved.
   · Guardar (Ctrl+S) writes on the same .json once it has one (opened or saved with the browser's file
     dialog — Chrome / Edge); the first time it asks where. Guardar como… (Ctrl+Shift+S) always asks.
     Without that API (Firefox) the map downloads, as before.
   · Recent maps (Archivo menu and start screen), kept in this browser.
   · Autosave: every minute or so while there are changes, the map is kept in this browser; if the page
     closes or breaks, the start screen offers to recover it. Saving the map clears it.
   · Leaving the page with changes not saved asks first. */
const GFDOC=(()=>{
  const TEST=/[?&]nostart\b/.test(location.search);       // tests: no «leave the page?» question
  const X=(es,en)=> state.lang==='en'? en : es;
  let name=null, handle=null, rev=0, savedRev=0, autoRev=0, lastMap=null, pending=null, pendingT=0, busy=false;
  let recent=[], auto=null, autoEvery=60000, autoAt=Date.now();

  /* ---------- changes: every undo step (objects, terrain, areas, game areas) and undo / redo themselves */
  function touch(){ rev++; ui(); }
  function untouch(){ rev--; ui(); }
  for(const A of [state.undo, state.redo]){ const p0=A.push; A.push=function(){ touch(); return p0.apply(this,arguments); }; }
  const modified=()=> rev!==savedRev;

  /* ---------- the document changes when state.map is another map (new, opened, imported, game area…) */
  function autoName(m){ return (m.source && m.source.name) || (m.ie && m.ie.res) || null; }
  function watch(){
    if(state.map===lastMap) return;
    lastMap=state.map; const p= pending && Date.now()-pendingT<20000 ? pending : null; pending=null;
    name= p && p.name || autoName(state.map); handle= p && p.handle || null;
    savedRev= p && p.modified ? -1 : rev; ui();
  }
  function expect(nm, h, mod){ pending={name:nm||null, handle:h||null, modified:!!mod}; pendingT=Date.now(); }
  function ui(){
    const d=$('mbDoc'), mod=modified(); if(!d) return;
    d.classList.toggle('mod',mod);
    $('mbName').textContent= name || X('Sin título','Untitled');
    $('mbSrc').textContent= handle? '' : (mod || name)? X('· no guardado en disco','· not saved to disk') : '';
    d.title= mod? X('Hay cambios sin guardar (Ctrl+S)','Unsaved changes (Ctrl+S)') : handle? X('Guardado','Saved') : '';
    document.title=(mod?'● ':'')+(name || X('Sin título','Untitled'))+' — GateForge';
  }

  /* ---------- small IndexedDB store */
  function db(){ return new Promise((ok,ko)=>{ const r=indexedDB.open('gateforge-doc',1); r.onupgradeneeded=()=>{ if(!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv'); }; r.onsuccess=()=>ok(r.result); r.onerror=()=>ko(r.error); }); }
  async function kv(mode, fn){ const d=await db(); try{ return await new Promise((ok,ko)=>{ const t=d.transaction('kv',mode), q=fn(t.objectStore('kv')); t.oncomplete=()=>ok(q&&q.result); t.onerror=()=>ko(t.error); }); } finally{ d.close(); } }
  const get=k=>kv('readonly',s=>s.get(k)).catch(()=>null), put=(k,v)=>kv('readwrite',s=>s.put(v,k)).catch(e=>console.warn('doc',e)), del=k=>kv('readwrite',s=>s.delete(k)).catch(()=>{});

  /* ---------- save / open */
  const json=()=>JSON.stringify(serializeMap(),null,1);
  async function jsonAsync(){ try{ await TiledMask.preEncode(state.map.terrainLayers.map(L=>L.mask)); return json(); } finally{ TiledMask.PRE=new Map(); } }
  const safe=s=>String(s||'mapa').replace(/\.json$/i,'').replace(/[^\w\- .()áéíóúñüÁÉÍÓÚÑÜ]+/g,'_').trim()||'mapa';
  async function perm(h, ask){ try{ const o={mode:'readwrite'}; if(await h.queryPermission(o)==='granted') return true; return ask? (await h.requestPermission(o))==='granted' : false; }catch(_e){ return false; } }
  async function write(h, text){ const w=await h.createWritable(); await w.write(text); await w.close(); }
  function saved(){ savedRev=rev; autoRev=rev; auto=null; del('autosave'); ui(); if(typeof GFSTART!=='undefined') GFSTART.draw(); }
  async function save(){
    if(busy) return; if(!handle) return saveAs();
    busy=true;
    try{ if(!(await perm(handle,true))){ busy=false; return saveAs(); }
      toast(t('t_saving')); await write(handle, await jsonAsync()); saved(); addRecent(handle, name); toast('💾 '+X('Guardado','Saved')+' · '+handle.name); return true; }
    catch(e){ console.error(e); toast('⚠ '+X('No se pudo guardar: ','Could not save: ')+(e&&e.message||e), true); return false; }
    finally{ busy=false; }
  }
  async function saveAs(){
    if(busy) return; busy=true;
    try{
      if(window.showSaveFilePicker){
        let h; try{ h=await window.showSaveFilePicker({id:'gf-maps', suggestedName:safe(name)+'.json', types:[{description:X('Mapa de GateForge','GateForge map'), accept:{'application/json':['.json']}}]}); }
        catch(_e){ return false; }                                     // cancelled
        toast(t('t_saving')); await write(h, await jsonAsync()); handle=h; name=h.name.replace(/\.json$/i,''); saved(); addRecent(h, name); toast('💾 '+X('Guardado','Saved')+' · '+h.name); return true;
      }
      toast(t('t_saving'));                                            // no file API: download, as before
      const blob=new Blob([await jsonAsync()],{type:'application/json'}), a=document.createElement('a');
      a.href=URL.createObjectURL(blob); a.download=safe(name)+'.json'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
      saved(); toast(t('t_saved')); return true;
    } catch(e){ console.error(e); toast('⚠ '+X('No se pudo guardar: ','Could not save: ')+(e&&e.message||e), true); return false; }
    finally{ busy=false; }
  }
  async function openHandle(h){
    let d; try{ const f=await h.getFile(); d=JSON.parse(await f.text()); }
    catch(e){ if(e && e.name==='NotFoundError'){ toast('⚠ '+X('Ese archivo ya no está','That file is gone'),true); removeRecent(h); } else toast(t('t_badJson'),true); return false; }
    if(!d || d.format!=='lionheart-map'){ toast(t('t_notMap'),true); return false; }
    if(modified() && !confirm(X('El mapa actual tiene cambios sin guardar. ¿Abrir otro de todas formas?','The current map has unsaved changes. Open another one anyway?'))) return false;
    expect(h.name.replace(/\.json$/i,''), h); loadMap(d); addRecent(h, h.name.replace(/\.json$/i,'')); return true;
  }
  async function open(){
    if(window.showOpenFilePicker){
      let hs; try{ hs=await window.showOpenFilePicker({id:'gf-maps', types:[{description:X('Mapa de GateForge','GateForge map'), accept:{'application/json':['.json']}}]}); }catch(_e){ return false; }
      return openHandle(hs[0]);
    }
    $('mapInput').click(); return 'input';
  }
  // a map picked with the old file input: its name (no handle: Guardar asks where the first time)
  $('mapInput').addEventListener('change', e=>{ const f=e.target.files && e.target.files[0]; if(f) expect(f.name.replace(/\.json$/i,''), null); }, true);
  $('btnSave').onclick=()=>save();
  $('btnOpen').onclick=()=>open();

  /* ---------- recent maps */
  function when(ms){ const s=(Date.now()-ms)/1000;
    if(s<90) return X('ahora','now'); if(s<3600) return X(`hace ${Math.round(s/60)} min`,`${Math.round(s/60)} min ago`);
    if(s<86400) return X(`hace ${Math.round(s/3600)} h`,`${Math.round(s/3600)} h ago`); if(s<172800) return X('ayer','yesterday');
    return new Date(ms).toLocaleDateString(state.lang==='en'?'en-GB':'es-ES',{day:'numeric',month:'short'}); }
  const recents=()=> recent.map(r=>({...r, when:when(r.time)}));
  async function addRecent(h, nm){
    try{ const out=[{name:nm||h.name, handle:h, time:Date.now()}];
      for(const r of recent){ let same=false; try{ same=await r.handle.isSameEntry(h); }catch(_e){} if(!same) out.push(r); }
      recent=out.slice(0,8); await put('recent', recent); if(typeof GFSTART!=='undefined') GFSTART.draw(); }catch(e){ console.warn('recent',e); }
  }
  async function removeRecent(h){ const out=[]; for(const r of recent){ let same=false; try{ same=await r.handle.isSameEntry(h); }catch(_e){} if(!same) out.push(r); } recent=out; await put('recent',recent); if(typeof GFSTART!=='undefined') GFSTART.draw(); }
  async function clearRecents(){ recent=[]; await put('recent',[]); if(typeof GFSTART!=='undefined') GFSTART.draw(); }
  async function openRecent(r){ if(!(await perm(r.handle,true))){ toast('⚠ '+X('Sin permiso para abrir ','No permission to open ')+r.name,true); return false; } return openHandle(r.handle); }

  /* ---------- autosave */
  const hasAutosave=()=>!!auto;
  const autosaveInfo=()=> auto? `${auto.name||X('Sin título','Untitled')} · ${when(auto.time)}` : '';
  async function autosave(force){
    if(busy || !modified() || rev===autoRev) return;
    if(!force && Date.now()-autoAt<autoEvery) return;
    autoAt=Date.now(); const r0=rev, t0=performance.now();
    try{ let map; TiledMask.RAW=true; try{ map=serializeMap(); } finally{ TiledMask.RAW=false; }
      auto={name, time:Date.now()}; await put('autosave', {...auto, map}); autoRev=r0;         // the store copies it at once (painting can go on)
      if(performance.now()-t0>800) autoEvery=Math.min(600000, autoEvery*2);                   // a very big map: less often
    }catch(e){ console.warn('autosave',e); }
  }
  async function recover(){
    const a=await get('autosave'); if(!a || !(a.map || a.json)){ auto=null; toast(X('No hay nada que recuperar','Nothing to recover'),true); return false; }
    let d; try{ d= a.map || JSON.parse(a.json); }catch(_e){ toast(t('t_badJson'),true); return false; }
    expect(a.name, null, true); loadMap(d); toast('↺ '+X('Mapa recuperado: guárdalo con Ctrl+S','Map recovered: save it with Ctrl+S')); return true;
  }
  async function discardAutosave(){ auto=null; await del('autosave'); if(typeof GFSTART!=='undefined') GFSTART.draw(); }

  /* ---------- start screen: recover + recent maps */
  const FILE='<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 1.5h5.5L13 5v9.5H4z" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M9.5 1.5V5H13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function renderStart(host){
    if(!host) return; let h='';
    if(auto) h+=`<div class="gfs-recover"><div class="t">${X('Hay un mapa sin guardar','There is an unsaved map')}<small>${esc(autosaveInfo())}</small></div><button class="pri" data-d="recover">${X('Recuperar','Recover')}</button><button data-d="discard">${X('Descartar','Discard')}</button></div>`;
    if(recent.length) h+=`<div class="gfs-recent"><div class="h">${X('Recientes','Recent')}</div>${recent.slice(0,4).map((r,i)=>`<button class="r" data-d="r${i}">${FILE}<span class="n">${esc(r.name)}</span><span class="w">${esc(when(r.time))}</span></button>`).join('')}</div>`;
    host.innerHTML=h;
    host.onclick=async e=>{ const b=e.target.closest('[data-d]'); if(!b) return; const a=b.dataset.d;
      if(a==='discard') return discardAutosave();
      const ok= a==='recover'? await recover() : await openRecent(recent[+a.slice(1)]);
      if(ok && typeof GFSTART!=='undefined') GFSTART.hide(); };
  }

  /* ---------- start */
  window.addEventListener('beforeunload', e=>{ if(!TEST && modified()){ e.preventDefault(); e.returnValue=''; } });
  document.addEventListener('visibilitychange', ()=>{ if(document.hidden) autosave(true); });
  async function init(){
    lastMap=state.map; ui();
    const [r,a]=await Promise.all([get('recent'), get('autosave')]);
    recent=Array.isArray(r)? r.filter(x=>x && x.handle) : [];
    auto= a && (a.map || a.json) ? {name:a.name, time:a.time} : null;
    if(typeof GFSTART!=='undefined') GFSTART.draw();
    setInterval(()=>{ watch(); autosave(false); }, 400);
  }
  window.addEventListener('gf:lang', ui);
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init); else init();
  return { save, saveAs, open, openHandle, openRecent, recents, clearRecents, hasAutosave, autosaveInfo, recover, discardAutosave, autosave, renderStart, expect, touch, untouch, modified,
    get name(){ return name; }, get handle(){ return handle; }, get rev(){ return rev; } };
})();
