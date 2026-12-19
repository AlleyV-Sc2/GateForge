"use strict";
/* ============================================================ MENU MUSIC
   Music under the start screen (#empty), low, never in the way: the user's own copy of a theme
   (AlleyV's choice: Icewind Dale's), picked once — mp3 / ogg / wav / flac, one file or several
   played in order (e.g. themea…themed exported to WAV from the game's music/theme/ with NearInfinity)
   — and kept in this browser (IndexedDB). Game music is not shipped with GateForge.
   · volume 15 % by default (slider 0-40 %), fades in and out;
   · plays only while the start screen shows; stops when a map opens;
   · browsers only let sound start after a click or a key: it waits for the first one. */
const MENUMUSIC=(()=>{
  const KEY='gf.music', DB='gateforge-music', ST='kv', REC='menuMusic';   // its own database (the brush library has «gateforge»)
  let list=[], idx=0, au=null, url=null, cfg={on:true, vol:0.15}, fadeT=null, waiting=false;
  try{ Object.assign(cfg, JSON.parse(localStorage.getItem(KEY)||'{}')); }catch(_e){}
  const save=()=>{ try{ localStorage.setItem(KEY, JSON.stringify(cfg)); }catch(_e){} };
  const en=()=> typeof state!=='undefined' && state.lang==='en';
  const T=(es,e)=> en()? e : es;

  /* ---------- the files, kept in IndexedDB */
  function db(){ return new Promise((ok,ko)=>{ const r=indexedDB.open(DB,1); r.onupgradeneeded=()=>{ if(!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST); }; r.onsuccess=()=>ok(r.result); r.onerror=()=>ko(r.error); }); }
  async function put(v){ const d=await db(); await new Promise((ok,ko)=>{ const t=d.transaction(ST,'readwrite'); t.objectStore(ST).put(v,REC); t.oncomplete=ok; t.onerror=()=>ko(t.error); }); d.close(); }
  async function get(){ const d=await db(); const v=await new Promise((ok,ko)=>{ const t=d.transaction(ST,'readonly'), q=t.objectStore(ST).get(REC); q.onsuccess=()=>ok(q.result); q.onerror=()=>ko(q.error); }); d.close(); return v; }

  /* ---------- playback */
  const shown=()=>{ const e=document.getElementById('empty'); return !!e && e.style.display!=='none' && e.offsetParent!==null; };
  function fade(to, ms, then){
    clearInterval(fadeT); if(!au) return; const from=au.volume, t0=performance.now();
    fadeT=setInterval(()=>{ const k=Math.min(1,(performance.now()-t0)/ms); if(au) au.volume=Math.max(0,Math.min(1,from+(to-from)*k)); if(k>=1){ clearInterval(fadeT); fadeT=null; if(then) then(); } }, 50);
  }
  function load(){
    if(au){ au.pause(); au.onended=null; } if(url) URL.revokeObjectURL(url);
    const f=list[idx]; url=URL.createObjectURL(f.blob); au=new Audio(url); au.volume=0; au.loop= list.length===1;
    au.onended=()=>{ idx=(idx+1)%list.length; load(); au.volume=cfg.vol; cont=true; play(); };   // next part: no fade, it follows on
  }
  let cont=false;
  async function play(){
    if(!list.length || !cfg.on || !shown()) return;
    if(!au) load();
    if(!au.paused){ fade(cfg.vol, 1200); return; }
    try{ await au.play(); if(cont){ cont=false; au.volume=cfg.vol; } else fade(cfg.vol, 2500); draw(); }
    catch(_e){ wait(); }                                     // no click yet: the browser says no
  }
  function stop(){ if(au && !au.paused) fade(0, 900, ()=>au && au.pause()); }
  function wait(){
    if(waiting) return; waiting=true;
    const go=()=>{ waiting=false; removeEventListener('pointerdown',go,true); removeEventListener('keydown',go,true); setTimeout(play,0); };
    addEventListener('pointerdown',go,true); addEventListener('keydown',go,true);
  }
  function sync(){ if(shown() && cfg.on) play(); else stop(); draw(); }

  /* ---------- the little box on the start screen */
  function draw(){
    const b=document.getElementById('mmPlay'), n=document.getElementById('mmName'), v=document.getElementById('mmVol'), p=document.getElementById('mmPick');
    if(!b) return;
    const has=list.length>0;
    b.textContent= !has ? '♪' : cfg.on ? '🔊' : '🔇';
    b.title= !has ? T('Elige la música del menú (tu copia: mp3, ogg, wav…)','Pick the menu music (your copy: mp3, ogg, wav…)')
      : cfg.on ? T('Silenciar la música','Mute the music') : T('Poner la música','Play the music');
    n.textContent= has ? (list.length>1 ? list[idx].name+' ('+(idx+1)+'/'+list.length+')' : list[0].name) : T('Música del menú','Menu music');
    v.style.display= has ? '' : 'none'; v.value=Math.round(cfg.vol*100); v.title=T('Volumen','Volume')+' '+Math.round(cfg.vol*100)+' %';
    p.style.display= has ? '' : 'none'; p.title=T('Cambiar la música (puedes elegir varios archivos: suenan en orden)','Change the music (you can pick several files: they play in order)');
  }
  async function pick(files){
    files=[...files].filter(f=>/^audio\//.test(f.type) || /\.(mp3|ogg|oga|wav|flac|m4a|opus|webm)$/i.test(f.name)).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
    if(!files.length){ if(typeof toast==='function') toast(T('⚠ Elige archivos de audio (mp3, ogg, wav, flac)','⚠ Pick audio files (mp3, ogg, wav, flac)'),true); return; }
    list=files.map(f=>({name:f.name.replace(/\.[^.]+$/,''), blob:f})); idx=0;
    if(au){ au.pause(); au=null; }
    try{ await put(list.map(x=>({name:x.name, blob:x.blob}))); }catch(e){ console.warn('menu music',e); }
    cfg.on=true; save(); draw(); play();
  }
  function build(){
    const cover=document.querySelector('#empty .cover'); if(!cover || document.getElementById('mmPlay')) return;
    const box=document.createElement('div'); box.className='cover-music'; box.setAttribute('role','group');
    box.innerHTML=`<button class="cover-music-b" id="mmPlay">♪</button><span class="cover-music-n" id="mmName"></span>
      <input type="range" id="mmVol" min="0" max="40" step="1"><button class="cover-music-b mini" id="mmPick">…</button>
      <input type="file" id="mmFile" accept="audio/*,.mp3,.ogg,.wav,.flac,.m4a,.opus" multiple hidden>`;
    cover.appendChild(box);
    const file=box.querySelector('#mmFile');
    box.querySelector('#mmPlay').onclick=()=>{ if(!list.length){ file.click(); return; } cfg.on=!cfg.on; save(); sync(); };
    box.querySelector('#mmPick').onclick=()=>file.click();
    file.onchange=e=>{ const f=[...e.target.files]; e.target.value=''; if(f.length) pick(f); };
    box.querySelector('#mmVol').oninput=e=>{ cfg.vol=Math.max(0,Math.min(0.4,(+e.target.value||0)/100)); save(); if(au && !au.paused){ clearInterval(fadeT); au.volume=cfg.vol; } draw(); };
    draw();
  }
  async function init(){
    build();
    try{ const v=await get(); if(Array.isArray(v) && v.length) list=v.filter(x=>x && x.blob).map(x=>({name:x.name, blob:x.blob})); }catch(e){ console.warn('menu music',e); }
    draw();
    const e=document.getElementById('empty');
    if(e) new MutationObserver(sync).observe(e,{attributes:true, attributeFilter:['style','class']});
    document.addEventListener('visibilitychange',()=>{ if(document.hidden) stop(); else sync(); });
    sync();
  }
  return { init, pick, play, stop, draw, get list(){ return list; }, get audio(){ return au; }, get cfg(){ return cfg; } };
})();
if(typeof document!=='undefined'){ if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',()=>MENUMUSIC.init()); else MENUMUSIC.init(); }
