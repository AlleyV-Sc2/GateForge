"use strict";
/* ============================================================ IN FRONT / BEHIND (v13.1)
   «+» puts the chosen objects in front of the next one they touch, «-» behind it; with Shift, in front of / behind
   everything they touch. Only what is really covered counts (their pictures, not their empty margins).
   · Objects with a sort position (NWN2, NWN, PoR2, ToEE, .zax) keep an offset, o.zo, added to it: it goes with them
     when they are moved. Objects placed by hand without one change their place in the list (see objKeys).
   · «0» goes back to the automatic order (o.zo away). */
const ZORDER=(()=>{
  const X=(es,en)=> state.lang==='en'? en : es;
  // the solid part of an object inside a rectangle, on a small canvas (shadows left out: half see-through)
  function solid(o, x, y, w, h, k){
    const c=document.createElement('canvas'); c.width=Math.max(1,Math.ceil(w*k)); c.height=Math.max(1,Math.ceil(h*k));
    const g=c.getContext('2d',{willReadFrequently:true});
    paintObjects(g,[o],k,v=>(v-x)*k,v=>(v-y)*k,key=>state.imgCache.get(key),null,(_o,p)=>p.shadow);
    return g.getImageData(0,0,c.width,c.height).data;
  }
  function touch(a,b){
    const A=mdlDrawRect(a), B=mdlDrawRect(b), x=Math.max(A.x,B.x), y=Math.max(A.y,B.y), w=Math.min(A.x+A.w,B.x+B.w)-x, h=Math.min(A.y+A.h,B.y+B.h)-y;
    if(!(w>0 && h>0)) return false;
    const k=Math.min(1, 160/Math.max(w,h)), p=solid(a,x,y,w,h,k), q=solid(b,x,y,w,h,k);
    for(let i=3;i<p.length;i+=4) if(p[i]>170 && q[i]>170) return true;
    return false;
  }
  function step(o, dir, skip){
    const L=state.map.objects, K=objKeys(L), at=new Map(L.map((q,i)=>[q,i])), me=K.get(o); if(!me) return false;
    const above=q=>{ const e=K.get(q); return e.k===me.k? at.get(q)>at.get(o) : e.k>me.k; };
    const cand=L.filter(q=>q!==o && !skip.has(q) && K.has(q) && above(q)===(dir>0)).sort((a,b)=>{ const x=K.get(a).k, y=K.get(b).k; return x===y? (at.get(a)-at.get(b))*dir : (x<y?-1:1)*dir; });
    const T=cand.find(q=>touch(o,q)); if(!T) return false;
    L.splice(L.indexOf(o),1); L.splice(L.indexOf(T)+(dir>0?1:0),0,o);
    if(o.sortY!=null){
      const t=objKeys(L.filter(q=>q!==o)).get(T);
      if(dir>0) o.zo=t.top-o.sortY+0.01;
      else if(T.sortY!=null) o.zo=t.k-(me.top-me.k)-o.sortY-0.01;
    }
    return true;
  }
  function move(dir, all){
    const sel=selection(); if(!sel.length) return;
    const K=objKeys(state.map.objects), list=sel.filter(o=>K.has(o)).sort((a,b)=>{ const x=K.get(a).k, y=K.get(b).k; return x===y? 0 : (x<y?-1:1)*-dir; }), skip=new Set(sel);
    pushUndo(); let n=0;
    for(const o of list){ let i=0; while(step(o,dir,skip)){ n++; if(!all || ++i>200) break; } }
    if(!n){ cancelUndoStep(); toast(dir>0? X('Ya está delante de todo lo que toca','Already in front of all it touches') : X('Ya está detrás de todo lo que toca','Already behind all it touches')); return; }
    after(dir>0? X('Un paso hacia delante','One step forward') : X('Un paso hacia atrás','One step back'), dir>0? X('Delante de todo','In front of everything') : X('Detrás de todo','Behind everything'), all);
  }
  function auto(){ const s=selection().filter(o=>o.zo); if(!s.length){ toast(X('Ya tiene su orden automático','It already has its automatic order')); return; }
    pushUndo(); for(const o of s) delete o.zo; after(X('Orden automático','Automatic order')); }
  function after(one, every, all){ renderObjList(); refreshSelRows(); markDirty(); renderMinimap(); updateStatus(); toast(all? every : one); }
  function key(e){
    if(e.ctrlKey||e.metaKey||e.altKey||!selection().length) return false;
    if(e.key==='+'||e.key==='*') move(1, e.key==='*'||e.shiftKey&&e.code==='NumpadAdd');
    else if(e.key==='-'||e.key==='_') move(-1, e.key==='_'||e.shiftKey&&e.code==='NumpadSubtract');
    else if(e.key==='0') auto(); else return false;
    return true;
  }
  const menu=en=>[
    {l:X('Traer delante','Bring forward'), k:'+', en, act:()=>move(1)}, {l:X('Enviar detrás','Send back'), k:'-', en, act:()=>move(-1)},
    {l:X('Delante de todo','In front of everything'), k:'Shift++', en, act:()=>move(1,true)}, {l:X('Detrás de todo','Behind everything'), k:'Shift+-', en, act:()=>move(-1,true)},
    {l:X('Orden automático','Automatic order'), k:'0', en:()=>(!en||en()) && selection().some(o=>o.zo), act:auto} ];
  return { move, auto, key, menu, touch };
})();
