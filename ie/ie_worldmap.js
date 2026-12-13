"use strict";
/* ============================================================ WORLDMAP EDITOR (🗺️)
   Opens the worldmap of the loaded game / BG-Database folder (WORLDMAP.WMP of EET + BP-BGT-Worldmap,
   or any other WMP), shows its picture, area icons, names and links, and lets you:
     · place new areas (their icon, name, flags) and move existing ones;
     · connect areas: from which edge of an area (N/E/S/W) the link leaves, which area it reaches,
       at which entrance of that area the party appears (picked on the area's own minimap: the
       player's position on arrival), travel hours, the default edge, random encounters;
     · import new icons (PNG → BAM V2 + PVRZ);
   and writes what a mod needs to add all that when it is installed, the way BP-BGT-Worldmap asks
   (Modder's Notes: areas / links .tbl, worldmap.tra, ADD_MAP_ICONS_EE + ADD_WORLDMAP_TBL), plus,
   if wanted, the whole WMP to try it at once in override.
   Original areas can be moved / re-flagged / given another icon (ADD_WORLDMAP_TBL overwrites them);
   original links are shown but not changed (that function only adds links). */
const WMAPED = (()=>{
  const T=(es,en)=>state.lang==='en'? en : es;
  const SIDE_ES={N:'Norte',E:'Este',S:'Sur',W:'Oeste'}, SIDE_EN={N:'North',E:'East',S:'South',W:'West'};
  const sideName=s=>T(SIDE_ES[s],SIDE_EN[s]);
  const SIDE_COL={N:'#5aa9ff',E:'#7fd88f',S:'#ffb35a',W:'#d08cff'};
  const OPP={N:'S',S:'N',E:'W',W:'E'};
  const FLAGS=[[1,'Visible','Visible'],[2,'Se revela desde una zona conectada','Revealed from a linked area'],[4,'Se puede viajar a ella','Can be travelled to'],[8,'Ya visitada','Already visited']];
  const ICON_BASE=9000;                                // custom icons: 9000, 9001… in the editor and in the .tbl (remapped on install)
  const W={ res:null, file:null, map:null, mi:0, bam:null, pages:new Map(), icons:new Map(), custom:[], texts:new Map(),
    bg:null, cam:{x:0,y:0,z:0.1}, sel:null, selLink:null, tool:'move', linkFrom:null, both:true, undo:[], redo:[],
    showNames:true, showLinks:'sel', hover:null, mouse:null, drag:null, are:new Map(), modName:'MiMod', ratio:null };
  let cv=null, ctx=null, raf=0;
  const esc2=s=>esc(String(s==null?'':s));

  /* ================================================================ open / load */
  let input=null;
  function pickFolder(){
    if(!input){ input=document.createElement('input'); input.type='file'; input.webkitdirectory=true; input.multiple=true; input.style.display='none'; document.body.appendChild(input);
      input.addEventListener('change', async e=>{ const files=[...e.target.files]; e.target.value=''; if(!files.length) return;
        toast(T('🗺️ Leyendo la carpeta…','🗺️ Reading the folder…')); try{ await IERES.open(files); }catch(err){ toast('⚠ '+(err&&err.message||err),true); return; }
        open(); }); }
    input.click();
  }
  function modal(){
    let m=$('wmModal');
    if(!m){ m=document.createElement('div'); m.id='wmModal'; m.className='modal-bg';
      m.innerHTML=`<div class="modal wm-modal"><button class="modal-x" id="wmClose">✕</button><div class="wm-wrap" id="wmBody"></div></div>`;
      document.body.appendChild(m);
      m.querySelector('#wmClose').onclick=()=>{ m.classList.remove('show'); cancelAnimationFrame(raf); };
    }
    return m;
  }
  async function open(){
    const m=modal(); m.classList.add('show');
    const body=$('wmBody');
    const wmps= IERES.loaded ? IERES.list('WMP') : [];
    if(!wmps.length){
      body.innerHTML=`<div class="wm-empty"><h2><img class="bgi inl" src="assets/icons/worldmap.png" alt="">${T('Mapamundi','World map')}</h2>
        <p>${T('Carga la carpeta del juego (con chitin.key) o tu copia de BG-Database: hace falta su WORLDMAP.WMP, el dibujo del mapa (MOS), los iconos (BAM + PVRZ) y, para elegir dónde aparece el grupo, los .ARE de las zonas.','Load the game folder (with chitin.key) or your BG-Database copy: it needs its WORLDMAP.WMP, the map picture (MOS), the icons (BAM + PVRZ) and, to pick where the party appears, the areas\' .ARE files.')}</p>
        <button class="iex-btn big" id="wmPick">📂 ${T('Cargar carpeta','Load folder')}</button>${IERES.loaded?`<p class="iex-hint warn">${T('En la carpeta cargada no hay ningún .WMP.','There is no .WMP in the loaded folder.')}</p>`:''}</div>`;
      $('wmPick').onclick=pickFolder; return;
    }
    if(!W.res || !wmps.includes(W.res)) await loadWmp(wmps.includes('WORLDMAP')? 'WORLDMAP' : wmps[0]);
    layout();
  }
  async function loadWmp(res){
    const d=await IERES.get(res,'WMP'); if(!d){ toast('⚠ '+res+'.WMP',true); return; }
    W.res=res; W.file=IEWMP.parse(d); W.orig=d; W.mi=0; W.sel=null; W.selLink=null; W.undo=[]; W.redo=[]; W.texts=new Map(); W.custom=[]; W.ratio=null;
    await setMap(0);
  }
  async function setMap(mi){
    W.mi=mi; W.map=W.file.maps[mi]; W.sel=null; W.selLink=null; W.icons=new Map(); W.pages=new Map();
    for(const a of W.map.areas) if(a._new===undefined) a._new=false;
    W.bam=null; try{ let b=await IERES.get(W.map.icons,'BAM'); if(b && IEF.str(b,0,4)==='BAMC') b=await inflateZ(b.subarray(12)); if(b) W.bam=IEWMP.parseBam(b); }catch(e){ console.warn('icons',e); }
    await loadBg(W.map.mos);
    W._needFit=true;
  }
  const inflateZ=async b=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());

  /* ================================================================ background (MOS V1 / V2), in 512 px chunks */
  const CH=512;
  async function loadBg(res){
    W.bg=null; let d=await IERES.get(res,'MOS'); if(!d) return;
    if(IEF.str(d,0,8)==='MOSCV1  ') d=await inflateZ(d.subarray(12));
    const s=IEF.str(d,0,8), u16=IEF.u16, u32=IEF.u32;
    let bg;
    if(s==='MOS V1  '){ const w=u16(d,8), h=u16(d,10), cols=u16(d,12), rows=u16(d,14), bs=u32(d,16), po=u32(d,20), nb=cols*rows;
      bg={v:1, d, w, h, cols, rows, bs, po, to:po+nb*1024, db:po+nb*1024+nb*4}; }
    else if(s==='MOS V2  '){ const w=u32(d,8), h=u32(d,12), nb=u32(d,16), bo=u32(d,20), blocks=[];
      for(let i=0;i<nb;i++){ const o=bo+i*28; blocks.push({page:u32(d,o), sx:u32(d,o+4), sy:u32(d,o+8), w:u32(d,o+12), h:u32(d,o+16), dx:u32(d,o+20), dy:u32(d,o+24)}); }
      bg={v:2, w, h, blocks}; }
    else return;
    bg.cw=Math.ceil(bg.w/CH); bg.chh=Math.ceil(bg.h/CH); bg.chunks=new Map(); bg.pending=new Map();
    bg.ov=document.createElement('canvas'); bg.ov.width=Math.ceil(bg.w/8); bg.ov.height=Math.ceil(bg.h/8); bg.ovDone=new Set();
    W.bg=bg; fillOverview(bg);
  }
  async function pvrzPage(n){
    let p=W.pages.get(n); if(p) return p;
    p=(async()=>{ const d=await IERES.get(IEWMP.pageName(n),'PVRZ'); if(!d) return null; return await IEF.parsePvrz(d); })();
    W.pages.set(n,p); return p;
  }
  function chunk(bg,cx,cy){
    const k=cx+','+cy; const c=bg.chunks.get(k); if(c){ bg.chunks.delete(k); bg.chunks.set(k,c); return c; }   // LRU touch
    if(!bg.pending.has(k)) bg.pending.set(k, makeChunk(bg,cx,cy).then(cn=>{ bg.pending.delete(k); bg.chunks.set(k,cn); while(bg.chunks.size>72) bg.chunks.delete(bg.chunks.keys().next().value);
      if(!bg.ovDone.has(k)){ bg.ovDone.add(k); bg.ov.getContext('2d').drawImage(cn, cx*CH/8, cy*CH/8, cn.width/8, cn.height/8); } markDirty(); return cn; }));
    return null;
  }
  async function makeChunk(bg,cx,cy){
    const x0=cx*CH, y0=cy*CH, w=Math.min(CH,bg.w-x0), h=Math.min(CH,bg.h-y0);
    const cn=document.createElement('canvas'); cn.width=w; cn.height=h; const c=cn.getContext('2d'), im=c.createImageData(w,h), o=im.data;
    if(bg.v===1){ const d=bg.d, bs=bg.bs, u32=IEF.u32;
      for(let ty=Math.floor(y0/bs); ty<Math.ceil((y0+h)/bs); ty++) for(let tx=Math.floor(x0/bs); tx<Math.ceil((x0+w)/bs); tx++){
        if(tx>=bg.cols||ty>=bg.rows) continue; const b=ty*bg.cols+tx, bw=Math.min(bs,bg.w-tx*bs), bh=Math.min(bs,bg.h-ty*bs), pal=bg.po+b*1024, px=bg.db+u32(d,bg.to+b*4);
        for(let y=0;y<bh;y++){ const Y=ty*bs+y-y0; if(Y<0||Y>=h) continue;
          for(let x=0;x<bw;x++){ const X=tx*bs+x-x0; if(X<0||X>=w) continue; const v=d[px+y*bw+x], q=(Y*w+X)*4, pp=pal+v*4; o[q]=d[pp+2]; o[q+1]=d[pp+1]; o[q+2]=d[pp]; o[q+3]=255; } } } }
    else { for(const b of bg.blocks){ if(b.dx>=x0+w || b.dx+b.w<=x0 || b.dy>=y0+h || b.dy+b.h<=y0) continue; const P=await pvrzPage(b.page); if(!P) continue;
        for(let y=Math.max(0,y0-b.dy); y<Math.min(b.h,y0+h-b.dy); y++){ const Y=b.dy+y-y0, sy=b.sy+y; if(sy>=P.h) break;
          for(let x=Math.max(0,x0-b.dx); x<Math.min(b.w,x0+w-b.dx); x++){ const X=b.dx+x-x0, sx=b.sx+x, sq=(sy*P.w+sx)*4, q=(Y*w+X)*4; o[q]=P.rgba[sq]; o[q+1]=P.rgba[sq+1]; o[q+2]=P.rgba[sq+2]; o[q+3]=255; } } } }
    c.putImageData(im,0,0); return cn;
  }
  // the whole picture at 1/8, filled chunk by chunk in the background (the map can be looked at meanwhile)
  async function fillOverview(bg){
    for(let cy=0;cy<bg.chh;cy++) for(let cx=0;cx<bg.cw;cx++){ if(W.bg!==bg) return; const k=cx+','+cy; if(bg.ovDone.has(k)) continue;
      if(!bg.chunks.has(k)) chunk(bg,cx,cy); await bg.pending.get(k); await new Promise(r=>setTimeout(r,0)); }
    bg.ovReady=true;
  }

  /* ================================================================ icons */
  function iconImg(idx){
    if(W.icons.has(idx)) return W.icons.get(idx);
    W.icons.set(idx,null);
    (async()=>{
      let F=null;
      if(idx>=ICON_BASE){ const c=W.custom[idx-ICON_BASE]; F=c && c.frames[0]; }
      else if(W.bam){ const fi=IEWMP.iconFrame(W.bam, idx); if(fi>=0){ const fr=W.bam.frames[fi], need=new Set();
          if(W.bam.v===2) for(let k=0;k<fr.nb;k++) need.add(W.bam.blocks[fr.b0+k].page);
          const pages=new Map(); for(const n of need) pages.set(n, await pvrzPage(n)); F=IEWMP.frameRGBA(W.bam, fi, pages); } }
      if(!F) return;
      const c=document.createElement('canvas'); c.width=F.w; c.height=F.h; const x=c.getContext('2d'); const im=x.createImageData(F.w,F.h); im.data.set(F.rgba); x.putImageData(im,0,0);
      W.icons.set(idx,{c, cx:F.cx, cy:F.cy, w:F.w, h:F.h}); markDirty();
      document.querySelectorAll(`canvas[data-wmicon="${idx}"]`).forEach(drawIconInto);
    })();
    return null;
  }
  function drawIconInto(cn){ const I=iconImg(+cn.dataset.wmicon); const x=cn.getContext('2d'); x.clearRect(0,0,cn.width,cn.height); if(!I) return;
    const k=Math.min(1,(cn.width-2)/I.w,(cn.height-2)/I.h); x.drawImage(I.c,(cn.width-I.w*k)/2,(cn.height-I.h*k)/2,I.w*k,I.h*k); }
  const iconCount=()=> (W.bam? W.bam.cycles.length : 0);

  /* ================================================================ model helpers */
  const A=()=>W.map? W.map.areas : [];
  function label(a){
    const t=W.texts.get(a); if(t && t.name) return t.name;
    if(a.name>=0 && IERES.hasTlk){ const s=IERES.str(a.name); if(s) return s; }
    return IERES.areaName(a.res)||a.res.toUpperCase();
  }
  const resU=a=>a.res.toUpperCase();
  const linksOf=a=>IEWMP.SIDES.flatMap(s=>a.out[s].map(L=>({L,s})));
  const incoming=a=>{ const r=[]; for(const b of A()) for(const s of IEWMP.SIDES) for(const L of b.out[s]) if(L.to===a) r.push({from:b,L,s}); return r; };
  // travel scale of this map (median of distance units per pixel over its own links) → hours proposed for a new link
  function ratio(){
    if(W.ratio) return W.ratio; const r=[];
    for(const a of A()) for(const s of IEWMP.SIDES) for(const L of a.out[s]) if(L.to && !L._new && L.dist>0){ const px=Math.hypot(L.to.x-a.x,L.to.y-a.y); if(px>20) r.push(L.dist/px); }
    r.sort((p,q)=>p-q); W.ratio= r.length? r[r.length>>1] : 1/150; return W.ratio;
  }
  function freeRes(){ const used=new Set(A().map(resU)); const have=IERES.loaded? new Set(IERES.list('ARE')) : new Set();
    for(let i=1;i<10000;i++){ const r='LH'+String(i).padStart(4,'0'); if(!used.has(r) && !have.has(r)) return r; } return 'LH9999'; }
  async function areInfo(res){
    res=String(res||'').toUpperCase(); if(!res) return null; if(W.are.has(res)) return W.are.get(res);
    const p=(async()=>{ try{ const d=await IERES.get(res,'ARE'); if(!d) return {res, missing:true, ent:[]};
        const a=IEF.parseAre(d); const ent=(a.entrances||[]).map(e=>({name:e.name, x:e.x, y:e.y, orient:e.orient}));
        let size=null; try{ const wd=await IERES.get(a.header.wed||res,'WED'); if(wd){ const w=IEF.parseWed(wd); size={w:w.overlays[0].w*64, h:w.overlays[0].h*64}; } }catch(_e){}
        let mini=null; try{ const md=await IERES.get(res,'MOS'); if(md){ const M=await IEF.parseMos(md); if(M.rgba){ const c=document.createElement('canvas'); c.width=M.w; c.height=M.h; const x=c.getContext('2d'); const im=x.createImageData(M.w,M.h); im.data.set(M.rgba); x.putImageData(im,0,0); mini=c; }
            else if(M.blocks){ const c=document.createElement('canvas'); c.width=M.w; c.height=M.h; const x=c.getContext('2d');
              for(const b of M.blocks){ const P=await pvrzPage(b.page); if(!P) continue; const im=x.createImageData(b.w,b.h); for(let y=0;y<b.h;y++) im.data.set(P.rgba.subarray(((b.sy+y)*P.w+b.sx)*4,((b.sy+y)*P.w+b.sx+b.w)*4),y*b.w*4); x.putImageData(im,b.dx,b.dy); } mini=c; } } }catch(_e){}
        return {res, ent, size, mini, travel:(a.regions||[]).filter(r=>r.type===2).map(r=>({name:r.name, dest:r.dest, entrance:r.entrance}))};
      }catch(e){ console.warn('ARE',res,e); return {res, missing:true, ent:[]}; } })();
    W.are.set(res,p); return p;
  }

  /* ================================================================ undo */
  function snap(){
    const areas=A(), idx=new Map(areas.map((a,i)=>[a,i]));
    return { areas: areas.map(a=>({ ...a, out: Object.fromEntries(IEWMP.SIDES.map(s=>[s, a.out[s].map(L=>({...L, to:idx.has(L.to)? idx.get(L.to) : -1}))])) })),
      texts:[...W.texts].map(([a,t])=>[idx.get(a),{...t}]), custom:W.custom.slice(), sel: W.sel? idx.get(W.sel) : -1 };
  }
  function restore(S){
    const areas=S.areas.map(a=>({...a, out:{N:[],W:[],S:[],E:[]}}));
    S.areas.forEach((a,i)=>{ for(const s of IEWMP.SIDES) areas[i].out[s]=a.out[s].map(L=>({...L, to: L.to>=0? areas[L.to] : null})); });
    W.map.areas=areas; W.texts=new Map(S.texts.filter(([i])=>i!=null).map(([i,t])=>[areas[i],t])); W.custom=S.custom; W.sel= S.sel>=0? areas[S.sel] : null; W.selLink=null;
    for(const k of [...W.icons.keys()]) if(k>=ICON_BASE) W.icons.delete(k);
  }
  function push(){ W.undo.push(snap()); if(W.undo.length>80) W.undo.shift(); W.redo=[]; }
  function undo(){ if(!W.undo.length) return; W.redo.push(snap()); restore(W.undo.pop()); panel(); markDirty(); }
  function redo(){ if(!W.redo.length) return; W.undo.push(snap()); restore(W.redo.pop()); panel(); markDirty(); }

  /* ================================================================ layout */
  function layout(){
    const body=$('wmBody'), wmps=IERES.list('WMP');
    body.innerHTML=`
      <div class="wm-head">
        <b><img class="bgi inl" src="assets/icons/worldmap.png" alt="">${T('Mapamundi','World map')}</b>
        <select class="iex-in" id="wmFile">${wmps.map(r=>`<option ${r===W.res?'selected':''}>${r}</option>`).join('')}</select>
        ${W.file.maps.length>1? `<select class="iex-in" id="wmMap">${W.file.maps.map((m,i)=>`<option value="${i}" ${i===W.mi?'selected':''}>${i}: ${esc2(m.mos)}</option>`).join('')}</select>`:''}
        <div class="wm-tools">
          <button class="iex-btn" data-wmtool="move" title="${T('Seleccionar y mover zonas · arrastrar el fondo = desplazar','Select and move areas · drag the background = pan')}">🖐 ${T('Mover','Move')}</button>
          <button class="iex-btn" data-wmtool="add" title="${T('Clic en el mapa = zona nueva ahí','Click the map = new area there')}">➕ ${T('Zona nueva','New area')}</button>
          <button class="iex-btn" data-wmtool="link" title="${T('Clic en una zona y luego en otra = conexión','Click an area, then another = link')}">🔗 ${T('Conectar','Connect')}</button>
          <label class="bam-chk" title="${T('Al conectar, crea también el camino de vuelta','When connecting, also create the way back')}"><input type="checkbox" id="wmBoth" ${W.both?'checked':''}> ${T('ida y vuelta','both ways')}</label>
        </div>
        <select class="iex-in" id="wmShowLinks" title="${T('Conexiones dibujadas','Links drawn')}">
          <option value="sel" ${W.showLinks==='sel'?'selected':''}>${T('Conexiones: de la zona elegida','Links: of the chosen area')}</option>
          <option value="all" ${W.showLinks==='all'?'selected':''}>${T('Conexiones: todas','Links: all')}</option>
          <option value="none" ${W.showLinks==='none'?'selected':''}>${T('Conexiones: ninguna','Links: none')}</option></select>
        <label class="bam-chk"><input type="checkbox" id="wmNames" ${W.showNames?'checked':''}> ${T('Nombres','Names')}</label>
        <input id="wmFind" placeholder="${T('Buscar zona…','Find area…')}" list="wmFindList"><datalist id="wmFindList"></datalist>
        <button class="iex-btn" id="wmUndo" title="Ctrl+Z">↶</button><button class="iex-btn" id="wmRedo" title="Ctrl+Y">↷</button>
        <button class="iex-btn big" id="wmExport">💾 ${T('Exportar para el mod','Export for the mod')}</button>
      </div>
      <div class="wm-cols"><div class="wm-view" id="wmView"><canvas id="wmCanvas"></canvas><div class="wm-status" id="wmStatus"></div></div><div class="wm-side" id="wmSide"></div></div>`;
    cv=$('wmCanvas'); ctx=cv.getContext('2d');
    $('wmFile').onchange=async e=>{ await loadWmp(e.target.value); layout(); };
    if($('wmMap')) $('wmMap').onchange=async e=>{ await setMap(+e.target.value); layout(); };
    body.querySelectorAll('[data-wmtool]').forEach(b=>b.onclick=()=>setTool(b.dataset.wmtool));
    $('wmBoth').onchange=e=>{ W.both=e.target.checked; };
    $('wmShowLinks').onchange=e=>{ W.showLinks=e.target.value; markDirty(); };
    $('wmNames').onchange=e=>{ W.showNames=e.target.checked; markDirty(); };
    $('wmUndo').onclick=undo; $('wmRedo').onclick=redo; $('wmExport').onclick=exportDialog;
    const fl=$('wmFindList'); fl.innerHTML=A().map(a=>`<option value="${esc2(resU(a))} · ${esc2(label(a))}">`).join('');
    $('wmFind').onchange=e=>{ const r=String(e.target.value).split(' · ')[0].trim().toUpperCase(); const a=A().find(x=>resU(x)===r) || A().find(x=>label(x).toLowerCase().includes(String(e.target.value).toLowerCase())); if(a){ select(a); centerOn(a); } };
    bindView(); setTool(W.tool); panel(); resize();
    if(W._needFit){ fit(); W._needFit=false; }
    markDirty();
  }
  function setTool(t){ W.tool=t; W.linkFrom=null; document.querySelectorAll('[data-wmtool]').forEach(b=>b.classList.toggle('on',b.dataset.wmtool===t)); status(); markDirty(); }
  function status(){ const s=$('wmStatus'); if(!s) return;
    const hint= W.tool==='add' ? T('Clic en el mapa para poner la zona nueva.','Click the map to place the new area.')
      : W.tool==='link' ? (W.linkFrom? T(`Desde ${resU(W.linkFrom)}: clic en la zona de destino (Esc = cancelar).`,`From ${resU(W.linkFrom)}: click the destination area (Esc = cancel).`) : T('Clic en la zona de salida.','Click the starting area.'))
      : T('Clic = elegir · arrastrar una zona = moverla · rueda = zoom · arrastrar el fondo = desplazar','Click = pick · drag an area = move it · wheel = zoom · drag the background = pan');
    const nNew=A().filter(a=>a._new).length, nL=A().reduce((n,a)=>n+linksOf(a).filter(x=>x.L._new).length,0);
    s.innerHTML=`${hint}<span>${W.map? `${W.map.areas.length} ${T('zonas','areas')} · ${T('nuevas','new')}: ${nNew} ${T('zonas','areas')}, ${nL} ${T('conexiones','links')} · ×${W.cam.z.toFixed(2)}`:''}</span>`;
  }

  /* ================================================================ view */
  function resize(){ if(!cv) return; const r=cv.parentElement.getBoundingClientRect(); cv.width=Math.max(10,r.width|0); cv.height=Math.max(10,r.height|0); markDirty(); }
  function fit(){ if(!W.bg && !W.map) return; const w=W.bg? W.bg.w : 4000, h=W.bg? W.bg.h : 3000, vw=cv? cv.width : 1000, vh=cv? cv.height : 700;
    W.cam.z=Math.min(vw/w, vh/h)*0.98; W.cam.x=(w-vw/W.cam.z)/2; W.cam.y=(h-vh/W.cam.z)/2; markDirty(); }
  function centerOn(a){ if(W.cam.z<0.5) W.cam.z=0.6; W.cam.x=a.x-cv.width/W.cam.z/2; W.cam.y=a.y-cv.height/W.cam.z/2; markDirty(); }
  const sx=x=>(x-W.cam.x)*W.cam.z, sy=y=>(y-W.cam.y)*W.cam.z;
  const toMap=(px,py)=>({x:px/W.cam.z+W.cam.x, y:py/W.cam.z+W.cam.y});
  function markDirty(){ if(raf) return; raf=requestAnimationFrame(()=>{ raf=0; draw(); }); }
  function draw(){
    if(!cv || !ctx || !$('wmModal') || !$('wmModal').classList.contains('show')) return;
    const c=ctx, z=W.cam.z; c.fillStyle='#0d1013'; c.fillRect(0,0,cv.width,cv.height);
    const bg=W.bg;
    if(bg){
      c.imageSmoothingEnabled=z<1;
      if(z<0.2){ c.drawImage(bg.ov, sx(0), sy(0), bg.w*z, bg.h*z); }
      else { const x0=Math.max(0,Math.floor(W.cam.x/CH)), y0=Math.max(0,Math.floor(W.cam.y/CH)), x1=Math.min(bg.cw-1,Math.floor((W.cam.x+cv.width/z)/CH)), y1=Math.min(bg.chh-1,Math.floor((W.cam.y+cv.height/z)/CH));
        for(let cy=y0;cy<=y1;cy++) for(let cx=x0;cx<=x1;cx++){ const ch=chunk(bg,cx,cy);
          if(ch) c.drawImage(ch, sx(cx*CH), sy(cy*CH), ch.width*z, ch.height*z);
          else c.drawImage(bg.ov, cx*CH/8, cy*CH/8, Math.min(CH,bg.w-cx*CH)/8, Math.min(CH,bg.h-cy*CH)/8, sx(cx*CH), sy(cy*CH), Math.min(CH,bg.w-cx*CH)*z, Math.min(CH,bg.h-cy*CH)*z); } }
    }
    if(!W.map) return;
    // links
    const sel=W.sel;
    const line=(a,b,col,wd,dash,arrow)=>{ c.save(); c.strokeStyle=col; c.lineWidth=wd; if(dash) c.setLineDash(dash); c.beginPath(); c.moveTo(sx(a.x),sy(a.y)); c.lineTo(sx(b.x),sy(b.y)); c.stroke();
      if(arrow){ const ang=Math.atan2(sy(b.y)-sy(a.y), sx(b.x)-sx(a.x)), mx=(sx(a.x)+sx(b.x))/2, my=(sy(a.y)+sy(b.y))/2; c.setLineDash([]); c.fillStyle=col; c.beginPath(); c.moveTo(mx+Math.cos(ang)*8,my+Math.sin(ang)*8); c.lineTo(mx+Math.cos(ang+2.5)*7,my+Math.sin(ang+2.5)*7); c.lineTo(mx+Math.cos(ang-2.5)*7,my+Math.sin(ang-2.5)*7); c.fill(); } c.restore(); };
    if(W.showLinks==='all') for(const a of A()) for(const s of IEWMP.SIDES) for(const L of a.out[s]) if(L.to && a!==sel) line(a,L.to, L._new? SIDE_COL[s] : 'rgba(230,220,190,.28)', L._new?2:1, null, L._new);
    if(sel && W.showLinks!=='none'){
      for(const {from,L,s} of incoming(sel)) line(from,sel,SIDE_COL[s]+'aa',1.5,[5,4],true);
      for(const s of IEWMP.SIDES) for(const L of sel.out[s]) if(L.to) line(sel,L.to,SIDE_COL[s], L===W.selLink?4:2.2, null, true);
    }
    if(W.tool==='link' && W.linkFrom && W.mouse) line(W.linkFrom, W.mouse, '#ffd27a', 2, [6,4], true);
    // icons + names
    c.imageSmoothingEnabled=true;
    const iz=Math.max(z, 0.22);                                        // icons stay readable when zoomed far out
    for(const a of A()){
      const I=iconImg(a.icon), X=sx(a.x), Y=sy(a.y);
      if(X<-80||Y<-80||X>cv.width+80||Y>cv.height+80) continue;
      if(I) c.drawImage(I.c, X-I.cx*iz, Y-I.cy*iz, I.w*iz, I.h*iz);
      else { c.fillStyle='#d8c690'; c.beginPath(); c.arc(X,Y,5,0,7); c.fill(); }
      if(a===sel || a===W.hover || a===W.linkFrom){ c.save(); c.strokeStyle= a===sel? '#ffd27a' : '#fff'; c.lineWidth=2; c.beginPath(); c.arc(X,Y,Math.max(12, (I? Math.max(I.w,I.h)*iz/2 : 10)+3),0,7); c.stroke(); c.restore(); }
      if(a._new){ c.save(); c.fillStyle='#7fd88f'; c.beginPath(); c.arc(X+10,Y-10,4,0,7); c.fill(); c.restore(); }
      if(W.showNames && (z>0.12 || a===sel || a._new)){ const t=label(a); c.save(); c.font=`${a===sel?'bold ':''}12px system-ui,sans-serif`; c.textAlign='center'; c.lineWidth=3; c.strokeStyle='rgba(0,0,0,.85)';
        const ty=Y+(I? (I.h-I.cy)*iz : 8)+13; c.strokeText(t,X,ty); c.fillStyle= a._new? '#bfffcb' : '#f1e6c8'; c.fillText(t,X,ty); c.restore(); }
    }
    status();
  }
  function hit(px,py){
    let best=null, bd=1e9; const iz=Math.max(W.cam.z,0.22);
    for(const a of A()){ const I=W.icons.get(a.icon), X=sx(a.x), Y=sy(a.y), r=I? Math.max(10,Math.max(I.w,I.h)*iz/2) : 10, d=Math.hypot(px-X,py-Y); if(d<=r+4 && d<bd){ bd=d; best=a; } }
    return best;
  }
  function bindView(){
    const el=cv; let down=null;
    el.onpointerdown=e=>{ el.setPointerCapture(e.pointerId); const r=el.getBoundingClientRect(), px=e.clientX-r.left, py=e.clientY-r.top, P=toMap(px,py), h=hit(px,py);
      if(e.button===1||e.button===2){ down={pan:true,px,py,cx:W.cam.x,cy:W.cam.y}; return; }
      if(W.tool==='add'){ if(!h){ addArea(Math.round(P.x),Math.round(P.y)); setTool('move'); } else select(h); return; }
      if(W.tool==='link'){ if(!h){ return; } if(!W.linkFrom){ W.linkFrom=h; select(h); status(); markDirty(); return; } if(h!==W.linkFrom){ connect(W.linkFrom,h); } W.linkFrom=null; setTool('move'); return; }
      if(h){ select(h); down={area:h, px, py, ox:h.x, oy:h.y, moved:false}; } else down={pan:true,px,py,cx:W.cam.x,cy:W.cam.y};
    };
    el.onpointermove=e=>{ const r=el.getBoundingClientRect(), px=e.clientX-r.left, py=e.clientY-r.top; W.mouse=toMap(px,py);
      if(down && down.pan){ W.cam.x=down.cx-(px-down.px)/W.cam.z; W.cam.y=down.cy-(py-down.py)/W.cam.z; markDirty(); return; }
      if(down && down.area){ if(!down.moved && Math.hypot(px-down.px,py-down.py)<4) return; if(!down.moved){ push(); down.moved=true; }
        down.area.x=Math.max(0,Math.round(down.ox+(px-down.px)/W.cam.z)); down.area.y=Math.max(0,Math.round(down.oy+(py-down.py)/W.cam.z)); down.area._changed=true; markDirty(); return; }
      const h=hit(px,py); if(h!==W.hover){ W.hover=h; el.style.cursor=h?'pointer':(W.tool==='add'?'crosshair':'grab'); markDirty(); } else if(W.tool==='link' && W.linkFrom) markDirty();
    };
    el.onpointerup=()=>{ if(down && down.area && down.moved) panel(); down=null; };
    el.oncontextmenu=e=>e.preventDefault();
    el.onwheel=e=>{ e.preventDefault(); const r=el.getBoundingClientRect(), px=e.clientX-r.left, py=e.clientY-r.top, P=toMap(px,py);
      const z=Math.max(0.03,Math.min(4, W.cam.z*(e.deltaY<0?1.2:1/1.2))); W.cam.z=z; W.cam.x=P.x-px/z; W.cam.y=P.y-py/z; markDirty(); };
    window.removeEventListener('resize',resize); window.addEventListener('resize',resize);
    document.removeEventListener('keydown',keys); document.addEventListener('keydown',keys);
  }
  function keys(e){
    const m=$('wmModal'); if(!m||!m.classList.contains('show')) return; if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if(e.key==='Escape'){ if(W.linkFrom){ W.linkFrom=null; status(); markDirty(); } else setTool('move'); }
    else if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='z'){ e.preventDefault(); undo(); }
    else if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='y'){ e.preventDefault(); redo(); }
    else if(e.key==='Delete' && W.sel && W.sel._new){ delArea(W.sel); }
  }

  /* ================================================================ edits */
  function select(a){ W.sel=a; W.selLink=null; panel(); markDirty(); }
  function addArea(x,y){
    push(); const res=freeRes();
    const a={res, orig:res, script:res, flags:5, icon: W.bam && W.bam.cycles.length>22 ? 22 : 0, x, y, name:-1, tip:-1, load:'', out:{N:[],W:[],S:[],E:[]}, _new:true};
    A().push(a); W.texts.set(a,{name:T('Zona nueva','New area'), tip:''}); select(a);
  }
  function delArea(a){ if(!a._new) return; push(); for(const b of A()) for(const s of IEWMP.SIDES) b.out[s]=b.out[s].filter(L=>L.to!==a); W.map.areas=A().filter(x=>x!==a); W.texts.delete(a); W.sel=null; panel(); markDirty(); }
  // the edge a link leaves from: the direction of the destination on the map
  const sideTo=(a,b)=>{ const dx=b.x-a.x, dy=b.y-a.y; return Math.abs(dx)>Math.abs(dy) ? (dx>0?'E':'W') : (dy>0?'S':'N'); };
  async function connect(a,b){
    push();
    const mk=async(from,to)=>{ const s=sideTo(from,to), I=await areInfo(to.res), def=IEWMP.SIDE_BIT[OPP[s]];
      // where the party appears: an entrance on the side it arrives from, else the first one
      const want={N:/n(orth)?$|north/i,S:/s(outh)?$|south/i,E:/e(ast)?$|east/i,W:/w(est)?$|west/i}[OPP[s]];
      const ent=I && I.ent.length ? ((I.ent.find(e=>want.test(e.name))||I.ent[0]).name) : '';
      const L={to, entry:ent, dist:Math.max(1,Math.round(Math.hypot(to.x-from.x,to.y-from.y)*ratio())), def, enc:['','','','',''], prob:0, _new:true};
      from.out[s].push(L); return L; };
    const L=await mk(a,b); if(W.both && !linksOf(b).some(x=>x.L.to===a)) await mk(b,a);
    W.sel=a; W.selLink=L; panel(); markDirty();
  }
  function delLink(a,L){ if(!L._new) return; push(); for(const s of IEWMP.SIDES) a.out[s]=a.out[s].filter(x=>x!==L); if(W.selLink===L) W.selLink=null; panel(); markDirty(); }
  function moveLinkSide(a,L,ns){ push(); for(const s of IEWMP.SIDES) a.out[s]=a.out[s].filter(x=>x!==L); a.out[ns].push(L); panel(); markDirty(); }

  /* ================================================================ inspector */
  function panel(){
    const side=$('wmSide'); if(!side) return; const a=W.sel;
    if(!a){ side.innerHTML=`<div class="wm-hintbox"><h3>${T('Cómo se usa','How to use')}</h3><ol>
        <li>${T('<b>➕ Zona nueva</b> y clic en el mapa: pon su ARE, nombre e icono.','<b>➕ New area</b> and click the map: set its ARE, name and icon.')}</li>
        <li>${T('<b>🔗 Conectar</b>: clic en una zona y luego en otra. Con «ida y vuelta» se crean los dos caminos.','<b>🔗 Connect</b>: click an area, then another. With «both ways» both roads are made.')}</li>
        <li>${T('En cada conexión elige la <b>entrada</b> del área de destino: es donde aparece el grupo al llegar.','In each link pick the <b>entrance</b> of the destination area: it is where the party appears on arrival.')}</li>
        <li>${T('<b>💾 Exportar para el mod</b>: archivos de BP-BGT-Worldmap listos para WeiDU.','<b>💾 Export for the mod</b>: BP-BGT-Worldmap files ready for WeiDU.')}</li></ol>
        <p class="iex-hint">${T('Las zonas y conexiones originales se ven, pero las conexiones originales no se cambian (la función de instalación solo añade).','Original areas and links are shown, but original links are not changed (the install function only adds).')}</p></div>`; return; }
    const tx=W.texts.get(a)||{}, I=a.icon, nm=label(a);
    const link=(L,s)=>`<div class="wm-link ${L===W.selLink?'on':''} ${L._new?'new':''}" data-wmlink="${s}:${a.out[s].indexOf(L)}">
        <span class="wm-dot" style="background:${SIDE_COL[s]}"></span><b>${L.to? esc2(resU(L.to)) : '?'}</b> <span class="wm-ln">${L.to? esc2(label(L.to)) : ''}</span>
        <span class="wm-lm">${L.entry? '📍 '+esc2(L.entry) : T('sin entrada','no entrance')} · ${L.dist*4} h${L.prob? ' · ⚔ '+L.prob+'%':''}</span>${L._new?'':'<span class="wm-tag">'+T('original','original')+'</span>'}</div>`;
    side.innerHTML=`
      <div class="wm-title"><canvas width="56" height="56" data-wmicon="${I}"></canvas><div><b>${esc2(nm)}</b><div class="wm-sub">${esc2(resU(a))}${a._new?' · <span class="wm-newtag">'+T('nueva','new')+'</span>':''}</div></div></div>
      <div class="iex-card plain">
        <div class="iex-row"><label>${T('Área (ARE)','Area (ARE)')}</label><div class="iex-val"><input class="iex-in mono" id="wmRes" maxlength="8" value="${esc2(resU(a))}" ${a._new?'':'disabled'} spellcheck="false"><div class="wm-are" id="wmAreState"></div></div></div>
        <div class="iex-row"><label>${T('Nombre en el mapa','Name on the map')}</label><div class="iex-val">${a._new || tx.name!=null
            ? `<input class="iex-in" id="wmName" value="${esc2(tx.name!=null? tx.name : nm)}">`
            : `<div class="iex-pt"><span class="wm-ro">${esc2(nm)}</span><button class="iex-btn mini" id="wmNameEdit" title="${T('Poner un texto nuevo','Set a new text')}">✎</button></div>`}</div></div>
        <div class="iex-row"><label>${T('Texto al pasar el ratón','Tooltip')}</label><div class="iex-val">${a._new || tx.tip!=null
            ? `<input class="iex-in" id="wmTip" value="${esc2(tx.tip||'')}" placeholder="${T('(igual que el nombre)','(same as the name)')}">`
            : `<div class="iex-pt"><span class="wm-ro">${a.tip>=0 && IERES.hasTlk? esc2(IERES.str(a.tip)) : '—'}</span><button class="iex-btn mini" id="wmTipEdit">✎</button></div>`}</div></div>
        <div class="iex-row"><label>${T('Posición X · Y','Position X · Y')}</label><div class="iex-val iex-pt"><input class="iex-in num" type="number" id="wmX" value="${a.x}"><input class="iex-in num" type="number" id="wmY" value="${a.y}"></div></div>
        <div class="iex-row"><label>${T('Icono','Icon')}</label><div class="iex-val iex-pt"><span class="mono">${I>=ICON_BASE? T('propio','own')+' '+(I-ICON_BASE+1) : '#'+I}</span><button class="iex-btn" id="wmIconPick">🖼 ${T('Cambiar…','Change…')}</button></div></div>
        <div class="iex-flags">${FLAGS.map(([b,es,en])=>`<label class="iex-check"><input type="checkbox" data-wmflag="${b}" ${a.flags&b?'checked':''}> ${T(es,en)}</label>`).join('')}</div>
        <details class="wm-more"><summary>${T('Más datos','More')}</summary>
          <div class="iex-row"><label>${T('ARE original','Original ARE')}</label><div class="iex-val"><input class="iex-in mono" id="wmOrig" maxlength="8" value="${esc2(a.orig)}" spellcheck="false"></div></div>
          <div class="iex-row"><label>${T('Nombre de script','Script name')}</label><div class="iex-val"><input class="iex-in mono" id="wmScript" maxlength="32" value="${esc2(a.script)}" spellcheck="false"></div></div>
          <div class="iex-row"><label>${T('Pantalla de carga (MOS)','Loading screen (MOS)')}</label><div class="iex-val"><input class="iex-in mono" id="wmLoad" maxlength="8" value="${esc2(a.load)}" spellcheck="false"></div></div>
        </details>
        <div class="iex-btns"><button class="iex-btn" id="wmLinkFrom">🔗 ${T('Conectar desde aquí','Connect from here')}</button>${a._new?`<button class="iex-btn" id="wmDel">🗑 ${T('Borrar zona','Delete area')}</button>`:''}</div>
      </div>
      <h3 class="wm-h">${T('Salidas por el mapamundi','Exits through the world map')}</h3>
      ${IEWMP.SIDES.map(s=>`<div class="wm-side-h"><span class="wm-dot" style="background:${SIDE_COL[s]}"></span>${T('Borde','Edge')} ${sideName(s)} <span class="wm-cnt">${a.out[s].length}</span></div>${a.out[s].map(L=>link(L,s)).join('')}`).join('')}
      <div id="wmLinkEd"></div>
      <h3 class="wm-h">${T('Llegadas (de dónde se viene aquí)','Arrivals (where you come from)')}</h3>
      ${(()=>{ const inc=incoming(a); return inc.length? inc.map(({from,L,s})=>`<div class="wm-link in" data-wmin="${A().indexOf(from)}:${s}:${from.out[s].indexOf(L)}"><span class="wm-dot" style="background:${SIDE_COL[s]}"></span><b>${esc2(resU(from))}</b> <span class="wm-ln">${esc2(label(from))}</span><span class="wm-lm">→ 📍 ${L.entry? esc2(L.entry) : T('sin entrada','no entrance')}</span></div>`).join('') : `<div class="iex-hint">${T('Ninguna todavía.','None yet.')}</div>`; })()}
      <div class="wm-arrivals" id="wmArr"></div>`;
    side.querySelectorAll('canvas[data-wmicon]').forEach(drawIconInto);
    const on=(id,ev,fn)=>{ const el=$(id); if(el) el[ev]=fn; };
    on('wmRes','onchange',e=>{ const v=String(e.target.value).toUpperCase().replace(/[^A-Z0-9_#]/g,'').slice(0,8); if(!v) return; push(); a.res=v; a.orig=v; a.script=v; panel(); markDirty(); });
    on('wmName','onchange',e=>{ push(); const t=W.texts.get(a)||{}; t.name=e.target.value; W.texts.set(a,t); a._changed=true; panel(); markDirty(); });
    on('wmTip','onchange',e=>{ push(); const t=W.texts.get(a)||{}; t.tip=e.target.value; W.texts.set(a,t); a._changed=true; });
    on('wmNameEdit','onclick',()=>{ const t=W.texts.get(a)||{}; t.name=label(a); W.texts.set(a,t); panel(); });
    on('wmTipEdit','onclick',()=>{ const t=W.texts.get(a)||{}; t.tip= a.tip>=0&&IERES.hasTlk? IERES.str(a.tip) : ''; W.texts.set(a,t); panel(); });
    on('wmX','onchange',e=>{ push(); a.x=Math.max(0,+e.target.value|0); a._changed=true; markDirty(); });
    on('wmY','onchange',e=>{ push(); a.y=Math.max(0,+e.target.value|0); a._changed=true; markDirty(); });
    side.querySelectorAll('[data-wmflag]').forEach(cb=>cb.onchange=()=>{ push(); const b=+cb.dataset.wmflag; a.flags= cb.checked? (a.flags|b) : (a.flags&~b); a._changed=true; });
    on('wmOrig','onchange',e=>{ push(); a.orig=String(e.target.value).toUpperCase().slice(0,8); a._changed=true; });
    on('wmScript','onchange',e=>{ push(); a.script=String(e.target.value).slice(0,32); a._changed=true; });
    on('wmLoad','onchange',e=>{ push(); a.load=String(e.target.value).toUpperCase().slice(0,8); a._changed=true; });
    on('wmIconPick','onclick',()=>iconPicker(a));
    on('wmLinkFrom','onclick',()=>{ setTool('link'); W.linkFrom=a; status(); markDirty(); });
    on('wmDel','onclick',()=>delArea(a));
    side.querySelectorAll('[data-wmlink]').forEach(r=>r.onclick=()=>{ const [s,i]=r.dataset.wmlink.split(':'); W.selLink=a.out[s][+i]; side.querySelectorAll('[data-wmlink]').forEach(x=>x.classList.toggle('on',x===r)); linkEditor(a,W.selLink,s); markDirty(); });
    side.querySelectorAll('[data-wmin]').forEach(r=>r.onclick=()=>{ const [ai,s,i]=r.dataset.wmin.split(':'); const b=A()[+ai]; W.sel=b; W.selLink=b.out[s][+i]; panel(); markDirty(); });
    // ARE state of the area (exists in the game? its entrances)
    areInfo(a.res).then(I=>{ const el=$('wmAreState'); if(!el || W.sel!==a) return;
      el.innerHTML= I.missing ? `<span class="warn">⚠ ${T('no está en el juego: tu mod tendrá que copiarla','not in the game: your mod has to copy it')}</span>` : `✅ ${I.ent.length} ${T('entradas','entrances')}`;
      arrivalsPreview(a,I); });
    if(W.selLink){ const s=IEWMP.SIDES.find(s=>a.out[s].includes(W.selLink)); if(s) linkEditor(a,W.selLink,s); }
  }
  // this area's own minimap with its entrances and who arrives at each one
  function arrivalsPreview(a,I){
    const box=$('wmArr'); if(!box) return; if(!I || I.missing || !I.ent.length){ box.innerHTML=''; return; }
    const inc=incoming(a);
    box.innerHTML=`<div class="wm-sub2">${T('Entradas de esta área (puntos donde puede aparecer el grupo):','Entrances of this area (where the party can appear):')}</div><canvas id="wmArrCv" width="440" height="300"></canvas>`;
    drawAreaPreview($('wmArrCv'), I, null, e=>inc.filter(x=>x.L.entry===e.name).length);
  }
  function drawAreaPreview(cn, I, selected, countOf, onPick){
    const x=cn.getContext('2d'); x.fillStyle='#14181d'; x.fillRect(0,0,cn.width,cn.height);
    const aw=I.size? I.size.w : Math.max(1,...I.ent.map(e=>e.x))*1.1, ah=I.size? I.size.h : Math.max(1,...I.ent.map(e=>e.y))*1.1;
    const k=Math.min((cn.width-8)/aw,(cn.height-8)/ah), ox=(cn.width-aw*k)/2, oy=(cn.height-ah*k)/2;
    if(I.mini) x.drawImage(I.mini, ox, oy, aw*k, ah*k); else { x.strokeStyle='#3a4048'; x.strokeRect(ox,oy,aw*k,ah*k); }
    const pts=I.ent.map(e=>({e, X:ox+e.x*k, Y:oy+e.y*k}));
    for(const p of pts){ const on=p.e.name===selected, n=countOf? countOf(p.e) : 0;
      x.beginPath(); x.arc(p.X,p.Y,on?7:5,0,7); x.fillStyle= on? '#ffd27a' : (n? '#7fd88f' : '#e8ecf0'); x.fill(); x.lineWidth=2; x.strokeStyle='#000'; x.stroke();
      if(on || n || pts.length<=12){ x.font=(on?'bold ':'')+'11px system-ui'; x.lineWidth=3; x.strokeStyle='rgba(0,0,0,.85)'; x.strokeText(p.e.name+(n?` (${n})`:''),p.X+8,p.Y+4); x.fillStyle=on?'#ffd27a':'#f1e6c8'; x.fillText(p.e.name+(n?` (${n})`:''),p.X+8,p.Y+4); } }
    if(onPick){ cn.style.cursor='pointer'; cn.onclick=ev=>{ const r=cn.getBoundingClientRect(), mx=(ev.clientX-r.left)*cn.width/r.width, my=(ev.clientY-r.top)*cn.height/r.height;
      let best=null, bd=18; for(const p of pts){ const d=Math.hypot(p.X-mx,p.Y-my); if(d<bd){ bd=d; best=p; } } if(best) onPick(best.e); }; }
  }
  function linkEditor(a,L,s){
    const box=$('wmLinkEd'); if(!box) return; const ro=!L._new;
    const opts=A().map(b=>`<option value="${A().indexOf(b)}" ${b===L.to?'selected':''}>${esc2(resU(b))} · ${esc2(label(b))}</option>`).join('');
    box.innerHTML=`<div class="iex-card plain wm-led">
      <div class="wm-led-h">${T('Conexión','Link')}: <b>${esc2(resU(a))}</b> → <b>${L.to?esc2(resU(L.to)):'?'}</b>${ro?` <span class="wm-tag">${T('original: solo lectura','original: read only')}</span>`:''}</div>
      <div class="iex-row"><label>${T('Sale por el borde','Leaves by the edge')}</label><div class="iex-val"><select class="iex-in" id="wmLSide" ${ro?'disabled':''}>${IEWMP.SIDES.map(x=>`<option value="${x}" ${x===s?'selected':''}>${sideName(x)}</option>`).join('')}</select></div></div>
      <div class="iex-row"><label>${T('Destino','Destination')}</label><div class="iex-val"><select class="iex-in" id="wmLTo" ${ro?'disabled':''}>${opts}</select></div></div>
      <div class="iex-row"><label>${T('Entrada (dónde aparece el grupo)','Entrance (where the party appears)')}</label><div class="iex-val iex-pt"><select class="iex-in" id="wmLEnt" ${ro?'disabled':''}><option value="">…</option></select><input class="iex-in mono" id="wmLEntT" maxlength="32" value="${esc2(L.entry)}" ${ro?'disabled':''} spellcheck="false" title="${T('O escribe el nombre','Or type the name')}"></div></div>
      <canvas id="wmLCv" width="440" height="280" class="wm-lcv"></canvas>
      <div class="iex-row"><label>${T('Horas de viaje','Travel hours')}</label><div class="iex-val iex-pt"><input class="iex-in num" type="number" min="0" step="4" id="wmLH" value="${L.dist*4}" ${ro?'disabled':''}><span class="cb-note">${T('(se guarda en pasos de 4 h)','(stored in 4 h steps)')}</span></div></div>
      <div class="iex-row"><label>${T('Si falta la entrada, llega por','If the entrance is missing, arrive by')}</label><div class="iex-val"><select class="iex-in" id="wmLDef" ${ro?'disabled':''}>${['N','E','S','W'].map(x=>`<option value="${IEWMP.SIDE_BIT[x]}" ${L.def===IEWMP.SIDE_BIT[x]?'selected':''}>${sideName(x)}</option>`).join('')}</select></div></div>
      <div class="wm-sub2">${T('Encuentros por el camino (áreas ARE):','Random encounters on the way (ARE areas):')}</div><div class="wm-enc">${[0,1,2,3,4].map(i=>`<input class="iex-in mono" data-wmenc="${i}" maxlength="8" value="${esc2(L.enc[i]||'')}" ${ro?'disabled':''} spellcheck="false" placeholder="${i+1}">`).join('')}</div>
      <div class="iex-row"><label>${T('Probabilidad de encuentro','Encounter chance')}</label><div class="iex-val iex-pt"><input class="iex-in num" type="number" min="0" max="100" id="wmLP" value="${L.prob}" ${ro?'disabled':''}><span>%</span></div></div>
      ${ro?'':`<div class="iex-btns">${L.to && !linksOf(L.to).some(x=>x.L.to===a)? `<button class="iex-btn" id="wmLBack">↩ ${T('Crear la vuelta','Create the way back')}</button>`:''}<button class="iex-btn" id="wmLDel">🗑 ${T('Borrar conexión','Delete link')}</button></div>`}
    </div>`;
    const on=(id,ev,fn)=>{ const el=$(id); if(el) el[ev]=fn; };
    const setEntry=v=>{ push(); L.entry=v; panel(); markDirty(); };
    on('wmLSide','onchange',e=>moveLinkSide(a,L,e.target.value));
    on('wmLTo','onchange',e=>{ push(); L.to=A()[+e.target.value]; L.entry=''; panel(); markDirty(); });
    on('wmLEnt','onchange',e=>{ if(e.target.value) setEntry(e.target.value); });
    on('wmLEntT','onchange',e=>setEntry(String(e.target.value).trim().slice(0,32)));
    on('wmLH','onchange',e=>{ push(); L.dist=Math.max(0,Math.round((+e.target.value||0)/4)); panel(); });
    on('wmLDef','onchange',e=>{ push(); L.def=+e.target.value; panel(); });
    box.querySelectorAll('[data-wmenc]').forEach(i=>i.onchange=()=>{ push(); L.enc[+i.dataset.wmenc]=String(i.value).toUpperCase().replace(/[^A-Z0-9_#]/g,'').slice(0,8); i.value=L.enc[+i.dataset.wmenc]; });
    on('wmLP','onchange',e=>{ push(); L.prob=Math.max(0,Math.min(100,+e.target.value|0)); panel(); });
    on('wmLDel','onclick',()=>delLink(a,L));
    on('wmLBack','onclick',async()=>{ const b=L.to; push(); const sb=sideTo(b,a), I=await areInfo(a.res);
      b.out[sb].push({to:a, entry: I&&I.ent.length? I.ent[0].name : '', dist:L.dist, def:IEWMP.SIDE_BIT[OPP[sb]], enc:['','','','',''], prob:0, _new:true}); panel(); markDirty(); });
    if(L.to) areInfo(L.to.res).then(I=>{ if(W.selLink!==L) return; const sel=$('wmLEnt'), cn=$('wmLCv'); if(!sel||!cn) return;
      if(I.missing){ sel.innerHTML=`<option value="">${T('(el ARE no está: escribe la entrada)','(ARE not found: type the entrance)')}</option>`; cn.style.display='none'; return; }
      sel.innerHTML=`<option value="">${I.ent.length} ${T('entradas…','entrances…')}</option>`+I.ent.map(e=>`<option ${e.name===L.entry?'selected':''}>${esc2(e.name)}</option>`).join('');
      if(L.entry && !I.ent.some(e=>e.name===L.entry)) $('wmLEntT').classList.add('warn');
      drawAreaPreview(cn, I, L.entry, null, ro? null : e=>setEntry(e.name)); });
  }
  // gallery of every icon of the icons BAM + new ones from PNG
  function iconPicker(a){
    const box=$('wmSide'); const n=iconCount();
    const all=[...Array(n).keys()].filter(i=>W.bam.cycles[i] && W.bam.cycles[i].n>0).concat(W.custom.map((c,i)=>ICON_BASE+i));
    box.innerHTML=`<div class="wm-title"><b>🖼 ${T('Icono de','Icon of')} ${esc2(resU(a))}</b></div>
      <div class="iex-btns"><button class="iex-btn" id="wmIcBack">← ${T('Volver','Back')}</button><button class="iex-btn" id="wmIcPng">➕ ${T('Icono propio (PNG)…','Own icon (PNG)…')}</button></div>
      <div class="iex-hint">${T('Un PNG = un icono; varios PNG a la vez = un icono animado. El punto del icono que cae en la posición de la zona es el centro de la imagen.','One PNG = one icon; several PNGs at once = an animated icon. The point of the icon placed on the area position is the centre of the picture.')}</div>
      <div class="wm-icons">${all.map(i=>`<button class="wm-ic ${a.icon===i?'on':''}" data-wmic="${i}" title="${i>=ICON_BASE? T('propio','own')+' '+(i-ICON_BASE+1) : '#'+i}"><canvas width="64" height="64" data-wmicon="${i}"></canvas><span>${i>=ICON_BASE? '★'+(i-ICON_BASE+1) : i}</span></button>`).join('')}</div>`;
    box.querySelectorAll('canvas[data-wmicon]').forEach(drawIconInto);
    box.querySelectorAll('[data-wmic]').forEach(b=>b.onclick=()=>{ push(); a.icon=+b.dataset.wmic; a._changed=true; panel(); markDirty(); });
    $('wmIcBack').onclick=panel;
    $('wmIcPng').onclick=()=>{ const fi=document.createElement('input'); fi.type='file'; fi.accept='image/png,image/*'; fi.multiple=true;
      fi.onchange=async()=>{ const files=[...fi.files].sort((p,q)=>p.name.localeCompare(q.name,undefined,{numeric:true})); if(!files.length) return; const frames=[];
        for(const f of files){ const bm=await createImageBitmap(f); const c=document.createElement('canvas'); c.width=bm.width; c.height=bm.height; const x=c.getContext('2d'); x.drawImage(bm,0,0);
          frames.push({w:bm.width, h:bm.height, cx:bm.width>>1, cy:bm.height>>1, rgba:new Uint8ClampedArray(x.getImageData(0,0,bm.width,bm.height).data)}); }
        push(); W.custom.push({name:files[0].name.replace(/\.[^.]+$/,''), frames}); a.icon=ICON_BASE+W.custom.length-1; a._changed=true; W.icons.delete(a.icon); panel(); markDirty(); };
      fi.click(); };
  }

  /* ================================================================ export */
  const isBP=()=> W.map && W.map.icons.toUpperCase()==='BPBGTMAP' && W.map.mos.toUpperCase()!=='BPBGTMAP';
  function collect(){
    const texts={}, areas=[], links=[]; let k=0;
    const ref=(a,kind,text)=>{ const id='@'+resU(a).toLowerCase()+(kind==='tip'?'_tip':''); texts[id]=text; return id; };
    for(const a of A()){
      if(!a._new && !a._changed) continue;
      const t=W.texts.get(a)||{};
      let name, tip;
      if(t.name!=null) name=ref(a,'name',t.name); else name= a.name>=0 ? String(a.name) : 'N';
      if(t.tip) tip=ref(a,'tip',t.tip);
      else if(t.name!=null) tip=name;                                  // same text as the name
      // ADD_WORLDMAP_TBL writes a numeric tooltip over the NAME field (offset 0x40): only use a number when it is the name's
      else if(a.tip>=0) tip= a.tip===a.name ? String(a.tip) : (IERES.hasTlk? ref(a,'tip',IERES.str(a.tip)) : 'N');
      else tip='N';
      areas.push({res:resU(a), content:(a.orig||a.res).toUpperCase(), script:a.script||resU(a), flags:a.flags, icon:a.icon, x:a.x, y:a.y, name, tip, load:a.load||'N', comment:(a._new? '' : T('original, cambiada: ','original, changed: '))+label(a)});
    }
    for(const a of A()) for(const s of IEWMP.SIDES) for(const L of a.out[s]) if(L._new && L.to)
      links.push({from:resU(a), side:s, to:resU(L.to), entry:L.entry, dist:L.dist, def:L.def, enc:L.enc.map(e=>e||'N'), prob:L.prob, comment:`${label(a)} → ${label(L.to)}`});
    return {texts, areas, links};
  }
  async function buildFiles(opts){
    const C=collect(), bp=isBP(), files=[], usedIcons=new Set(C.areas.map(r=>r.icon).filter(i=>i>=ICON_BASE));
    const customUsed=W.custom.map((c,i)=>({c,i})).filter(x=>usedIcons.has(ICON_BASE+x.i));
    // custom icons are renumbered 9000, 9001… in the order they are packed into icon.bam
    const remap=new Map(customUsed.map((x,k)=>[ICON_BASE+x.i, ICON_BASE+k]));
    for(const r of C.areas) if(remap.has(r.icon)) r.icon=remap.get(r.icon);
    const A_='Worldmap/'+(bp?'areas_bp_bgt.tbl':'areas.tbl'), L_='Worldmap/'+(bp?'links_bp_bgt.tbl':'links.tbl');
    files.push({name:A_, data:IEWMP.areasTbl(C.areas)}, {name:L_, data:IEWMP.linksTbl(C.links)}, {name:'tra/spanish/worldmap.tra', data:IEWMP.tra(C.texts)}, {name:'tra/english/worldmap.tra', data:IEWMP.tra(C.texts)});
    if(customUsed.length){
      const r=IEWMP.iconsBam(customUsed.map(x=>x.c), 0);
      files.push({name:'Worldmap/ee/icon.bam', data:r.bam});
      const deflate=async u=>new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
      for(const p of r.pages) files.push({name:`Worldmap/ee/mos${String(p.page).padStart(4,'0')}.pvrz`, data:await IEWMP.pvrz(p.pvr, deflate)});
      files.push({name:'lib/add_map_icons_ee.tpa', data:BPBGT_LIB['add_map_icons_ee.tpa']});
    }
    files.push({name:'lib/add_worldmap_tbl.tpa', data:BPBGT_LIB['add_worldmap_tbl.tpa']});
    files.push({name:'lib/worldmap_instalar.tph', data:tph(bp, customUsed.length, C)});
    files.push({name:'LEEME_mapamundi.txt', data:readme(bp, C, customUsed.length)});
    if(opts && opts.wmp){
      // the whole worldmap, to try positions and links at once (new names are not in dialog.tlk: they show empty)
      const keep=W.map.areas;
      const out=IEWMP.write(W.file);
      files.push({name:'probar_override/'+W.res+'.WMP', data:out});
      if(customUsed.length) files.push({name:'probar_override/LEEME.txt', data:T('Los iconos propios no se ven en esta prueba (hay que instalar el mod).\r\n','Own icons are not shown in this test (install the mod).\r\n')});
      void keep;
    }
    return {files, C, bp, icons:customUsed.length};
  }
  function tph(bp, nIcons, C){
    const L=[`// Mapamundi: ${C.areas.length} zonas y ${C.links.length} conexiones — GateForge`,
      `// Sistema de BP-BGT-Worldmap (Modder's Notes for EET): ${nIcons?'ADD_MAP_ICONS_EE + ':''}ADD_WORLDMAP_TBL.`,
      `// Va DESPUÉS de copiar a override los .ARE de tus zonas nuevas (si un ARE no existe, su zona no se añade).`,
      `// En tu .tp2:  INCLUDE ~%MOD_FOLDER%/lib/worldmap_instalar.tph~  y luego  LAM ~GF_mapamundi~`,
      `// Los nombres de las zonas están en tra/<idioma>/worldmap.tra.`,
      ``, `INCLUDE ~%MOD_FOLDER%/lib/add_worldmap_tbl.tpa~`];
    if(nIcons) L.push(`INCLUDE ~%MOD_FOLDER%/lib/add_map_icons_ee.tpa~`);
    L.push(``, `DEFINE_ACTION_MACRO ~GF_mapamundi~ BEGIN`);
    const B=[];
    if(nIcons){
      B.push(`// iconos propios: se añaden al final de los iconos del mapa y sus números (9000, 9001…) se cambian por los nuevos`,
        `OUTER_SET new_icon_index = 0`,
        `ACTION_IF GAME_IS ~bg2ee eet~ BEGIN`,
        `  LAF ADD_MAP_ICONS_EE STR_VAR path_to_icons = EVAL ~%MOD_FOLDER%/Worldmap/ee/icon.bam~ patch_to_pvrz = EVAL ~%MOD_FOLDER%/Worldmap/ee~ RET new_icon_index icons_added END`,
        `END`);
      for(let k=0;k<nIcons;k++) B.push(`OUTER_SET icono_${k} = new_icon_index + ${k}`);
      B.push(`ACTION_CLEAR_ARRAY remapped_icons`, `ACTION_DEFINE_ASSOCIATIVE_ARRAY remapped_icons BEGIN`);
      for(let k=0;k<nIcons;k++) B.push(`  ~${ICON_BASE+k}~ => ~%icono_${k}%~`);
      B.push(`END`, ``);
    }
    B.push(`LAF ADD_WORLDMAP_TBL`, `  INT_VAR`, `    verbose = 1`, `    patch_bp_files = 1     // también en Worldmap/map_mods_*.tbl: si se reinstala BP-BGT-Worldmap, las conserva`, `    patch_mastarea = 1     // añade las zonas nuevas a MASTAREA.2DA`,
      `  STR_VAR`,
      bp? `    path_to_areas_bp = EVAL ~%MOD_FOLDER%/Worldmap/areas_bp_bgt.tbl~` : `    path_to_areas = EVAL ~%MOD_FOLDER%/Worldmap/areas.tbl~`,
      bp? `    path_to_links_bp = EVAL ~%MOD_FOLDER%/Worldmap/links_bp_bgt.tbl~` : `    path_to_links = EVAL ~%MOD_FOLDER%/Worldmap/links.tbl~`,
      `    path_to_trans = EVAL ~%MOD_FOLDER%/tra/%LANGUAGE%/worldmap.tra~`,
      nIcons? `    icons_table = ~remapped_icons~` : `    icons_table = ~~`,
      `    worldmap = ~${W.res.toLowerCase()}~`, `  RET areas_added links_added`, `END`);
    L.push(...B.map(x=>x? '  '+x : x), `END`, ``, `// Nombre antiguo (Lionheart Map Editor): los mods que aún llaman a ~LHME_mapamundi~ siguen instalando`, `DEFINE_ACTION_MACRO ~LHME_mapamundi~ BEGIN LAM ~GF_mapamundi~ END`, ``);
    return L.join('\r\n');
  }
  function readme(bp, C, nIcons){
    return [`MAPAMUNDI — ${C.areas.length} zonas y ${C.links.length} conexiones (${W.res}.WMP${bp?', BP-BGT-Worldmap':''})`, ``,
      `QUÉ HACER`,
      `1. Copia «Worldmap», «lib» y «tra» dentro de la carpeta de tu mod (los .tra van con los de tu LANGUAGE: tra/spanish, tra/english…).`,
      `2. En tu .tp2, después de copiar tus .ARE a override:  INCLUDE ~%MOD_FOLDER%/lib/worldmap_instalar.tph~  y luego  LAM ~GF_mapamundi~`,
      `3. Instala tu mod DESPUÉS de BP-BGT-Worldmap.`, ``,
      `ARCHIVOS`,
      `Worldmap/${bp?'areas_bp_bgt.tbl':'areas.tbl'}   zonas nuevas o cambiadas (posición, icono, estado, nombre)`,
      `Worldmap/${bp?'links_bp_bgt.tbl':'links.tbl'}   conexiones nuevas: borde de salida, destino, entrada donde aparece el grupo, horas/4, borde por defecto, encuentros`,
      `tra/spanish/worldmap.tra   los nombres de las zonas (tra/english: la copia para traducir)`,
      `lib/worldmap_instalar.tph   lo que hace al instalar (macro GF_mapamundi)`,
      nIcons? `Worldmap/ee/icon.bam + mos0000.pvrz…   tus iconos (BAM V2)` : '',
      `lib/*.tpa   funciones de BP-BGT-Worldmap (K4thos y el equipo de BP-BGT-Worldmap), sin cambios y con su nombre original`,
      ``, `NOTAS`,
      `- Las conexiones originales del mapa no se cambian: la función solo añade.`,
      `- Si una zona no tiene su .ARE en el juego al instalar, la función la salta (y sus conexiones).`,
      bp? `- Coordenadas del mapa de BP-BGT-Worldmap. Sin ese mod el mapa es otro y no se usan.` : ''].filter(x=>x!=='').join('\r\n')+'\r\n';
  }
  let dirHandle=null;
  function exportDialog(){
    const C=collect(), bp=isBP();
    const body=mdlModal('💾 '+T('Exportar el mapamundi para el mod','Export the world map for the mod'), `
      <div class="iex wm-exp">
        <div class="iex-card plain">
          <div class="wm-sub2">${T('Se exporta','Exported')}: <b>${C.areas.length}</b> ${T('zonas (nuevas o cambiadas)','areas (new or changed)')} · <b>${C.links.length}</b> ${T('conexiones nuevas','new links')} · ${T('mapa','map')} ${W.res}.WMP${bp?' (BP-BGT-Worldmap)':''}</div>
          ${C.areas.length||C.links.length? `<div class="wm-explist">${C.areas.map(r=>`<div>📍 <b>${esc2(r.res)}</b> ${esc2(r.comment)} · (${r.x}, ${r.y})</div>`).join('')}${C.links.map(r=>`<div>🔗 <b>${esc2(r.from)}</b> ${sideName(r.side)} → <b>${esc2(r.to)}</b> · 📍 ${esc2(r.entry||'—')} · ${r.dist*4} h</div>`).join('')}</div>` : `<div class="iex-hint warn">${T('No hay nada nuevo que exportar.','Nothing new to export.')}</div>`}
          <label class="iex-check"><input type="checkbox" id="wmExpWmp"> ${T(`Añadir también ${W.res}.WMP entero para probar ya en override (los nombres nuevos salen vacíos)`,`Also add the whole ${W.res}.WMP to try it now in override (new names show empty)`)}</label>
        </div>
        <div class="iex-btns">${typeof window.showDirectoryPicker==='function'?`<button class="iex-btn big" id="wmExpDir">📁 ${dirHandle? T('Guardar en','Save in')+' «'+esc2(dirHandle.name)+'»' : T('Guardar en una carpeta…','Save in a folder…')}</button>`:''}<button class="iex-btn big" id="wmExpZip">📦 ${T('Descargar ZIP','Download ZIP')}</button></div>
        <div id="wmExpOut"></div>
      </div>`);
    const go=async toDir=>{ const out=body.querySelector('#wmExpOut');
      try{ const r=await buildFiles({wmp:$('wmExpWmp').checked});
        if(toDir){ if(!dirHandle) dirHandle=await window.showDirectoryPicker({id:'gf-worldmap', mode:'readwrite'});
          if(dirHandle.requestPermission && (await dirHandle.requestPermission({mode:'readwrite'}))!=='granted') throw new Error(T('Sin permiso para escribir','No permission to write'));
          const dirs=new Map(); const dirOf=async p=>{ if(!p) return dirHandle; if(dirs.has(p)) return dirs.get(p); let h=dirHandle; for(const part of p.split('/')) h=await h.getDirectoryHandle(part,{create:true}); dirs.set(p,h); return h; };
          for(const f of r.files){ const i=f.name.lastIndexOf('/'); await IESAVEUI.writeToDir(await dirOf(i<0?'':f.name.slice(0,i)), [{name:f.name.slice(i+1), data:f.data}]); } }
        else { const z=await IEW.zip(r.files.map(f=>({name:'mapamundi/'+f.name, data:f.data}))); const a=document.createElement('a'); a.href=URL.createObjectURL(z); a.download='mapamundi_'+W.res.toLowerCase()+'.zip'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000); }
        out.innerHTML=`<div class="iex-card plain"><div class="iex-lab">✅ ${r.files.length} ${T('archivos','files')}${toDir?' '+T('en','in')+' «'+esc2(dirHandle.name)+'»':''}</div><div class="cb-files">${r.files.map(f=>`<span class="mono">${esc2(f.name)}</span>`).join(' ')}</div>
          <div class="iex-hint">${T('En tu .tp2, después de copiar tus .ARE: INCLUDE ~%MOD_FOLDER%/lib/worldmap_instalar.tph~ y luego LAM ~GF_mapamundi~','In your .tp2, after copying your .ARE files: INCLUDE ~%MOD_FOLDER%/lib/worldmap_instalar.tph~ then LAM ~GF_mapamundi~')}</div></div>`;
        toast('🗺️ '+r.files.length+' '+T('archivos','files')); return r;
      }catch(e){ if(e && e.name==='AbortError') return; console.error(e); out.innerHTML=`<div class="iex-hint warn">⚠ ${esc2(e&&e.message||e)}</div>`; } };
    const d=body.querySelector('#wmExpDir'); if(d) d.onclick=()=>go(true);
    body.querySelector('#wmExpZip').onclick=()=>go(false);
  }

  return { open, pickFolder, loadWmp, buildFiles, collect, select, addArea, connect, centerOn, panel, undo, redo, get W(){ return W; }, label, areInfo, markDirty };
})();
{ const b=document.getElementById('btnWorldmap'); if(b) b.onclick=()=>WMAPED.open(); }
