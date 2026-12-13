"use strict";
/* GateForge — resource picker (popup), like DLTCEP's «Browse» buttons.
   RESPICK.open(type, current, onChoose): the files of that type in the loaded game / exported folder
   (IERES), with a search box and, as they scroll into view: creature and item names (from
   dialog.tlk), item icons and BAM first frames, area names, ▶ to listen to plain WAV sounds.
   «Use …» keeps a name that is not (yet) in the game. Without the game loaded it offers to load it. */
const RESPICK=(()=>{
  const en=()=>state.lang==='en', T=(es,e)=>en()?e:es;
  const LABEL={CRE:['Criatura','Creature'], ITM:['Objeto','Item'], BAM:['Animación','Animation'], WAV:['Sonido','Sound'], BCS:['Script','Script'], DLG:['Diálogo','Dialog'],
    ARE:['Área','Area'], PRO:['Proyectil','Projectile'], MVE:['Vídeo','Movie'], BMP:['Imagen','Picture'], SPL:['Conjuro','Spell'], STO:['Tienda','Store'], EFF:['Efecto','Effect'], VVC:['Efecto visual','Visual effect']};
  let M=null, S=null, cache=new Map(), queue=[], busy=0, gen=0;
  const u16=(d,o)=>d[o]|d[o+1]<<8, u32=(d,o)=>(d[o]|d[o+1]<<8|d[o+2]<<16|d[o+3]<<24)>>>0, rs=(d,o)=>{ let s=''; for(let i=0;i<8&&d[o+i];i++) s+=String.fromCharCode(d[o+i]); return s.toUpperCase(); };
  const inflate=async b=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  async function bamBytes(res){ let b=await IERES.get(res,'BAM'); if(b && b.length>12 && String.fromCharCode(b[0],b[1],b[2],b[3])==='BAMC') b=await inflate(b.subarray(12)); return b; }
  // first frame of the first cycle as a small canvas
  async function bamThumb(res, cyc){
    const b=await bamBytes(res); if(!b) return null; const B=IEWMP.parseBam(b);
    let fi=-1; for(let c=cyc||0;c<B.cycles.length && fi<0;c++) fi=IEWMP.iconFrame(B,c); if(fi<0) return null;
    const pages=new Map(); if(B.v===2) for(const p of B.pages){ const pb=await IERES.get(IEWMP.pageName(p),'PVRZ'); if(pb) pages.set(p, await IEF.parsePvrz(pb)); }
    const F=IEWMP.frameRGBA(B,fi,pages); if(!F) return null;
    const c=document.createElement('canvas'); c.width=F.w; c.height=F.h; c.getContext('2d').putImageData(new ImageData(F.rgba,F.w,F.h),0,0); return c;
  }
  // what a row shows next to the name: {text, thumb(canvas), play}
  async function detail(rt, res){
    const key=rt+':'+res; if(cache.has(key)) return cache.get(key);
    let out={};
    try{
      if(rt==='ARE') out.text=IERES.areaName(res);
      else if(rt==='CRE'){ const d=await IERES.get(res,'CRE'); if(d){ const sr=u32(d,0x08), s2=u32(d,0x0C); out.text=IERES.str(sr)||IERES.str(s2)||''; } }
      else if(rt==='ITM'){ const d=await IERES.get(res,'ITM'); if(d){ out.text=IERES.str(u32(d,0x0C))||IERES.str(u32(d,0x08))||''; const ic=rs(d,0x3A); if(ic) out.thumb=await bamThumb(ic,1).catch(()=>null)||await bamThumb(ic,0).catch(()=>null); } }
      else if(rt==='BAM' || rt==='VVC'){ out.thumb=await bamThumb(res,0).catch(()=>null); }
      else if(rt==='SPL'){ const d=await IERES.get(res,'SPL'); if(d){ out.text=IERES.str(u32(d,0x08))||''; const ic=rs(d,0x3A); if(ic) out.thumb=await bamThumb(ic,0).catch(()=>null); } }
      else if(rt==='WAV'){ out.play=true; }
    }catch(e){ out={}; }
    cache.set(key,out); return out;
  }
  function pump(){ while(busy<4 && queue.length){ const job=queue.shift(); busy++; detail(job.rt,job.res).then(d=>{ busy--; if(job.g===gen) job.done(d); pump(); }); } }
  // ▶ a plain RIFF/WAVE (compressed WAVC / ACM sounds can't be played here)
  let audio=null;
  async function play(res, btn){
    try{ const b=await IERES.get(res,'WAV'); if(!b){ toast(T('No está en el juego','Not in the game'),true); return; }
      if(String.fromCharCode(b[0],b[1],b[2],b[3])!=='RIFF'){ toast(T('Este sonido está comprimido (ACM): no se puede escuchar aquí','This sound is compressed (ACM): it can\'t be played here'),true); return; }
      if(audio){ audio.pause(); URL.revokeObjectURL(audio.src); } audio=new Audio(URL.createObjectURL(new Blob([b],{type:'audio/wav'}))); audio.play(); if(btn){ btn.textContent='🔊'; audio.onended=()=>btn.textContent='▶'; }
    }catch(e){ toast('⚠ '+(e&&e.message||e),true); }
  }
  function ensure(){
    if(M) return;
    M=document.createElement('div'); M.id='rpModal'; M.className='modal-bg';
    M.innerHTML=`<div class="modal rp-modal"><button class="modal-x" id="rpClose">✕</button>
      <div class="rp-head"><span id="rpTitle"></span><input type="search" id="rpSearch" spellcheck="false" autocomplete="off"><span id="rpCount"></span></div>
      <div class="rp-list" id="rpList"></div>
      <div class="rp-foot"><button class="mini-btn" id="rpUse"></button><button class="mini-btn" id="rpClear"></button><span class="rp-note" id="rpNote"></span></div></div>`;
    document.body.appendChild(M);
    M.addEventListener('click',e=>{ if(e.target===M) close(); });
    M.querySelector('#rpClose').onclick=close;
    M.querySelector('#rpSearch').oninput=e=>{ S.q=e.target.value; draw(); };
    M.querySelector('#rpSearch').onkeydown=e=>{ if(e.key==='Escape'){ e.stopPropagation(); close(); } if(e.key==='Enter'){ const f=M.querySelector('.rp-row'); if(f) choose(f.dataset.res); else useTyped(); } };
    M.querySelector('#rpUse').onclick=useTyped;
    M.querySelector('#rpClear').onclick=()=>choose('');
  }
  function useTyped(){ const v=String(S.q||'').toUpperCase().replace(/[^A-Z0-9_#!$\-]/g,'').slice(0,8); if(v) choose(v); }
  function choose(v){ const cb=S&&S.cb; close(); if(cb) cb(v); }
  function close(){ if(M) M.classList.remove('show'); gen++; queue.length=0; if(audio) audio.pause(); }
  function draw(){
    const list=M.querySelector('#rpList'), q=String(S.q||'').trim().toLowerCase();
    M.querySelector('#rpUse').textContent= q ? T('Usar «','Use «')+q.toUpperCase().slice(0,8)+'»' : T('Escribe un nombre para usarlo','Type a name to use it');
    M.querySelector('#rpUse').disabled=!q;
    M.querySelector('#rpClear').textContent='∅ '+T('Dejar vacío','Leave empty');
    if(!IERES.loaded){
      list.innerHTML=`<div class="rp-empty">${T('Para elegir de la lista, carga la carpeta del juego (o tu base de datos exportada con NearInfinity).','To choose from the list, load the game folder (or your database exported with NearInfinity).')}<br><button class="lhbtn small" id="rpLoad">📁 ${T('Cargar el juego…','Load the game…')}</button></div>`;
      list.querySelector('#rpLoad').onclick=()=>{ const keep=S; close(); IEAREA.pickFolder({noList:true}); const t0=Date.now(), iv=setInterval(()=>{ if(IERES.loaded){ clearInterval(iv); open(keep.rt,keep.cur,keep.cb); } else if(Date.now()-t0>600000) clearInterval(iv); },700); };
      M.querySelector('#rpCount').textContent=''; return; }
    const all=S.all, names=S.names, match=all.filter(r=>!q || r.toLowerCase().includes(q) || (names.get(r)||'').toLowerCase().includes(q));
    M.querySelector('#rpCount').textContent=`${match.length} / ${all.length}`;
    const shown=match.slice(0,400); gen++; queue.length=0; const g=gen;
    list.innerHTML= shown.map(r=>`<div class="rp-row${r===S.cur?' on':''}" data-res="${esc(r)}"><span class="rp-th"></span><b>${esc(r)}</b><span class="rp-tx">${esc(names.get(r)||'')}</span>${S.rt==='WAV'?`<button class="rp-play" data-play="${esc(r)}" title="${T('Escuchar','Listen')}">▶</button>`:''}</div>`).join('')
      + (match.length>shown.length? `<div class="rp-empty">${T('… y ','… and ')}${match.length-shown.length}${T(' más: escribe para filtrar',' more: type to narrow it down')}</div>` : '')
      + (!match.length? `<div class="rp-empty">${T('Nada coincide. «Usar» guarda el nombre escrito.','Nothing matches. «Use» keeps the typed name.')}</div>` : '');
    list.querySelectorAll('.rp-row').forEach(el=>{ el.onclick=ev=>{ if(ev.target.dataset.play) return; choose(el.dataset.res); }; });
    list.querySelectorAll('[data-play]').forEach(b=>b.onclick=ev=>{ ev.stopPropagation(); play(b.dataset.play,b); });
    const io=new IntersectionObserver(ents=>{ for(const e of ents){ if(!e.isIntersecting) continue; io.unobserve(e.target); const el=e.target, res=el.dataset.res;
      queue.push({g, rt:S.rt, res, done:d=>{ if(d.text){ S.names.set(res,d.text); const tx=el.querySelector('.rp-tx'); if(tx) tx.textContent=d.text; }
        if(d.thumb){ const th=el.querySelector('.rp-th'), k=Math.min(1,40/Math.max(d.thumb.width,d.thumb.height)); d.thumb.style.width=Math.round(d.thumb.width*k)+'px'; d.thumb.style.height=Math.round(d.thumb.height*k)+'px'; th.appendChild(d.thumb); } }}); }
      pump(); }, {root:list});
    list.querySelectorAll('.rp-row').forEach(el=>io.observe(el));
  }
  function open(rt, cur, cb){
    ensure(); rt=String(rt||'').toUpperCase();
    S={rt, cur:String(cur||'').toUpperCase(), cb, q:'', all: IERES.loaded ? IERES.list(rt).map(s=>s.toUpperCase()) : [], names:new Map()};
    if(rt==='ARE') for(const r of S.all) S.names.set(r, IERES.areaName(r));
    const L=LABEL[rt]||[rt,rt];
    M.querySelector('#rpTitle').textContent=`📂 ${T('Elegir','Choose')}: ${T(L[0],L[1])} (${rt})`;
    M.querySelector('#rpNote').textContent= rt==='WAV' ? T('▶ escucha los WAV normales (los comprimidos ACM no se pueden escuchar aquí).','▶ plays plain WAVs (compressed ACM ones can\'t be played here).') : '';
    const sb=M.querySelector('#rpSearch'); sb.value=''; sb.placeholder=T('Buscar por nombre de archivo o por nombre en el juego…','Search by file name or in-game name…');
    M.classList.add('show'); draw();
    setTimeout(()=>{ sb.focus(); const on=M.querySelector('.rp-row.on'); if(on) on.scrollIntoView({block:'center'}); },30);
  }
  return { open, close, detail, bamThumb };
})();
if(typeof window!=='undefined') window.RESPICK=RESPICK;
