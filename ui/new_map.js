"use strict";
/* ============================================================ NEW MAP DIALOG (v8)
   Replaces the old «width x height» prompt: a name, the size in cells of 128 px with ready sizes
   (BG interiors, BG exteriors 5120 × 3840…), and what it means in pixels and in BG tiles (64 px).
   The map itself is made by the same code as before (map/new_save_open.js). */
const NEWMAP=(()=>{
  const X=(es,en)=> state.lang==='en'? en : es;
  const PRE=[ {w:16,h:12, l:()=>X('Interior pequeño','Small interior')}, {w:25,h:18, l:()=>X('Interior grande','Large interior')},
              {w:40,h:30, l:()=>X('Exterior de BG','BG exterior')}, {w:64,h:48, l:()=>X('Mapa grande','Large map')} ];
  const old=$('btnNew').onclick;
  let el=null;
  function create(w, h, nm){
    w=Math.max(1,Math.min(512,w|0)); h=Math.max(1,Math.min(512,h|0));
    const m0=state.map, p0=window.prompt;
    window.prompt=()=>`${w} x ${h}`;
    try{ if(typeof GFDOC!=='undefined') GFDOC.expect(nm||null); old.call($('btnNew')); } finally{ window.prompt=p0; }
    if(state.map===m0) return false;
    $('empty').style.display='none';
    if(typeof fitView==='function'){ fitView(); markDirty(); renderMinimap(); updateStatus(); }
    if(typeof GFSTART!=='undefined' && GFSTART.visible) GFSTART.hide();
    return true;
  }
  function close(){ if(el){ el.remove(); el=null; } }
  function dlg(){
    close();
    const W0=state.map.gridW||40, H0=state.map.gridH||30;
    el=document.createElement('div'); el.className='gf-dlg-bg';
    el.innerHTML=`<form class="gf-dlg" role="dialog" aria-labelledby="nmT" novalidate>
      <h2 id="nmT">${X('Nuevo mapa','New map')}</h2>
      <div class="p">${X('Cada casilla mide 128 px. Podrás cambiar el tamaño más tarde.','Each cell is 128 px. You can change the size later.')}</div>
      <div class="body">
        <label class="f">${X('Nombre','Name')}<input type="text" id="nmName" placeholder="${X('Sin título','Untitled')}" autocomplete="off" spellcheck="false"></label>
        <div class="f"><span style="font-size:12px;color:var(--muted)">${X('Tamaño','Size')}</span>
          <div class="chips" id="nmPre" style="margin-top:6px">${PRE.map((p,i)=>`<button type="button" class="chip" data-p="${i}">${p.l()}<small>${p.w} × ${p.h}</small></button>`).join('')}</div></div>
        <div class="row">
          <label class="f">${X('Ancho (casillas)','Width (cells)')}<input type="number" id="nmW" min="1" max="512" value="${W0}"></label>
          <span class="x">×</span>
          <label class="f">${X('Alto (casillas)','Height (cells)')}<input type="number" id="nmH" min="1" max="512" value="${H0}"></label>
        </div>
        <div class="sz" id="nmSz"></div>
      </div>
      <div class="acts"><button type="button" class="btn" id="nmCancel">${X('Cancelar','Cancel')}</button><button type="submit" class="btn pri" id="nmOk">${X('Crear mapa','Create map')}</button></div>
    </form>`;
    document.body.appendChild(el);
    const wI=el.querySelector('#nmW'), hI=el.querySelector('#nmH'), sz=el.querySelector('#nmSz');
    const upd=()=>{ const w=Math.max(1,Math.min(512,+wI.value||0)), h=Math.max(1,Math.min(512,+hI.value||0)), pw=w*128, ph=h*128, big=pw*ph>120e6;
      sz.className='sz'+(big?' warn':'');
      sz.innerHTML=`<b>${pw} × ${ph} px</b> · ${X('en BG','in BG')}: ${pw/64} × ${ph/64} ${X('tiles de 64 px','tiles of 64 px')}${big? ' · '+X('muy grande: puede ir lento','very big: it may be slow') : ''}`;
      el.querySelectorAll('.chip').forEach(c=>{ const p=PRE[+c.dataset.p]; c.setAttribute('aria-pressed', p.w===w && p.h===h); }); };
    wI.oninput=hI.oninput=upd; upd();
    el.querySelector('#nmPre').onclick=e=>{ const c=e.target.closest('.chip'); if(!c) return; const p=PRE[+c.dataset.p]; wI.value=p.w; hI.value=p.h; upd(); };
    el.querySelector('#nmCancel').onclick=close;
    el.addEventListener('mousedown', e=>{ if(e.target===el) close(); });
    el.addEventListener('keydown', e=>{ if(e.key==='Escape'){ e.preventDefault(); e.stopPropagation(); close(); } });
    el.querySelector('form').onsubmit=e=>{ e.preventDefault(); const w=+wI.value, h=+hI.value;
      if(!(w>=1 && h>=1)){ toast(t('t_badSize'),true); return; }
      const nm=el.querySelector('#nmName').value.trim(); close(); create(w,h,nm); };
    el.querySelector('#nmName').focus();                 // at once: a late focus could take typing meant for another box
  }
  $('btnNew').onclick=dlg;
  window.addEventListener('gf:lang', ()=>{ if(el) dlg(); });
  return { open:dlg, create, close, get el(){ return el; } };
})();
