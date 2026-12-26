"use strict";
/* ============================================================ LIGHT AND COLOUR OF EACH OBJECT
   Pictures of different games (or of different renders) come with different light: some shine on the map and some
   look dull. Each placed object can carry its own adjustment, o.fx = {b, hi, lo, c, s, w, sh} (-100…100, only the
   ones that are not 0): brightness, light areas, dark areas, contrast, colour, cold/warm and its shadow.
   · The file is never touched: the picture is worked out once for each adjustment, from the copy that the map view
     is drawing (objects/img_mips.js), and kept. The map view, the PNG, the area and the animations use the same one.
   · Black stays black. The shadow on the ground that comes in the same picture (dark and see-through) is left out of
     the adjustment and has its own control.
   · «Match the rest» measures the light of the object and of the others on the map, and sets brightness and light areas.
   o.fx is never modified in place (copies of an object share it): always a new one. */
const OLIT=(()=>{
  const KEYS=['b','hi','lo','c','s','w','sh'];
  const T=(es,en)=>state.lang==='en'? en : es;
  const clamp=v=>Math.max(-100,Math.min(100,Math.round(+v||0)));
  // only what is not 0; null when there is nothing left
  function norm(fx){ if(!fx || typeof fx!=='object') return null; const r={}; let n=0; for(const k of KEYS){ const v=clamp(fx[k]); if(v){ r[k]=v; n++; } } return n? r : null; }
  const keyOf=fx=>KEYS.map(k=>fx[k]|0).join(',');

  /* ---------------------------------------------------------------- the curve (0 stays 0, 255 stays 255 unless the light areas are lowered) */
  const step=(a,b,x)=>{ const t=x<=a?0:x>=b?1:(x-a)/(b-a); return t*t*(3-2*t); };
  function curve(fx){
    const L=new Float64Array(256), b=(fx.b||0)/100, hi=(fx.hi||0)/100, lo=(fx.lo||0)/100, c=(fx.c||0)/100, g=Math.pow(2,b*1.7), p=c>=0? 1+c*1.1 : 1+c*0.45, m=0.35/0.65;
    for(let i=0;i<256;i++){ let x=i/255;
      x= b>0? 1-Math.pow(1-x,g) : x*g;                                  // brighter without burning · darker
      if(lo) x*=1+lo*0.8*(1-step(0,0.6,x));
      if(hi){ const w=step(0.25,1,x); x= hi<0? x*(1+hi*0.5*w) : 1-(1-x)*(1-0.6*hi*w); }
      if(c && x>0 && x<1){ const o=m*Math.pow(x/(1-x)/m,p); x=o/(1+o); }    // around a middle-dark tone, the one of these maps
      x=x<0?0:x>1?1:x; L[i]=i && x<L[i-1]? L[i-1] : x; }                    // a lighter tone never ends up darker than a darker one
    return L;
  }
  const COMP=new Map();
  function compile(fx, part){                                           // part 'S': a picture that is only a shadow
    const key=keyOf(fx)+(part||''); let C=COMP.get(key); if(C) return C;
    const cv=curve(fx), w=(fx.w||0)/100, mul=[1+w*0.16, 1+w*0.03, 1-w*0.2], L=mul.map(m=>{ const a=new Uint8Array(256); for(let i=0;i<256;i++) a[i]=Math.min(255,Math.round(cv[i]*m*255)); return a; });
    const s=1+(fx.s||0)/100, S= s===1? null : [0.213+0.787*s, 0.715-0.715*s, 0.072-0.072*s, 0.213-0.213*s, 0.715+0.285*s, 0.072-0.072*s, 0.213-0.213*s, 0.715-0.715*s, 0.072+0.928*s];
    C={key, L, S, sh:1+(fx.sh||0)/100, only:part==='S', fx}; if(COMP.size>400) COMP.clear(); COMP.set(key,C); return C;
  }
  const SH_A=236, SH_D=26, SH_D2=44;                                      // the shadow in a picture: see-through and almost black
  function work(d, C){
    const [R,G,B]=C.L, S=C.S, sh=C.sh;
    for(let i=0;i<d.length;i+=4){ const a=d[i+3]; if(!a) continue; let r=d[i], g=d[i+1], b=d[i+2];
      if(C.only){ d[i+3]=Math.min(240,a*sh); continue; }
      if(a<SH_A){ const m=r>g? (r>b?r:b) : (g>b?g:b); if(m<SH_D2){ const t= m<=SH_D? 1 : (SH_D2-m)/(SH_D2-SH_D); if(sh!==1) d[i+3]=Math.min(Math.max(a,240),a*(1+(sh-1)*t)); if(t===1) continue; } }
      r=R[r]; g=G[g]; b=B[b];
      if(S){ const r2=S[0]*r+S[1]*g+S[2]*b, g2=S[3]*r+S[4]*g+S[5]*b; b=S[6]*r+S[7]*g+S[8]*b; r=r2; g=g2; }
      d[i]=r; d[i+1]=g; d[i+2]=b; }                                      // (Uint8Clamped rounds and clamps)
  }
  /* ---------------------------------------------------------------- pictures already worked out */
  const BUDGET=64e6;                                                      // pixels kept (4 bytes each)
  const cache=new WeakMap(), all=new Set(); let px=0, tick=0, tmp=null, made=0;
  const WHOLE=[0,0,1,1];
  function make(img, C, reg){
    const w=img.naturalWidth||img.width, h=img.naturalHeight||img.height; if(!(w>0&&h>0)) return null;
    const off=typeof OffscreenCanvas!=='undefined'; let cv=tmp;
    if(!cv || !off){ cv= off? new OffscreenCanvas(w,h) : document.createElement('canvas'); tmp=off? cv : null; }
    cv.width=w; cv.height=h; const x=cv.getContext('2d',{willReadFrequently:true}); x.drawImage(img,0,0);
    const im=x.getImageData(0,0,w,h); if(!C.plain) work(im.data,C); if(C.shade) OSHADE.paint(im.data,w,h,C.shade,reg||WHOLE); x.putImageData(im,0,0); made++;
    const out= off? cv.transferToImageBitmap() : cv; if(off && w*h>4e6){ cv.width=cv.height=1; } return {bm:out, px:w*h, t:0};
  }
  function apply(img, C, reg){
    let m=cache.get(img); if(!m) cache.set(img,m=new Map()); let e=m.get(C.key);
    if(!e){ try{ e=make(img,C,reg); }catch(err){ console.warn('luz y color', err); e=null; } if(!e) return img;
      e.m=m; e.key=C.key; m.set(C.key,e); all.add(e); px+=e.px; e.t=++tick; if(px>BUDGET) trim(e); }
    e.t=++tick; return e.bm;
  }
  function trim(keep){ for(const e of [...all].sort((a,b)=>a.t-b.t)){ if(px<BUDGET*0.7) break; if(e===keep) continue; all.delete(e); e.m.delete(e.key); px-=e.px; if(e.bm.close) e.bm.close(); } }

  /* ---------------------------------------------------------------- while an object is drawn (objects/mdl16.js) */
  let CUR=null, REG=null, off=false, full=false;
  const NONE={};
  // shadow: a part that is only a shadow · reg: the part of the object that the picture shows (0…1), when it is not all of it
  function set(o, shadow, reg){
    CUR=null; REG=reg||null; if(!o || off) return; if(o.fx) CUR=compile(o.fx, shadow? 'S' : ''); const e=shadow? null : OSHADE.of(o); if(!e) return;
    const k=CUR? CUR.key : ''; let C=e.K.get(k); if(!C){ C={...(CUR||compile(NONE)), key:k+'#'+e.id, shade:e, plain:!CUR}; e.K.set(k,C); } CUR=C;      // the shade of the others on it (objects/obj_shade.js)
  }
  // the picture to draw instead of img. wait: its smaller copies are on the way (big pictures, map view only) → as it is for now
  const src=(img, wait, reg)=> !CUR || (wait && !full)? img : apply(img,CUR,reg||REG);
  const bake=(img, fx)=> fx? apply(img,compile(fx,'')) : img;             // frames of the animations of the area

  /* ---------------------------------------------------------------- measuring the light */
  const STAT=new WeakMap();
  function measure(img){
    let s=STAT.get(img); if(s) return s;
    const W=img.naturalWidth||img.width, H=img.naturalHeight||img.height; if(!(W>0&&H>0)) return null;
    const p= typeof IMIP!=='undefined'? IMIP.pick(img,220) : null, sw=p?p.sw:W, sh=p?p.sh:H, k=Math.max(1,Math.max(sw,sh)/256), w=Math.max(1,Math.round(sw/k)), h=Math.max(1,Math.round(sh/k));
    const cv=document.createElement('canvas'); cv.width=w; cv.height=h; const x=cv.getContext('2d',{willReadFrequently:true}); x.imageSmoothingQuality='medium';
    if(p) x.drawImage(p.img,p.sx,p.sy,p.sw,p.sh,0,0,w,h); else x.drawImage(img,0,0,w,h);
    const d=x.getImageData(0,0,w,h).data, hist=new Float64Array(256); let n=0, shd=0;
    for(let i=0;i<d.length;i+=4){ const a=d[i+3]; if(a<8) continue; if(a<SH_A && Math.max(d[i],d[i+1],d[i+2])<SH_D2){ shd+=a; continue; } if(a<120) continue; hist[Math.round(0.2126*d[i]+0.7152*d[i+1]+0.0722*d[i+2])]+=a; n+=a; }
    s={hist,n,sh:shd/Math.max(1,shd+n)}; STAT.set(img,s); return s;
  }
  // the pictures of an object: [picture, is it a shadow?]
  function pics(o){
    if(isMdlKey(o.path)){ if(!mdlData.get(o.path)) return []; let S=null; try{ S=mdlObjImage(o); }catch(_e){} if(!S) return []; return S.isSprite? S.parts.filter(p=>p.mode!=='amplify').map(p=>[p.cv,p.shadow]) : [[S,false]]; }
    const im= typeof POR2!=='undefined' && POR2.isObj(o)? POR2.objImage(o) : typeof TOEE!=='undefined' && TOEE.isObj(o)? TOEE.objImage(o) : state.imgCache.get(o.path);
    return im? [[im,false]] : [];
  }
  function stats(o){
    const hist=new Float64Array(256); let n=0, sh=0; for(const [im,s] of pics(o)){ if(s){ sh=1; continue; } const m=measure(im); if(!m) continue; sh=Math.max(sh,m.sh); for(let i=0;i<256;i++) hist[i]+=m.hist[i]; n+=m.n; }
    return n>0? {hist,n,sh} : null;
  }
  // mean and light areas (90 % of it is darker) with an adjustment
  function light(s, fx){
    const L=fx? curve(fx) : null; let sum=0, acc=0, p90=-1; for(let i=0;i<256;i++){ const v=L? L[i]*255 : i; sum+=s.hist[i]*v; acc+=s.hist[i]; if(p90<0 && acc>=s.n*0.9) p90=v; }
    return {mean:sum/s.n, p90};
  }
  const median=A=>{ A.sort((a,b)=>a[0]-b[0]); const t=A.reduce((n,a)=>n+a[1],0); let c=0; for(const [v,w] of A){ c+=w; if(c>=t/2) return v; } return A[A.length-1][0]; };
  // the usual light of the other objects of the map
  function usual(sel){
    const by=new Map(), inSel=new Set(sel);
    for(const o of state.map.objects){ if(inSel.has(o) || !effVisible(o) || o.edOnly || o.w*o.h<1600 || (o.sortY!=null && o.sortY<FLOOR_K) || (typeof POR2!=='undefined' && POR2.isPiece(o))) continue;
      const k=o.path+'|'+(o.fx? keyOf(o.fx) : ''), e=by.get(k); if(e) e.n++; else by.set(k,{o,n:1}); }
    const M=[], P=[]; for(const {o,n} of [...by.values()].slice(0,160)){ const s=stats(o); if(!s) continue; const l=light(s,o.fx), w=Math.sqrt(n)*Math.sqrt(Math.sqrt(o.w*o.h)); M.push([l.mean,w]); P.push([l.p90,w]); }
    return M.length? {mean:median(M), p90:median(P)} : null;
  }
  const bisect=(f,a,b)=>{ for(let i=0;i<9;i++){ const m=(a+b)/2; if(f(m)<0) a=m; else b=m; } return Math.round((a+b)/2); };
  // brightness and light areas that give an object the light asked for (k: how far it goes, 1 = all the way)
  function matchTo(o, want, k){
    const s=stats(o); if(!s) return false; const base={...(o.fx||{}),b:0,hi:0}, l0=light(s,base), mix=(a,b)=>Math.exp(Math.log(Math.max(2,a))*(1-k)+Math.log(Math.max(2,b))*k);
    const mean=mix(l0.mean,want.mean), p90=mix(l0.p90,want.p90); let b=0, hi=0;
    for(let i=0;i<4;i++){ b=bisect(v=>light(s,{...base,b:v,hi}).mean-mean,-85,85); hi=bisect(v=>light(s,{...base,b,hi:v}).p90-p90,-50,0); }
    o.fx=norm({...base,b,hi}); if(!o.fx) delete o.fx; return true;
  }

  /* ---------------------------------------------------------------- the panel, under the list of objects */
  const ROWS=[['b','Brillo','Brightness'],['hi','Zonas claras','Light areas'],['lo','Zonas oscuras','Dark areas'],['c','Contraste','Contrast'],['s','Color','Colour'],['w','Frío / cálido','Cold / warm'],['sh','Sombra','Shadow']];
  let open=true, clip=null, armed=true, picking=false, sig='', raf=0; try{ open=localStorage.getItem('gf.olit')!=='0'; }catch(_e){}
  const host=()=>$('objLight');
  // the same model, whatever its turn (and, for NWN, its style)
  function modelOf(o){ const k=String(o.path||'');
    if(typeof NWN2!=='undefined' && NWN2.isObj(o)){ const w=NWN2.S.keys.get(k); return w? 'nwn2|'+w.g+'|'+w.mi : k.replace(/_0\d$/,''); }
    if(/^NWN[PI]\\/.test(k)) return k.replace(/\\[^\\]*$/,''); if(/^PoR2obj\\/.test(k)) return k.replace(/^(PoR2obj\\)[^\\]*\\/,'$1'); return k; }
  const alike=sel=>{ const S=new Set(sel), M=new Set(sel.map(modelOf)); return state.map.objects.filter(o=>!S.has(o) && M.has(modelOf(o))); };
  function changed(){ markDirty(); marks(); }
  function marks(){ document.querySelectorAll('.objrow').forEach(r=>{ const o=obj(+r.dataset.id), m=r.querySelector('.ofx'); if(m) m.hidden=!(o&&o.fx); }); }
  function put(list, f){ for(const o of list){ const n=norm(f(o)); if(n) o.fx=n; else delete o.fx; } changed(); }
  const step1=()=>{ if(armed){ pushUndo(); armed=false; } };

  function sync(){ if(raf) return; raf=requestAnimationFrame(()=>{ raf=0; render(); }); }
  function render(){
    const h=host(); if(!h) return; const sel=state.mode==='place'? selection() : [], main=obj(state.selObj)||sel[0];
    const s=sel.length? state.lang+'|'+open+'|'+sel.map(o=>o.id).join()+'|'+(main.fx? keyOf(main.fx) : '')+'|'+!!main.ns+'|'+!!clip+'|'+picking+'|'+state.map.objects.length+'|'+main.path : '';
    if(s===sig) return; if(h.contains(document.activeElement) && document.activeElement.type==='range' && !armed) return; sig=s;
    if(!sel.length){ h.style.display='none'; h.innerHTML=''; return; }
    h.style.display='block'; const fx=main.fx||{}, same=alike(sel).length, st=stats(main), noSh=st && st.sh<0.01;
    h.innerHTML=`<div class="panel-h h-olit" id="olHead" title="${T('Mostrar / esconder (L)','Show / hide (L)')}"><span>${T('Luz y color','Light and colour')}</span><span class="ol-n">${sel.length>1? '× '+sel.length : ''}</span><span class="ol-ar">${open? '▾' : '▸'}</span></div>`+(!open? '' : `<div class="ol-body">
      <div class="tp-btns"><button class="mini-btn ol-main" id="olAuto" title="${T('Mide la luz de los demás objetos del mapa y le pone una parecida','Measures the light of the other objects of the map and gives it a similar one')}">✨ ${T('Igualar con el resto','Match the rest')}</button>
      <button class="mini-btn" id="olPick" data-active="${picking?1:0}" title="${T('Pulsa y luego haz clic en el objeto que tiene la luz que quieres','Press it, then click the object with the light you want')}">🎯 ${T('Igualar con otro…','Match another…')}</button></div>`
      +ROWS.map(([k,es,en])=>`<label class="tp-row${k==='sh'&&noSh?' ol-off':''}" data-k="${k}"><span title="${T('Doble clic: a cero','Double-click: back to zero')}">${T(es,en)}</span><input type="range" id="ol_${k}" min="-100" max="100" step="1" value="${fx[k]|0}"><output id="ol_${k}V">${fmt(fx[k]|0)}</output></label>`).join('')
      +`<div class="tp-btns"><button class="mini-btn" id="olReset" ${sel.some(o=>o.fx)?'':'disabled'}>${T('Quitar','Remove')}</button>
      <button class="mini-btn" id="olOrig" ${sel.some(o=>o.fx)?'':'disabled'} title="${T('Mantén pulsado para verlos sin ajustes','Hold to see them without adjustments')}">👁 ${T('Original','Original')}</button>
      <button class="mini-btn" id="olCopy" ${main.fx?'':'disabled'}>${T('Copiar','Copy')}</button><button class="mini-btn" id="olPaste" ${clip?'':'disabled'}>${T('Pegar','Paste')}</button>
      <button class="mini-btn" id="olShade" data-active="${main.ns?0:1}" title="${T('La sombra de los edificios de NWN2 y NWN que tiene hacia el sol','The shadow of the NWN2 and NWN buildings between it and the sun')}">${main.ns? '☐' : '☑'} ${T('Le da la sombra de otros','Shaded by others')}</button>
      ${same? `<button class="mini-btn" id="olSame" title="${T('Pone este ajuste a todos los objetos del mismo modelo','Gives this adjustment to every object of the same model')}">${T(`A los ${same} iguales`,`To the ${same} alike`)}</button>` : ''}</div></div>`);
    wire(sel, main);
  }
  const fmt=v=>(v>0?'+':'')+v;
  function wire(sel, main){
    $('olHead').onclick=()=>toggle(); if(!open) return; let mouse=false;
    for(const [k] of ROWS){ const el=$('ol_'+k);
      el.onpointerdown=()=>{ armed=true; mouse=true; };
      el.oninput=()=>{ step1(); const v=+el.value; $('ol_'+k+'V').textContent=fmt(v); put(selection(), o=>({...(o.fx||{}),[k]:v})); };
      el.onchange=()=>{ armed=true; if(mouse){ mouse=false; el.blur(); } sync(); };             // (keys of the map work again after the mouse)
      el.closest('label').firstElementChild.ondblclick=e=>{ e.preventDefault(); if(!sel.some(o=>o.fx&&o.fx[k])) return; pushUndo(); put(selection(), o=>({...(o.fx||{}),[k]:0})); sync(); }; }
    $('olAuto').onclick=auto; $('olPick').onclick=()=>pickMode(!picking);
    $('olReset').onclick=()=>{ pushUndo(); put(selection(), ()=>null); sync(); };
    const og=$('olOrig'), show=v=>{ if(off!==v){ off=v; markDirty(); } }; og.onpointerdown=e=>{ og.setPointerCapture && og.setPointerCapture(e.pointerId); show(true); }; og.onpointerup=og.onpointercancel=og.onlostpointercapture=()=>show(false);
    $('olCopy').onclick=()=>{ clip={...main.fx}; toast(T('Luz y color copiados: elige otros objetos y pulsa «Pegar»','Light and colour copied: choose other objects and press «Paste»')); sync(); };
    $('olPaste').onclick=()=>{ if(!clip) return; pushUndo(); put(selection(), ()=>clip); sync(); };
    $('olShade').onclick=()=>{ pushUndo(); const v=!main.ns; for(const o of selection()) if(v) o.ns=true; else delete o.ns; changed(); sync(); };
    const sm=$('olSame'); if(sm) sm.onclick=()=>{ const L=alike(selection()), f=main.fx||null; pushUndo(); put(L, ()=>f); toast(T(`Puesto a ${L.length} objetos más`,`Given to ${L.length} more objects`)); sync(); };
  }
  function auto(){
    const sel=selection(); if(!sel.length) return; const w=usual(sel); if(!w){ toast(T('No hay más objetos en el mapa con los que comparar','There are no other objects on the map to compare with'),true); return; }
    pushUndo(); let n=0; for(const o of sel) if(matchTo(o,w,0.85)) n++; if(!n){ cancelUndoStep(); toast(T('Espera a que se vea la imagen y prueba otra vez','Wait for the picture to show and try again'),true); return; } changed(); sync();
  }
  function pickMode(on){ picking=on; cv.style.cursor=on?'crosshair':''; if(on){ if(typeof setAlignMode==='function' && alignMode) setAlignMode(false); cv.style.cursor='crosshair'; toast(T('Haz clic en el objeto que tiene la luz que quieres · Esc: dejarlo','Click the object with the light you want · Esc: leave it')); } sync(); }
  // a click on the map while choosing (ui/mouse.js): true when it was for this
  function picked(hit){
    if(!picking) return false; pickMode(false); const sel=selection(); if(!hit || !sel.length) return true;
    if(selSet.has(hit.id) || sel.includes(hit)){ toast(T('Ese es el que estás cambiando: elige otro','That is the one you are changing: choose another'),true); return true; }
    const s=stats(hit); if(!s) return true; pushUndo(); const w=light(s,hit.fx); for(const o of sel) matchTo(o,w,1); changed(); sync(); return true;
  }
  function toggle(v){ open= v==null? !open : v; try{ localStorage.setItem('gf.olit',open?'1':'0'); }catch(_e){} sync(); }
  // from the toolbar, the menus and the key L
  function show(){ if(!selection().length || state.mode!=='place'){ toast(T('Elige antes un objeto del mapa','Choose an object of the map first'),true); return; }
    if(typeof GFVIEW!=='undefined' && GFVIEW.panels && !GFVIEW.panels()) GFVIEW.togglePanels(); toggle(true); requestAnimationFrame(()=>{ const h=host(); if(h){ h.classList.remove('ol-flash'); void h.offsetWidth; h.classList.add('ol-flash'); } }); }
  $('btnLight').onclick=show;
  window.addEventListener('keydown', e=>{ if(picking && e.key==='Escape'){ pickMode(false); e.preventDefault(); e.stopImmediatePropagation(); } }, true);

  return { norm, keyOf, curve, compile, work, apply, set, src, bake, stats, light, usual, matchTo, modelOf, alike, sync, show, toggle, picked, auto,
    get picking(){ return picking; }, get isOpen(){ return open; }, exporting(v){ full=!!v; }, get info(){ return {px, kept:all.size, made}; } };
})();
if(typeof window!=='undefined') window.OLIT=OLIT;
