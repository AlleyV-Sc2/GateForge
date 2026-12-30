"use strict";
/* ============================================================ NEVERWINTER NIGHTS 2 · renders (v9)
   AlleyV's renders of NWN2's placeables (repository NWN2-Renders): one folder per group of models, each
   model in 8 pictures — the same model turned 45° at a time (_00 … _07), lit from the same side.
   The renders were made so that the model's foot (centre of its base) is the centre of every picture.
   · Files → NWN2: one entry per group (its first model, first turn), sorted by kind.
   · On the map: «,» / «.» previous / next variation of the group, R / Shift+R turn it 45°; the object keeps its
     foot where it is. The last variation and turn used is what the next one dropped from the list brings.
   · It is drawn in order by its foot (it goes behind / in front of other objects like them). Not mirrored:
     the shadow would fall to the other side. */
const NWN2=(()=>{
  const X=(es,en)=> state.lang==='en'? en : es;
  const PRE='NWN2\\';
  const S={ ready:false, groups:new Map(), keys:new Map(), last:new Map(), dims:new Map(), nModels:0, nPics:0 };
  // the kinds, from NWN2's own placeable families (PLC_BC_…, PLC_MR_…)
  const CATS=[
    [/^PLC_BC_/i,'Edificios de ciudad','City buildings'], [/^PLC_DC_/i,'Edificios de ciudad con puerta','City buildings with a door'],
    [/^PLC_BR_/i,'Edificios de pueblo y campo','Village and country buildings'], [/^PLC_DR_/i,'Edificios de pueblo y campo con puerta','Village and country buildings with a door'],
    [/^PLC_(BS|DS)_/i,'Edificios de pantano y río','Swamp and river buildings'], [/^PLC_(BL|DL)_/i,'Tiendas de campaña y cobertizos','Tents and sheds'],
    [/^(PLC_(WC|WR)_|D0\d_WC_)/i,'Murallas y vallas','Walls and fences'], [/^PLC_(DT|DP|DI|DN)_/i,'Puertas, rejas y entradas','Doors, gates and entrances'],
    [/^PLC_MC_/i,'Objetos de ciudad','City objects'], [/^PLC_MR_/i,'Objetos de pueblo y campo','Village and country objects'],
    [/^PLC_(ML|MS|MF|MT)_/i,'Objetos varios','Other objects'], [/^PLC_GDY_/i,'Objetos sueltos','Loose objects'],
    [/^PLC_(NR|NT|NS|NF|NL)_/i,'Naturaleza','Nature'], [/^PLC_SN_/i,'Nieve','Snow'],
    [/^PLC_MAP_/i,'Mapa del mundo (miniaturas)','World map (miniatures)'] ];
  const catOf=g=>{ for(const [re,es,en] of CATS) if(re.test(g)) return X(es,en); return X('Otros','Others'); };
  const short=g=>g.replace(/^PLC_[A-Za-z]+_/,'').replace(/^D0\d_/,'');
  const cmp=(a,b)=>a.localeCompare(b,undefined,{numeric:true, sensitivity:'base'});

  /* ---------------------------------------------------------------- load the folder */
  function load(files){
    const re=/(?:^|\/)([^\/]+)\/([^\/]+)_(\d\d)\.png$/i, G=new Map();
    for(const f of files){
      const rp=(f.webkitRelativePath||f.name).replace(/\\/g,'/'); if(/\/_[^\/]*\//.test('/'+rp)) continue;   // _diagnosticos…
      const m=re.exec(rp); if(!m) continue;
      const [,g,model,vv]=m; let gr=G.get(g); if(!gr){ gr=new Map(); G.set(g,gr); }
      let mo=gr.get(model); if(!mo){ mo=[]; gr.set(model,mo); } mo[+vv]=f;
    }
    if(!G.size) return false;
    // forget a previous load
    for(const k of S.keys.keys()) state.files.delete(k);
    if(typeof NWN2FOOT!=='undefined') NWN2FOOT.reset();
    S.groups.clear(); S.keys.clear(); S.nModels=0; S.nPics=0;
    for(const g of [...G.keys()].sort(cmp)){
      const models=[...G.get(g).keys()].sort(cmp).map(name=>({name, views:G.get(g).get(name).filter(Boolean)})).filter(m=>m.views.length);
      if(!models.length) continue;
      const cat=catOf(g), grp={name:g, cat, models:[]}; S.groups.set(g,grp);
      models.forEach((m,mi)=>{
        const keys=m.views.map((f,v)=>{
          const base=f.name.replace(/\.png$/i,''), key=PRE+base, first= mi===0 && v===0;
          state.files.set(key, { file:f, kind:'obj', name: short(m.name), nwn:{g, mi, v}, hide:!first,
            treePath: first? `NWN2\\NWN2\\${cat}\\${short(g)} (${models.length})` : `NWN2\\-\\${base}` });
          S.keys.set(key,{g, mi, v}); S.nPics++; return key; });
        grp.models.push({name:m.name, keys}); S.nModels++;
      });
    }
    S.ready=true;
    if(typeof buildTree==='function'){ buildTree(); renderTree($('search')? $('search').value : ''); }
    const em=$('empty'); if(em && state.map && state.map.objects.length) em.style.display='none';
    markDirty(); renderMinimap();
    toast('🧱 NWN2 · '+X(`${S.groups.size} grupos · ${S.nModels} modelos · ${S.nPics} imágenes`,`${S.groups.size} groups · ${S.nModels} models · ${S.nPics} pictures`));
    return true;
  }

  /* ---------------------------------------------------------------- pictures: size from the PNG header (no decoding) */
  function dims(key){
    if(S.dims.has(key)) return Promise.resolve(S.dims.get(key));
    const info=state.files.get(key); if(!info || !info.file) return Promise.resolve(null);
    return info.file.slice(16,24).arrayBuffer().then(b=>{ const d=new DataView(b), r=[d.getUint32(0), d.getUint32(4)]; S.dims.set(key,r); return r; }).catch(()=>null);
  }
  const isObj=o=> !!(o && typeof o.path==='string' && o.path.startsWith(PRE));
  const where=key=>S.keys.get(key);
  function keyOf(g, mi, v){ const gr=S.groups.get(g); if(!gr) return null; const m=gr.models[(mi%gr.models.length+gr.models.length)%gr.models.length]; return m.keys[Math.min(v, m.keys.length-1)]; }
  function nViews(g, mi){ const gr=S.groups.get(g); return gr? gr.models[mi].keys.length : 8; }

  // another picture for an object, keeping its foot (the centre of the picture) and its size
  async function setKey(o, key){
    const a=await dims(o.path), b=await dims(key); if(!b) return;
    const s= a && a[0]? o.w/a[0] : 1, cx=o.x+o.w/2, cy=o.y+o.h/2;
    o.path=key; o.w=Math.round(b[0]*s); o.h=Math.round(b[1]*s); o.x=Math.round(cx-o.w/2); o.y=Math.round(cy-o.h/2); o.sortY=o.y+o.h/2;
    getImage(key);
  }
  // one change after another: quick key presses each start from the picture the previous one left
  let chain=Promise.resolve();
  const queue=fn=>(chain=chain.then(fn).catch(e=>console.warn('NWN2',e)));
  const cycle=(list,d)=>queue(()=>cycle_(list,d)), rotate=(list,d)=>queue(()=>rotate_(list,d));
  async function cycle_(list, d){
    let msg='';
    for(const o of list){ const w=where(o.path); if(!w) continue; const gr=S.groups.get(w.g), n=gr.models.length;
      if(n<2){ msg=X('Este modelo no tiene más variaciones','This model has no other variations'); continue; }
      const mi=(w.mi+d+n)%n, v=Math.min(w.v, nViews(w.g,mi)-1); await setKey(o, keyOf(w.g,mi,v)); S.last.set(w.g,{mi,v});
      msg=`${gr.models[mi].name} · ${X('variación','variation')} ${mi+1}/${n}`; }
    after(msg);
  }
  async function rotate_(list, d){
    let msg='';
    for(const o of list){ const w=where(o.path); if(!w) continue; const n=nViews(w.g,w.mi); const v=(w.v+d+n)%n;
      await setKey(o, keyOf(w.g,w.mi,v)); S.last.set(w.g,{mi:w.mi,v}); msg=`${S.groups.get(w.g).models[w.mi].name} · ${X('giro','turn')} ${v+1}/${n} (${v*45}°)`; }
    after(msg);
  }
  // d × 45° more, without a word (the whole map changes its view: nwn/nwn_interior.js, changeView)
  async function turnTo(o, d){ const w=where(o.path); if(!w) return; const n=nViews(w.g,w.mi); if(n>=8) await setKey(o, keyOf(w.g,w.mi,(w.v+d+n)%n)); }
  function after(msg){ markDirty(); renderMinimap(); updateStatus(); if(typeof renderObjList==='function') renderObjList(); if(msg) toast(msg); }

  // dropped from Files: the group's last variation and turn, its foot where it is dropped
  async function drop(key, wx, wy){
    const w=where(key); if(!w) return;
    const L=S.last.get(w.g)||{mi:0, v:0}, k=keyOf(w.g, L.mi, L.v)||key, d=await dims(k); if(!d){ toast('⚠ '+X('No puedo leer la imagen de este modelo: vuelve a elegir la carpeta de NWN2 en Dependencias','Can\'t read this model\'s picture: pick the NWN2 folder again in Dependencies'),true); return; }
    const o={id:state.map.nextId++, path:k, x:Math.round(wx-d[0]/2), y:Math.round(wy-d[1]/2), w:d[0], h:d[1], visible:true, groupId:null, sortY:Math.round(wy)};
    getImage(k); state.map.objects.push(o); selectObject(o.id); renderObjList(); markDirty(); renderMinimap();
  }
  function label(o){
    const w=isObj(o) && where(o.path); if(!w) return null; const gr=S.groups.get(w.g), m=gr.models[w.mi];
    return `${m.name} · NWN2 · ${X('var.','var.')} ${w.mi+1}/${gr.models.length} · ${X('giro','turn')} ${w.v+1}/${m.keys.length}`;
  }
  // the preview: the variation and turn the next drop will bring
  function preview(key, box){
    const w=where(key); if(!w) return false; const gr=S.groups.get(w.g), L=S.last.get(w.g)||{mi:0,v:0}, k=keyOf(w.g,L.mi,L.v)||key, info=state.files.get(k);
    box.innerHTML=''; const img=document.createElement('img'); img.src=URL.createObjectURL(info.file); img.onload=()=>URL.revokeObjectURL(img.src); box.appendChild(img);
    $('previewName').textContent=`${short(w.g)} · ${gr.models.length} ${X(gr.models.length===1?'modelo':'variaciones', gr.models.length===1?'model':'variations')} · ${gr.models[L.mi].keys.length} ${X('giros','turns')} · NWN2`;
    return true;
  }
  // Games ▸ NWN2: show its folder in Files
  function reveal(){
    if(state.mode!=='place') setMode('place');
    if(typeof TREE!=='undefined'){ TREE.shut.delete('NWN2\\NWN2'); renderTree(''); const s=$('search'); if(s) s.value=''; }
    const r=[...document.querySelectorAll('#tree .tfolder')].find(x=>x.dataset.path==='NWN2\\NWN2');
    if(r){ r.scrollIntoView({block:'start'}); }
    toast(X('Arrastra un modelo al mapa · «,» «.» variaciones · R girar','Drag a model onto the map · «,» «.» variations · R turn'));
  }

  // a click picks a render only on its picture (its transparent margins are wide: a dock is 6510 × 4958 px),
  // and the one drawn in front when several overlap
  const masks=new Map();
  function solidAt(o, wx, wy){
    const img=state.imgCache.get(o.path); if(!img) return true;
    let m=masks.get(o.path);
    if(!m){ const W=img.naturalWidth||img.width, H=img.naturalHeight||img.height, k=4, w=Math.max(1,Math.ceil(W/k)), h=Math.max(1,Math.ceil(H/k));
      const c=document.createElement('canvas'); c.width=w; c.height=h; const x=c.getContext('2d',{willReadFrequently:true}); if(!IMIP.draw(x,img,0,0,w,h)) x.drawImage(img,0,0,w,h);
      const d=x.getImageData(0,0,w,h).data, a=new Uint8Array(w*h); for(let i=0;i<a.length;i++) a[i]=d[i*4+3]>40?1:0; m={w,h,a}; masks.set(o.path,m); }
    const u=Math.floor((wx-o.x)/o.w*m.w), v=Math.floor((wy-o.y)/o.h*m.h);
    for(let dy=-1;dy<=1;dy++) for(let dx=-1;dx<=1;dx++){ const X=u+dx, Y=v+dy; if(X>=0&&Y>=0&&X<m.w&&Y<m.h&&m.a[Y*m.w+X]) return true; }
    return false;
  }
  if(typeof hitObject==='function'){ const h0=hitObject;
    hitObject=function(wx, wy){
      const L=state.map.objects; if(!L.some(isObj)) return h0(wx,wy);
      const K=objKeys(L); let best=null, bk=-Infinity, bi=-1;
      for(let i=0;i<L.length;i++){ const b=L[i]; const e=K.get(b), k=e? e.k : -Infinity;
        if(!effVisible(b) || wx<b.x || wx>b.x+b.w || wy<b.y || wy>b.y+b.h) continue;
        if(isObj(b) && !solidAt(b,wx,wy)) continue;
        if(k>bk || (k===bk && i>bi)){ best=b; bk=k; bi=i; } }
      return best; }; }

  // drawn in order by its foot (the centre of its picture), also after it is moved
  if(typeof paintObjects==='function'){ const p0=paintObjects;
    paintObjects=function(c, list){ for(const o of list) if(isObj(o)) o.sortY=o.y+o.h/2; return p0.apply(this, arguments); }; }

  if(typeof document!=='undefined' && document.getElementById('nwn2Input'))
    $('nwn2Input').addEventListener('change', e=>{ const f=[...e.target.files]; e.target.value=''; if(!load(f)) toast(X('No hay renders de NWN2 en esa carpeta (carpetas con modelo_00.png … _07.png)','No NWN2 renders in that folder (folders with model_00.png … _07.png)'),true); if(typeof GFMENU!=='undefined') GFMENU.tick(); });
  // the toolbar button: show its models, or load the folder the first time
  if(typeof document!=='undefined' && document.getElementById('btnNwn2'))
    $('btnNwn2').onclick=()=>{ if(S.ready) reveal(); else if(typeof GFSTART!=='undefined') GFSTART.use('nwn2').then(ok=> ok? reveal() : GFSTART.choose('nwn2')); else $('nwn2Input').click(); };
  return { load, isObj, cycle, rotate, turnTo, drop, label, preview, reveal, dims, keyOf, where, get ready(){ return S.ready; }, get groups(){ return S.groups; },
    get counts(){ return {groups:S.groups.size, models:S.nModels, pics:S.nPics}; }, S };
})();
