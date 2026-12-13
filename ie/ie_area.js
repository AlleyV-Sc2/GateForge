"use strict";
/* ============================================================ GAME AREAS: open (phase 1) + edit everything in the ARE (phase 2)
   Loads the game (chitin.key) or an exported folder, lists its areas and opens one as a map:
   · its picture = its own tiles (terrain layer 'ietiles');
   · search / height / light maps, WED walls, exits, entrances and area settings → the 🏰 Area mode data;
   · every other ARE record (actors, triggers, info points, containers + items, doors, animations,
     ambient sounds, spawn points, map notes, projectile traps, rest encounters, songs, variables,
     neighbouring areas, area rules) is drawn over the map and edited here: select, drag, vertices,
     add, duplicate, copy/paste, delete, every field in a roomy tabbed inspector, undo.
   Every record keeps its original bytes (_raw, base64) so saving back (phase 4) loses nothing. */
const IEAREA = (()=>{
  const en=()=>state.lang==='en';
  const T=(es,e)=>en()? e : es;
  const L2=s=>{ const p=String(s).split('|'); return en()&&p[1]!=null? p[1] : p[0]; };
  const SHOW={ actors:true, triggers:true, infos:true, containers:true, doors:true, anims:true, ambients:false, spawns:true, notes:true, traps:true, labels:true };
  const KINDS=[ // key, icon, es, en, colour, how it is added
    ['actors','🧍','Criaturas','Creatures','#ff5fc8','pt'], ['triggers','⚡','Activadores','Triggers','#ff6464','poly'], ['infos','ℹ️','Puntos de información','Info points','#c08cff','poly'],
    ['containers','📦','Contenedores','Containers','#3fe0e0','poly'], ['doors','🚪','Puertas','Doors','#ffa23a',''], ['anims','✨','Animaciones','Animations','#ffffff','pt'],
    ['ambients','🔊','Sonidos ambientales','Ambient sounds','#8fd14f','pt'], ['spawns','👥','Puntos de aparición','Spawn points','#ffd24a','pt'],
    ['notes','📝','Notas del mapa','Map notes','#f5e663','pt'], ['traps','💥','Trampas de proyectil','Projectile traps','#ff3b3b','pt'] ];
  const KIND=Object.fromEntries(KINDS.map(k=>[k[0],{icon:k[1],es:k[2],en:k[3],col:k[4],add:k[5]}]));
  const COL=Object.fromEntries(KINDS.map(k=>[k[0],k[4]]));
  const kname=k=>KIND[k]? T(KIND[k].es,KIND[k].en) : k;
  let sel=null, input=null, listFilter='', tab='obj', place=null, pickPt=null, drag=null, clip=null, doorEdit='closed', lastP=null, nudgeT=0;
  let tsel=null, tdrag=false, cellMode=null;        // tiles tool: selected cell rectangle · map modes: door tiles / blocked cells / tile eyedropper
  const TL=()=>state.map && state.map.terrainLayers.find(x=>x.kind==='ietiles');
  const GOPEN={};                                   // which inspector cards are open (kind:group → bool)
  // the record store: the game area's (map.ie) or, for a NEW area, its own (map.area.recs, same shape,
  // created on first use) — so the same editor (DLTCEP-style window) works for both
  const I=()=>{ const m=state.map; if(!m) return null; if(m.ie) return m.ie; return m.area ? newRecs(m.area) : null; };
  const isNew=()=>!!(state.map && !state.map.ie && state.map.area);
  function newRecs(a){
    if(!a.recs) a.recs={ isNew:true, res:'', name:'', wed:'', header:{flags:0, north:'', northFlags:0, east:'', eastFlags:0, south:'', southFlags:0, west:'', westFlags:0, restDay:'', restNight:'', fog:0, wind:0},
      songs:null, rest:null, variables:[], tiled:[], actors:[], triggers:[], infos:[], containers:[], doors:[], anims:[], ambients:[], spawns:[], notes:[], traps:[], explored:'', wedDoors:[], wedOverlays:null };
    const r=a.recs; for(const k of ['variables','tiled','actors','triggers','infos','containers','doors','anims','ambients','spawns','notes','traps','wedDoors']) if(!Array.isArray(r[k])) r[k]=[];
    if(!r.header) r.header={flags:0}; return r;
  }

  /* ================================================================ 1) load the game / exported folder */
  // opts.noList: loaded only to choose files (the «…» chooser), so no «Open a game area» list after it
  let pickOpts=null;
  function pickFolder(opts){
    pickOpts=opts||null;
    if(!input){ input=document.createElement('input'); input.type='file'; input.webkitdirectory=true; input.multiple=true; input.style.display='none'; document.body.appendChild(input);
      input.addEventListener('change', async e=>{ const files=[...e.target.files]; e.target.value=''; if(files.length) await loadFolder(files, pickOpts); }); }
    input.click();
  }
  async function loadFolder(files, opts){
    toast(T('🏰 Leyendo la carpeta… ','🏰 Reading the folder… ')+files.length+T(' archivos',' files'));
    try{
      const inf=await IERES.open(files);
      const nA=IERES.list('ARE').length;
      if(opts && opts.noList){ toast(`🏰 ${T('Juego cargado','Game loaded')} · ${inf.files||files.length} ${T('archivos','files')}`); if(I()) AREA.renderPanel(); return; }
      if(!nA){ toast(T('⚠ No hay áreas (.ARE) en esa carpeta','⚠ No areas (.ARE) in that folder'),true); return; }
      toast(`🏰 ${inf.kind==='game'?T('Juego','Game'):T('Carpeta exportada','Exported folder')} · ${nA} ${T('áreas','areas')}${inf.bifsMissing?T(` · faltan ${inf.bifsMissing} BIF`,` · ${inf.bifsMissing} BIF missing`):''}`);
      for(const L of state.map.terrainLayers) if(L.kind==='ietiles' && !L._ready){ L._warned=false; IET_ensure(L); }
      showList(); if(I()) AREA.renderPanel();
    }catch(err){ console.error(err); toast('⚠ '+(err&&err.message||err),true); }
  }
  function openDialog(){ if(IERES.loaded) showList(); else pickFolder(); }
  function showList(){
    const inf=IERES.info, areas=IERES.list('ARE');
    const src= inf.kind==='game' ? T('Juego (chitin.key)','Game (chitin.key)') : T('Carpeta exportada','Exported folder');
    const body=mdlModal('🏰 '+T('Abrir área del juego','Open a game area'), `
      <div style="display:flex;gap:8px;align-items:center;margin-bottom:10px">
        <input id="ieaSearch" type="text" placeholder="${T('Buscar: AR0700, Paseo…','Search: AR0700, Promenade…')}" value="${esc(listFilter)}" style="flex:1" spellcheck="false">
        <button class="tb-btn" id="ieaFolder">📁 ${T('Otra carpeta','Other folder')}</button>
      </div>
      <div class="tp-note" style="margin-bottom:8px">${src} · ${areas.length} ${T('áreas','areas')}${inf.lang?' · '+inf.lang:''}${inf.bifsMissing?' · ⚠ '+inf.bifsMissing+' BIF':''}</div>
      <div id="ieaList" class="iea-list"></div>`);
    const box=body.querySelector('#ieaList'), q=body.querySelector('#ieaSearch');
    const draw=()=>{ const f=listFilter.trim().toLowerCase(); let h='', n=0;
      for(const r of areas){ const nm=IERES.areaName(r); if(f && !r.toLowerCase().includes(f) && !nm.toLowerCase().includes(f)) continue;
        if(++n>600) break; h+=`<div class="iea-row" data-res="${esc(r)}"><b>${esc(r)}</b><span>${esc(nm)}</span></div>`; }
      box.innerHTML= h || `<div class="tp-note">${T('Nada coincide','Nothing matches')}</div>`;
      box.querySelectorAll('.iea-row').forEach(el=>el.onclick=()=>{ $('mdlToolModal').classList.remove('show'); openArea(el.dataset.res); }); };
    q.oninput=()=>{ listFilter=q.value; draw(); }; draw(); setTimeout(()=>q.focus(),30);
    body.querySelector('#ieaFolder').onclick=()=>{ $('mdlToolModal').classList.remove('show'); pickFolder(); };
  }

  /* ================================================================ 2) open an area */
  const b64=u=>{ let s=''; for(let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null,u.subarray(i,i+32768)); return btoa(s); };
  const jsonSafe=o=> o instanceof Uint8Array ? b64(o) : Array.isArray(o) ? o.map(jsonSafe) : (o && typeof o==='object') ? Object.fromEntries(Object.entries(o).map(([k,v])=>[k,jsonSafe(v)])) : o;
  const resample=(src,sw,sh,dw,dh,fn)=>{ for(let y=0;y<dh;y++){ const sy=Math.min(sh-1,Math.floor(y*sh/dh)); for(let x=0;x<dw;x++){ const sx=Math.min(sw-1,Math.floor(x*sw/dw)); fn(y*dw+x, sy*sw+sx); } } };
  async function mosSize(res){ try{ const b=await IERES.get(res,'MOS'); if(!b) return null; const m=await IEF.parseMos(b); return [m.w,m.h]; }catch(e){ return null; } }
  async function bmp(res,suf){ try{ const b=await IERES.get(res+suf,'BMP'); return b? IEF.parseBmp(b) : null; }catch(e){ console.warn(res+suf,e); return null; } }
  async function openArea(res){
    res=String(res).toUpperCase();
    const md=$('mdlToolModal'); if(md) md.classList.remove('show');
    try{
      toast('🏰 '+T('Abriendo ','Opening ')+res+'…');
      const aB=await IERES.get(res,'ARE'); if(!aB) throw new Error(res+'.ARE '+T('no está','not found'));
      const are=IEF.parseAre(aB), H=are.header, wedName=H.wed||res;
      const wB=await IERES.get(wedName,'WED'); if(!wB) throw new Error(wedName+'.WED '+T('no está','not found'));
      const wed=IEF.parseWed(wB), ov=wed.overlays[0];
      const doorsOpen=new Map(are.doors.map(d=>[d.id, !!(d.flags&1)]));
      const L=await IETILES.create(res, wed, doorsOpen);
      const W=ov.w*64, Hh=ov.h*64, m=newMap(Math.ceil(W/TILE), Math.ceil(Hh/TILE));
      m.pxW=W; m.pxH=Hh; m.source={name:res, ie:true};
      L.id=m.nextTerrId++; m.terrainLayers=[L]; m.activeTerr=L.id;
      state.map=m; state.undo.length=0; state.redo.length=0; deselect(); sel=null; place=null; pickPt=null; drag=null; tab='obj'; tsel=null; cellMode=null;
      AREA.load(m,null); const a=AREA.A(); AREA.VIEW.walls=false; AREA.setOverlay(0);
      // ---- what the Area mode edits
      a.resref=res.slice(0,8); a.modName=res; a.script=H.script||'';
      for(const [k,b] of [['outdoor',1],['daynight',2],['weather',4],['city',8],['forest',16],['dungeon',32],['night',64],['rest',128]]) a.flags[k]=!!(H.type&b);
      a.rain=H.rain; a.snow=H.snow; a.lightning=H.lightning;
      if(are.songs){ a.songDay=are.songs.day; a.songNight=are.songs.night; }
      const sr=await bmp(res,'SR'), ht=await bmp(res,'HT'), lm=await bmp(res,'LM');
      const gray=(B,i)=>{ const p=B.pal&&B.pal[B.idx[i]]; return p? (p[0]+p[1]+p[2])/3 : B.idx[i]*17; };
      if(sr && sr.idx) resample(sr.idx,sr.w,sr.h,a.gw,a.gh,(d,s)=>a.sr[d]=sr.idx[s]&15);
      if(ht && ht.idx) resample(ht.idx,ht.w,ht.h,a.gw,a.gh,(d,s)=>a.ht[d]= ht.bpp===4 ? ht.idx[s]&15 : Math.max(0,Math.min(15,Math.round(gray(ht,s)/17))));   // 4-bit: the level is the index
      if(lm) resample(null,lm.w,lm.h,a.gw,a.gh,(d,s)=>{ let r,g,b; if(lm.idx){ const p=lm.pal[lm.idx[s]]||[0,0,0]; [r,g,b]=p; } else { r=lm.rgb[s*3]; g=lm.rgb[s*3+1]; b=lm.rgb[s*3+2]; } a.lm[d*3]=r; a.lm[d*3+1]=g; a.lm[d*3+2]=b; });
      a.walls=wed.walls.map(p=>{ const id=a.nextId++; if((p.flags&4) && p.pts.length>=10) return {id, pts:p.pts.slice(4), base:p.pts.slice(0,4), flags:p.flags};
        return {id, pts:p.pts.slice(), base:null, flags:p.flags}; });
      a.travel=are.regions.filter(r=>r.type===2).map(r=>({id:a.nextId++, name:r.name, pts:r.pts.slice(), dest:r.dest, entrance:r.entrance, _ie:jsonSafe(r)}));
      a.entr=are.entrances.map(e=>({id:a.nextId++, name:e.name, x:e.x, y:e.y, orient:e.orient&15, _raw:b64(e._raw)}));
      // ---- everything else: shown and edited here
      const ln=await bmp(res,'LN');
      if(ln){ a.ln=new Uint8Array(a.gw*a.gh*3); resample(null,ln.w,ln.h,a.gw,a.gh,(d,s)=>{ let r,g,b; if(ln.idx){ [r,g,b]=ln.pal[ln.idx[s]]||[0,0,0]; } else { r=ln.rgb[s*3]; g=ln.rgb[s*3+1]; b=ln.rgb[s*3+2]; } a.ln[d*3]=r; a.ln[d*3+1]=g; a.ln[d*3+2]=b; }); }
      m.ie=jsonSafe({ res, name:IERES.areaName(res), wed:wedName, header:H, songs:are.songs, rest:are.rest, variables:are.variables, tiled:are.tiled,
        actors:are.actors, triggers:are.regions.filter(r=>r.type===0), infos:are.regions.filter(r=>r.type===1), containers:are.containers,
        doors:are.doors, anims:are.animations, ambients:are.ambients, spawns:are.spawns, notes:are.notes, traps:are.traps,
        explored:are.explored, wedDoors:wed.doors.map(d=>({name:d.name, closedDefault:!!d.closed, open:d.open.map(p=>({pts:p.pts,flags:p.flags})), closed:d.closed_.map(p=>({pts:p.pts,flags:p.flags}))})),
        wedOverlays:wed.overlays.map((o,k)=>({tis:o.tis, w:o.w, h:o.h, movement:o.movement, unique:o.unique,
          cells: k ? o.cells.map(c=>{ const fr=[]; for(let j=0;j<c.count;j++) fr.push(wed.lookup(o,c.start+j)); return {frames:fr, alt:c.alt, mask:c.mask}; }) : null})),
        mapSizes:{SR:sr?[sr.w,sr.h]:null, HT:ht?[ht.w,ht.h]:null, LM:lm?[lm.w,lm.h]:null, LN:ln?[ln.w,ln.h]:null}, mosSize: await mosSize(res),
        hasNight: !!(IERES.has(res+'N','TIS')||IERES.has(res+'N','WED')), hasLN:!!ln, srSize: sr?[sr.w,sr.h]:null });
      m.ie.hash=IESAVEUI.fingerprint(m);                  // what the files look like now: saving later writes only what changed
      // view: whole area
      const vw=cv.clientWidth||1200, vh=cv.clientHeight||800; cam.zoom=Math.min(1, Math.min(vw/W, vh/Hh)*0.95); cam.x=W/2-vw/cam.zoom/2; cam.y=Hh/2-vh/cam.zoom/2;
      $('empty').style.display='none'; AREA.setTool('select');
      compositeTerrain(); renderTerrList(); renderObjList(); setMode('area'); renderMinimap(); updateStatus(); markDirty();
      const miss=L._missing? T(` · faltan ${L._missing} páginas de tiles`,` · ${L._missing} tile pages missing`) : '';
      toast(`🏰 ${res}${m.ie.name?' · '+m.ie.name:''} · ${W}×${Hh}${miss}`, !!L._missing);
    }catch(err){ console.error(err); toast('⚠ '+res+': '+(err&&err.message||err),true); }
  }

  /* ================================================================ 3) what each record has (inspector schemas) */
  const ORIENT=['Sur|South','Sur-suroeste|South-southwest','Suroeste|Southwest','Oeste-suroeste|West-southwest','Oeste|West','Oeste-noroeste|West-northwest','Noroeste|Northwest','Norte-noroeste|North-northwest',
    'Norte|North','Norte-noreste|North-northeast','Noreste|Northeast','Este-noreste|East-northeast','Este|East','Este-sureste|East-southeast','Sureste|Southeast','Sur-sureste|South-southeast'];
  const CONT=['— (0)','Bolsa|Bag','Cofre|Chest','Cajón|Drawer','Montón|Pile','Mesa|Table','Estante|Shelf','Altar|Altar','No visible|Non-visible','Libro de conjuros|Spellbook','Cuerpo|Body','Barril|Barrel','Caja|Crate'];
  const NOTEC=['Gris|Grey','Violeta|Violet','Verde|Green','Naranja|Orange','Rojo|Red','Azul|Blue','Azul oscuro|Dark blue','Gris claro|Light grey'];
  const BITS={
    actor:['CRE en archivo aparte (no incrustado)|CRE in its own file (not embedded)','Ya ha visto al grupo|Has seen the party','Invulnerable|Invulnerable','Usa su propio nombre de script|Override script name'],
    region:['Invisible|Invisible','La trampa se reinicia|Trap resets','Hace falta todo el grupo (salida)|Whole party required (exit)','Trampa detectable|Trap detectable','Bit 4','Bit 5','Los PNJ también la activan|NPCs can trigger it','Bit 7','Desactivada|Deactivated','Los PNJ no pueden pasar (salida)|NPCs can\'t pass (exit)','Usa un punto de uso alternativo|Use alternative use point','Bloqueada por una puerta|Blocked by a door'],
    cont:['Cerrado con llave|Locked','Se desactiva si no hay dueño|Disabled if no owner','Cerradura mágica|Magical lock','La trampa se reinicia|Trap resets','Solo se puede sacar|Remove only','Desactivado|Disabled','No vaciar (EE)|Don\'t clear (EE)'],
    door:['Abierta|Open','Cerrada con llave|Locked','La trampa se reinicia|Trap resets','Trampa detectable|Trap detectable','Rota|Broken','No se puede cerrar|Can\'t close','Enlazada a una región|Linked to a region','Secreta|Secret','Secreta ya encontrada|Secret found','Se ve a través|See-through','Usa llave|Uses key','Corrediza|Sliding'],
    // ARE animation flags (0x34), IESDP: bit 2 set = NOT self-illuminated; 13-15 are Enhanced Edition only
    anim:['Activa (se ve)|Enabled (shown)','El negro es transparente|Black is transparent','No brilla sola (la tiñe la luz del mapa)|Not self-illuminated (lit by the light map)','Animación parcial (para en el «Fotograma»)|Partial animation (stops at «Frame»)','Sincronizada|Synchronised','Empieza en un fotograma al azar|Random start frame','No la tapan los muros|Not hidden by walls','Se quita en equipos lentos|Disabled on slow machines','Se dibuja como fondo (no la tapa nada)|Draw as background (not covered)','Reproduce todos los fotogramas|Play all frames','Usa paleta (BMP)|Use palette (BMP)','Espejo|Mirrored','Se ve en combate|Show in combat','Usa vídeo WBM (EE)|Use WBM video (EE)','Dibujo con plantilla (EE)|Draw stenciled (EE)','Usa imagen PVRZ (EE)|Use PVRZ picture (EE)'],
    amb:['Activo|Enabled','Repetir sin pausa|Looping','Global (se oye en toda el área)|Global (whole area)','Orden aleatorio|Random order','Solo con mucha memoria|High memory only'],
    item:['Identificado|Identified','No se puede robar|Unstealable','Robado|Stolen','No se puede soltar|Undroppable'],
    area:['No se puede guardar|Saving not allowed','Zona de tutorial|Tutorial area','Zona de magia muerta|Dead magic zone','Zona de sueño|Dream area','La muerte del protagonista no acaba la partida|Player 1 death doesn\'t end the game','No se puede descansar|Resting not allowed','No se puede viajar|Travel not allowed'],
    edge:['Hace falta todo el grupo|Whole party required','El grupo puede pasar|Party can pass'] };
  // field constructors · l = "es|en" label
  const f={ text:(k,l,max=32)=>({k,l,t:'text',max}), res:(k,l,rt)=>({k,l,t:'res',rt}), int:(k,l,min=0,max=65535,neg1)=>({k,l,t:'int',min,max,neg1}),
    hex:(k,l)=>({k,l,t:'hex'}), en:(k,l,opts)=>({k,l,t:'enum',opts}), bool:(k,l)=>({k,l,t:'bool'}), orient:(k,l)=>({k,l,t:'orient'}),
    pt:(kx,ky,l)=>({k:kx,ky,l,t:'point'}), str:(k,l)=>({k,l,t:'strref'}), sched:(k,l)=>({k,l,t:'sched'}), flags:(k,l,bits)=>({k,l,t:'flags',bits}),
    rl:(k,l,rt,max=10)=>({k,l,t:'reslist',rt,max}), ro:(k,l)=>({k,l,t:'ro'}) };
  const TRAP=['🪤 Trampa|🪤 Trap',[f.bool('trapped','Tiene trampa|Trapped'), f.int('trapDetect','Dificultad para detectarla|Detection difficulty',0,100), f.int('trapRemove','Dificultad para quitarla|Removal difficulty',0,100),
    f.bool('trapDetected','Ya está descubierta|Already detected'), f.pt('launchX','launchY','Punto de lanzamiento|Launch point')]];
  const REGION=(kind)=>[
    ['📋 Básico|📋 Basics',[f.text('name','Nombre|Name'), ...(kind==='travel'?[]:[f.en('type','Tipo|Type',['Activador|Trigger','Punto de información|Info point'])]),
      f.int('cursor','Cursor (fotograma)|Cursor (frame)',0,255), f.res('script','Script|Script','BCS'), f.res('key','Llave|Key','ITM')]],
    ...(kind==='travel'? [['🗺 Destino|🗺 Destination',[f.res('dest','Área de destino|Destination area','ARE'), f.text('entrance','Entrada de destino|Destination entrance')]]] : []),
    ['💬 Texto|💬 Text',[f.str('info','Texto al pulsar|Text when clicked')]],
    TRAP,
    ['📍 Punto de uso|📍 Use point',[f.pt('useX','useY','Punto de uso|Use point'), f.res('sound','Sonido / diálogo|Sound / dialog','')]],
    ['🚩 Opciones|🚩 Options',[f.flags('flags','',BITS.region)]] ];
  const SCHEMA={
    actors:[
      ['📋 Básico|📋 Basics',[f.text('name','Nombre|Name'), f.res('cre','Criatura (CRE)|Creature (CRE)','CRE'), f.pt('x','y','Posición|Position'), f.orient('orient','Mira hacia|Facing'), f.res('dialog','Diálogo|Dialog','DLG')]],
      ['🕒 Comportamiento|🕒 Behaviour',[f.sched('schedule','Horas en que aparece|Hours it is present'), f.pt('dx','dy','Destino (a dónde camina)|Destination (walks to)'),
        f.int('moveDist','Distancia de paseo|Wander distance'), f.int('moveDistObj','Distancia al objetivo|Distance to target'), f.int('removal','Desaparece tras (−1 = nunca)|Removed after (−1 = never)',-1,1e9,true),
        f.int('talked','Veces que ha hablado|Times talked',0,1e9), f.hex('anim','Animación (código)|Animation (code)')]],
      ['📜 Scripts|📜 Scripts',[f.res('scrOverride','Override|Override','BCS'), f.res('scrSpecific','Específico|Specific','BCS'), f.res('scrClass','Clase|Class','BCS'), f.res('scrRace','Raza|Race','BCS'), f.res('scrGeneral','General|General','BCS'), f.res('scrDefault','Por defecto|Default','BCS')]],
      ['🚩 Opciones|🚩 Options',[f.flags('flags','',BITS.actor)]] ],
    triggers:REGION('triggers'), infos:REGION('infos'), travel:REGION('travel'),
    containers:[
      ['📋 Básico|📋 Basics',[f.text('name','Nombre|Name'), f.en('type','Tipo|Type',CONT), f.pt('x','y','Posición|Location'), f.text('owner','Dueño (nombre de script)|Owner (script name)'), f.res('trapScript','Script|Script','BCS')]],
      ['🔒 Cerradura|🔒 Lock',[f.int('lock','Dificultad de la cerradura|Lock difficulty',0,100), f.res('key','Llave|Key','ITM'), f.int('breakDiff','Dificultad para romperlo|Break difficulty',0,1e9), f.str('lockText','Texto si está cerrado|Text when locked')]],
      [TRAP[0],[...TRAP[1], f.int('range','Alcance de activación|Trigger range')]],
      ['🚩 Opciones|🚩 Options',[f.flags('flags','',BITS.cont)]] ],
    doors:[
      ['📋 Básico|📋 Basics',[f.text('name','Nombre|Name'), f.ro('id','Puerta del WED (tiles)|WED door (tiles)'), f.int('hp','Puntos de golpe|Hit points'), f.int('ac','Clase de armadura|Armour class'),
        f.int('cursor','Cursor (fotograma)|Cursor (frame)',0,255), f.res('script','Script|Script','BCS'), f.res('dialog','Diálogo|Dialog','DLG'), f.str('speaker','Nombre al hablar|Speaker name')]],
      ['🔒 Cerradura|🔒 Lock',[f.int('lock','Dificultad de la cerradura|Lock difficulty',0,100), f.res('key','Llave|Key','ITM'), f.str('lockText','Texto si está cerrada|Text when locked'), f.int('secret','Dificultad para encontrarla (secreta)|Detection difficulty (secret)',0,100)]],
      TRAP,
      ['📍 Puntos de uso|📍 Use points',[f.pt('p1x','p1y','Punto 1|Point 1'), f.pt('p2x','p2y','Punto 2|Point 2')]],
      ['🔊 Sonido y enlace|🔊 Sound and link',[f.res('sndOpen','Sonido al abrir|Open sound','WAV'), f.res('sndClose','Sonido al cerrar|Close sound','WAV'), f.text('travel','Región enlazada|Linked region',24)]],
      ['🚩 Opciones|🚩 Options',[f.flags('flags','',BITS.door)]] ],
    anims:[
      ['📋 Básico|📋 Basics',[f.text('name','Nombre|Name'), f.pt('x','y','Posición|Position'), f.res('bam','Animación (BAM)|Animation (BAM)','BAM'), f.int('seq','Ciclo|Cycle'), f.int('frame','Fotograma|Frame'),
        f.int('height','Altura (orden de dibujo)|Height (draw order)',-32768,32767), f.res('palette','Paleta|Palette','BMP')]],
      ['▶ Reproducción|▶ Playback',[f.sched('schedule','Horas en que se ve|Hours it is shown'), f.int('trans','Transparencia (0-255)|Translucency (0-255)',0,255), f.int('startRange','Fotograma inicial al azar|Random start range'),
        f.int('loopChance','Probabilidad de repetir (%)|Loop chance (%)',0,100), f.int('skip','Ciclos a saltar|Cycles to skip',0,255)]],
      ['🚩 Opciones|🚩 Options',[f.flags('flags','',BITS.anim)]] ],
    ambients:[
      ['📋 Básico|📋 Basics',[f.text('name','Nombre|Name'), f.pt('x','y','Posición|Position'), f.int('radius','Radio (se oye hasta)|Radius (heard up to)'), f.int('height','Altura|Height'), f.int('volume','Volumen (%)|Volume (%)',0,100)]],
      ['🎵 Sonidos|🎵 Sounds',[f.rl('sounds','Sonidos (WAV), hasta 10|Sounds (WAV), up to 10','WAV',10)]],
      ['⏱ Tiempos|⏱ Timing',[f.int('interval','Pausa entre sonidos (s)|Pause between sounds (s)'), f.int('intervalVar','Variación de la pausa (s)|Pause variation (s)'), f.int('pitchVar','Variación de tono|Pitch variation',0,1e9), f.int('volVar','Variación de volumen|Volume variation'), f.sched('schedule','Horas en que suena|Hours it plays')]],
      ['🚩 Opciones|🚩 Options',[f.flags('flags','',BITS.amb)]] ],
    spawns:[
      ['📋 Básico|📋 Basics',[f.text('name','Nombre|Name'), f.pt('x','y','Posición|Position'), f.rl('cres','Criaturas (CRE), hasta 10|Creatures (CRE), up to 10','CRE',10)]],
      ['⚙ Reglas|⚙ Rules',[f.int('count','Cuántas aparecen|How many appear'), f.int('base','Dificultad base|Base difficulty'), f.int('freq','Cada cuántos segundos|Every how many seconds'), f.int('method','Método (opciones)|Method (flags)'),
        f.int('max','Máximo de criaturas|Maximum creatures'), f.bool('active','Activo|Active'), f.int('removal','Desaparecen tras|Removed after',0,1e9), f.int('moveDist','Distancia de paseo|Wander distance'), f.int('moveDistObj','Distancia al objetivo|Distance to target')]],
      ['🕒 Cuándo|🕒 When',[f.sched('schedule','Horas activo|Active hours'), f.int('dayProb','Probabilidad de día (%)|Day chance (%)',0,100), f.int('nightProb','Probabilidad de noche (%)|Night chance (%)',0,100)]] ],
    notes:[
      ['📋 Nota|📋 Note',[f.pt('x','y','Posición|Position'), f.str('text','Texto|Text'), f.en('color','Color|Colour',NOTEC), f.en('where','Dónde está el texto|Text stored in',['Notas del jugador|Player notes','dialog.tlk|dialog.tlk'])]] ],
    traps:[
      ['📋 Trampa|📋 Trap',[f.res('pro','Proyectil (PRO)|Projectile (PRO)','PRO'), f.pt('x','y','Posición|Position'), f.int('z','Altura (Z)|Height (Z)'), f.int('ticks','Retardo|Delay'), f.int('target','Objetivo|Target',0,255), f.int('party','Del grupo|Party',0,255)]] ],
    entr:[
      ['📍 Entrada|📍 Entrance',[f.text('name','Nombre|Name'), f.pt('x','y','Posición|Position'), f.orient('orient','Mira hacia|Facing')]] ],
    rest:[
      ['🌙 Encuentros al descansar|🌙 Rest encounters',[f.text('name','Nombre|Name'), f.rl('cres','Criaturas (CRE), hasta 10|Creatures (CRE), up to 10','CRE',10), f.int('count','Cuántas|How many'), f.int('difficulty','Dificultad|Difficulty'),
        f.int('max','Máximo|Maximum'), f.bool('active','Activo|Active'), f.int('dayProb','Probabilidad de día (%)|Day chance (%)',0,100), f.int('nightProb','Probabilidad de noche (%)|Night chance (%)',0,100)]] ],
    songs:[
      ['🎶 Música y ambiente|🎶 Music and ambience',[f.int('win','Música de victoria|Victory song',0,1e9,true), f.int('battle','Música de combate|Battle song',0,1e9,true), f.int('lose','Música de derrota|Defeat song',0,1e9,true),
        f.res('ambDay1','Ambiente de día 1|Day ambience 1','WAV'), f.res('ambDay2','Ambiente de día 2|Day ambience 2','WAV'), f.int('ambDayVol','Volumen de día (%)|Day volume (%)',0,100),
        f.res('ambNight1','Ambiente de noche 1|Night ambience 1','WAV'), f.res('ambNight2','Ambiente de noche 2|Night ambience 2','WAV'), f.int('ambNightVol','Volumen de noche (%)|Night volume (%)',0,100), f.int('reverb','Reverberación|Reverb',0,1e9,true)]] ],
    header:[
      ['🧭 Áreas vecinas|🧭 Neighbouring areas',[{t:'edge',k:'north',kf:'northFlags',l:'Norte|North'},{t:'edge',k:'east',kf:'eastFlags',l:'Este|East'},{t:'edge',k:'south',kf:'southFlags',l:'Sur|South'},{t:'edge',k:'west',kf:'westFlags',l:'Oeste|West'}]],
      ['📜 Reglas del área|📜 Area rules',[f.flags('flags','',BITS.area)]],
      ['🛏 Descanso y clima|🛏 Rest and weather',[f.res('restDay','Vídeo al descansar (día)|Rest movie (day)','MVE'), f.res('restNight','Vídeo al descansar (noche)|Rest movie (night)','MVE'), f.int('fog','Niebla (%)|Fog (%)',0,100), f.int('wind','Viento (%)|Wind (%)',0,100)]] ] };

  /* ---------- what the inspector edits: an adapter over the selected record */
  const U32=0xFFFFFFFF;
  const EXT={};                                       // more adapters (the DLTCEP window adds «ldoor»: a Lionheart door's BG options)
  function adapter(which){
    if(which && EXT[which]) return EXT[which]();
    const ie=I(); if(!ie) return null;
    if(which==='header') return {kind:'header', o:ie.header, get:k=>ie.header[k], set:(k,v)=>{ ie.header[k]=v; }, undo:pushUndo};
    if(which==='songs'){ if(!ie.songs) ie.songs={day:0,night:0,win:0,battle:0,lose:0,ambDay1:'',ambDay2:'',ambDayVol:100,ambNight1:'',ambNight2:'',ambNightVol:100,reverb:0};
      return {kind:'songs', o:ie.songs, get:k=>ie.songs[k], set:(k,v)=>{ ie.songs[k]=v; }, undo:pushUndo}; }
    if(which==='rest') return ie.rest? {kind:'rest', o:ie.rest, get:k=>ie.rest[k], set:(k,v)=>{ ie.rest[k]=v; }, undo:pushUndo} : null;
    // the selection
    const it=item();
    if(it) return {kind:sel.kind, o:it, get:k=>it[k], set:(k,v)=>{ it[k]=v; }, undo:pushUndo};
    const s=AREA.selInfo(); if(!s) return null;
    if(s.kind==='entr') return {kind:'entr', o:s.it, get:k=>s.it[k], set:(k,v)=>{ s.it[k]=v; }, undo:AREA.pushUndo, area:true};
    if(s.kind==='travel'){ const r=s.it; if(!r._ie) r._ie={type:2,cursor:30,flags:0,info:U32,trapDetect:0,trapRemove:0,trapped:0,trapDetected:0,launchX:0,launchY:0,key:'',script:'',useX:0,useY:0,sound:''};
      const own=new Set(['name','dest','entrance']);
      return {kind:'travel', o:r, get:k=>own.has(k)? r[k] : r._ie[k], set:(k,v)=>{ if(own.has(k)) r[k]=v; else r._ie[k]=v; }, undo:AREA.pushUndo, area:true}; }
    return null;
  }

  /* ================================================================ 4) undo (the editor's shared stack) */
  const STATIC=new Set(['explored']);
  function snapData(){ const ie=I(); const o={}; for(const k in ie) if(!STATIC.has(k)) o[k]=ie[k];
    const L=TL(); if(L) o._tiles={prim:Array.from(L.prim), alt:Array.from(L.alt), wmask:Array.from(L.wmask), door:Array.from(L.door), doors:L.doors, subs:L.subs};
    return JSON.stringify(o); }
  function pushUndo(){ if(I()) terrUndoPush({kind:'iearea', data:snapData()}); }
  function undoApply(e){
    const ie=I(); if(!ie) return null;
    const inv={kind:'iearea', data:snapData()}, d=JSON.parse(e.data);
    for(const k of Object.keys(ie)) if(!STATIC.has(k)) delete ie[k];
    const tl=d._tiles; delete d._tiles; Object.assign(ie,d); sel=null; drag=null;
    const L=TL(); if(L && tl){ const subsChanged=JSON.stringify(L.subs)!==JSON.stringify(tl.subs);
      L.prim=Int32Array.from(tl.prim); L.alt=Int32Array.from(tl.alt); L.wmask=Uint8Array.from(tl.wmask); L.door=Int16Array.from(tl.door); L.doors=tl.doors; L.subs=tl.subs;
      if(subsChanged){ L._ready=false; L._ts=null; IET_ensure(L); } IETILES.changed(L); compositeTerrain(); renderMinimap(); }
    syncDoorTiles(); AREA.renderPanel(); markDirty(); return inv;
  }
  function syncDoorTiles(){
    const ie=I(); if(!ie) return; let ch=false;
    for(const L of state.map.terrainLayers) if(L.kind==='ietiles') for(const d of ie.doors) if(IETILES.setDoor(L,d.id,!!(d.flags&1))){ ch=true; TV.dropLayer(L); }
    if(ch){ compositeTerrain(); renderMinimap(); }
  }

  /* ================================================================ 5) geometry + drawing */
  const cen=p=>{ let x=0,y=0,n=p.length/2; for(let i=0;i<p.length;i+=2){ x+=p[i]; y+=p[i+1]; } return [x/n,y/n]; };
  const ptIn=(pts,x,y)=>{ if(!pts||pts.length<6) return false; let c=false; for(let i=0,j=pts.length-2;i<pts.length;j=i,i+=2){ const xi=pts[i],yi=pts[i+1],xj=pts[j],yj=pts[j+1]; if(((yi>y)!==(yj>y)) && x<(xj-xi)*(y-yi)/(yj-yi)+xi) c=!c; } return c; };
  const bbox=p=>{ let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9; for(let i=0;i<p.length;i+=2){ x0=Math.min(x0,p[i]); x1=Math.max(x1,p[i]); y0=Math.min(y0,p[i+1]); y1=Math.max(y1,p[i+1]); } return p.length? [x0,y0,x1,y1] : [0,0,0,0]; };
  const segD=(px,py,ax,ay,bx,by)=>{ const dx=bx-ax, dy=by-ay, L=dx*dx+dy*dy||1; let t=((px-ax)*dx+(py-ay)*dy)/L; t=Math.max(0,Math.min(1,t)); return Math.hypot(px-ax-t*dx, py-ay-t*dy); };
  const isPoly=k=>k==='triggers'||k==='infos'||k==='containers'||k==='doors';
  // the point list being edited: .pts of regions / containers; for doors the ARE outline chosen in the panel or a WED wall of the door
  function polyArr(k,it){
    if(k!=='doors') return it.pts;
    if(doorEdit==='open'||doorEdit==='closed') return it[doorEdit];
    const m=/^w(o|c):(\d+)$/.exec(doorEdit), W=wedOf(it); if(!m||!W) return null;
    const P=W[m[1]==='o'?'open':'closed'][+m[2]]; return P? P.pts : null;
  }
  const wedIdx=d=>{ const ie=I(); if(!ie||!d) return -1; const id=String(d.id||'').toUpperCase(); return (ie.wedDoors||[]).findIndex(w=>String(w.name).toUpperCase()===id); };
  const wedOf=d=>{ const i=wedIdx(d); return i>=0? I().wedDoors[i] : null; };
  const anchor=(k,o)=> k==='doors' ? (o.closed&&o.closed.length>=6? cen(o.closed) : o.open&&o.open.length>=6? cen(o.open) : [o.p1x,o.p1y]) : (isPoly(k) && k!=='containers' ? cen(o.pts) : [o.x,o.y]);
  const nz=(x,y)=>x||y;
  // special points of a record: [kx, ky, label, colour]
  function points(k,o){
    const P=[];
    if(k==='actors' && (o.dx!==o.x || o.dy!==o.y) && nz(o.dx,o.dy)) P.push(['dx','dy',T('destino','dest.'),'#ffc3ec']);
    if(k==='triggers'||k==='infos'){ if(nz(o.useX,o.useY)) P.push(['useX','useY',T('uso','use'),'#9fe0ff']); if(o.trapped||nz(o.launchX,o.launchY)) P.push(['launchX','launchY',T('lanzamiento','launch'),'#ff8a8a']); }
    if(k==='containers'){ P.push(['x','y',T('posición','location'),COL.containers]); if(o.trapped||nz(o.launchX,o.launchY)) P.push(['launchX','launchY',T('lanzamiento','launch'),'#ff8a8a']); }
    if(k==='doors'){ P.push(['p1x','p1y','1','#ffd28a']); P.push(['p2x','p2y','2','#ffd28a']); if(o.trapped||nz(o.launchX,o.launchY)) P.push(['launchX','launchY',T('lanzamiento','launch'),'#ff8a8a']); }
    return P;
  }
  const noteText=n=> n.text_new || IERES.str(n.text) || (n.text===U32||n.text==null? '' : '#'+n.text);
  function drawOverlay(c){
    const ie=I(); if(!ie || state.mode!=='area') return;
    const z=cam.zoom, lab=SHOW.labels && z>=0.35, isSel=(k,i)=>sel && sel.kind===k && sel.i===i;
    c.save(); c.font='12px ui-monospace,monospace'; c.lineJoin='round';
    const poly=(pts,stroke,fill,lw,dash)=>{ if(!pts||pts.length<6) return; c.beginPath(); for(let i=0;i<pts.length;i+=2){ const X=w2sX(pts[i]),Y=w2sY(pts[i+1]); if(i) c.lineTo(X,Y); else c.moveTo(X,Y); } c.closePath();
      if(fill){ c.fillStyle=fill; c.fill(); } if(dash) c.setLineDash(dash); c.lineWidth=lw||1.4; c.strokeStyle=stroke; c.stroke(); c.setLineDash([]); };
    const text=(s,x,y,col,force)=>{ if((!lab&&!force)||!s) return; const X=w2sX(x), Y=w2sY(y), w=c.measureText(s).width; c.fillStyle='rgba(8,10,14,.75)'; c.fillRect(X-3,Y-12,w+6,16); c.fillStyle=col; c.fillText(s,X,Y); };
    const dot=(x,y,r,col,s)=>{ c.beginPath(); c.arc(w2sX(x),w2sY(y),s?r+3:r,0,7); c.fillStyle=col; c.fill(); c.lineWidth=s?2.5:1.2; c.strokeStyle=s?'#fff':'#0c0e11'; c.stroke(); };
    const alpha=(h,a)=>h+Math.round(a*255).toString(16).padStart(2,'0');
    if(SHOW.ambients) ie.ambients.forEach((a,i)=>{ const s=isSel('ambients',i); c.beginPath(); c.arc(w2sX(a.x),w2sY(a.y),a.radius*z,0,7); c.strokeStyle=alpha(COL.ambients,s?.9:.35); c.lineWidth=s?2:1; c.setLineDash([3,4]); c.stroke(); c.setLineDash([]); dot(a.x,a.y,4,COL.ambients,s); text('🔊 '+a.name,a.x+8,a.y-6,COL.ambients,s); });
    for(const k of ['triggers','infos']) if(SHOW[k]) ie[k].forEach((r,i)=>{ const s=isSel(k,i); poly(r.pts,COL[k],alpha(COL[k],s?.35:.14),s?2.2:1.3); const [x,y]=cen(r.pts); text(r.name,x-20,y,COL[k],s); });
    if(SHOW.containers) ie.containers.forEach((o,i)=>{ const s=isSel('containers',i); poly(o.pts,COL.containers,alpha(COL.containers,s?.35:.12),s?2.2:1.2); const [x,y]= o.pts.length>=6? cen(o.pts) : [o.x,o.y]; if(o.pts.length<6) dot(o.x,o.y,4,COL.containers,s); text((o.items.length?'📦'+o.items.length+' ':'')+o.name,x-20,y,COL.containers,s); });
    if(SHOW.doors) ie.doors.forEach((d,i)=>{ const s=isSel('doors',i), open=!!(d.flags&1); poly(d.closed,COL.doors,alpha(COL.doors,s?.3:open?0:.15),s&&doorEdit==='closed'?2.4:1.3,open?[4,3]:null); poly(d.open,'#5fe07a',alpha('#5fe07a',s?.25:open?.12:0),s&&doorEdit==='open'?2.4:1.1,open?null:[4,3]);
      const p=anchor('doors',d); text('🚪 '+d.name+(d.flags&2?' 🔒':''),p[0]-20,p[1],COL.doors,s); });
    if(SHOW.anims) ie.anims.forEach((a,i)=>{ const s=isSel('anims',i); c.fillStyle=COL.anims; const X=w2sX(a.x),Y=w2sY(a.y),r=s?6:4; c.fillRect(X-r,Y-r,r*2,r*2); c.strokeStyle=s?'#ffe07a':'#0c0e11'; c.lineWidth=1.5; c.strokeRect(X-r,Y-r,r*2,r*2); text(a.bam||a.name,a.x+7,a.y-5,'#e8e8e8',s); });
    if(SHOW.spawns) ie.spawns.forEach((p,i)=>{ const s=isSel('spawns',i), X=w2sX(p.x),Y=w2sY(p.y), r=s?9:7; c.beginPath(); c.moveTo(X,Y-r); c.lineTo(X+r,Y); c.lineTo(X,Y+r); c.lineTo(X-r,Y); c.closePath(); c.fillStyle=COL.spawns; c.fill(); c.strokeStyle=s?'#fff':'#0c0e11'; c.lineWidth=1.5; c.stroke(); text(p.name,p.x+10,p.y-6,COL.spawns,s); });
    if(SHOW.traps) ie.traps.forEach((p,i)=>{ const s=isSel('traps',i), X=w2sX(p.x),Y=w2sY(p.y), r=s?8:6; c.beginPath(); c.moveTo(X-r,Y-r); c.lineTo(X+r,Y+r); c.moveTo(X+r,Y-r); c.lineTo(X-r,Y+r); c.strokeStyle=COL.traps; c.lineWidth=s?3:2; c.stroke(); text(p.pro||'PRO',p.x+9,p.y-6,COL.traps,s); });
    if(SHOW.notes) ie.notes.forEach((n,i)=>{ const s=isSel('notes',i); dot(n.x,n.y,5,COL.notes,s); text('📝 '+noteText(n).slice(0,40),n.x+8,n.y-6,COL.notes,s); });
    if(SHOW.actors) ie.actors.forEach((a,i)=>{ const s=isSel('actors',i), X=w2sX(a.x), Y=w2sY(a.y), o=(a.orient&15)*Math.PI/8;
      c.beginPath(); c.moveTo(X,Y); c.lineTo(X-Math.sin(o)*16,Y+Math.cos(o)*16); c.strokeStyle=COL.actors; c.lineWidth=2; c.stroke();
      dot(a.x,a.y,5,COL.actors,s); text(a.name+(a.cre?' · '+a.cre:''),a.x+8,a.y-7,'#ffc3ec',s); });
    // handles of the selection
    const it=item();
    if(it){ const k=sel.kind, pa=isPoly(k)? polyArr(k,it) : null;
      if(k==='doors') drawDoorExtras(c,it);
      if(pa){ c.fillStyle='#fff'; c.strokeStyle='#0c0e11'; c.lineWidth=1; for(let i=0;i<pa.length;i+=2){ const X=w2sX(pa[i]), Y=w2sY(pa[i+1]); c.fillRect(X-4,Y-4,8,8); c.strokeRect(X-4,Y-4,8,8); } }
      for(const [kx,ky,lb,col] of points(k,it)){ const X=w2sX(it[kx]), Y=w2sY(it[ky]); const [ax,ay]=anchor(k,it);
        c.setLineDash([3,3]); c.beginPath(); c.moveTo(w2sX(ax),w2sY(ay)); c.lineTo(X,Y); c.strokeStyle='rgba(255,255,255,.45)'; c.lineWidth=1; c.stroke(); c.setLineDash([]);
        c.beginPath(); c.arc(X,Y,6,0,7); c.fillStyle=col; c.fill(); c.strokeStyle='#0c0e11'; c.lineWidth=1.5; c.stroke(); text(lb,it[kx]+8,it[ky]+4,col,true); }
      if(k==='ambients'){ const X=w2sX(it.x+it.radius), Y=w2sY(it.y); c.fillStyle=COL.ambients; c.fillRect(X-5,Y-5,10,10); c.strokeStyle='#0c0e11'; c.strokeRect(X-5,Y-5,10,10); }
    }
    drawTileLayer(c);
    // a polygon being drawn
    if(place && place.pts && place.pts.length){ const col=COL[place.kind]; c.setLineDash([5,4]); c.beginPath();
      for(let i=0;i<place.pts.length;i+=2){ const X=w2sX(place.pts[i]), Y=w2sY(place.pts[i+1]); if(i) c.lineTo(X,Y); else c.moveTo(X,Y); }
      if(lastP) c.lineTo(w2sX(lastP.x),w2sY(lastP.y)); c.strokeStyle=col; c.lineWidth=2; c.stroke(); c.setLineDash([]);
      c.fillStyle=col; for(let i=0;i<place.pts.length;i+=2) c.fillRect(w2sX(place.pts[i])-4,w2sY(place.pts[i+1])-4,8,8); }
    if((place||pickPt) && lastP){ const X=w2sX(lastP.x), Y=w2sY(lastP.y); c.strokeStyle='#fff'; c.lineWidth=1; c.beginPath(); c.moveTo(X-10,Y); c.lineTo(X+10,Y); c.moveTo(X,Y-10); c.lineTo(X,Y+10); c.stroke(); }
    c.restore();
  }

  /* ================================================================ 6) mouse */
  const R=P=>({x:Math.max(0,Math.round(P.x)), y:Math.max(0,Math.round(P.y))});
  function handleAt(P){
    const it=item(); if(!it) return null; const k=sel.kind, tol=9/cam.zoom;
    for(const [kx,ky] of points(k,it)) if(Math.hypot(it[kx]-P.x,it[ky]-P.y)<=tol) return {type:'pt',kx,ky};
    if(k==='ambients' && Math.hypot(it.x+it.radius-P.x,it.y-P.y)<=tol) return {type:'radius'};
    if(isPoly(k)){ const p=polyArr(k,it); if(p) for(let i=0;i<p.length;i+=2) if(Math.hypot(p[i]-P.x,p[i+1]-P.y)<=tol) return {type:'vert',arr:p,i}; }
    return null;
  }
  function edgeAt(P){
    const it=item(); if(!it || !isPoly(sel.kind)) return null; const p=polyArr(sel.kind,it); if(!p||p.length<4) return null; const tol=8/cam.zoom;
    for(let i=0;i<p.length;i+=2){ const j=(i+2)%p.length; if(segD(P.x,P.y,p[i],p[i+1],p[j],p[j+1])<=tol) return {arr:p,i:j}; }
    return null;
  }
  // a click while placing a new record or choosing a point from the inspector
  function downPlace(P,e){
    lastP=P;
    if(pickPt){ const it=adapter(pickPt.which==='sel'?null:pickPt.which); if(it){ it.undo(); const p=R(P); it.set(pickPt.kx,p.x); it.set(pickPt.ky,p.y); } pickPt=null; banner(); AREA.renderPanel(); markDirty(); return true; }
    if(cellMode) return cellDown(P,e);
    if(!place) return false;
    const K=KIND[place.kind];
    if(K.add==='pt'){ addRecord(place.kind, R(P)); if(!e.shiftKey){ place=null; banner(); } return true; }
    const n=place.pts.length, p=R(P);
    if(n>=6 && Math.hypot(place.pts[0]-P.x,place.pts[1]-P.y)<=10/cam.zoom){ closePlace(); return true; }
    if(n>=2 && Math.hypot(place.pts[n-2]-P.x,place.pts[n-1]-P.y)<=4/cam.zoom) return true;      // 2nd click of a double-click
    place.pts.push(p.x,p.y); banner(); markDirty(); return true;
  }
  function closePlace(){ if(!place) return; const pts=place.pts; const k=place.kind; place=null; banner(); if(pts && pts.length>=6) addRecord(k,null,pts); else markDirty(); }
  // drag a vertex or a point of the selection; Shift+click on an edge adds a vertex, Alt+click on a vertex removes it
  function downHandle(P,e){
    lastP=P; const it=item(); if(!it) return false;
    const h=handleAt(P);
    if(h && h.type==='vert' && e.altKey){ const p=h.arr; if(p.length>6){ pushUndo(); p.splice(h.i,2); fixBox(sel.kind,it); AREA.renderPanel(); markDirty(); } else toast(T('Un contorno necesita al menos 3 puntos','An outline needs at least 3 points'),true); return true; }
    if(!h && e.shiftKey){ const ed=edgeAt(P); if(ed){ pushUndo(); const p=R(P); ed.arr.splice(ed.i===0?ed.arr.length:ed.i,0,p.x,p.y); fixBox(sel.kind,it);
      drag={type:'vert',arr:ed.arr,i:ed.i===0?ed.arr.length-2:ed.i,it}; markDirty(); return true; } }
    if(!h) return false;
    pushUndo(); drag={...h, it}; return true;
  }
  function pickList(P){
    const ie=I(); if(!ie) return null; const tol=9/cam.zoom, near=(x,y)=>Math.hypot(x-P.x,y-P.y)<=tol;
    const tryL=(k,fn)=>{ if(!SHOW[k]) return null; const L=ie[k]; for(let i=L.length-1;i>=0;i--) if(fn(L[i])) return {kind:k,i}; return null; };
    return tryL('actors',a=>near(a.x,a.y)) || tryL('anims',a=>near(a.x,a.y)) || tryL('spawns',a=>near(a.x,a.y)) || tryL('notes',a=>near(a.x,a.y)) || tryL('traps',a=>near(a.x,a.y)) || tryL('ambients',a=>near(a.x,a.y))
      || tryL('containers',o=>o.pts.length>=6? ptIn(o.pts,P.x,P.y) : near(o.x,o.y)) || tryL('doors',d=>ptIn(d.closed,P.x,P.y) || ptIn(d.open,P.x,P.y))
      || tryL('infos',r=>ptIn(r.pts,P.x,P.y)) || tryL('triggers',r=>ptIn(r.pts,P.x,P.y));
  }
  function downPick(P,e){
    lastP=P; const h=pickList(P); if(!h){ sel=null; return false; }
    const same= sel && sel.kind===h.kind && sel.i===h.i;
    sel=h; tab='obj'; if(!same && h.kind==='doors') doorEdit= (item().flags&1)? 'open' : 'closed';
    const it=item();
    if(h.kind!=='doors'){ pushUndo(); drag={type:'move', it, start:{x:P.x,y:P.y}, orig:JSON.parse(JSON.stringify(it)), moved:false}; }
    return true;
  }
  function move(P,e){
    lastP=P;
    if(place||pickPt||cellMode){ if(drag && drag.type==='cells') paintCell(P); markDirty(); return !!drag || !!cellMode; }
    if(!drag) return false;
    const it=drag.it, p=R(P);
    if(drag.type==='vert'){ drag.arr[drag.i]=p.x; drag.arr[drag.i+1]=p.y; fixBox(sel.kind,it); }
    else if(drag.type==='cells'){ paintCell(P); }
    else if(drag.type==='trect'){ const c=cellAt(P); tsel.x1=c.x; tsel.y1=c.y; }
    else if(drag.type==='pt'){ it[drag.kx]=p.x; it[drag.ky]=p.y; }
    else if(drag.type==='radius'){ it.radius=Math.max(1,Math.round(Math.hypot(P.x-it.x,P.y-it.y))); }
    else if(drag.type==='move'){ const dx=Math.round(P.x-drag.start.x), dy=Math.round(P.y-drag.start.y); if(dx||dy) drag.moved=true; shiftRecord(sel.kind,it,drag.orig,dx,dy); }
    return true;
  }
  function up(){ if(!drag) return false; const d=drag; drag=null; if(d.type==='move' && !d.moved) state.undo.pop(); if(d.type==='cells' && d.tiles) tilesChanged(); AREA.renderPanel(); markDirty(); return true; }
  function dbl(){ if(place && place.pts) closePlace(); }
  // move a whole record by dx,dy from its original copy
  function shiftRecord(k,it,o,dx,dy){
    const mv=(kx,ky)=>{ if(o[kx]==null) return; it[kx]=Math.max(0,o[kx]+dx); it[ky]=Math.max(0,o[ky]+dy); };
    const mvPts=key=>{ if(!o[key]) return; it[key]=o[key].map((v,i)=>Math.max(0,v+(i%2?dy:dx))); };
    if(k==='actors'){ mv('x','y'); if(o.dx===o.x && o.dy===o.y) mv('dx','dy'); }
    else if(k==='triggers'||k==='infos'){ mvPts('pts'); if(nz(o.useX,o.useY)) mv('useX','useY'); if(nz(o.launchX,o.launchY)) mv('launchX','launchY'); fixBox(k,it); }
    else if(k==='containers'){ mvPts('pts'); mv('x','y'); if(nz(o.launchX,o.launchY)) mv('launchX','launchY'); fixBox(k,it); }
    else mv('x','y');
  }
  function fixBox(k,it){ if(k==='doors'){ it.boxOpen=bbox(it.open||[]); it.boxClosed=bbox(it.closed||[]); } else if(it.pts) it.box=bbox(it.pts); }

  /* ================================================================ 7) add / remove / duplicate / copy-paste */
  let pending=null;   // a polygon drawn for a record type that needs it
  function startPlace(k){
    if(k==='entr'||k==='travel'||k==='wall'){ place=null; AREA.setTool(k); banner(); return; }
    if(!KIND[k] || !KIND[k].add){ toast(T('Las puertas nuevas llegarán con la edición del WED (fase 3)','New doors come with WED editing (phase 3)'),true); return; }
    AREA.setTool('select'); SHOW[k]=true; pickPt=null; place={kind:k, pts: KIND[k].add==='poly'? [] : null}; banner(); markDirty();
  }
  function defaults(k,p,pts){
    const n=I()[k].length+1, c=pts? cen(pts).map(Math.round) : [p.x,p.y];
    const trap={trapDetect:0,trapRemove:0,trapped:0,trapDetected:0,launchX:0,launchY:0};
    switch(k){
      case 'actors': return {name:T('Criatura ','Creature ')+n, x:p.x, y:p.y, dx:p.x, dy:p.y, flags:1, spawned:0, anim:0, orient:0, removal:U32, moveDist:0, moveDistObj:0, schedule:U32, talked:0, dialog:'',
        scrOverride:'', scrGeneral:'', scrClass:'', scrRace:'', scrDefault:'', scrSpecific:'', cre:'', creOff:0, creSize:0, creData:null};
      case 'triggers': case 'infos': return {name:(k==='triggers'?'Trigger':'Info')+String(n).padStart(2,'0'), type:k==='triggers'?0:1, box:bbox(pts), pts, trigger:0, cursor:k==='triggers'?0:22, dest:'', entrance:'', flags:0,
        info:U32, ...trap, key:'', script:'', useX:0, useY:0, sound:''};
      case 'containers': return {name:T('Contenedor ','Container ')+n, x:c[0], y:c[1], type:2, lock:0, flags:0, ...trap, box:bbox(pts), items:[], trapScript:'', pts, range:0, owner:'', key:'', breakDiff:0, lockText:U32};
      case 'anims': return {name:'Anim'+String(n).padStart(2,'0'), x:p.x, y:p.y, schedule:U32, bam:'', seq:0, frame:0, flags:0x1043, height:0, trans:0, startRange:0, loopChance:0, skip:0, palette:''};
      case 'ambients': return {name:T('Sonido ','Sound ')+n, x:p.x, y:p.y, radius:200, height:0, pitchVar:0, volVar:0, volume:100, sounds:[], nSounds:0, interval:0, intervalVar:0, schedule:U32, flags:3};
      case 'spawns': return {name:T('Aparición ','Spawn ')+n, x:p.x, y:p.y, cres:[], count:1, base:1, freq:6, method:1, removal:1000, moveDist:1000, moveDistObj:1000, max:1, active:1, schedule:U32, dayProb:100, nightProb:100};
      case 'notes': return {x:p.x, y:p.y, text:U32, where:1, color:0, text_new:T('Nota nueva','New note')};
      case 'traps': return {pro:'', ticks:0, x:p.x, y:p.y, z:0, target:0, party:0};
    }
    return null;
  }
  function addRecord(k,p,pts){
    const o=defaults(k,p,pts); if(!o) return; pushUndo(); I()[k].push(o); sel={kind:k,i:I()[k].length-1}; tab='obj'; AREA.setSel(null);
    toast(`${KIND[k].icon} ${kname(k)}: ${T('añadido','added')}`); AREA.renderPanel(); markDirty();
  }
  function removeSel(){
    const it=item(); if(!it) return false;
    pushUndo();
    if(sel.kind==='doors'){ const di=wedIdx(it), ie=I(); if(di>=0 && !ie.doors.some((d,i)=>i!==sel.i && wedIdx(d)===di)) dropWedDoor(di); }
    I()[sel.kind].splice(sel.i,1); sel=null; syncDoorTiles(); AREA.renderPanel(); markDirty(); return true;
  }
  function cloneRec(o){ const c=JSON.parse(JSON.stringify(o)); return c; }
  function duplicate(){
    const it=item(); if(!it) return; if(sel.kind==='doors'){ removeSel(); return; }
    pushUndo(); const c=cloneRec(it); shiftRecord(sel.kind,c,cloneRec(it),24,24); if(c.name) c.name=(c.name+' 2').slice(0,32);
    I()[sel.kind].push(c); sel={kind:sel.kind,i:I()[sel.kind].length-1}; AREA.renderPanel(); markDirty();
  }
  function copy(){ const it=item(); if(!it || sel.kind==='doors') return false; clip={kind:sel.kind, o:cloneRec(it)}; toast('📋 '+T('Copiado','Copied')+': '+(it.name||kname(sel.kind))); return true; }
  function paste(){
    if(!clip) return false; const c=cloneRec(clip.o), [ax,ay]=anchor(clip.kind,c), to=lastP? R(lastP) : {x:ax+24,y:ay+24};
    pushUndo(); shiftRecord(clip.kind,c,cloneRec(c),Math.round(to.x-ax),Math.round(to.y-ay)); I()[clip.kind].push(c); sel={kind:clip.kind,i:I()[clip.kind].length-1}; tab='obj'; AREA.renderPanel(); markDirty(); return true;
  }
  function nudge(dx,dy){
    const it=item(); if(!it || sel.kind==='doors') return; const now=performance.now(); if(now-nudgeT>800) pushUndo(); nudgeT=now;
    shiftRecord(sel.kind,it,cloneRec(it),dx,dy); AREA.renderPanel(); markDirty();
  }
  function key(e){
    const k=e.key, ctrl=e.ctrlKey||e.metaKey;
    if(k==='Escape'){ if(place||pickPt||cellMode){ place=null; pickPt=null; cellMode=null; banner(); AREA.renderPanel(); markDirty(); return true; }
      if(tsel && AREA.tool==='tile'){ tsel=null; AREA.renderPanel(); markDirty(); return true; } if(sel){ sel=null; AREA.renderPanel(); markDirty(); return true; } return false; }
    if(place && place.pts){ if(k==='Enter'){ closePlace(); return true; } if(k==='Backspace'){ place.pts.length=Math.max(0,place.pts.length-2); banner(); markDirty(); return true; } }
    if(ctrl && k.toLowerCase()==='d'){ duplicate(); return true; }
    if(ctrl && k.toLowerCase()==='c') return copy();
    if(ctrl && k.toLowerCase()==='v') return paste();
    if(!item()) return false;
    if(k==='Delete'||k==='Backspace') return removeSel();
    const st=e.shiftKey?10:1;
    if(k==='ArrowLeft'){ nudge(-st,0); return true; } if(k==='ArrowRight'){ nudge(st,0); return true; }
    if(k==='ArrowUp'){ nudge(0,-st); return true; } if(k==='ArrowDown'){ nudge(0,st); return true; }
    return false;
  }
  // hint over the map while placing / picking
  function banner(){
    let b=$('ieaBanner'); if(!b){ b=document.createElement('div'); b.id='ieaBanner'; b.className='iea-banner'; stage.appendChild(b); }
    let s='';
    if(cellMode) s= cellMode.type==='eyedrop' ? `💧 ${T('Haz clic en la celda cuyo tile quieres copiar','Click the cell whose tile you want to copy')} · Esc ${T('cancela','cancels')}`
      : cellMode.type==='door' ? `🧩 <b>${esc(cellMode.name)}</b>: ${T('clic o arrastra sobre los tiles para ponerlos o quitarlos de la puerta','click or drag over tiles to add them to / remove them from the door')} · Esc ${T('termina','finishes')}`
      : `🚧 <b>${esc(cellMode.name)}</b> (${cellMode.type==='impClosed'?T('cerrada','closed'):T('abierta','open')}): ${T('clic o arrastra sobre las celdas que bloquea','click or drag over the cells it blocks')} · Esc ${T('termina','finishes')}`;
    else if(pickPt) s=`🎯 ${T('Haz clic en el mapa para elegir','Click the map to choose')}: <b>${esc(L2(pickPt.l))}</b> · Esc ${T('cancela','cancels')}`;
    else if(place){ const K=KIND[place.kind];
      s= K.add==='pt' ? `${K.icon} ${T('Haz clic en el mapa para colocar','Click the map to place')}: <b>${esc(kname(place.kind))}</b> · ${T('Mayús+clic coloca varios','Shift+click places several')} · Esc ${T('cancela','cancels')}`
        : `${K.icon} <b>${esc(kname(place.kind))}</b>: ${T('haz clic para cada esquina','click each corner')} (${place.pts.length/2}) · ${T('doble clic o Intro termina','double-click or Enter finishes')} · ${T('Retroceso quita la última','Backspace removes the last')} · Esc ${T('cancela','cancels')}`; }
    b.innerHTML=s; b.style.display=s?'block':'none';
  }

  /* ================================================================ 7b) tiles, WED doors and the cells a door blocks (phase 3) */
  const cellAt=P=>{ const L=TL(); return {x:Math.max(0,Math.min((L?L.w:1)-1,Math.floor(P.x/64))), y:Math.max(0,Math.min((L?L.h:1)-1,Math.floor(P.y/64)))}; };
  const selRect=()=> tsel? {x0:Math.min(tsel.x0,tsel.x1), y0:Math.min(tsel.y0,tsel.y1), x1:Math.max(tsel.x0,tsel.x1), y1:Math.max(tsel.y0,tsel.y1)} : null;
  function selCells(){ const L=TL(), r=selRect(); if(!L||!r) return []; const out=[]; for(let y=r.y0;y<=r.y1;y++) for(let x=r.x0;x<=r.x1;x++) out.push(y*L.w+x); return out; }
  const doorCells=di=>{ const L=TL(), out=[]; if(L) for(let i=0;i<L.door.length;i++) if(L.door[i]===di) out.push(i); return out; };
  const tilesChanged=()=>{ const L=TL(); if(L){ IETILES.changed(L); compositeTerrain(); renderMinimap(); } };
  function tileDown(P,e){
    const c=cellAt(P); sel=null; tab='obj';
    if(e.shiftKey && tsel){ tsel.x1=c.x; tsel.y1=c.y; } else tsel={x0:c.x,y0:c.y,x1:c.x,y1:c.y};
    drag={type:'trect'}; if(AREA.selInfo()) AREA.setSel(null); markDirty();
  }
  // clicks in a map mode: tile eyedropper, door tiles, blocked cells
  function cellDown(P,e){
    const L=TL(), ie=I(); if(!L||!ie) return false;
    if(cellMode.type==='eyedrop'){ const c=cellAt(P), ti=L.prim[c.y*L.w+c.x]; cellMode=null; banner(); if(selCells().length){ pushUndo(); for(const i of selCells()) L.prim[i]=ti; tilesChanged(); } AREA.renderPanel(); markDirty(); return true; }
    pushUndo();
    if(cellMode.type==='door'){ const c=cellAt(P), i=c.y*L.w+c.x; drag={type:'cells', add:L.door[i]!==cellMode.di}; }
    else { const d=ie.doors[cellMode.i], sx=Math.floor(P.x/16), sy=Math.floor(P.y/12), L2=d[cellMode.type]||[]; let has=false; for(let k=0;k<L2.length;k+=2) if(L2[k]===sx&&L2[k+1]===sy) has=true; drag={type:'cells', add:!has}; }
    paintCell(P); return true;
  }
  function paintCell(P){
    const L=TL(), ie=I(); if(!L||!ie||!cellMode||!drag) return;
    if(cellMode.type==='door'){ const c=cellAt(P), i=c.y*L.w+c.x; if(drag.add) L.door[i]=cellMode.di; else if(L.door[i]===cellMode.di) L.door[i]=-1; drag.tiles=true; }
    else { const d=ie.doors[cellMode.i], sx=Math.floor(P.x/16), sy=Math.floor(P.y/12); if(!d[cellMode.type]) d[cellMode.type]=[]; const A=d[cellMode.type];
      let at=-1; for(let k=0;k<A.length;k+=2) if(A[k]===sx&&A[k+1]===sy) at=k;
      if(drag.add && at<0) A.push(sx,sy); else if(!drag.add && at>=0) A.splice(at,2); }
    markDirty();
  }
  function cellsIn(pts){ if(!pts||pts.length<6) return []; const [x0,y0,x1,y1]=bbox(pts), out=[];
    for(let sy=Math.floor(y0/12); sy<=Math.floor(y1/12); sy++) for(let sx=Math.floor(x0/16); sx<=Math.floor(x1/16); sx++) if(ptIn(pts, sx*16+8, sy*12+6)) out.push(sx,sy); return out; }
  function dropWedDoor(di){ const L=TL(), ie=I();
    if(L){ for(let i=0;i<L.door.length;i++){ if(L.door[i]===di) L.door[i]=-1; else if(L.door[i]>di) L.door[i]--; } L.doors.splice(di,1); IETILES.changed(L); }
    ie.wedDoors.splice(di,1); if(L){ compositeTerrain(); renderMinimap(); } }
  function ensureWedDoor(d){ let di=wedIdx(d); if(di>=0) return di; const ie=I(), L=TL(); const name=resv(d.id)||resv(d.name)||'DOOR';
    d.id=name; ie.wedDoors.push({name, closedDefault:true, open:[], closed:[]}); if(L) L.doors.push({name, closedIndex:1, open:!!(d.flags&1)}); return ie.wedDoors.length-1; }
  function renameDoor(d,v){ const name=resv(v); if(!name) return; const ie=I(), L=TL(), di=wedIdx(d), old=String(d.id).toUpperCase();
    if(di>=0){ ie.wedDoors[di].name=name; if(L&&L.doors[di]) L.doors[di].name=name; }
    for(const o of ie.doors) if(String(o.id).toUpperCase()===old) o.id=name; }
  function newDoorName(){ const ie=I(), used=new Set([...(ie.wedDoors||[]).map(w=>String(w.name).toUpperCase()), ...ie.doors.map(d=>String(d.id).toUpperCase())]);
    const base='DR'+String(ie.res).replace(/[^0-9A-Z]/gi,'').slice(-4).toUpperCase(); for(let n=1;n<100;n++){ const nm=(base+String(n).padStart(2,'0')).slice(0,8); if(!used.has(nm)) return nm; }
    for(let n=1;;n++){ const nm='DOOR'+String(n).padStart(4,'0'); if(!used.has(nm)) return nm; } }
  function createDoorFromTiles(){
    const L=TL(), ie=I(), cells=selCells(), r=selRect(); if(!L||!cells.length) return;
    pushUndo(); const name=newDoorName(), di=ie.wedDoors.length;
    ie.wedDoors.push({name, closedDefault:true, open:[], closed:[]}); L.doors.push({name, closedIndex:1, open:false});
    for(const c of cells) L.door[c]=di;
    const x0=r.x0*64, y0=r.y0*64, x1=(r.x1+1)*64, y1=(r.y1+1)*64, closed=[x0,y0,x1,y0,x1,y1,x0,y1], cx=Math.round((x0+x1)/2), by=Math.min(mapPxH(state.map)-1,y1+24);
    ie.doors.push({name:'Door'+name.slice(-4), id:name, flags:0, open:[], closed, boxOpen:[0,0,0,0], boxClosed:bbox(closed), impOpen:[], impClosed:cellsIn(closed), hp:0, ac:0, sndOpen:'', sndClose:'', cursor:30,
      trapDetect:0, trapRemove:0, trapped:0, trapDetected:0, launchX:0, launchY:0, key:'', script:'', secret:0, lock:0, p1x:cx-24, p1y:by, p2x:cx+24, p2y:by, lockText:U32, travel:'', speaker:U32, dialog:''});
    sel={kind:'doors', i:ie.doors.length-1}; doorEdit='closed'; tsel=null; tab='obj'; SHOW.doors=true; AREA.setTool('select'); tilesChanged();
    toast('🚪 '+T('Puerta creada: ','Door created: ')+name+' · '+T('ahora dale el dibujo de la otra posición','now give it the picture of the other position')); AREA.renderPanel(); markDirty();
  }
  // a picture → new 64×64 tiles over a cell rectangle; mode 'prim' (normal) or 'alt' (other door position); only the given cells change
  let imgInput=null;
  function pickImage(cb){
    if(!imgInput){ imgInput=document.createElement('input'); imgInput.type='file'; imgInput.accept='image/*'; imgInput.style.display='none'; document.body.appendChild(imgInput); }
    imgInput.onchange=()=>{ const f=imgInput.files[0]; imgInput.value=''; if(!f) return; const u=URL.createObjectURL(f), im=new Image(); im.onload=()=>{ cb(im); URL.revokeObjectURL(u); }; im.onerror=()=>toast(T('⚠ No se pudo leer la imagen','⚠ Could not read the picture'),true); im.src=u; };
    imgInput.click();
  }
  function importTiles(im, rect, cells, mode){
    const L=TL(); if(!L) return; const W=(rect.x1-rect.x0+1)*64, H=(rect.y1-rect.y0+1)*64;
    const big=document.createElement('canvas'); big.width=W; big.height=H; big.getContext('2d').drawImage(im,0,0,W,H);
    pushUndo(); let n=0;
    for(const i of cells){ const x=i%L.w, y=(i/L.w)|0; if(x<rect.x0||x>rect.x1||y<rect.y0||y>rect.y1) continue;
      const t=document.createElement('canvas'); t.width=t.height=64; t.getContext('2d').drawImage(big,(x-rect.x0)*64,(y-rect.y0)*64,64,64,0,0,64,64);
      const ti=IETILES.addExtra(L,t); if(mode==='alt') L.alt[i]=ti; else L.prim[i]=ti; n++; }
    tilesChanged(); AREA.renderPanel(); markDirty();
    const fit= im.width===W && im.height===H; toast(`🖼 ${n} ${T('tiles nuevos','new tiles')}${fit?'':T(` · la imagen (${im.width}×${im.height}) se ajustó a ${W}×${H}`,` · the picture (${im.width}×${im.height}) was fitted to ${W}×${H}`)}`, !fit);
  }
  function tileBrowser(onPick){
    const L=TL(); if(!L||!L._ts) return; const N=IETILES.tileCount(L), PER=96; let page=0;
    const body=mdlModal('🧩 '+T('Elegir un tile del tileset','Choose a tile from the tileset'), `<div class="iex-pt" style="margin-bottom:12px"><button class="iex-btn" id="tbPrev">◀</button><span id="tbInfo" style="min-width:150px;text-align:center"></span><button class="iex-btn" id="tbNext">▶</button>
      <span style="margin-left:14px">${T('Ir al nº','Go to #')}</span><input class="iex-in num" id="tbGo" type="number" min="0" max="${N-1}" style="max-width:110px"></div><div class="iex-tgrid" id="tbGrid"></div>`);
    const grid=body.querySelector('#tbGrid');
    const draw=()=>{ const a=page*PER, b=Math.min(N,a+PER); body.querySelector('#tbInfo').textContent=`${a} – ${b-1}  /  ${N}`;
      grid.innerHTML=''; for(let i=a;i<b;i++){ const bt=document.createElement('button'); bt.innerHTML=`<canvas width="64" height="64"></canvas><span>${i}${i>=L.baseN?' ✚':''}</span>`; bt.onclick=()=>{ $('mdlToolModal').classList.remove('show'); onPick(i); }; grid.appendChild(bt);
        IETILES.tileCanvas(L,i).then(c=>{ bt.querySelector('canvas').getContext('2d').drawImage(c,0,0); }); } };
    body.querySelector('#tbPrev').onclick=()=>{ if(page>0){ page--; draw(); } }; body.querySelector('#tbNext').onclick=()=>{ if((page+1)*PER<N){ page++; draw(); } };
    body.querySelector('#tbGo').onchange=e=>{ const v=Math.max(0,Math.min(N-1,+e.target.value||0)); page=Math.floor(v/PER); draw(); };
    draw();
  }
  // drawing: the tile grid (tiles tool / door tiles mode) and a selected door's tiles, WED walls and blocked cells
  function drawTileLayer(c){
    const L=TL(); if(!L) return; const showT= AREA.tool==='tile' || (cellMode && (cellMode.type==='door'||cellMode.type==='eyedrop'));
    if(!showT) return;
    const z=cam.zoom, S=64*z, tx0=Math.max(0,Math.floor(cam.x/64)), ty0=Math.max(0,Math.floor(cam.y/64)), tx1=Math.min(L.w-1,Math.floor((cam.x+cv.clientWidth/z)/64)), ty1=Math.min(L.h-1,Math.floor((cam.y+cv.clientHeight/z)/64));
    c.save();
    for(let y=ty0;y<=ty1;y++) for(let x=tx0;x<=tx1;x++){ const i=y*L.w+x, X=w2sX(x*64), Y=w2sY(y*64);
      if(L.door[i]>=0){ c.fillStyle= cellMode&&cellMode.type==='door'&&L.door[i]===cellMode.di ? 'rgba(255,162,58,.42)' : 'rgba(255,162,58,.16)'; c.fillRect(X,Y,S,S); }
      if(L.wmask[i]){ c.fillStyle='rgba(70,140,255,.22)'; c.fillRect(X,Y,S,S); } }
    if(S>=10){ c.strokeStyle='rgba(255,255,255,.14)'; c.lineWidth=1; c.beginPath();
      for(let x=tx0;x<=tx1+1;x++){ const X=Math.round(w2sX(x*64))+.5; c.moveTo(X,w2sY(ty0*64)); c.lineTo(X,w2sY((ty1+1)*64)); }
      for(let y=ty0;y<=ty1+1;y++){ const Y=Math.round(w2sY(y*64))+.5; c.moveTo(w2sX(tx0*64),Y); c.lineTo(w2sX((tx1+1)*64),Y); } c.stroke(); }
    const r=selRect(); if(r && AREA.tool==='tile'){ const X=w2sX(r.x0*64), Y=w2sY(r.y0*64), Wd=(r.x1-r.x0+1)*S, Hd=(r.y1-r.y0+1)*S; c.fillStyle='rgba(232,181,75,.14)'; c.fillRect(X,Y,Wd,Hd); c.strokeStyle='#e8b54b'; c.lineWidth=2; c.strokeRect(X,Y,Wd,Hd); }
    c.restore();
  }
  function drawDoorExtras(c,d){
    const L=TL(), di=wedIdx(d), W=di>=0? I().wedDoors[di] : null, z=cam.zoom;
    c.save();
    if(L && di>=0){ c.setLineDash([4,3]); c.strokeStyle='rgba(255,162,58,.9)'; c.lineWidth=1.2; for(let i=0;i<L.door.length;i++) if(L.door[i]===di){ const x=i%L.w, y=(i/L.w)|0; c.strokeRect(w2sX(x*64)+.5,w2sY(y*64)+.5,64*z-1,64*z-1); } c.setLineDash([]); }
    if(W) for(const [k,col] of [['open','#8af0a0'],['closed','#ffe07a']]) W[k].forEach((p,j)=>{ const ed=doorEdit==='w'+k[0]+':'+j; if(!p.pts||p.pts.length<6) return; c.beginPath();
      for(let i=0;i<p.pts.length;i+=2){ const X=w2sX(p.pts[i]),Y=w2sY(p.pts[i+1]); if(i) c.lineTo(X,Y); else c.moveTo(X,Y); } c.closePath(); c.setLineDash(ed?[]:[6,4]); c.strokeStyle=col; c.lineWidth=ed?2.4:1.2; c.stroke(); c.setLineDash([]); });
    for(const [k,col] of [['impClosed','rgba(255,70,70,.55)'],['impOpen','rgba(80,230,120,.55)']]){ const A=d[k]||[]; c.fillStyle=col; for(let i=0;i<A.length;i+=2) c.fillRect(w2sX(A[i]*16)+1,w2sY(A[i+1]*12)+1,16*z-2,12*z-2); }
    c.restore();
  }
  function tileInspector(){
    const L=TL(), r=selRect(), cells=selCells(); if(!L) return '';
    if(!r) return `<div class="iex-empty">🧩 ${T('Haz clic en un tile del mapa o arrastra para elegir varios (Mayús+clic amplía).','Click a tile on the map or drag to choose several (Shift+click extends).')}</div>
      <div class="iex-hint">${T('Con los tiles puedes: cambiar el dibujo de una celda por otro tile del tileset, importar una imagen como tiles nuevos, poner agua debajo y crear puertas nuevas.','With tiles you can: change a cell\'s picture to another tile of the tileset, import a picture as new tiles, put water under them and create new doors.')}</div>`;
    const one=cells.length===1, i0=cells[0], N=IETILES.tileCount(L), di=L.door[i0], ie=I();
    const ov=(L.subs||[]).map((s,k)=>s? [k+1,s.tis] : null).filter(Boolean);
    let h=`<div class="iex-head"><div class="iex-title">🧩 ${one? T('Tile ','Tile ')+`${r.x0}, ${r.y0}` : `${cells.length} tiles`}</div><div class="iex-sub">${T('Celdas','Cells')} ${r.x0},${r.y0} → ${r.x1},${r.y1} · ${T('tileset','tileset')} ${esc(L.tis)} · ${N} tiles${L.extra&&L.extra.length?` (${L.extra.length} ${T('nuevos','new')})`:''}</div></div>`;
    h+=`<div class="iex-card plain">`;
    if(one) h+=`<div class="iex-thumbs"><figure><canvas class="iex-thumb" data-thumb="${L.prim[i0]}" width="64" height="64"></canvas><figcaption>${T('Normal','Normal')}</figcaption></figure>
        <figure><canvas class="iex-thumb" data-thumb="${L.alt[i0]}" width="64" height="64"></canvas><figcaption>${T('Alternativo (puerta)','Alternative (door)')}</figcaption></figure></div>`;
    h+=`<div class="iex-row"><label>${one?T('Tile normal nº','Normal tile #'):T('Poner en todos el tile nº','Set every cell to tile #')}</label><div class="iex-val"><div class="iex-pt"><input class="iex-in num" type="number" id="ietPrim" min="0" max="${N-1}" value="${one?L.prim[i0]:''}" placeholder="0 – ${N-1}"><button class="iex-btn icon" id="ietBrowse" title="${T('Elegir del tileset','Choose from the tileset')}">📚</button><button class="iex-btn icon" id="ietEyedrop" title="${T('Copiar el tile de otra celda','Copy the tile of another cell')}">💧</button></div></div></div>
      <div class="iex-row"><label>${T('Tile alternativo nº (−1 = ninguno)','Alternative tile # (−1 = none)')}</label><div class="iex-val"><div class="iex-pt"><input class="iex-in num" type="number" id="ietAlt" min="-1" max="${N-1}" value="${one?L.alt[i0]:''}" placeholder="−1"><button class="iex-btn icon" id="ietBrowseAlt" title="${T('Elegir del tileset','Choose from the tileset')}">📚</button></div></div></div>`;
    if(one) h+=`<div class="iex-row"><label>${T('Puerta','Door')}</label><div class="iex-val"><span class="iex-ro">${di>=0? esc(L.doors[di]? L.doors[di].name : '#'+di) : '—'}</span></div></div>`;
    if(ov.length) h+=`<div class="iex-block"><div class="iex-lab">💧 ${T('Agua / lava debajo (solo se ve donde el tile es transparente)','Water / lava under it (shows only where the tile is transparent)')}</div><div class="iex-flags one">${ov.map(([k,tis])=>{ const all=cells.every(i=>L.wmask[i]&(1<<k)), some=cells.some(i=>L.wmask[i]&(1<<k));
      return `<label class="iex-check"><input type="checkbox" data-wbit="${k}" ${all?'checked':''} ${!all&&some?'data-mixed="1"':''}> ${esc(tis)} (${T('capa','layer')} ${k})</label>`; }).join('')}</div></div>`;
    h+=`</div><div class="iex-card plain"><div class="iex-lab">${T('Acciones','Actions')}</div><div class="iex-btns col">
      <button class="iex-btn" id="ietImport">🖼 ${T('Importar imagen como tiles normales…','Import a picture as normal tiles…')}</button>
      <button class="iex-btn" id="ietImportAlt">🖼 ${T('Importar imagen como tiles alternativos (puerta)…','Import a picture as alternative tiles (door)…')}</button>
      <button class="iex-btn" id="ietNoAlt">✕ ${T('Quitar los tiles alternativos','Remove the alternative tiles')}</button>
      <button class="iex-btn" id="ietMakeDoor">🚪 ${T('Crear una puerta con estos tiles','Create a door with these tiles')}</button></div>
      <div class="iex-hint" style="margin-top:10px">${T(`La imagen se reparte en tiles de 64×64. Tamaño ideal: ${(r.x1-r.x0+1)*64}×${(r.y1-r.y0+1)*64} px (si no, se ajusta).`,`The picture is cut into 64×64 tiles. Best size: ${(r.x1-r.x0+1)*64}×${(r.y1-r.y0+1)*64} px (otherwise it is fitted).`)}</div></div>`;
    return h;
  }
  function doorWedCards(d){
    const ie=I(), L=TL(), di=wedIdx(d), W=di>=0? ie.wedDoors[di] : null;
    const id1='doors:wed', o1=GOPEN[id1]!=null?GOPEN[id1]:true;
    let h=`<details class="iex-card" data-g="${id1}" ${o1?'open':''}><summary>🧩 ${T('Tiles de la puerta (WED)','Door tiles (WED)')}</summary>`;
    if(!W) h+=`<div class="iex-hint warn">${T('Esta puerta no tiene tiles en el WED todavía.','This door has no tiles in the WED yet.')}</div><div class="iex-btns"><button class="iex-btn" id="idwTiles">🧩 ${T('Elegir sus tiles en el mapa','Choose its tiles on the map')}</button></div>`;
    else { const cells=doorCells(di), nAlt=cells.filter(i=>L.alt[i]>=0).length, D=L.doors[di]||{closedIndex:1};
      h+=`<div class="iex-row"><label>${T('Nombre en el WED','Name in the WED')}</label><div class="iex-val"><input class="iex-in mono" type="text" maxlength="8" id="idwName" value="${esc(W.name)}" spellcheck="false"></div></div>
        <div class="iex-row"><label>${T('Los tiles normales enseñan la puerta','The normal tiles show the door')}</label><div class="iex-val"><select class="iex-in" id="idwPrim"><option value="1" ${D.closedIndex===1?'selected':''}>${T('Abierta','Open')}</option><option value="0" ${D.closedIndex===0?'selected':''}>${T('Cerrada','Closed')}</option></select></div></div>
        <div class="iex-hint">${D.closedIndex===1? T('Los tiles alternativos son la puerta cerrada.','The alternative tiles are the closed door.') : T('Los tiles alternativos son la puerta abierta.','The alternative tiles are the open door.')}</div>
        <div class="iex-row"><label>${T('Tiles','Tiles')}</label><div class="iex-val"><span class="iex-ro">${cells.length} · ${nAlt} ${T('con dibujo alternativo','with an alternative picture')}</span></div></div>
        <div class="iex-btns col"><button class="iex-btn ${cellMode&&cellMode.type==='door'?'on':''}" id="idwTiles">🧩 ${cellMode&&cellMode.type==='door'? T('Terminar de elegir tiles','Finish choosing tiles') : T('Elegir sus tiles en el mapa','Choose its tiles on the map')}</button>
          <button class="iex-btn" id="idwImport" ${cells.length?'':'disabled'}>🖼 ${T('Importar el dibujo de la otra posición…','Import the picture of the other position…')}</button>
          <button class="iex-btn" id="idwNoAlt" ${nAlt?'':'disabled'}>✕ ${T('Quitar los dibujos alternativos','Remove the alternative pictures')}</button></div>`; }
    h+=`</details>`;
    if(W){ const id2='doors:walls', o2=GOPEN[id2]!=null?GOPEN[id2]:false;
      h+=`<details class="iex-card" data-g="${id2}" ${o2?'open':''}><summary>🧱 ${T('Muros de la puerta (WED)','Door walls (WED)')} <i>${W.open.length+W.closed.length}</i></summary>
        <div class="iex-hint">${T('Tapan a las criaturas que pasan detrás de la puerta abierta o cerrada.','They hide creatures walking behind the open or closed door.')}</div>`;
      for(const [k,lab] of [['closed',T('Cerrada','Closed')],['open',T('Abierta','Open')]]) W[k].forEach((p,j)=>{ const key='w'+k[0]+':'+j;
        h+=`<div class="iex-li ${doorEdit===key?'on':''}"><span>${lab} · ${T('muro','wall')} ${j+1}</span><em>${(p.pts||[]).length/2} ${T('puntos','points')}</em><button class="iex-btn small" data-wedit="${key}">✏</button><button class="iex-btn small" data-wdel="${key}">✕</button></div>`; });
      h+=`<div class="iex-btns"><button class="iex-btn" data-wadd="closed">➕ ${T('Muro (cerrada)','Wall (closed)')}</button><button class="iex-btn" data-wadd="open">➕ ${T('Muro (abierta)','Wall (open)')}</button></div></details>`; }
    const id3='doors:imp', o3=GOPEN[id3]!=null?GOPEN[id3]:false;
    h+=`<details class="iex-card" data-g="${id3}" ${o3?'open':''}><summary>🚧 ${T('Celdas por las que no se pasa','Cells nobody can walk through')} <i>${(d.impClosed||[]).length/2} / ${(d.impOpen||[]).length/2}</i></summary>
      <div class="iex-hint">${T('Celdas del mapa de búsqueda (16×12) que la puerta bloquea. Rojo = cerrada, verde = abierta.','Search-map cells (16×12) the door blocks. Red = closed, green = open.')}</div>`;
    for(const [k,lab] of [['impClosed',T('Cerrada','Closed')],['impOpen',T('Abierta','Open')]])
      h+=`<div class="iex-block"><div class="iex-lab">${k==='impClosed'?'🟥':'🟩'} ${lab}: <b>${(d[k]||[]).length/2}</b> ${T('celdas','cells')}</div><div class="iex-btns" style="margin:0"><button class="iex-btn ${cellMode&&cellMode.type===k?'on':''}" data-imp="${k}">✏ ${cellMode&&cellMode.type===k? T('Terminar','Finish') : T('Marcar en el mapa','Mark on the map')}</button><button class="iex-btn" data-impcalc="${k}">⟳ ${T('Calcular del contorno','From the outline')}</button></div></div>`;
    return h+`</details>`;
  }
  function waterCard(){
    const L=TL(); if(!L) return ''; const id='area:water', open=GOPEN[id]!=null?GOPEN[id]:false;
    return `<details class="iex-card" data-g="${id}" ${open?'open':''}><summary>💧 ${T('Agua y lava del WED','WED water and lava')}</summary>
      <div class="iex-hint">${T('Tilesets animados que se ven debajo de los tiles transparentes (capas 1-4). Se marcan con la herramienta 🧩.','Animated tilesets shown under transparent tiles (layers 1-4). Cells are marked with the 🧩 tool.')}</div>
      ${[0,1,2,3].map(k=>{ const s=L.subs[k]; return `<div class="iex-row"><label>${T('Capa','Layer')} ${k+1}</label><div class="iex-val"><div class="iex-res"><input class="iex-in mono" type="text" maxlength="8" data-wsub="${k}" value="${esc(s?s.tis:'')}" placeholder="WTLAKE" spellcheck="false">${has(s&&s.tis,'TIS')}</div></div></div>`; }).join('')}</details>`;
  }
  function bindPhase3(box){
    const L=TL(), ie=I(), redraw=()=>{ AREA.renderPanel(); markDirty(); };
    box.querySelectorAll('canvas[data-thumb]').forEach(cv_=>{ const ti=+cv_.dataset.thumb; if(L && ti>=0) IETILES.tileCanvas(L,ti).then(t=>cv_.getContext('2d').drawImage(t,0,0)); });
    box.querySelectorAll('input[data-mixed]').forEach(x=>x.indeterminate=true);
    const on=(id,fn,ev='onclick')=>{ const el=box.querySelector('#'+id); if(el) el[ev]=fn; };
    const setAll=(arr,v)=>{ const cells=selCells(); if(!cells.length || cells.every(i=>L[arr][i]===v)) return; pushUndo(); for(const i of cells) L[arr][i]=v; tilesChanged(); redraw(); };
    const N=L? IETILES.tileCount(L) : 0, val=(v,min)=>{ v=Math.round(+v); return isFinite(v)? Math.max(min,Math.min(N-1,v)) : null; };
    on('ietPrim',e=>{ const v=val(e.target.value,0); if(v!=null) setAll('prim',v); },'onchange');
    on('ietAlt',e=>{ const v=val(e.target.value,-1); if(v!=null) setAll('alt',v); },'onchange');
    on('ietBrowse',()=>tileBrowser(i=>setAll('prim',i))); on('ietBrowseAlt',()=>tileBrowser(i=>setAll('alt',i)));
    on('ietEyedrop',()=>{ cellMode={type:'eyedrop'}; banner(); markDirty(); });
    on('ietNoAlt',()=>setAll('alt',-1));
    on('ietImport',()=>{ const r=selRect(), cells=selCells(); pickImage(im=>importTiles(im,r,cells,'prim')); });
    on('ietImportAlt',()=>{ const r=selRect(), cells=selCells(); pickImage(im=>importTiles(im,r,cells,'alt')); });
    on('ietMakeDoor',createDoorFromTiles);
    box.querySelectorAll('[data-wbit]').forEach(cb=>cb.onchange=()=>{ const b=1<<(+cb.dataset.wbit), cells=selCells(); pushUndo(); for(const i of cells) L.wmask[i]= cb.checked? (L.wmask[i]|b) : (L.wmask[i]&~b); tilesChanged(); redraw(); });
    box.querySelectorAll('[data-wsub]').forEach(el=>el.onchange=()=>{ if(!L) return; pushUndo(); IETILES.setSub(L,+el.dataset.wsub,resv(el.value)); IET_ensure(L); redraw(); });
    // door: WED part
    const d=item(); if(!d || sel.kind!=='doors') return;
    on('idwTiles',()=>{ if(cellMode&&cellMode.type==='door'){ cellMode=null; banner(); redraw(); return; } pushUndo(); const di=ensureWedDoor(d); cellMode={type:'door', di, name:ie.wedDoors[di].name}; banner(); redraw(); });
    on('idwName',e=>{ pushUndo(); renameDoor(d,e.target.value); redraw(); },'onchange');
    on('idwPrim',e=>{ const di=wedIdx(d); if(di<0||!L) return; pushUndo(); L.doors[di].closedIndex=+e.target.value; ie.wedDoors[di].closedDefault= +e.target.value===1; tilesChanged(); redraw(); },'onchange');
    on('idwNoAlt',()=>{ const di=wedIdx(d); if(di<0) return; pushUndo(); for(const i of doorCells(di)) L.alt[i]=-1; tilesChanged(); redraw(); });
    on('idwImport',()=>{ const di=wedIdx(d); if(di<0) return; const cells=doorCells(di); if(!cells.length) return; let x0=1e9,y0=1e9,x1=-1,y1=-1;
      for(const i of cells){ const x=i%L.w, y=(i/L.w)|0; x0=Math.min(x0,x); x1=Math.max(x1,x); y0=Math.min(y0,y); y1=Math.max(y1,y); }
      pickImage(im=>importTiles(im,{x0,y0,x1,y1},cells,'alt')); });
    box.querySelectorAll('[data-wedit]').forEach(b=>b.onclick=()=>{ doorEdit=b.dataset.wedit; redraw(); });
    box.querySelectorAll('[data-wdel]').forEach(b=>b.onclick=()=>{ const m=/^w(o|c):(\d+)$/.exec(b.dataset.wdel), W=wedOf(d); if(!m||!W) return; pushUndo(); W[m[1]==='o'?'open':'closed'].splice(+m[2],1); doorEdit=(d.flags&1)?'open':'closed'; redraw(); });
    box.querySelectorAll('[data-wadd]').forEach(b=>b.onclick=()=>{ const W=wedOf(d)||I().wedDoors[ensureWedDoor(d)], k=b.dataset.wadd; pushUndo();
      const src=(d[k]&&d[k].length>=6)? d[k].slice() : (()=>{ const [x,y]=anchor('doors',d); return [x-30,y-60,x+30,y-60,x+30,y,x-30,y]; })();
      W[k].push({pts:src, flags:0x89}); doorEdit='w'+k[0]+':'+(W[k].length-1); GOPEN['doors:walls']=true; redraw(); });
    box.querySelectorAll('[data-imp]').forEach(b=>b.onclick=()=>{ const k=b.dataset.imp; if(cellMode&&cellMode.type===k){ cellMode=null; } else cellMode={type:k, i:sel.i, name:d.name}; GOPEN['doors:imp']=true; banner(); redraw(); });
    box.querySelectorAll('[data-impcalc]').forEach(b=>b.onclick=()=>{ const k=b.dataset.impcalc; pushUndo(); d[k]=cellsIn(k==='impClosed'? d.closed : d.open); GOPEN['doors:imp']=true; redraw(); });
  }

  /* ================================================================ 8) the panel (tabs: object · list · view · area) */
  const item=()=>{ const ie=I(); return ie && sel ? (ie[sel.kind]||[])[sel.i] : null; };
  const has=(v,rt)=> !v || !rt || !IERES.loaded ? '' : IERES.has(v,rt) ? `<span class="iex-ok" title="${T('Está en el juego','Found in the game')}">✓</span>` : `<span class="iex-warn" title="${T('No está en el juego (o aún no se ha creado)','Not in the game (or not created yet)')}">⚠</span>`;
  // «…» = choose it from the game's files (popup with search and previews: ui/res_picker.js)
  const pick=(a,k,rt,i)=> rt && typeof RESPICK!=='undefined' ? `<button class="iex-btn icon" data-rpick="${rt}" data-a="${a}" data-pk="${k}"${i!=null?` data-pi="${i}"`:''} title="${T('Elegir de los archivos del juego…','Choose from the game files…')}">…</button>` : '';
  function fieldHtml(F,A,a){
    const v=A.get(F.k), lab=esc(L2(F.l)), D=`data-a="${a}" data-k="${F.k}"`;
    const row=(inner,cls)=>`<div class="iex-row${cls?' '+cls:''}"><label>${lab}</label><div class="iex-val">${inner}</div></div>`;
    switch(F.t){
      case 'text': return row(`<input class="iex-in" type="text" maxlength="${F.max}" ${D} data-t="text" value="${esc(v??'')}" spellcheck="false">`);
      case 'ro': return row(`<span class="iex-ro">${esc(v??'')}</span>`);
      case 'res': return row(`<div class="iex-res"><input class="iex-in mono" type="text" maxlength="8" ${D} data-t="res" value="${esc(v??'')}" placeholder="${F.rt||'RESREF'}" spellcheck="false">${pick(a,F.k,F.rt)}${has(v,F.rt)}</div>`);
      case 'int': { const show= F.neg1 && (v===U32||v===-1) ? -1 : (v??0); return row(`<input class="iex-in num" type="number" ${D} data-t="int" min="${F.neg1?-1:F.min}" max="${F.max}" value="${show}">`); }
      case 'hex': return row(`<input class="iex-in mono" type="text" ${D} data-t="hex" value="0x${((v??0)>>>0).toString(16).toUpperCase()}" spellcheck="false">`);
      case 'enum': return row(`<select class="iex-in" ${D} data-t="enum">${F.opts.map((o,i)=>`<option value="${i}" ${i===v?'selected':''}>${esc(L2(o))}</option>`).join('')}${v>=F.opts.length?`<option value="${v}" selected>${v}</option>`:''}</select>`);
      case 'bool': return row(`<label class="iex-check"><input type="checkbox" ${D} data-t="bool" ${v?'checked':''}> ${T('Sí','Yes')}</label>`);
      case 'orient': return row(`<select class="iex-in" ${D} data-t="enum">${ORIENT.map((o,i)=>`<option value="${i}" ${i===((v??0)&15)?'selected':''}>${i} · ${esc(L2(o))}</option>`).join('')}</select>`);
      case 'point': return row(`<div class="iex-pt"><span>X</span><input class="iex-in num" type="number" min="0" data-a="${a}" data-k="${F.k}" data-t="int" value="${v??0}"><span>Y</span><input class="iex-in num" type="number" min="0" data-a="${a}" data-k="${F.ky}" data-t="int" value="${A.get(F.ky)??0}">
        <button class="iex-btn icon" data-pick="${F.k},${F.ky}" data-pa="${a}" data-pl="${esc(F.l)}" title="${T('Elegir en el mapa','Pick on the map')}">🎯</button></div>`);
      case 'strref': { const has_=v!=null && v!==U32 && v!==-1, txt=has_? IERES.str(v) : '', nw=A.get(F.k+'_new')||'';
        return `<div class="iex-block"><div class="iex-lab">${lab}</div>
          <div class="iex-pt"><span>${T('Nº de texto','String #')}</span><input class="iex-in num" type="number" min="-1" ${D} data-t="strref" value="${has_?v:-1}"></div>
          <div class="iex-tlk">${has_? (txt? esc(txt) : `<i>${IERES.hasTlk? T('(texto vacío)','(empty text)') : T('(carga la carpeta del juego para ver el texto: dialog.tlk)','(load the game folder to see the text: dialog.tlk)')}</i>`) : `<i>${T('sin texto','no text')}</i>`}</div>
          <div class="iex-lab sub">${T('Texto nuevo (se añadirá al instalar)','New text (added when installing)')}</div>
          <textarea class="iex-in" rows="2" data-a="${a}" data-k="${F.k}_new" data-t="text" placeholder="${T('Vacío = usar el número de arriba','Empty = use the number above')}">${esc(nw)}</textarea></div>`; }
      case 'sched': { const m=(v??0)>>>0;
        return `<div class="iex-block"><div class="iex-lab">${lab}</div><div class="iex-sched">${Array.from({length:24},(_,h)=>`<button class="${m&(1<<h)?'on':''}" data-a="${a}" data-sk="${F.k}" data-h="${h}" title="${h}:00">${h}</button>`).join('')}</div>
          <div class="iex-btns"><button class="iex-btn" data-a="${a}" data-sall="${F.k}" data-v="all">${T('Siempre','Always')}</button><button class="iex-btn" data-a="${a}" data-sall="${F.k}" data-v="day">☀ ${T('Día','Day')}</button><button class="iex-btn" data-a="${a}" data-sall="${F.k}" data-v="night">🌙 ${T('Noche','Night')}</button><button class="iex-btn" data-a="${a}" data-sall="${F.k}" data-v="none">${T('Nunca','Never')}</button></div></div>`; }
      case 'flags': { const m=(v??0)>>>0;
        return `<div class="iex-block">${F.l?`<div class="iex-lab">${lab}</div>`:''}<div class="iex-flags">${F.bits.map((b,i)=>`<label class="iex-check"><input type="checkbox" data-a="${a}" data-fk="${F.k}" data-bit="${i}" ${m&(1<<i)?'checked':''}> ${esc(L2(b))}</label>`).join('')}</div></div>`; }
      case 'reslist': { const L=(v||[]).slice(0,F.max), rows=[...L, ...(L.length<F.max?['']:[])];
        return `<div class="iex-block"><div class="iex-lab">${lab}</div>${rows.map((r,i)=>`<div class="iex-res"><input class="iex-in mono" type="text" maxlength="8" data-a="${a}" data-rk="${F.k}" data-ri="${i}" value="${esc(r)}" placeholder="${i<L.length?'':'➕ '+(F.rt||'')}" spellcheck="false">${pick(a,F.k,F.rt,i)}${has(r,F.rt)}</div>`).join('')}</div>`; }
      case 'edge': { const fl=(A.get(F.kf)??0)>>>0;
        return `<div class="iex-row"><label>${lab}</label><div class="iex-val"><div class="iex-res"><input class="iex-in mono" type="text" maxlength="8" ${D} data-t="res" value="${esc(v??'')}" placeholder="ARE" spellcheck="false">${pick(a,F.k,'ARE')}${has(v,'ARE')}</div>
          <div class="iex-flags one">${BITS.edge.map((b,i)=>`<label class="iex-check"><input type="checkbox" data-a="${a}" data-fk="${F.kf}" data-bit="${i}" ${fl&(1<<i)?'checked':''}> ${esc(L2(b))}</label>`).join('')}</div></div></div>`; }
    }
    return '';
  }
  function cards(schemaKey,A,a){
    return SCHEMA[schemaKey].map(([g,fields],gi)=>{ const id=schemaKey+':'+gi, open= GOPEN[id]!=null ? GOPEN[id] : true;     // like DLTCEP: every field in view
      return `<details class="iex-card" data-g="${id}" ${open?'open':''}><summary>${esc(L2(g))}</summary>${fields.map(F=>fieldHtml(F,A,a)).join('')}</details>`; }).join('');
  }
  const addGrid=()=>`<div class="iex-add">${KINDS.filter(k=>k[5]).map(([k,ic])=>`<button class="iex-btn big" data-add="${k}">${ic} ${esc(kname(k))}</button>`).join('')}
      <button class="iex-btn big" data-add="entr">📍 ${T('Entrada','Entrance')}</button><button class="iex-btn big" data-add="travel">🗺 ${T('Salida','Exit')}</button><button class="iex-btn big" data-add="wall">🧱 ${T('Muro','Wall')}</button></div>`;
  function objTab(parts){
    const it=item();
    if(!it && AREA.tool==='tile') return tileInspector();
    if(it){
      const K=KIND[sel.kind], A=adapter(), title=it.name || it.bam || it.pro || noteText(it).slice(0,40) || kname(sel.kind);
      let h=`<div class="iex-head"><div class="iex-title"><span style="color:${K.col}">${K.icon}</span> ${esc(title)}</div><div class="iex-sub">${esc(kname(sel.kind))} ${sel.i+1} / ${I()[sel.kind].length}</div>
        <div class="iex-btns"><button class="iex-btn" id="ieaCenter">🎯 ${T('Centrar','Centre')}</button>${sel.kind!=='doors'?`<button class="iex-btn" id="ieaDup">⧉ ${T('Duplicar','Duplicate')}</button>`:''}<button class="iex-btn danger" id="ieaDel">🗑 ${T('Borrar','Delete')}</button></div></div>`;
      if(sel.kind==='doors') h+=`<div class="iex-card plain"><div class="iex-btns"><button class="iex-btn" id="ieaDoorToggle">${it.flags&1? '🚪 '+T('Cerrarla','Close it') : '🚪 '+T('Abrirla','Open it')}</button></div>
        <div class="iex-row"><label>${T('Contorno que editas','Outline you edit')}</label><div class="iex-val"><select class="iex-in" id="ieaDoorEdit"><option value="closed" ${doorEdit==='closed'?'selected':''}>${T('Contorno cerrada','Closed outline')}</option><option value="open" ${doorEdit==='open'?'selected':''}>${T('Contorno abierta','Open outline')}</option>${
          (()=>{ const W=wedOf(it); if(!W) return ''; return [['closed',T('Muro cerrada','Wall closed')],['open',T('Muro abierta','Wall open')]].map(([k,l])=>W[k].map((p,j)=>{ const v='w'+k[0]+':'+j; return `<option value="${v}" ${doorEdit===v?'selected':''}>${l} ${j+1} (WED)</option>`; }).join('')).join(''); })()}</select></div></div></div>`;
      if(isPoly(sel.kind)) h+=`<div class="iex-hint">✋ ${T('Arrastra un punto blanco para moverlo · Mayús+clic en un borde añade un punto · Alt+clic en un punto lo quita','Drag a white point to move it · Shift+click an edge adds a point · Alt+click a point removes it')}</div>`;
      else h+=`<div class="iex-hint">✋ ${T('Arrástralo en el mapa · flechas = 1 px (Mayús = 10) · Ctrl+D duplica · Supr borra','Drag it on the map · arrows = 1 px (Shift = 10) · Ctrl+D duplicates · Del deletes')}</div>`;
      if(sel.kind==='actors' && it.creData) h+=`<div class="iex-hint warn">⚠ ${T('Esta criatura lleva su CRE incrustado en el ARE; se conserva tal cual.','This creature has its CRE embedded in the ARE; it is kept as is.')}</div>`;
      h+=cards(sel.kind,A,'sel');
      if(sel.kind==='containers') h+=itemsCard(it);
      if(sel.kind==='doors') h+=doorWedCards(it);
      return h;
    }
    const s=AREA.selInfo();
    if(s && (s.kind==='travel'||s.kind==='entr')){ const A=adapter();
      return `<div class="iex-head"><div class="iex-title"><span>${s.kind==='travel'?'🗺':'📍'}</span> ${esc(s.it.name)}</div><div class="iex-sub">${s.kind==='travel'?T('Salida a otra área','Exit to another area'):T('Entrada','Entrance')}</div>
        <div class="iex-btns"><button class="iex-btn danger" id="ieaDelArea">🗑 ${T('Borrar','Delete')}</button></div></div>`+cards(s.kind,A,'sel'); }
    if(s && s.kind==='wall') return `<div class="iex-head"><div class="iex-title">🧱 ${T('Muro','Wall')}</div><div class="iex-sub">${s.it.pts.length/2} ${T('puntos','points')}</div></div><div class="iex-card plain">${parts.sel}</div>`;
    return `<div class="iex-empty">🖐 ${T('Haz clic en algo del mapa para editarlo, o añade algo nuevo:','Click something on the map to edit it, or add something new:')}</div>`+addGrid();
  }
  function itemsCard(it){
    const id='containers:items', open=GOPEN[id]!=null? GOPEN[id] : true;
    return `<details class="iex-card" data-g="${id}" ${open?'open':''}><summary>🎒 ${T('Objetos dentro','Items inside')} (${it.items.length})</summary>
      ${it.items.map((o,i)=>`<div class="iex-item"><div class="iex-res"><input class="iex-in mono" type="text" maxlength="8" data-ii="${i}" data-if="res" value="${esc(o.res)}" placeholder="ITM" spellcheck="false">${typeof RESPICK!=='undefined'?`<button class="iex-btn icon" data-rpick="ITM" data-iitem="${i}" title="${T('Elegir de los archivos del juego…','Choose from the game files…')}">…</button>`:''}${has(o.res,'ITM')}
          <button class="iex-btn icon" data-idel="${i}" title="${T('Quitar','Remove')}">✕</button></div>
        <div class="iex-pt"><span>${T('Cargas','Charges')}</span><input class="iex-in num" type="number" min="0" data-ii="${i}" data-if="q1" value="${o.q1}"><input class="iex-in num" type="number" min="0" data-ii="${i}" data-if="q2" value="${o.q2}"><input class="iex-in num" type="number" min="0" data-ii="${i}" data-if="q3" value="${o.q3}"></div>
        <div class="iex-flags">${BITS.item.map((b,k)=>`<label class="iex-check"><input type="checkbox" data-ii="${i}" data-ibit="${k}" ${o.flags&(1<<k)?'checked':''}> ${esc(L2(b))}</label>`).join('')}</div></div>`).join('')}
      <div class="iex-btns"><button class="iex-btn" id="ieaItemAdd">➕ ${T('Añadir objeto','Add item')}</button></div></details>`;
  }
  function listTab(){
    const ie=I(), a=AREA.A(), q=listFilter2.trim().toLowerCase(), match=s=>!q || String(s).toLowerCase().includes(q);
    const name=(k,o,i)=> o.name || o.bam || o.pro || noteText(o).slice(0,40) || '#'+(i+1);
    let h=`<div class="iex-search"><input class="iex-in" id="ieaFilter" type="text" placeholder="🔎 ${T('Buscar por nombre, CRE, BAM…','Search by name, CRE, BAM…')}" value="${esc(listFilter2)}" spellcheck="false"></div>`;
    const sec=(id,icon,title,count,body,addKey)=>{ const open= GOPEN['list:'+id]!=null? GOPEN['list:'+id] : !!q;
      return `<details class="iex-card" data-g="list:${id}" ${open?'open':''}><summary>${icon} ${esc(title)} <i>${count}</i>${addKey?`<button class="iex-btn small" data-add="${addKey}" title="${T('Añadir','Add')}">➕</button>`:''}</summary>${body||`<div class="iex-hint">${T('Ninguno','None')}</div>`}</details>`; };
    for(const [k,ic,,, ,add] of KINDS){ const L=ie[k].map((o,i)=>[o,i]).filter(([o,i])=>match(name(k,o,i))||match(o.cre||'')||match(o.bam||'')||match(o.script||''));
      h+=sec(k,ic,kname(k),ie[k].length, L.map(([o,i])=>`<div class="iex-li ${sel&&sel.kind===k&&sel.i===i?'on':''}" data-iek="${k}" data-iei="${i}"><span>${esc(name(k,o,i))}</span><em>${esc(k==='actors'?o.cre: k==='containers'? (o.items.length?o.items.length+' 🎒':'') : k==='spawns'? (o.cres||[]).join(', ') : k==='ambients'? (o.sounds||[])[0]||'' : '')}</em></div>`).join(''), add?k:''); }
    const E=a.entr.filter(e=>match(e.name)), Tr=a.travel.filter(r=>match(r.name)||match(r.dest||''));
    h+=sec('entr','📍',T('Entradas','Entrances'),a.entr.length, E.map(e=>`<div class="iex-li" data-ark="entr" data-arid="${e.id}"><span>${esc(e.name)}</span><em>${e.x}, ${e.y}</em></div>`).join(''),'entr');
    h+=sec('travel','🗺',T('Salidas','Exits'),a.travel.length, Tr.map(r=>`<div class="iex-li" data-ark="travel" data-arid="${r.id}"><span>${esc(r.name)}</span><em>→ ${esc(r.dest||'?')}</em></div>`).join(''),'travel');
    return h;
  }
  let listFilter2='';
  function viewTab(){
    const ie=I(), n=k=>(ie[k]||[]).length, a=AREA.A();
    return `<div class="iex-card plain"><div class="iex-lab">${T('Qué se ve encima del mapa','What is shown over the map')}</div>
      <div class="iex-flags">${KINDS.map(([k,ic,es,e,col])=>`<label class="iex-check"><input type="checkbox" data-ieshow="${k}" ${SHOW[k]?'checked':''}> <span style="color:${col}">${ic}</span> ${esc(T(es,e))} <i>${n(k)}</i></label>`).join('')}
        ${[['walls','🧱',T('Muros (WED)','Walls (WED)'),'#e3c64b',a.walls.length],['travel','🗺',T('Salidas','Exits'),'#4daae6',a.travel.length],['entr','📍',T('Entradas','Entrances'),'#5fbf6e',a.entr.length]]
          .map(([k,ic,nm,col,c])=>`<label class="iex-check"><input type="checkbox" data-arview="${k}" ${AREA.VIEW[k]?'checked':''}> <span style="color:${col}">${ic}</span> ${esc(nm)} <i>${c}</i></label>`).join('')}
        <label class="iex-check"><input type="checkbox" data-ieshow="labels" ${SHOW.labels?'checked':''}> 🏷 ${T('Nombres (al acercar)','Labels (when zoomed in)')}</label></div>
      <div class="iex-btns"><button class="iex-btn" id="ieaAllOn">👁 ${T('Ver todo','Show all')}</button><button class="iex-btn" id="ieaAllOff">🙈 ${T('Ocultar todo','Hide all')}</button></div></div>
      ${ie.hasNight?`<div class="iex-card plain"><div class="iex-lab">${T('Día o noche','Day or night')}</div><div class="iex-btns"><button class="iex-btn" id="ieaNight">${ie.night?'☀ '+T('Ver de día','Show day'):'🌙 '+T('Ver de noche','Show night')}</button></div></div>`:''}
      <div class="iex-hint">${T('El mapa de búsqueda, alturas y luz se ve con la barra «Ver capa» de arriba y las herramientas 🟫 ⛰ 💡.','Search, height and light maps show with the «Overlay» slider above and the 🟫 ⛰ 💡 tools.')}</div>`;
  }
  function areaTab(parts){
    const ie=I();
    let h=`<div class="iex-head"><div class="iex-title">🏰 ${esc(ie.res)}${ie.name?' · '+esc(ie.name):''}</div><div class="iex-sub">WED ${esc(ie.wed)}</div>
      <div class="iex-btns"><button class="iex-btn big" id="ieaSave" style="font-weight:600">💾 ${T('Guardar el área (archivos override)…','Save the area (override files)…')}</button></div></div>`;
    h+=`<div class="iex-card plain legacy">${parts.settings}</div>`;
    h+=cards('header',adapter('header'),'header');
    h+=cards('songs',adapter('songs'),'songs');
    h+=waterCard();
    const RA=adapter('rest');
    h+= RA ? cards('rest',RA,'rest') : `<div class="iex-card plain"><div class="iex-lab">🌙 ${T('Encuentros al descansar','Rest encounters')}</div><div class="iex-btns"><button class="iex-btn" id="ieaRestAdd">➕ ${T('Añadir','Add')}</button></div></div>`;
    const id='area:vars', open=GOPEN[id]!=null? GOPEN[id] : false;
    h+=`<details class="iex-card" data-g="${id}" ${open?'open':''}><summary>🔢 ${T('Variables del área','Area variables')} (${ie.variables.length})</summary>
      ${ie.variables.map((v,i)=>`<div class="iex-pt var"><input class="iex-in mono" type="text" maxlength="32" data-vi="${i}" data-vf="name" value="${esc(v.name)}" spellcheck="false"><input class="iex-in num" type="number" data-vi="${i}" data-vf="value" value="${v.value}"><button class="iex-btn icon" data-vdel="${i}">✕</button></div>`).join('')}
      <div class="iex-btns"><button class="iex-btn" id="ieaVarAdd">➕ ${T('Añadir variable','Add variable')}</button></div></details>`;
    h+=parts.exp;
    return h;
  }
  function panelHtml(parts){
    const ie=I(); if(!ie) return '';
    const TABS=[['obj','🔍',T('Objeto','Object')],['list','📚',T('Lista','List')],['view','👁',T('Ver','View')],['area','⚙',T('Área','Area')]];
    let h=`<div class="iex-tabs">${TABS.map(([id,ic,l])=>`<button data-tab="${id}" class="${tab===id?'on':''}">${ic} ${esc(l)}</button>`).join('')}</div><div class="iex-body">`;
    h+= tab==='list' ? listTab() : tab==='view' ? viewTab() : tab==='area' ? areaTab(parts) : objTab(parts);
    return h+'</div>';
  }

  /* ---------- reading the inputs back */
  const resv=v=>String(v||'').toUpperCase().replace(/[^A-Z0-9_#!$\-]/g,'').slice(0,8);
  const SCHED={all:U32, none:0, day:0, night:0}; for(let h=0;h<24;h++){ if(h>=6&&h<21) SCHED.day|=(1<<h); else SCHED.night|=(1<<h); } SCHED.day>>>=0; SCHED.night>>>=0;
  function findField(schemaKey,k){ for(const [,fs] of SCHEMA[schemaKey]) for(const F of fs) if(F.k===k||F.ky===k||F.kf===k) return F; return null; }
  function afterSet(A,k){
    const it=A.o;
    if(A.kind==='doors' && k==='flags') syncDoorTiles();
    if(A.kind==='ambients' && k==='sounds') it.nSounds=(it.sounds||[]).length;
    if((A.kind==='triggers'||A.kind==='infos') && k==='type' && it.type!==(A.kind==='triggers'?0:1)){ const ie=I(), to=it.type===0?'triggers':'infos';
      ie[A.kind].splice(sel.i,1); ie[to].push(it); sel={kind:to,i:ie[to].length-1}; }
  }
  function bindPanel(box){
    const ie=I(); if(!ie) return;
    const redraw=()=>{ AREA.renderPanel(); markDirty(); };
    box.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{ tab=b.dataset.tab; box.scrollTop=0; AREA.renderPanel(); });
    box.querySelectorAll('details[data-g]').forEach(d=>d.addEventListener('toggle',()=>{ GOPEN[d.dataset.g]=d.open; }));
    box.querySelectorAll('[data-add]').forEach(b=>b.onclick=ev=>{ ev.preventDefault(); ev.stopPropagation(); startPlace(b.dataset.add); });
    // plain fields
    box.querySelectorAll('[data-k][data-t]').forEach(el=>el.onchange=()=>{
      const A=adapter(el.dataset.a==='sel'?null:el.dataset.a); if(!A) return; const k=el.dataset.k, t=el.dataset.t; let v;
      if(t==='text') v=el.value.slice(0, +el.getAttribute('maxlength')||4000);
      else if(t==='res') v=resv(el.value);
      else if(t==='hex') v=(parseInt(el.value,16)||0)>>>0;
      else if(t==='enum') v=+el.value;
      else if(t==='bool') v=el.checked?1:0;
      else if(t==='strref') v= +el.value<0 ? U32 : Math.round(+el.value)>>>0;
      else { const F=findField(A.kind==='travel'?'travel':A.kind,k); v=Math.round(+el.value||0); if(F && F.neg1 && v<0) v=U32; else if(F){ v=Math.max(F.min,Math.min(F.max,v)); } }
      if(A.get(k)===v) return;                       // nothing changed: no empty undo step
      A.undo(); A.set(k,v); afterSet(A,k); redraw(); });
    box.querySelectorAll('[data-fk]').forEach(el=>el.onchange=()=>{ const A=adapter(el.dataset.a==='sel'?null:el.dataset.a); if(!A) return; const k=el.dataset.fk, b=1<<(+el.dataset.bit);
      A.undo(); const v=(A.get(k)??0)>>>0; A.set(k, (el.checked? v|b : v&~b)>>>0); afterSet(A,k); redraw(); });
    box.querySelectorAll('[data-sk]').forEach(el=>el.onclick=()=>{ const A=adapter(el.dataset.a==='sel'?null:el.dataset.a); if(!A) return; const k=el.dataset.sk, b=1<<(+el.dataset.h);
      A.undo(); A.set(k, (((A.get(k)??0)>>>0) ^ b)>>>0); redraw(); });
    box.querySelectorAll('[data-sall]').forEach(el=>el.onclick=()=>{ const A=adapter(el.dataset.a==='sel'?null:el.dataset.a); if(!A) return; A.undo(); A.set(el.dataset.sall, SCHED[el.dataset.v]); redraw(); });
    box.querySelectorAll('[data-rk]').forEach(el=>el.onchange=()=>{ const A=adapter(el.dataset.a==='sel'?null:el.dataset.a); if(!A) return; const k=el.dataset.rk, i=+el.dataset.ri;
      A.undo(); const L=(A.get(k)||[]).slice(); const v=resv(el.value); if(v) L[i]=v; else L.splice(i,1); A.set(k,L.filter(Boolean)); afterSet(A,k); redraw(); });
    box.querySelectorAll('[data-rpick]').forEach(el=>el.onclick=ev=>{ ev.preventDefault();
      const rt=el.dataset.rpick, cur=(el.parentElement.querySelector('input')||{}).value||'';
      RESPICK.open(rt, cur, v=>{
        if(el.dataset.iitem!=null){ const it=item(); const o=it&&it.items&&it.items[+el.dataset.iitem]; if(!o) return; pushUndo(); o.res=v; redraw(); return; }
        const A=adapter(el.dataset.a==='sel'?null:el.dataset.a); if(!A) return; const k=el.dataset.pk;
        if(el.dataset.pi!=null){ A.undo(); const L=(A.get(k)||[]).slice(); L[+el.dataset.pi]=v; A.set(k,L.filter(Boolean)); afterSet(A,k); }
        else { if(A.get(k)===v) return; A.undo(); A.set(k,v); afterSet(A,k); }
        redraw(); }); });
    box.querySelectorAll('[data-pick]').forEach(el=>el.onclick=()=>{ const [kx,ky]=el.dataset.pick.split(','); pickPt={which:el.dataset.pa, kx, ky, l:el.dataset.pl}; place=null; banner(); });
    // container items
    const it=item();
    if(it && sel.kind==='containers'){
      box.querySelectorAll('[data-if]').forEach(el=>el.onchange=()=>{ const o=it.items[+el.dataset.ii]; if(!o) return; pushUndo(); const k=el.dataset.if; o[k]= k==='res'? resv(el.value) : Math.max(0,Math.round(+el.value||0)); redraw(); });
      box.querySelectorAll('[data-ibit]').forEach(el=>el.onchange=()=>{ const o=it.items[+el.dataset.ii]; if(!o) return; pushUndo(); const b=1<<(+el.dataset.ibit); o.flags= el.checked? (o.flags|b) : (o.flags&~b); redraw(); });
      box.querySelectorAll('[data-idel]').forEach(el=>el.onclick=()=>{ pushUndo(); it.items.splice(+el.dataset.idel,1); redraw(); });
      const ia=box.querySelector('#ieaItemAdd'); if(ia) ia.onclick=()=>{ pushUndo(); it.items.push({res:'',expire:0,q1:1,q2:0,q3:0,flags:1}); GOPEN['containers:items']=true; redraw(); };
    }
    // variables, rest
    box.querySelectorAll('[data-vf]').forEach(el=>el.onchange=()=>{ const v=ie.variables[+el.dataset.vi]; if(!v) return; pushUndo(); if(el.dataset.vf==='name') v.name=el.value.slice(0,32); else v.value=Math.round(+el.value||0); redraw(); });
    box.querySelectorAll('[data-vdel]').forEach(el=>el.onclick=()=>{ pushUndo(); ie.variables.splice(+el.dataset.vdel,1); redraw(); });
    const va=box.querySelector('#ieaVarAdd'); if(va) va.onclick=()=>{ pushUndo(); ie.variables.push({name:'NUEVA_VARIABLE',type:0,value:0}); GOPEN['area:vars']=true; redraw(); };
    const ra=box.querySelector('#ieaRestAdd'); if(ra) ra.onclick=()=>{ pushUndo(); ie.rest={name:'Rest',cres:[],count:0,difficulty:1,max:1,active:1,dayProb:0,nightProb:0}; redraw(); };
    // lists
    box.querySelectorAll('[data-iek]').forEach(r=>r.onclick=()=>{ const k=r.dataset.iek, i=+r.dataset.iei, o=ie[k][i]; sel={kind:k,i}; SHOW[k]=true; tab='obj'; AREA.setSel(null);
      if(k==='doors') doorEdit=(o.flags&1)?'open':'closed'; center(anchor(k,o)); redraw(); });
    box.querySelectorAll('[data-ark]').forEach(r=>r.onclick=()=>{ sel=null; tab='obj'; const id=+r.dataset.arid, k=r.dataset.ark; const a=AREA.A(), o=(k==='entr'?a.entr:a.travel).find(x=>x.id===id);
      if(o) center(o.pts? cen(o.pts) : [o.x,o.y]); AREA.setSel({kind:k,id}); });
    const fl=box.querySelector('#ieaFilter'); if(fl){ fl.oninput=()=>{ listFilter2=fl.value; const pos=fl.selectionStart; AREA.renderPanel(); const f2=$('ieaFilter'); if(f2){ f2.focus(); f2.setSelectionRange(pos,pos); } }; }
    // view switches
    box.querySelectorAll('[data-arview]').forEach(cb=>cb.onchange=()=>{ AREA.VIEW[cb.dataset.arview]=cb.checked; markDirty(); });
    box.querySelectorAll('[data-ieshow]').forEach(cb=>cb.onchange=()=>{ SHOW[cb.dataset.ieshow]=cb.checked; if(!cb.checked && sel && sel.kind===cb.dataset.ieshow) sel=null; markDirty(); });
    const on=(id,fn)=>{ const el=box.querySelector('#'+id); if(el) el.onclick=fn; };
    on('ieaAllOn',()=>{ for(const k of Object.keys(SHOW)) SHOW[k]=true; AREA.VIEW.walls=AREA.VIEW.travel=AREA.VIEW.entr=true; redraw(); });
    on('ieaAllOff',()=>{ for(const k of Object.keys(SHOW)) if(k!=='labels') SHOW[k]=false; AREA.VIEW.walls=AREA.VIEW.travel=AREA.VIEW.entr=false; sel=null; redraw(); });
    on('ieaNight',()=>{ const L=state.map.terrainLayers.find(x=>x.kind==='ietiles'); if(!L) return;
      ie.night=!ie.night; if(ie.night){ L.dayTis=L.dayTis||L.tis; L.tis=ie.res+'N'; } else L.tis=L.dayTis||L.tis;
      L._ready=false; L._ts=null; TV.dropLayer(L); IET_ensure(L); redraw(); });
    on('ieaDoorToggle',()=>{ const d=item(); if(!d) return; pushUndo(); d.flags^=1; doorEdit=(d.flags&1)?'open':'closed'; syncDoorTiles(); redraw(); });
    const de=box.querySelector('#ieaDoorEdit'); if(de) de.onchange=()=>{ doorEdit=de.value; redraw(); };
    on('ieaCenter',()=>{ const o=item(); if(o) center(anchor(sel.kind,o)); });
    on('ieaDup',duplicate); on('ieaDel',removeSel);
    on('ieaDelArea',()=>{ AREA.removeSel(); });
    on('ieaSave',()=>IESAVEUI.dialog());
    bindPhase3(box);
  }
  function center(p){ cam.x=p[0]-cv.clientWidth/cam.zoom/2; cam.y=p[1]-cv.clientHeight/cam.zoom/2; renderMinimap(); markDirty(); }
  function clearSel(){ if(sel){ sel=null; return true; } return false; }

  /* ================================================================ 9) persistence (map JSON): the ARE data travels with the map */
  function serialize(m){ return m.ie ? JSON.parse(JSON.stringify(m.ie)) : null; }
  function load(m,d){
    m.ie=d||null; sel=null; place=null; pickPt=null; drag=null; tsel=null; cellMode=null; banner();
    if(m.ie){ // maps saved by v24/v25: WED doors kept only pictures; doors had no blocked cells
      m.ie.wedDoors=(m.ie.wedDoors||[]).map(w=>({name:w.name, closedDefault: w.closedDefault!=null? w.closedDefault : true,
        open:(w.open||[]).map(p=>Array.isArray(p)? {pts:p,flags:0x89} : p), closed:(w.closed||[]).map(p=>Array.isArray(p)? {pts:p,flags:0x89} : p)}));
      for(const dd of m.ie.doors||[]){ if(!dd.impOpen) dd.impOpen=[]; if(!dd.impClosed) dd.impClosed=[]; }
    }
  }
  return { openDialog, pickFolder, loadFolder, openArea, drawOverlay, downPlace, downHandle, downPick, move, up, dbl, key, panelHtml, bindPanel, clearSel, tileDown,
    get tsel(){ return tsel; }, set tsel(v){ tsel=v; }, get cellMode(){ return cellMode; }, createDoorFromTiles, importTiles, cellsIn,
    undoApply, serialize, load, startPlace, SHOW, SCHEMA, get sel(){ return sel; }, set sel(v){ sel=v; }, get tab(){ return tab; }, set tab(v){ tab=v; },
    // for the DLTCEP-style window (ui/area_window.js)
    active:()=>!!I(), isNew, recs:I, EXT, item, objTab, tileInspector, cards, adapter, areaTab, viewTab, waterCard, KINDS, KIND, kname, center, anchor, noteText, duplicate, copy, paste, removeSel,
    get place(){ return place; }, get pickPt(){ return pickPt; }, select:(k,i)=>{ const ie=I(); if(!ie||!ie[k]||!ie[k][i]) return; sel={kind:k,i}; SHOW[k]=true; AREA.setSel(null); if(k==='doors') doorEdit=(ie[k][i].flags&1)?'open':'closed'; } };
})();
