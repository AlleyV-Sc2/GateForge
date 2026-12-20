"use strict";
/* ============================================================ MENU MUSIC
   Music under the start screen (ui/start_screen.js) only — never in the editor — low (15 %),
   fading in and out, with no controls of its own. GateForge doesn't ship game music: it plays the
   user's own copy, put in the GateForge folder as
       assets/music/menu.ogg   (or .mp3 / .wav)
   or in parts (WAV), played one after another and looped:
       assets/music/menu1.wav, menu2.wav…   (e.g. Icewind Dale's theme, music/theme/themea…themed
                                             exported to WAV with NearInfinity)
   A file picked with GateForge v6.3 (kept in this browser) is used too.
   First of all, the «Música» folder of «Mi carpeta» (Dependencias, loader/custom_folder.js): it lives outside
   GateForge, so a new version doesn't lose it; any file names, played in name order.
   Browsers only let sound start after a click or a key: it waits for the first one. */
const MENUMUSIC=(()=>{
  const VOL=0.15, EXTS=['ogg','mp3','wav'], DIR='assets/music/';   // few names: a missing one is a console line each
  let list=[], idx=0, au=null, fadeT=null, waiting=false, ready=false, cont=false;

  /* ---------- sources: a file kept by v6.3 (IndexedDB) or assets/music/menu… */
  function oldPick(){ return new Promise(ok=>{ try{ const r=indexedDB.open('gateforge-music',1);
    r.onupgradeneeded=()=>{ if(!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv'); };
    r.onsuccess=()=>{ const d=r.result; try{ const q=d.transaction('kv').objectStore('kv').get('menuMusic'); q.onsuccess=()=>{ d.close(); ok(Array.isArray(q.result)? q.result.filter(x=>x&&x.blob) : []); }; q.onerror=()=>{ d.close(); ok([]); }; }catch(_e){ d.close(); ok([]); } };
    r.onerror=()=>ok([]); }catch(_e){ ok([]); } }); }
  // does this file exist? (an <audio> that can play it)
  const probe=src=>new Promise(ok=>{ const a=new Audio(); let done=false; const end=v=>{ if(done) return; done=true; a.oncanplay=a.onloadedmetadata=a.onerror=null; a.removeAttribute('src'); try{ a.load(); }catch(_e){} ok(v); };
    a.preload='metadata'; a.oncanplay=a.onloadedmetadata=()=>end(true); a.onerror=()=>end(false); setTimeout(()=>end(false),4000); a.src=src; });
  async function find(){
    if(typeof MYDEP!=='undefined' && MYDEP.music.length) return MYDEP.music;
    const old=await oldPick(); if(old.length) return old.map(x=>({name:x.name, src:URL.createObjectURL(x.blob)}));
    for(const e of EXTS) if(await probe(DIR+'menu.'+e)) return [{name:'menu', src:DIR+'menu.'+e}];
    for(const e of ['wav']) if(await probe(DIR+'menu1.'+e)){
      const out=[{name:'menu1', src:DIR+'menu1.'+e}];
      for(let k=2;k<=24;k++){ const s=DIR+'menu'+k+'.'+e; if(!(await probe(s))) break; out.push({name:'menu'+k, src:s}); }
      return out; }
    return [];
  }

  /* ---------- playback */
  const shown=()=> typeof GFSTART!=='undefined' && GFSTART.visible;
  function fade(to, ms, then){
    clearInterval(fadeT); if(!au) return; const from=au.volume, t0=performance.now();
    fadeT=setInterval(()=>{ const k=Math.min(1,(performance.now()-t0)/ms); if(au) au.volume=Math.max(0,Math.min(1,from+(to-from)*k)); if(k>=1){ clearInterval(fadeT); fadeT=null; if(then) then(); } }, 50);
  }
  function load(){
    if(au){ au.pause(); au.onended=null; }
    au=new Audio(list[idx].src); au.volume=0; au.loop= list.length===1;
    au.onended=()=>{ idx=(idx+1)%list.length; load(); au.volume=VOL; cont=true; play(); };   // the next part follows on, no fade
  }
  async function play(){
    if(!list.length || !shown()) return;
    if(!au) load();
    if(!au.paused){ fade(VOL, 1200); return; }
    try{ await au.play(); if(cont){ cont=false; au.volume=VOL; } else fade(VOL, 2500); }
    catch(_e){ wait(); }                                     // no click yet: the browser says no
  }
  function stop(){ if(au && !au.paused) fade(0, 900, ()=>{ if(au && !shown()) au.pause(); }); }
  function wait(){
    if(waiting) return; waiting=true;
    const go=()=>{ waiting=false; removeEventListener('pointerdown',go,true); removeEventListener('keydown',go,true); setTimeout(play,0); };
    addEventListener('pointerdown',go,true); addEventListener('keydown',go,true);
  }
  // the files are looked for the first time the start screen shows (never with ?nostart)
  let finding=null;
  const ensure=()=> finding || (finding=find().then(l=>{ list=l; },e=>{ console.warn('menu music',e); list=[]; }));
  function sync(){ if(!ready) return; if(shown()) ensure().then(()=>{ if(shown()) play(); }); else stop(); }
  // my folder was loaded (or changed): look again, and change to its music if the screen shows
  function refresh(){ const had=list.length; finding=null; if(au){ clearInterval(fadeT); au.pause(); au.onended=null; au=null; } idx=0; list=[]; cont=false;
    if(ready) ensure().then(()=>{ if(shown()) play(); }); return had; }
  function init(){
    ready=true;
    document.addEventListener('visibilitychange',()=>{ if(document.hidden) stop(); else sync(); });
    sync();
  }
  return { init, sync, play, stop, refresh, draw(){}, get list(){ return list; }, get audio(){ return au; }, get volume(){ return VOL; } };
})();
if(typeof document!=='undefined'){ if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',()=>MENUMUSIC.init()); else MENUMUSIC.init(); }
