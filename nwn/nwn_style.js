"use strict";
/* ============================================================ NEVERWINTER NIGHTS · texture styles (v12.5)
   A style is a name and a list of changes, one per texture of the game: another texture (one of NWN's or a picture
   of «Mi carpeta / Texturas») and/or a colour change (hue, saturation, brightness). It is put on interior pieces
   (nwn/nwn_interior.js) and on areas turned into maps (nwn/nwn.js): every part drawn with that texture changes,
   in every piece that uses the style.
   · Kept in the browser (a library for every map) and inside each map that uses them, so the map opens the same
     on another computer.
   · {id, name, v (grows with each change), sw:{<texture, lower case>: {to:null|{k:'nwn'|'cus', n:name|key}, h, s, b}}}
     h: hue −180…180°, s: saturation 0…200 %, b: brightness 0…200 %.
   · tex(R, name, style) → the texture as nwn_render.js wants it ({w, h, rgba (first row = bottom), alpha, txi}).
     A changed texture keeps the original's TXI (how the part is drawn: see-through, glowing…).
   · editor({sources, source, style, apply, clear, use, onClose}): the window (apply/clear/use: {label, fn}). A source lists the textures to change and
     draws a sample: {id, label, tex:async()=>[names], sample:async(style, tex)=>canvas}. */
