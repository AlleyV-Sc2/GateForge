"use strict";
/* ============================================================ RIGHT PANEL WIDTH
   Drag the left edge of the right panel to make it wider or narrower (kept in the browser).
   Game areas use their own, wider default so the inspector has room. Double-click = default. */
(()=>{
  const body=$('body'), h=$('rbResize'); if(!body||!h) return;
  const KEY='gf.rbw', KEYIE='gf.rbwIE';
  const get=k=>{ try{ return +localStorage.getItem(k)||0; }catch(e){ return 0; } };
  const set=(k,v)=>{ try{ localStorage.setItem(k,String(v)); }catch(e){} };
  const apply=()=>{ const w=get(KEY), wi=get(KEYIE); body.style.setProperty('--rbw', (w||290)+'px'); body.style.setProperty('--rbw-ie', (wi||460)+'px'); };
  apply();
  let drag=null;
  h.addEventListener('pointerdown',e=>{ e.preventDefault(); h.setPointerCapture(e.pointerId); drag={x:e.clientX, w:$('rightbar').getBoundingClientRect().width}; h.classList.add('on'); });
  h.addEventListener('pointermove',e=>{ if(!drag) return; const w=Math.round(Math.max(240,Math.min(Math.min(820,window.innerWidth*0.55), drag.w+(drag.x-e.clientX))));
    body.style.setProperty(body.classList.contains('ie-wide')?'--rbw-ie':'--rbw', w+'px'); drag.last=w; });
  const end=()=>{ if(!drag) return; if(drag.last) set(body.classList.contains('ie-wide')?KEYIE:KEY, drag.last); drag=null; h.classList.remove('on'); };
  h.addEventListener('pointerup',end); h.addEventListener('pointercancel',end);
  h.addEventListener('dblclick',()=>{ set(body.classList.contains('ie-wide')?KEYIE:KEY,0); apply(); });
})();
