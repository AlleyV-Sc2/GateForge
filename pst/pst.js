"use strict";
/* ============================================================ PLANESCAPE: TORMENT EE → BG AREAS
   Loads PST:EE (its game folder or a NearInfinity export, e.g. PSTDATA) into its own index (PSTRES,
   ie/ie_res.js), lists its areas and opens one as a NEW map (not a game area): its picture is the
   PST ground (terrain layer 'ietiles', src 'pst'), drawn at PST size, and «Escala BG» (area.scale,
   0.67 by default: PST people are about 1.5× BG people) makes the exported files BG size, as with
   any new map:
   · WED walls → the area's walls; the search / height / light maps → its grid (read by position);
   · exits, entrances, info points, triggers, containers, ambient sounds, map notes, animations,
     variables → the Area editor's records (PST texts come along as new texts: WeiDU SAY);
   · doors → doors of the new area (map/area_doors.js): their open / closed tiles, WED polygons,
     outlines and blocked cells; their BG options in area.doorOpts;
   · area animations: their PST BAMs are converted on export (frames scaled, palette made again).
   What only works with PST's own files (creatures, items, scripts) comes only if asked: BG has none
   of them. Exits keep their shape but lose their PST destination (AR0xxx are BG2 names too). */
const PSTIMP=(()=>{
  const en=()=>state.lang==='en';
  const T=(es,e)=>en()? e : es;
  const U32=0xFFFFFFFF;
  const SCALE=0.67;
  const OPT_KEY='gf.pstopt';
  const OPT_DEF={ cre:false, itm:false, scr:false, snd:true, anim:true, scale:SCALE };
  function opts(){ try{ return {...OPT_DEF, ...JSON.parse(localStorage.getItem(OPT_KEY)||'{}')}; }catch(e){ return {...OPT_DEF}; } }
  function saveOpts(o){ try{ localStorage.setItem(OPT_KEY, JSON.stringify(o)); }catch(e){} }
  const inflateZ=async b=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());

  /* ---------------------------------------------------------------- 1) load PST */
  let input=null, listFilter='', pendingCb=null;
  // cb: who asked (e.g. «Criatura → BAM»): it is called after loading, instead of the list of areas
  function pickFolder(cb){
    pendingCb= typeof cb==='function' ? cb : null;
    if(!input) input=$('pstInput');                       // index.html: its «change» is set up at the end of this file
    if(!input){ input=document.createElement('input'); input.type='file'; input.webkitdirectory=true; input.multiple=true; input.style.display='none'; input.id='pstInput'; document.body.appendChild(input);
      input.addEventListener('change', async e=>{ const files=[...e.target.files]; e.target.value=''; if(files.length) await loadFolder(files); }); }
    input.click();
  }
  async function loadFolder(files, quiet){
    toast(T('🌀 Leyendo Planescape: Torment… ','🌀 Reading Planescape: Torment… ')+files.length+T(' archivos',' files'));
    try{
      const inf=await PSTRES.open(files);
      const nA=PSTRES.list('ARE').length;
      if(!nA){ toast(T('⚠ No hay áreas (.ARE) en esa carpeta','⚠ No areas (.ARE) in that folder'),true); return false; }
      const pst=PSTRES.has('AR0200','ARE') || PSTRES.has('DSTDHUMB','BAM') || PSTRES.has('F000','INI');
      toast(`🌀 Planescape: Torment · ${nA} ${T('áreas','areas')}${pst?'':T(' · ⚠ no parece PST',' · ⚠ doesn\'t look like PST')}${inf.bifsMissing?T(` · faltan ${inf.bifsMissing} BIF`,` · ${inf.bifsMissing} BIF missing`):''}`, !pst);
      if(state.map) for(const L of state.map.terrainLayers) if(L.kind==='ietiles' && L.src==='pst' && !L._ready){ L._warned=false; IET_ensure(L); }
      const cb=pendingCb; pendingCb=null;
      if(cb) cb(); else if(!quiet) showList();
      return true;
    }catch(err){ console.error(err); toast('⚠ '+(err&&err.message||err),true); return false; }
  }
  function dialog(){ if(PSTRES.loaded) showList(); else pickFolder(); }

  /* ---------------------------------------------------------------- 2) the list of areas */
  const thumbs=new Map(); let thumbQ=[], thumbBusy=false;
  async function thumb(res){
    if(thumbs.has(res)) return thumbs.get(res);
    let cv=null;
    try{ let b=await PSTRES.get(res,'MOS');
      if(b){ const M=await IEF.parseMos(b);
        if(M && M.rgba){ const src=document.createElement('canvas'); src.width=M.w; src.height=M.h; const sx=src.getContext('2d'), im=sx.createImageData(M.w,M.h); im.data.set(M.rgba); sx.putImageData(im,0,0);
          const k=Math.min(96/M.w, 64/M.h); cv=document.createElement('canvas'); cv.width=Math.max(1,Math.round(M.w*k)); cv.height=Math.max(1,Math.round(M.h*k));
          const c=cv.getContext('2d'); c.imageSmoothingEnabled=true; c.imageSmoothingQuality='high'; c.drawImage(src,0,0,cv.width,cv.height); } } }catch(e){ console.warn('PST MOS',res,e); }
    thumbs.set(res,cv); return cv;
  }
  async function runThumbs(){
    if(thumbBusy) return; thumbBusy=true;
    try{ while(thumbQ.length){ const el=thumbQ.shift(); if(!el.isConnected) continue; const cv=await thumb(el.dataset.res); if(cv && el.isConnected){ el.innerHTML=''; el.appendChild(cv); } } }
    finally{ thumbBusy=false; }
  }
  function showList(){
    const areas=PSTRES.list('ARE'), inf=PSTRES.info, o=opts();
    const chk=(k,es,e,tip)=>`<label class="pst-opt" title="${esc(tip||'')}"><input type="checkbox" data-pstopt="${k}" ${o[k]?'checked':''}> ${es}</label>`;
    const body=mdlModal('🌀 '+T('Abrir área de Planescape: Torment','Open a Planescape: Torment area'), `
      <div class="tp-note" style="margin-bottom:8px">${T('Se abre como un <b>mapa nuevo</b> a tamaño de PST. Al exportar (📦) todo sale a tamaño de BG con «Escala BG»: tiles, WED, ARE, mapas de búsqueda / altura / luz, puertas y animaciones.',
        'It opens as a <b>new map</b> at PST size. On export (📦) everything comes out at BG size with «BG scale»: tiles, WED, ARE, search / height / light maps, doors and animations.')}</div>
      <div class="pst-opts">
        <label class="pst-opt">${T('Escala BG','BG scale')} <input type="number" id="pstScale" min="0.3" max="1" step="0.01" value="${(+o.scale||SCALE).toFixed(2)}" style="width:64px"></label>
        ${chk('anim',T('✨ Animaciones del área','✨ Area animations'),'',T('Sus BAM de PST se convierten a escala BG al exportar','Their PST BAMs are converted to BG scale on export'))}
        ${chk('snd',T('🔊 Sonidos','🔊 Sounds'),'',T('Ambientales y de puertas: nombres de WAV de PST (cópialos a tu mod)','Ambient and door sounds: PST WAV names (copy them to your mod)'))}
        ${chk('cre',T('🧍 Criaturas','🧍 Creatures'),'',T('Necesitan sus CRE convertidos: BG no tiene los de PST','They need their CREs converted: BG doesn\'t have PST\'s'))}
        ${chk('itm',T('📦 Objetos y llaves','📦 Items and keys'),'',T('Necesitan sus ITM: BG no tiene los de PST','They need their ITMs: BG doesn\'t have PST\'s'))}
        ${chk('scr',T('📜 Scripts','📜 Scripts'),'',T('Del área, regiones, puertas y contenedores: BCS de PST','Of the area, regions, doors and containers: PST BCS files'))}
      </div>
      <div style="display:flex;gap:8px;align-items:center;margin:10px 0">
        <input id="pstSearch" type="text" placeholder="${T('Buscar: AR0200…','Search: AR0200…')}" value="${esc(listFilter)}" style="flex:1" spellcheck="false">
        <button class="tb-btn" id="pstFolder">📁 ${T('Otra carpeta','Other folder')}</button>
      </div>
      <div class="tp-note" style="margin-bottom:8px">${inf.kind==='game'?T('Juego (chitin.key)','Game (chitin.key)'):T('Carpeta exportada','Exported folder')} · ${areas.length} ${T('áreas','areas')}${inf.lang&&inf.lang!=='zip'?' · '+inf.lang:''}</div>
      <div id="pstList" class="iea-list pst-list"></div>`);
    const box=body.querySelector('#pstList'), q=body.querySelector('#pstSearch');
    const draw=()=>{ const f=listFilter.trim().toLowerCase(); let h='', n=0;
      for(const r of areas){ const nm='';   // PST's worldmap names don't match its areas one to one: only the resref if(f && !r.toLowerCase().includes(f) && !nm.toLowerCase().includes(f)) continue;
        if(++n>400) break; h+=`<div class="iea-row pst-row" data-res="${esc(r)}"><i class="pst-th" data-res="${esc(r)}"></i><b>${esc(r)}</b><span>${esc(nm)}</span></div>`; }
      box.innerHTML= h || `<div class="tp-note">${T('Nada coincide','Nothing matches')}</div>`;
      box.querySelectorAll('.pst-row').forEach(el=>el.onclick=()=>{ $('mdlToolModal').classList.remove('show'); openArea(el.dataset.res); });
      thumbQ=[...box.querySelectorAll('.pst-th')]; runThumbs(); };
    q.oninput=()=>{ listFilter=q.value; draw(); }; draw(); setTimeout(()=>q.focus(),30);
    body.querySelectorAll('[data-pstopt]').forEach(cb=>cb.onchange=()=>{ const v=opts(); v[cb.dataset.pstopt]=cb.checked; saveOpts(v); });
    body.querySelector('#pstScale').onchange=e=>{ const v=opts(); const s=+e.target.value; v.scale= s>=0.3&&s<=1 ? s : SCALE; saveOpts(v); };
    body.querySelector('#pstFolder').onclick=()=>{ $('mdlToolModal').classList.remove('show'); pickFolder(); };
  }

  /* ---------------------------------------------------------------- 3) open an area as a new map */
  const resample=(sw,sh,dw,dh,sxOf,syOf,fn)=>{ for(let y=0;y<dh;y++){ const sy=Math.min(sh-1,syOf(y)); for(let x=0;x<dw;x++){ const sx=Math.min(sw-1,sxOf(x)); fn(y*dw+x, sy*sw+sx); } } };
  async function bmp(res,suf){ try{ const b=await PSTRES.get(res+suf,'BMP'); return b? IEF.parseBmp(b) : null; }catch(e){ console.warn(res+suf,e); return null; } }
  const clean=o=>{ const c={}; for(const [k,v] of Object.entries(o)) if(k!=='_raw' && k!=='creData' && k!=='effData' && !(v instanceof Uint8Array)) c[k]=v; return JSON.parse(JSON.stringify(c)); };
  // a PST text (dialog.tlk of PST) → a new text of the area (WeiDU SAY), the number is cleared
  function txt(o, k){ const v=o[k]; o[k]=U32; if(v==null || v===U32 || v===-1 || v===0) return;
    const s=String(PSTRES.str(v)||'').trim(); if(s && !/^<no text>$/i.test(s)) o[k+'_new']=s; }

  async function openArea(res, o){
    res=String(res).toUpperCase(); o={...opts(), ...(o||{})};
    const md=$('mdlToolModal'); if(md) md.classList.remove('show');
    try{
      toast('🌀 '+T('Abriendo ','Opening ')+res+'…');
      const aB=await PSTRES.get(res,'ARE'); if(!aB) throw new Error(res+'.ARE '+T('no está','not found'));
      const are=IEF.parseAre(aB), H=are.header, wedName=H.wed||res;
      const wB=await PSTRES.get(wedName,'WED'); if(!wB) throw new Error(wedName+'.WED '+T('no está','not found'));
      const wed=IEF.parseWed(wB), ov=wed.overlays[0];
      const doorsOpen=new Map(are.doors.map(d=>[String(d.id).toUpperCase(), !!(d.flags&1)]));
      const L=await IETILES.create(res, wed, doorsOpen, 'pst');
      const W=ov.w*64, Hh=ov.h*64, m=newMap(Math.ceil(W/TILE), Math.ceil(Hh/TILE));
      m.pxW=W; m.pxH=Hh; m.source={name:'PST_'+res, pst:res}; m.bgColor='#000000';
      L.id=m.nextTerrId++; L.locked=true; m.terrainLayers=[L]; m.activeTerr=L.id;
      state.map=m; state.undo.length=0; state.redo.length=0; deselect();
      AREA.load(m,null); if(typeof IEAREA!=='undefined') IEAREA.load(m,null);
      m.area=null; const a0=AREA.A(); a0.scale= Math.max(0.3,Math.min(1,+o.scale||SCALE));
      m.area.gw=0; const a=AREA.A();                                 // grid made again at the BG scale
      const d=AREA.dims(m,a);
      // ---- what the Area mode edits
      a.resref=('PS'+res.replace(/^AR/,'')).slice(0,6).toUpperCase(); a.modName='PST_'+res; a.script= o.scr ? (H.script||'') : '';
      const ty=H.type|0, out=!!(ty&0x400), town=!!(ty&(1|4|8|0x100)), noRest=!!((H.flags|0)&6);
      Object.assign(a.flags,{outdoor:out, daynight:false, weather:false, city:town, forest:false, dungeon:false, night:false, rest:!noRest && !out});
      a.rain=0; a.snow=0; a.lightning=0; a.songDay=0; a.songNight=0;
      // search / height / light maps: PST cells are 16×12 PST pixels = map pixels; each cell of the
      // (smaller) BG grid takes the PST cell under its centre
      const sxOf=x=>Math.floor((x+0.5)*d.cw/16), syOf=y=>Math.floor((y+0.5)*d.ch/12);
      const sr=await bmp(res,'SR'), ht=await bmp(res,'HT'), lm=await bmp(res,'LM');
      const gray=(B,i)=>{ const p=B.pal&&B.pal[B.idx[i]]; return p? (p[0]+p[1]+p[2])/3 : B.idx[i]*17; };
      if(sr && sr.idx){ a.srDefault=0; resample(sr.w,sr.h,a.gw,a.gh,sxOf,syOf,(i,s)=>a.sr[i]=sr.idx[s]&15); }
      if(ht && ht.idx) resample(ht.w,ht.h,a.gw,a.gh,sxOf,syOf,(i,s)=>a.ht[i]= ht.bpp===4 ? ht.idx[s]&15 : Math.max(0,Math.min(15,Math.round(gray(ht,s)/17))));
      if(lm){ // the light map is 1 px per 32×32 map px in BG; PST's own size, read by position
        const lx=x=>Math.floor((x+0.5)*d.cw*lm.w/W), ly=y=>Math.floor((y+0.5)*d.ch*lm.h/Hh);
        resample(lm.w,lm.h,a.gw,a.gh,lx,ly,(i,s)=>{ let r,g,b; if(lm.idx){ [r,g,b]=lm.pal[lm.idx[s]]||[0,0,0]; } else { r=lm.rgb[s*3]; g=lm.rgb[s*3+1]; b=lm.rgb[s*3+2]; } a.lm[i*3]=r; a.lm[i*3+1]=g; a.lm[i*3+2]=b; }); }
      // the grids above are by position, so SR / HT stay right whatever size PST gave them (they're W/16 × H/12)
      a.walls=wed.walls.map(p=>{ const id=a.nextId++; if((p.flags&4) && p.pts.length>=10) return {id, pts:p.pts.slice(4), base:p.pts.slice(0,4), flags:p.flags};
        return {id, pts:p.pts.slice(), base:null, flags:p.flags}; });
      // exits: their shape stays; the PST destination is cleared (AR0xxx are BG2 areas too)
      const travel=[];
      for(const r of are.regions.filter(r=>r.type===2)){ const c=clean(r); c.pstDest=c.dest||''; c.pstEntrance=c.entrance||''; c.dest=''; c.entrance=''; c.sound=''; if(!o.scr) c.script=''; if(!o.itm) c.key=''; txt(c,'info');
        travel.push({id:a.nextId++, name:c.name, pts:c.pts.slice(), dest:'', entrance:'', pstDest:c.pstDest, _ie:c}); }
      a.travel=travel;
      a.entr=are.entrances.map(e=>({id:a.nextId++, name:e.name, x:e.x, y:e.y, orient:e.orient&15}));
      // ---- doors: tiles from the PST ground, polygons from the WED, the rest from the ARE
      const wd=new Map(wed.doors.map(w=>[String(w.name).toUpperCase(), w]));
      a.pst={ res, scale0:a.scale, doors:[] }; a.doorOpts={}; a.doorSel={};
      for(const dr of are.doors){ const id=String(dr.id).toUpperCase(), w=wd.get(id);
        let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
        if(w) for(const c of w.cells){ const tx=c%ov.w, ty=(c/ov.w)|0; x0=Math.min(x0,tx*64); y0=Math.min(y0,ty*64); x1=Math.max(x1,tx*64+64); y1=Math.max(y1,ty*64+64); }
        for(const p of [dr.open, dr.closed]) for(let k=0;k+1<(p||[]).length;k+=2){ x0=Math.min(x0,p[k]); y0=Math.min(y0,p[k+1]); x1=Math.max(x1,p[k]); y1=Math.max(y1,p[k+1]); }
        if(x1<x0){ x0=dr.launchX-32; y0=dr.launchY-32; x1=dr.launchX+32; y1=dr.launchY+32; }
        a.pst.doors.push({ id, name:dr.name, startOpen:!!(dr.flags&1), rect:[x0,y0,x1,y1],
          open:{ polys: w? w.open.map(p=>({pts:p.pts.slice(), flags:p.flags})) : [], outline:(dr.open||[]).slice() },
          closed:{ polys: w? w.closed_.map(p=>({pts:p.pts.slice(), flags:p.flags})) : [], outline:(dr.closed||[]).slice() },
          impClosed:(dr.impClosed||[]).slice(), impOpen:(dr.impOpen||[]).slice() });
        const op={ name:String(dr.name||id).slice(0,32), hp:dr.hp|0, ac:dr.ac|0, cursor:dr.cursor??30, script: o.scr? (dr.script||'') : '', dialog:'', speaker:dr.speaker, lock:dr.lock|0,
          key: o.itm? (dr.key||'') : '', lockText:dr.lockText, secret:dr.secret|0, trapped:dr.trapped|0, trapDetect:dr.trapDetect|0, trapRemove:dr.trapRemove|0, trapDetected:dr.trapDetected|0,
          sndOpen: o.snd? (dr.sndOpen||'') : '', sndClose: o.snd? (dr.sndClose||'') : '', travel:'', flags:(dr.flags>>>0)&~1 };
        txt(op,'speaker'); txt(op,'lockText');
        a.doorOpts['pst:'+id]=op; }
      // ---- every other record (the Area editor window)
      const C=k=>are[k].map(clean);
      const regions=are.regions.filter(r=>r.type!==2).map(clean);
      for(const r of regions){ r.sound=''; if(!o.scr) r.script=''; if(!o.itm) r.key=''; txt(r,'info'); }
      const conts=C('containers'); for(const c of conts){ if(!o.itm){ c.items=[]; c.key=''; } else c.items=(c.items||[]).map(clean); if(!o.scr) c.trapScript=''; txt(c,'lockText'); }
      const notes=C('notes'); for(const n of notes) txt(n,'text');
      const actors= o.cre ? C('actors').map(x=>{ x.flags=(x.flags|1)>>>0; if(!o.scr){ for(const k of ['dialog','scrOverride','scrGeneral','scrClass','scrRace','scrDefault','scrSpecific']) x[k]=''; } return x; }) : [];
      const anims= o.anim ? C('animations').map(x=>{ x.palette=''; return x; }) : [];
      const ambients= o.snd ? C('ambients') : [];
      const rest= o.cre && are.rest ? clean(are.rest) : null;
      a.recs={ isNew:true, res:'', name:'', wed:'', pst:res,
        header:{flags:((H.flags|0)&1) | (noRest?32:0), north:'', northFlags:0, east:'', eastFlags:0, south:'', southFlags:0, west:'', westFlags:0, restDay:'', restNight:'', fog:0, wind:0},
        songs:null, rest, variables:C('variables'), tiled:[], actors, triggers:regions.filter(r=>r.type===0), infos:regions.filter(r=>r.type===1), containers:conts,
        doors:[], anims, ambients, spawns: o.cre ? C('spawns') : [], notes, traps: o.scr ? C('traps') : [], explored:'', wedDoors:[], wedOverlays:null };
      // ---- view: the whole area, Area mode
      $('empty').style.display='none';
      compositeTerrain(); renderTerrList(); if(typeof renderTerrProps==='function') renderTerrProps();
      fitView(); setMode('area'); renderObjList(); renderMinimap(); updateStatus(); markDirty();
      const miss=L._missing? T(` · faltan ${L._missing} páginas de tiles`,` · ${L._missing} tile pages missing`) : '';
      toast(`🌀 ${res} · ${W}×${Hh} → ${d.Wp}×${d.Hp} BG (×${a.scale})${miss}`, !!L._missing);
      return m;
    }catch(err){ console.error(err); toast('⚠ '+res+': '+(err&&err.message||err),true); return null; }
  }
  const has=m=>!!(m && m.source && m.source.pst);

  /* ---------------------------------------------------------------- 4) export: the PST BAMs of the area animations at BG scale */
  // anims: the Area editor's animation records · s: «Escala BG» · RES: the new area's name
  // → {files:[{name,data}], rename:{PSTBAM:NEWBAM}}  (new names RES+A0…Z9: PST's own names may be BG names too)
  async function exportBams(anims, s, RES, onP){
    const out={files:[], rename:{}, frames:0};
    if(!PSTRES.loaded) return out;
    const names=[...new Set((anims||[]).map(x=>String(x.bam||'').toUpperCase()).filter(n=>n && PSTRES.has(n,'BAM')))];
    let k=0;
    for(const n of names){
      if(k>=260) break;
      try{ const r=await scaleBam(n, s); if(!r) continue;
        const nn=(RES.slice(0,6)+String.fromCharCode(65+Math.floor(k/10))+(k%10)).toUpperCase(); k++;
        out.rename[n]=nn; out.files.push({name:nn+'.BAM', data:r.bytes}); out.frames+=r.frames;
      }catch(e){ console.warn('PST BAM',n,e); }
      if(onP) onP(k/names.length);
    }
    return out;
  }
  // a PST BAM (V1 / BAMC / V2) → BAM V1 with every frame scaled by s (smooth reduction, palette made again)
  async function bamFramesRGBA(name){
    let b=await PSTRES.get(name,'BAM'); if(!b) return null;
    if(IEF.str(b,0,4)==='BAMC') b=await inflateZ(b.subarray(12));
    const B=IEWMP.parseBam(b), pages=new Map();
    if(B.v===2) for(const p of B.pages){ const pb=await PSTRES.get(IEWMP.pageName(p),'PVRZ'); if(pb) pages.set(p, await IEF.parsePvrz(pb)); }
    const frames=B.frames.map((f,i)=>({w:f.w, h:f.h, cx:f.cx, cy:f.cy, rgba: f.w&&f.h ? IEWMP.frameRGBA(B,i,pages) : null}));
    const cycles=B.cycles.map(c=> c.list ? c.list.slice() : [...Array(c.n).keys()].map(j=>c.start+j));
    return {frames, cycles};
  }
  function scaleFrame(f, s){
    if(!f.rgba || !f.w || !f.h) return {w:1,h:1,cx:0,cy:0,rgba:new Uint8ClampedArray(4)};
    const src=document.createElement('canvas'); src.width=f.w; src.height=f.h; const sx=src.getContext('2d'), im=sx.createImageData(f.w,f.h); im.data.set(f.rgba); sx.putImageData(im,0,0);
    const X0=Math.floor(-f.cx*s), Y0=Math.floor(-f.cy*s), W=Math.max(1,Math.ceil(-f.cx*s+f.w*s)-X0), H=Math.max(1,Math.ceil(-f.cy*s+f.h*s)-Y0);
    const dst=document.createElement('canvas'); dst.width=W; dst.height=H; const dx=dst.getContext('2d',{willReadFrequently:true});
    let cur=src, cw=f.w, ch=f.h; const tw=f.w*s, th=f.h*s;
    while(cw/2>=tw*1.0001 && ch/2>=th*1.0001 && cw>2 && ch>2){ const n=document.createElement('canvas'); n.width=Math.max(1,Math.round(cw/2)); n.height=Math.max(1,Math.round(ch/2));
      const x=n.getContext('2d'); x.imageSmoothingEnabled=true; x.imageSmoothingQuality='high'; x.drawImage(cur,0,0,cw,ch,0,0,n.width,n.height); cur=n; cw=n.width; ch=n.height; }
    dx.imageSmoothingEnabled=true; dx.imageSmoothingQuality='high'; dx.drawImage(cur,0,0,cw,ch,-f.cx*s-X0,-f.cy*s-Y0,tw,th);
    const rgba=dx.getImageData(0,0,W,H).data;
    for(let j=3;j<rgba.length;j+=4) rgba[j]= rgba[j]>=128 ? 255 : 0;          // BAM V1: a pixel is there or not
    return {w:W, h:H, cx:-X0, cy:-Y0, rgba};
  }
  async function scaleBam(name, s){
    const R=await bamFramesRGBA(name); if(!R) return null;
    const frames=R.frames.map(f=>scaleFrame(f,s));
    const w=BAMIE.write(frames,{cycles:R.cycles});
    return {bytes:w.bytes, frames:frames.length};
  }

  return { dialog, pickFolder, loadFolder, openArea, has, exportBams, scaleBam, bamFramesRGBA, opts, saveOpts, SCALE };
})();
if(typeof window!=='undefined') window.PSTIMP=PSTIMP;
if(typeof document!=='undefined' && document.getElementById('btnPst')){
  $('btnPst').onclick=()=>PSTIMP.dialog();
  // the hidden folder input listens from the start (tests and the start screen fill it directly)
  const pi=$('pstInput'); if(pi) pi.addEventListener('change', async e=>{ const files=[...e.target.files]; e.target.value=''; if(files.length) await PSTIMP.loadFolder(files); });
}