const NWNSTYLE=(()=>{
  const X=(es,en)=> typeof state!=='undefined' && state.lang==='en'? en : es;
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));
  const KEY='gf.nwnstyles', lib=new Map(), subs=[];
  const num=(v,d,lo,hi)=>{ v=+v; return Number.isFinite(v)? Math.max(lo,Math.min(hi,v)) : d; };
  function cleanEntry(e){
    if(!e || typeof e!=='object') return null;
    const to= e.to && (e.to.k==='nwn' || e.to.k==='cus') && e.to.n? {k:e.to.k, n:String(e.to.n)} : null;
    return {to, h:num(e.h,0,-180,180)|0, s:num(e.s,100,0,200)|0, b:num(e.b,100,0,200)|0};
  }
  function clean(s){
    const o={id:String(s.id), name:String(s.name||X('Estilo','Style')).slice(0,60), v:Math.max(1,s.v|0), sw:{}};
    for(const [k,e] of Object.entries(s.sw||{})){ const c=cleanEntry(e); if(c && !isDefault(c)) o.sw[String(k).toLowerCase()]=c; }
    return o;
  }
  const isDefault=e=>!e || (!e.to && (e.h|0)===0 && (e.s==null? 100 : e.s)===100 && (e.b==null? 100 : e.b)===100);
  const tinted=e=>!!e && ((e.h|0)!==0 || (e.s==null? 100 : e.s)!==100 || (e.b==null? 100 : e.b)!==100);
  try{ for(const s of JSON.parse(localStorage.getItem(KEY)||'[]')) if(s && s.id) lib.set(String(s.id), clean(s)); }catch(_e){}
  const persist=()=>{ try{ localStorage.setItem(KEY, JSON.stringify([...lib.values()])); }catch(_e){} };
  const newId=()=>'s'+Date.now().toString(36).slice(-5)+Math.random().toString(36).slice(2,5);

  /* ---------------------------------------------------------------- the library */
  const list=()=>[...lib.values()].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
  const get=id=> id? lib.get(String(id))||null : null;
  function freeName(base){ const names=new Set(list().map(s=>s.name)); if(!names.has(base)) return base; for(let i=2;;i++) if(!names.has(`${base} ${i}`)) return `${base} ${i}`; }
  function create(name){ const s={id:newId(), name:freeName(name||X('Estilo','Style')), v:1, sw:{}}; lib.set(s.id,s); persist(); changed(s.id,'new'); return s; }
  function duplicate(id){ const o=get(id); if(!o) return null; const s={id:newId(), name:freeName(o.name+X(' (copia)',' (copy)')), v:1, sw:JSON.parse(JSON.stringify(o.sw))}; lib.set(s.id,s); persist(); changed(s.id,'new'); return s; }
  function rename(id, name){ const s=get(id); if(!s) return; s.name=String(name||'').trim().slice(0,60)||s.name; persist(); changed(id,'name'); }
  function remove(id){ if(!lib.has(id)) return; lib.delete(id); persist(); dropTex(id); changed(id,'gone'); }
  function entry(id, tex){ const s=get(id), e= s && s.sw[String(tex).toLowerCase()]; return e? {...e, to:e.to? {...e.to} : null} : {to:null, h:0, s:100, b:100}; }
  function setEntry(id, tex, e){
    const s=get(id); if(!s) return; const k=String(tex).toLowerCase(), c=cleanEntry(e);
    if(!c || isDefault(c)) delete s.sw[k]; else s.sw[k]=c;
    s.v++; persist(); dropTex(id); changed(id,'tex');
  }
  function changed(id, how){ for(const f of subs) try{ f(id, how); }catch(e){ console.error(e); } }
  const onChange=f=>{ subs.push(f); };
  const usesCus=s=>!!s && Object.values(s.sw).some(e=>e.to && e.to.k==='cus');

  /* ---------------------------------------------------------------- styles in a map */
  // the ids a map uses: interior pieces (…@id) and NWN grounds (opt.style)
  function idsOf(m){
    const ids=new Set();
    for(const o of (m && m.objects)||[]){ const k=/^NWN[IP]\\.*@([a-z0-9]+)$/i.exec(String(o.path||'')); if(k) ids.add(k[1]); }
    for(const L of (m && m.terrainLayers)||[]) if(L && L.kind==='nwnground' && L.opt && L.opt.style) ids.add(String(L.opt.style));
    return ids;
  }
  const forMap=m=>{ const out=[]; for(const id of idsOf(m)){ const s=get(id); if(s) out.push(JSON.parse(JSON.stringify(s))); } return out.length? out : null; };
  // a map opened: its styles join the library (the newer copy wins)
  function adopt(arr){
    let n=0;
    for(const s0 of Array.isArray(arr)? arr : []){ if(!s0 || !s0.id) continue; const s=clean(s0), had=lib.get(s.id);
      if(had && had.v>=s.v) continue; lib.set(s.id,s); dropTex(s.id); n++; }
    if(n){ persist(); changed(null,'adopt'); }
    return n;
  }
  // a map (saved or open) needs «Mi carpeta» when one of its styles takes a picture from it
  function mapUsesCus(m){
    const ids=idsOf(m), inMap=new Map(((m && m.nwnStyles)||[]).map(s=>[String(s.id), s]));
    for(const id of ids){ const s=inMap.get(id)||get(id); if(s && Object.values(s.sw||{}).some(e=>e && e.to && e.to.k==='cus')) return true; }
    return false;
  }

  /* ---------------------------------------------------------------- textures */
  const base=new Map(), styled=new Map(), cus=new Map();
  // textures differ with the open module (its haks): kept apart by where they were read
  const tagOf=R=> !R? '' : R.isBase? 'b' : 'm:'+(R.module? R.module.file : '')+':'+(R.user? R.user.extra.length+'.'+R.user.over.size : '');
  function baseTex(R, name){
    const n=String(name||'').toLowerCase(); if(!n || !R) return Promise.resolve(null); const k=tagOf(R)+'|'+n;
    if(!base.has(k)){ if(base.size>120) base.clear(); base.set(k, NWNTEX.load(R,n).catch(()=>null)); }
    return base.get(k);
  }
  // a picture of «Mi carpeta» (state.files key) as a texture: at most 1024 px a side, rows bottom first
  function cusTex(key){
    if(!cus.has(key)) cus.set(key,(async()=>{
      const info= typeof state!=='undefined' && state.files.get(key); if(!info || !info.file) return null;
      let bm; try{ bm=await createImageBitmap(info.file); }catch(_e){ return null; }
      const k=Math.min(1, 1024/Math.max(bm.width,bm.height)), w=Math.max(1,Math.round(bm.width*k)), h=Math.max(1,Math.round(bm.height*k));
      const c=document.createElement('canvas'); c.width=w; c.height=h; const g=c.getContext('2d',{willReadFrequently:true}); g.drawImage(bm,0,0,w,h); bm.close&&bm.close();
      const d=g.getImageData(0,0,w,h).data, rgba=new Uint8Array(w*h*4), r=w*4;
      for(let y=0;y<h;y++) rgba.set(d.subarray(y*r,y*r+r),(h-1-y)*r);
      let alpha=false; for(let i=3;i<rgba.length;i+=4) if(rgba[i]<250){ alpha=true; break; }
      return {w, h, rgba, alpha, txi:{}, kind:'cus'}; })().catch(()=>null));
    return cus.get(key);
  }
  function dropTex(id){ for(const k of [...styled.keys()]) if(k.startsWith(id+':')) styled.delete(k); }
  // hue (a turn of the colours, as CSS hue-rotate), saturation and brightness
  function tint(t, e){
    const h=(e.h|0)*Math.PI/180, sa=(e.s==null? 100 : e.s)/100, br=(e.b==null? 100 : e.b)/100, c=Math.cos(h), sn=Math.sin(h);
    const m=[0.213+c*0.787-sn*0.213, 0.715-c*0.715-sn*0.715, 0.072-c*0.072+sn*0.928,
             0.213-c*0.213+sn*0.143, 0.715+c*0.285+sn*0.140, 0.072-c*0.072-sn*0.283,
             0.213-c*0.213-sn*0.787, 0.715-c*0.715+sn*0.715, 0.072+c*0.928+sn*0.072];
    const s=t.rgba, o=new Uint8Array(s.length);
    for(let i=0;i<s.length;i+=4){ const r=s[i], g=s[i+1], b=s[i+2];
      let R=m[0]*r+m[1]*g+m[2]*b, G=m[3]*r+m[4]*g+m[5]*b, B=m[6]*r+m[7]*g+m[8]*b;
      const L=0.2126*R+0.7152*G+0.0722*B; R=(L+(R-L)*sa)*br; G=(L+(G-L)*sa)*br; B=(L+(B-L)*sa)*br;
      o[i]=R<0?0:R>255?255:R; o[i+1]=G<0?0:G>255?255:G; o[i+2]=B<0?0:B>255?255:B; o[i+3]=s[i+3]; }
    return {...t, rgba:o, dxt:undefined};
  }
  // a texture with a style's change (the original when the style does not touch it)
  function tex(R, name, st){
    const k=String(name||'').toLowerCase(), e= st && st.sw[k];
    if(isDefault(e)) return baseTex(R,k);
    const ck=st.id+':'+st.v+':'+tagOf(R)+'|'+k; if(styled.has(ck)) return styled.get(ck);
    const p=(async()=>{
      const orig=await baseTex(R,k); let t=orig;
      if(e.to){ const r= e.to.k==='cus'? await cusTex(e.to.n) : await baseTex(R,e.to.n); if(r) t={...r, txi: orig? orig.txi||{} : r.txi||{}, dxt:undefined}; }
      if(!t) return null;
      return tinted(e)? tint(t,e) : t; })().catch(()=>null);
    if(styled.size>300) styled.clear(); styled.set(ck,p); return p;
  }
  // the textures of the scenery: tilesets (tin01_…, ttr01_…) and placeables (plc_…); not icons, portraits, minimaps
  const WORLD=/^(t[a-z]{2}\d{2}_|plc_)/;
  // every texture name of the game (for the search)
  let allN=null;
  function allNwn(R){
    const tag= R && R.user? R.user.extra.length+':'+R.user.over.size+':'+R.user.dev.size+':'+(R.module? R.module.file : '') : '';
    if(allN && allN.R===R && allN.tag===tag) return allN.list;
    let names;
    if(R && R.names) names=R.names(['tga','dds','plt']);                // the game's, the user's folder's (haks, override) and the open module's
    else { const T=NWNF.TYPE_ID, want=new Set([T.tga,T.dds,T.plt].map(String)); names=new Set();
      for(const kf of (R && R.S && R.S.keys)||[]) for(const key of kf.map.keys()){ const i=key.lastIndexOf('.'); if(want.has(key.slice(i+1))) names.add(key.slice(0,i)); } }
    allN={R, tag, list:[...names].sort()}; return allN.list;
  }
  const cusList=()=> typeof state==='undefined'? [] : [...state.files].filter(([k,v])=>v.cus && v.kind==='tex').map(([k,v])=>({key:k, name:v.name, path:k.replace(/^Custom\\Textures\\/,'')})).sort((a,b)=>a.path.localeCompare(b.path));

  /* ---------------------------------------------------------------- small pictures */
  function picOf(t, size){
    const c=document.createElement('canvas'); if(!t){ c.width=c.height=size; return c; }
    const k=Math.min(1, size/Math.max(t.w,t.h)); c.width=Math.max(1,Math.round(t.w*k)); c.height=Math.max(1,Math.round(t.h*k));
    const f=document.createElement('canvas'); f.width=t.w; f.height=t.h;
    const id=new ImageData(new Uint8ClampedArray(NWNTEX.flipped(t)), t.w, t.h); f.getContext('2d').putImageData(id,0,0);
    const g=c.getContext('2d'); g.imageSmoothingQuality='high'; g.drawImage(f,0,0,c.width,c.height); return c;
  }
  const thumbs=new Map();
  function thumb(key, make, size){
    const k=key+'|'+size; if(!thumbs.has(k)){ if(thumbs.size>900) thumbs.clear(); thumbs.set(k, make().then(t=>picOf(t,size)).catch(()=>picOf(null,size))); }
    return thumbs.get(k).then(c=>{ const o=document.createElement('canvas'); o.width=c.width; o.height=c.height; o.getContext('2d').drawImage(c,0,0); return o; });
  }
  const thumbNwn=(R,n,size)=>thumb('n:'+n.toLowerCase(), ()=>NWNTEX.load(R,n).catch(()=>null), size);   // not kept whole: only its small picture
  const thumbCus=(key,size)=>thumb('c:'+key, ()=>cusTex(key), size);
  const thumbStyled=(R,n,st,size)=>{ const e=st && st.sw[String(n).toLowerCase()]; return isDefault(e)? thumbNwn(R,n,size) : thumb('s:'+st.id+':'+st.v+':'+n.toLowerCase(), ()=>tex(R,n,st), size); };
  // one small picture at a time (big textures take a moment to read)
  let tq=Promise.resolve();
  function fill(el, mk){ tq=tq.then(async()=>{ if(!el.isConnected) return; const c=await mk(); if(el.isConnected){ el.innerHTML=''; el.appendChild(c); } await new Promise(r=>setTimeout(r,0)); }).catch(()=>{}); }

  /* ---------------------------------------------------------------- the window */
  let W=null;
  const R=()=> typeof NWN1!=='undefined' && NWN1.ready? NWN1.R : null;
  function close(){ if(!W) return; const f=W.o.onClose; W.el.remove(); W=null; if(f) try{ f(); }catch(e){ console.error(e); } }
  function editor(o){
    if(W) close();
    o=Object.assign({sources:[], source:null, style:null}, o||{});
    const el=document.createElement('div'); el.className='modal-bg show nws-bg'; el.id='nwsModal';
    el.innerHTML=`<div class="modal nws-win"><button class="modal-x" data-a="close">✕</button><div class="modal-body nws">
      <h2>🎨 ${X('Estilos de texturas · NWN','Texture styles · NWN')}</h2>
      <div class="nws-hint">${X('Un <b>estilo</b> es un juego de cambios con nombre: le dices qué textura cambia por cuál (o qué color le das) y lo pones en las piezas que quieras. Si luego tocas el estilo, cambian todas las piezas que lo llevan.','A <b>style</b> is a named set of changes: say which texture becomes which (or which colour it gets) and put it on the pieces you want. Change the style later and every piece that has it changes.')}</div>
      <div class="nws-top">
        <select class="iex-in" data-a="st"></select>
        <input class="iex-in" data-a="name" placeholder="${X('Nombre del estilo','Style name')}">
        <button class="iex-btn" data-a="new">＋ ${X('Nuevo','New')}</button><button class="iex-btn" data-a="dup">⧉ ${X('Duplicar','Duplicate')}</button><button class="iex-btn" data-a="del">🗑</button>
      </div>
      <div class="nws-main">
        <div class="nws-left">
          <div class="nws-row"><select class="iex-in" data-a="from"></select></div>
          <div class="nws-row"><input class="iex-in" data-a="filter" placeholder="${X('Filtrar texturas…','Filter textures…')}"><label class="nws-chk"><input type="checkbox" data-a="only"> ${X('Solo cambiadas','Only changed')}</label></div>
          <div class="nws-list" data-a="list"></div>
        </div>
        <div class="nws-right">
          <div class="nws-cur" data-a="cur"></div>
          <div class="nws-sec"><div class="nws-lab">${X('Cambiar por','Change to')}</div>
            <div class="nws-tabs"><button class="iex-btn" data-k="nwn">NWN</button><button class="iex-btn" data-k="cus">${X('Mi carpeta','My folder')}</button><button class="iex-btn" data-a="none">↺ ${X('Sin cambio','No change')}</button></div>
            <div class="nws-row"><input class="iex-in" data-a="q" placeholder="${X('Buscar textura de NWN (p. ej. wall, floor, stone)…','Search an NWN texture (e.g. wall, floor, stone)…')}"><label class="nws-chk" data-a="worldL" title="${X('Solo las texturas de los escenarios (casillas y objetos), sin iconos ni retratos','Only the textures of the scenery (tiles and placeables), no icons or portraits')}"><input type="checkbox" data-a="world" checked> ${X('Solo de escenarios','Scenery only')}</label></div>
            <div class="nws-grid" data-a="grid"></div><div class="nws-more"><button class="iex-btn" data-a="more">${X('Más…','More…')}</button><span data-a="count"></span></div></div>
          <div class="nws-sec"><div class="nws-lab">${X('Color de esta parte','Colour of this part')}</div>
            <div class="nws-sl"><label>${X('Tono','Hue')}</label><input type="range" min="-180" max="180" step="1" data-t="h"><span data-v="h"></span></div>
            <div class="nws-sl"><label>${X('Saturación','Saturation')}</label><input type="range" min="0" max="200" step="1" data-t="s"><span data-v="s"></span></div>
            <div class="nws-sl"><label>${X('Brillo','Brightness')}</label><input type="range" min="0" max="200" step="1" data-t="b"><span data-v="b"></span></div>
            <button class="iex-btn" data-a="col0">↺ ${X('Color original','Original colour')}</button></div>
          <div class="nws-prev" data-a="prev"></div>
        </div>
      </div>
      <div class="nws-foot">${o.apply? `<button class="iex-btn big" data-a="apply">${esc(o.apply.label)}</button>` : ''}${o.clear? `<button class="iex-btn" data-a="clear">${esc(o.clear.label)}</button>` : ''}${o.use? `<button class="iex-btn big" data-a="use">${esc(o.use.label)}</button>` : ''}<span style="flex:1"></span><button class="iex-btn" data-a="close">${X('Cerrar','Close')}</button></div>
    </div></div>`;
    document.body.appendChild(el);
    const $a=a=>el.querySelector(`[data-a="${a}"]`);
    W={el, o, st:get(o.style) || list()[0] || null, src:null, tex:[], sel:null, tab:'nwn', page:1, tok:0, ptok:0, delArm:0};
    W.src=o.sources.find(s=>s.id===o.source) || o.sources[0] || null;
    el.addEventListener('mousedown',e=>{ if(e.target===el) close(); });
    el.querySelectorAll('[data-a="close"]').forEach(b=>b.onclick=close);
    el.addEventListener('keydown',e=>{ if(e.key==='Escape'){ close(); e.stopPropagation(); } e.stopPropagation(); });
    // styles
    const fillStyles=()=>{ const L=list(); $a('st').innerHTML= L.length? L.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('') : `<option value="">${X('(no hay estilos: crea uno)','(no styles: make one)')}</option>`;
      if(W.st && !get(W.st.id)) W.st=L[0]||null; $a('st').value= W.st? W.st.id : ''; $a('name').value= W.st? W.st.name : ''; $a('name').disabled=$a('dup').disabled=$a('del').disabled=!W.st;
      if($a('apply')) $a('apply').disabled=!W.st; if($a('use')) $a('use').disabled=false; };
    $a('st').onchange=()=>{ W.st=get($a('st').value); fillStyles(); drawList(); drawCur(); };
    $a('name').onchange=()=>{ if(W.st){ rename(W.st.id, $a('name').value); fillStyles(); } };
    $a('new').onclick=()=>{ W.st=create(X('Estilo','Style')); fillStyles(); drawList(); drawCur(); $a('name').focus(); $a('name').select(); };
    $a('dup').onclick=()=>{ if(!W.st) return; W.st=duplicate(W.st.id); fillStyles(); drawList(); drawCur(); };
    $a('del').onclick=()=>{ if(!W.st) return;
      if(Date.now()-W.delArm>3000){ W.delArm=Date.now(); $a('del').textContent='🗑 '+X('¿Borrar?','Delete?'); setTimeout(()=>{ if(W && W.el===el) $a('del').textContent='🗑'; },3000); return; }
      W.delArm=0; remove(W.st.id); W.st=list()[0]||null; $a('del').textContent='🗑'; fillStyles(); drawList(); drawCur(); };
    // sources
    $a('from').innerHTML=o.sources.map(s=>`<option value="${esc(s.id)}">${esc(s.label)}</option>`).join('') || `<option>${X('(nada que cambiar)','(nothing to change)')}</option>`;
    if(W.src) $a('from').value=W.src.id;
    $a('from').onchange=()=>{ W.src=o.sources.find(s=>s.id===$a('from').value)||null; loadSource(); };
    $a('filter').oninput=()=>drawList(); $a('only').onchange=()=>drawList();
    async function loadSource(){
      const tok=++W.tok; W.tex=[]; W.sel=null; $a('list').innerHTML=`<div class="nws-empty">${X('Leyendo…','Reading…')}</div>`;
      try{ W.tex= W.src? await W.src.tex() : []; }catch(e){ console.error(e); W.tex=[]; }
      if(!W || tok!==W.tok) return; W.sel=W.tex[0]||null; drawList(); drawCur(); }
    function drawList(){
      const r=R(), q=$a('filter').value.trim().toLowerCase(), only=$a('only').checked, st=W.st;
      const L=W.tex.filter(n=>(!q || n.toLowerCase().includes(q)) && (!only || (st && st.sw[n.toLowerCase()])));
      if(!L.length){ $a('list').innerHTML=`<div class="nws-empty">${W.tex.length? X('Ninguna con ese filtro','None with that filter') : X('No hay texturas','No textures')}</div>`; return; }
      $a('list').innerHTML=L.map(n=>{ const ch= st && st.sw[n.toLowerCase()];
        return `<div class="nws-it${n===W.sel?' on':''}${ch?' ch':''}" data-n="${esc(n)}"><span class="nws-th" data-o></span><span class="nws-nm">${esc(n)}</span><span class="nws-ar">${ch?'→':''}</span><span class="nws-th" data-r></span></div>`; }).join('');
      $a('list').querySelectorAll('.nws-it').forEach(it=>{ const n=it.dataset.n;
        it.onclick=()=>{ W.sel=n; $a('list').querySelectorAll('.nws-it.on').forEach(x=>x.classList.remove('on')); it.classList.add('on'); drawCur(); };
        fill(it.querySelector('[data-o]'), ()=>thumbNwn(r,n,40));
        if(st && st.sw[n.toLowerCase()]) fill(it.querySelector('[data-r]'), ()=>thumbStyled(r,n,st,40)); });
    }
    // the chosen texture: original → result, its change, its colour, the sample
    function drawCur(){
      const r=R(), n=W.sel, st=W.st, has=!!(n && st);
      el.querySelectorAll('.nws-right .nws-sec, .nws-prev').forEach(x=>x.classList.toggle('off', !has));
      if(!n){ $a('cur').innerHTML=`<div class="nws-empty">${X('Elige una textura de la lista','Pick a texture from the list')}</div>`; $a('prev').innerHTML=''; return; }
      const e= st? entry(st.id,n) : {to:null,h:0,s:100,b:100};
      const to= e.to? (e.to.k==='cus'? X('Mi carpeta','My folder')+': '+e.to.n.replace(/^Custom\\Textures\\/,'') : 'NWN: '+e.to.n) : X('la suya','its own');
      $a('cur').innerHTML=`<div class="nws-pair"><div><span class="nws-th big" data-o></span><small>${X('Original','Original')}</small></div><div class="nws-big">→</div><div><span class="nws-th big" data-r></span><small>${X('Con el estilo','With the style')}</small></div>
        <div class="nws-txt"><b>${esc(n)}</b><br>${X('Textura','Texture')}: ${esc(to)}<br>${e.h||e.s!==100||e.b!==100? X('Color cambiado','Colour changed') : X('Color original','Original colour')}${st? '' : '<br><span class="nws-warn">'+X('Crea o elige un estilo para cambiarla','Make or pick a style to change it')+'</span>'}</div></div>`;
      fill($a('cur').querySelector('[data-o]'), ()=>thumbNwn(r,n,96));
      fill($a('cur').querySelector('[data-r]'), ()=> st? thumbStyled(r,n,st,96) : thumbNwn(r,n,96));
      for(const k of ['h','s','b']){ el.querySelector(`[data-t="${k}"]`).value=e[k]; el.querySelector(`[data-v="${k}"]`).textContent=k==='h'? e.h+'°' : e[k]+' %'; }
      el.querySelectorAll('.nws-tabs [data-k]').forEach(b=>b.classList.toggle('on', b.dataset.k===W.tab)); $a('worldL').style.display= W.tab==='nwn'? '' : 'none';
      if(!$a('q').dataset.for || $a('q').dataset.for!==n){ $a('q').dataset.for=n; if(W.tab==='nwn') $a('q').value=guess(n); W.page=1; }
      drawGrid(); sample();
    }
    // a first search from the texture's own name: tin01_wallbrick → «wall»
    const guess=n=>{ const w=String(n).toLowerCase().replace(/^[a-z]{2,4}\d{2}_+/,'').replace(/[\d_]+/g,' ').trim().split(/\s+/)[0]||''; return w.slice(0,Math.max(3,Math.min(5,w.length))); };
    el.querySelectorAll('.nws-tabs [data-k]').forEach(b=>b.onclick=()=>{ W.tab=b.dataset.k; W.page=1; $a('q').placeholder= W.tab==='nwn'? X('Buscar textura de NWN (p. ej. wall, floor, stone)…','Search an NWN texture (e.g. wall, floor, stone)…') : X('Buscar en Mi carpeta…','Search My folder…'); if(W.tab==='cus') $a('q').value=''; drawCur(); });
    $a('q').oninput=()=>{ W.page=1; clearTimeout(W.qt); W.qt=setTimeout(drawGrid,220); };
    $a('world').onchange=()=>{ W.page=1; drawGrid(); };
    $a('more').onclick=()=>{ W.page++; drawGrid(); };
    const PAGE=48;
    function drawGrid(){
      const r=R(), q=$a('q').value.trim().toLowerCase(), g=$a('grid'), st=W.st, cur= st && W.sel? entry(st.id,W.sel).to : null;
      if(W.tab==='cus'){
        const L=cusList().filter(x=>!q || x.path.toLowerCase().includes(q));
        if(!L.length){ g.innerHTML=`<div class="nws-empty">${typeof MYDEP!=='undefined' && MYDEP.ready? X('Tu carpeta no tiene texturas (van en «Texturas»)','Your folder has no textures (they go in «Texturas»)') : X('Carga «Mi carpeta» en Dependencias: sus texturas salen aquí','Load «My folder» in Dependencies: its textures show here')} <button class="iex-btn" data-a="deps">${X('Dependencias…','Dependencies…')}</button></div>`;
          const b=g.querySelector('[data-a="deps"]'); if(b) b.onclick=()=>{ if(typeof GFSTART!=='undefined') GFSTART.openDeps(); }; $a('count').textContent=''; $a('more').style.display='none'; return; }
        const P=L.slice(0,PAGE*W.page);
        g.innerHTML=P.map(x=>`<button class="nws-cell${cur && cur.k==='cus' && cur.n===x.key?' on':''}" data-c="${esc(x.key)}" title="${esc(x.path)}"><span class="nws-th"></span><small>${esc(x.name)}</small></button>`).join('');
        g.querySelectorAll('[data-c]').forEach(b=>{ fill(b.querySelector('.nws-th'), ()=>thumbCus(b.dataset.c,64)); b.onclick=()=>pick({k:'cus', n:b.dataset.c}); });
        $a('count').textContent=`${P.length} / ${L.length}`; $a('more').style.display= P.length<L.length? '' : 'none'; return;
      }
      if(!r){ g.innerHTML=`<div class="nws-empty">${X('Carga Neverwinter Nights','Load Neverwinter Nights')}</div>`; return; }
      const all=allNwn(r), wo=$a('world').checked, L=all.filter(n=>(!q || n.includes(q)) && (!wo || WORLD.test(n))), P=L.slice(0,PAGE*W.page);
      g.innerHTML=P.map(n=>`<button class="nws-cell${cur && cur.k==='nwn' && cur.n===n?' on':''}" data-n="${esc(n)}" title="${esc(n)}"><span class="nws-th"></span><small>${esc(n)}</small></button>`).join('');
      g.querySelectorAll('[data-n]').forEach(b=>{ fill(b.querySelector('.nws-th'), ()=>thumbNwn(r,b.dataset.n,64)); b.onclick=()=>pick({k:'nwn', n:b.dataset.n}); });
      $a('count').textContent=`${P.length} / ${L.length}`; $a('more').style.display= P.length<L.length? '' : 'none';
    }
    function pick(to){ if(!W.st || !W.sel) return; const e=entry(W.st.id,W.sel); e.to=to; setEntry(W.st.id,W.sel,e); afterEdit(); }
    $a('none').onclick=()=>{ if(!W.st || !W.sel) return; const e=entry(W.st.id,W.sel); e.to=null; setEntry(W.st.id,W.sel,e); afterEdit(); };
    $a('col0').onclick=()=>{ if(!W.st || !W.sel) return; const e=entry(W.st.id,W.sel); e.h=0; e.s=100; e.b=100; setEntry(W.st.id,W.sel,e); afterEdit(); };
    el.querySelectorAll('[data-t]').forEach(sl=>{ const k=sl.dataset.t;
      sl.oninput=()=>{ el.querySelector(`[data-v="${k}"]`).textContent= k==='h'? sl.value+'°' : sl.value+' %'; };
      sl.onchange=()=>{ if(!W.st || !W.sel) return; const e=entry(W.st.id,W.sel); e[k]=+sl.value; setEntry(W.st.id,W.sel,e); afterEdit(); }; });
    function afterEdit(){ W.st=get(W.st.id); const keep=$a('list').scrollTop; drawList(); $a('list').scrollTop=keep; drawCur(); }
    // the sample: a piece (or the area) with the style
    function sample(){
      const tok=++W.ptok, box=$a('prev'); if(!W.src || !W.src.sample || !W.sel){ box.innerHTML=''; return; }
      box.innerHTML=`<div class="nws-empty">${X('Dibujando la muestra…','Drawing the sample…')}</div>`;
      clearTimeout(W.pt); W.pt=setTimeout(async()=>{ let cv=null;
        try{ cv=await W.src.sample(W.st, W.sel); }catch(e){ console.error(e); }
        if(!W || tok!==W.ptok || !box.isConnected) return;
        box.innerHTML=''; if(cv){ cv.classList.add('nws-pv'); box.appendChild(cv); } else box.innerHTML=`<div class="nws-empty">${X('Sin muestra','No sample')}</div>`; }, 250);
    }
    if($a('apply')) $a('apply').onclick=async()=>{ if(!W.st) return; await o.apply.fn(W.st.id); };
    if($a('use')) $a('use').onclick=async()=>{ await o.use.fn(W.st? W.st.id : ''); close(); };
    if($a('clear')) $a('clear').onclick=async()=>{ await o.clear.fn(); };
    fillStyles(); loadSource();
    return el;
  }
  const refresh=()=>{ if(!W) return; const id=W.st&&W.st.id; W.st=get(id)||list()[0]||null; W.el.querySelector('[data-a="st"]').dispatchEvent(new Event('change')); };

  // «Mi carpeta» (re)loaded: the pictures taken from it are read again, and what uses them is drawn again
  if(typeof MYDEP!=='undefined'){ const l0=MYDEP.load;
    MYDEP.load=function(...a){ const r=l0.apply(this,a); cus.clear(); styled.clear(); for(const k of [...thumbs.keys()]) if(!k.startsWith('n:')) thumbs.delete(k);
      if([...lib.values()].some(usesCus)) changed(null,'cus'); return r; }; }

  return { list, get, create, duplicate, rename, remove, entry, setEntry, onChange, usesCus, idsOf, forMap, adopt, mapUsesCus,
    tex, baseTex, cusTex, tint, allNwn, cusList, picOf, editor, close, refresh, isDefault, get open(){ return !!W; } };
})();
if(typeof module!=='undefined') module.exports=NWNSTYLE;
