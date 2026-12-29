"use strict";
/* ============================================================ START SCREEN + DEPENDENCIES
   GateForge opens on a full-screen start screen (nothing of the editor behind): slow-moving BG
   backgrounds, languages, the three ways in (new map, open a map, open a game area) and the games
   GateForge takes its pieces from — its «dependencies»:
     ie  an Infinity Engine game (BG / EET… game folder with chitin.key, or a NearInfinity export)
     lh  Lionheart (unpacked Data folder)        p2  Pool of Radiance: Ruins of Myth Drannor (Data)
     te  The Temple of Elemental Evil (folder)    pst Planescape: Torment EE (game folder or export)
     nwn Neverwinter Nights EE · nwn2 renders of NWN2 models
     cus «Mi carpeta»: the user's own folder — textures, objects, menu music (loader/custom_folder.js)
   The Infinity Engine game is required (GateForge makes BG areas) and marked so; the others are optional.
   To paint the ground: Lionheart's textures or the user's own (Mi carpeta → Texturas).
   Each one is loaded by its own module (IEAREA / loadFolder / POR2 / TOEE / PSTIMP). With the browser's
   folder access (showDirectoryPicker) the folders are remembered (IndexedDB) and, with «load the games
   when GateForge opens», loaded again on start — the browser asks once for permission ("Allow on every
   visit" and it doesn't ask again). «Search a folder…» looks into a folder of games (Steam, GOG…) and
   recognises them by their files. Without that API (Firefox) each game is picked with a folder dialog.
   The target game (EET by default) is remembered; GateForge is made and tested for EET.
   ?nostart in the address (tests) skips the start screen. */
const GFSTART=(()=>{
  const VERSION='v16.0.1';
  const en=()=> typeof state!=='undefined' && state.lang==='en';
  const TX={
    es:{ lang:'Idioma', eyebrow:'Editor de mapas · Infinity Engine',
      tagline:'Crea y edita mapas para los juegos del Infinity Engine con piezas de Lionheart, Pool of Radiance, The Temple of Elemental Evil, Planescape: Torment y Neverwinter Nights 1 y 2.',
      newMap:'Nuevo mapa', openMap:'Abrir mapa…', openArea:'Abrir un área del juego…', needIe:'Necesita un juego del Infinity Engine en', deps:'Dependencias',
      games:'Juegos', loaded:(n,t)=>`${n} de ${t} cargados`, dest:'Destino', version:`GateForge ${VERSION} · F1: atajos de teclado`, close:'Cerrar',
      intro:'Los juegos de los que GateForge saca sus piezas. Todo se lee en tu equipo: no se sube nada.',
      target:'Juego de destino', targetHelp:'Para qué versión haces el mod. GateForge te avisa si usas algo que no existe en ella.',
      tEet:'EET (recomendado)', tBg2ee:'BG2: Enhanced Edition', tBg2:'BG2 clásico', tBgt:'BGT', tTutu:'Tutu',
      eetNote:'GateForge está pensado y probado para EET. Con otras versiones, algunas opciones pueden no ser del todo fiables.',
      otherNote:'Comprueba el área dentro del juego antes de publicar el mod.',
      footNote:'Pensado para EET · con otras versiones, algunas opciones pueden no ser del todo fiables',
      scanTitle:'Buscar juegos instalados', scanText:'Elige la carpeta donde tienes los juegos (Steam, GOG, discos…). GateForge mira dentro y reconoce cuáles hay.',
      scanBtn:'Buscar en una carpeta…', scanning:'Buscando…', foundIn:'En', useFound:'Usar los encontrados', notThere:'no está',
      noApi:'Este navegador no deja recordar carpetas: elige cada juego con su botón (Chrome o Edge sí lo permiten).',
      ok:'Cargado', loading:'Cargando…', perm:'Recordado · falta dar permiso', saved:'Recordado', none:'Sin cargar',
      choose:'Elegir carpeta…', change:'Cambiar…', permit:'Dar permiso', remove:'Quitar', load:'Cargar',
      auto:'Cargar los juegos', autoNeed:'Solo los que usa el mapa que abres (recomendado)', autoAll:'Todos, al abrir GateForge', autoOff:'Ninguno: los cargo yo',
      autoHelp:'Con «solo los que usa», al abrir un mapa se cargan solo sus juegos: va más ligero. La primera vez el navegador pide permiso para cada carpeta; si eliges «Permitir siempre», ya no vuelve a preguntar.',
      needLoad:'Cargando lo que usa este mapa', useLoad:'Cargando {g}…', useNeed:'Para esto hace falta {g}: cárgalo en Dependencias', zaxBare:'Lionheart no está cargado: el .zax saldrá sin sus piezas hasta que lo cargues (en Dependencias)', needPerm:'Este mapa usa {g}: pulsa su botón en Dependencias para darle permiso', needMissing:'Este mapa usa {g}: cárgalo en Dependencias',
      loadAll:'Cargar todo ahora', back:'Pantalla de inicio', backHint:'Abre o crea un mapa, o vuelve a la pantalla de inicio.',
      ieName:'Juego del Infinity Engine', subIe:'Áreas, tiles, objetos BAM y mapa del mundo (BG, EET, IWD…)', subLh:'Suelos, edificios y objetos (carpeta Data descomprimida)',
      subP2:'Salas y objetos para montar áreas (carpeta Data)', subTe:'Áreas, árboles, muebles, puertas y agua', subPst:'Áreas a escala BG y criaturas para BG2 EE', subNwn:'Sus áreas convertidas en mapas 2D con la cámara de BG', nwnuName:'Neverwinter Nights · tu carpeta', nwnuShort:'NWN · tu carpeta', subNwnu:'Tus módulos del editor (Aurora Toolset), tus haks y tu override: la carpeta Neverwinter Nights de Documentos', mods:'módulos tuyos', subNwn2:'Tus renders de edificios y objetos (carpeta NWN2-Renders): variaciones con «,» «.», giros con R', groups:'grupos', models:'modelos',
      game:'juego', exported:'carpeta exportada', areas:'áreas', files:'archivos',
      req:'Obligatoria', reqBadge:'Obligatorio', chipReq:'obligatorio',
      reqHelp:'GateForge hace áreas para Baldur’s Gate y los juegos del Infinity Engine: sin uno no puedes abrir áreas del juego, ver sus objetos ni comprobar tu mod. Elige su carpeta (EET, recomendado).',
      opt:'Opcionales', optHelp:'Juegos de los que sacar piezas para tus mapas. Ninguno es necesario: carga solo los que vayas a usar.',
      sysNote:'¿Chrome o Edge dicen que la carpeta <b>«contiene archivos del sistema»</b>? No dejan abrir carpetas como <b>Archivos de programa</b> o <b>Windows</b>. Copia la carpeta del juego (o solo su <b>Data</b>) a otro sitio, por ejemplo <b>E:\\Juegos</b>, y elige la copia: GateForge solo lee.',
      paintNote:'Para <b>pintar el terreno</b> necesitas <b>Lionheart</b> (sus texturas) o <b>tus propias texturas</b> en la carpeta <b>Texturas</b> de tu carpeta propia.',
      mine:'Carpeta propia', mineName:'Mi carpeta', mineSub:'Tus texturas, objetos y música en una carpeta tuya, fuera de GateForge: no se pierde al actualizar.',
      mineHow:'Elige una carpeta cualquiera de tu equipo y pon dentro estas tres:', mineTex:'para pintar el terreno (PNG, JPG)', mineObj:'imágenes para colocar en el mapa (PNG con transparencia)',
      mineMus:'la música de la pantalla de inicio (OGG, MP3, WAV), por orden de nombre', mineWhere:'En Archivos salen bajo «★ Mi carpeta»: las texturas en modo Terreno; los objetos, en modo Objetos y Área.',
      mineEmpty:'Aún no hay nada en Texturas, Objetos ni Música.', makeDirs:'Crear las carpetas', made:'Carpetas creadas: pon tus archivos dentro y pulsa «Cargar»',
      tex:'texturas', obj:'objetos', mus:'pistas de música', noMus:'sin música del menú',
      needIeStrong:'<b>Obligatorio:</b> un juego del Infinity Engine (BG, EET…). Cárgalo en', othersOpt:'Los demás son opcionales.' },
    en:{ lang:'Language', eyebrow:'Map editor · Infinity Engine',
      tagline:'Build and edit maps for Infinity Engine games with pieces from Lionheart, Pool of Radiance, The Temple of Elemental Evil, Planescape: Torment and Neverwinter Nights 1 and 2.',
      newMap:'New map', openMap:'Open map…', openArea:'Open a game area…', needIe:'Needs an Infinity Engine game in', deps:'Dependencies',
      games:'Games', loaded:(n,t)=>`${n} of ${t} loaded`, dest:'Target', version:`GateForge ${VERSION} · F1: keyboard shortcuts`, close:'Close',
      intro:'The games GateForge takes its pieces from. Everything is read on your computer: nothing is uploaded.',
      target:'Target game', targetHelp:'Which version your mod is for. GateForge warns you when you use something that version doesn’t have.',
      tEet:'EET (recommended)', tBg2ee:'BG2: Enhanced Edition', tBg2:'Classic BG2', tBgt:'BGT', tTutu:'Tutu',
      eetNote:'GateForge is made and tested for EET. With other versions, some options may not be fully reliable.',
      otherNote:'Check the area in the game before releasing your mod.',
      footNote:'Made for EET · with other versions, some options may not be fully reliable',
      scanTitle:'Find installed games', scanText:'Pick the folder where your games are (Steam, GOG, discs…). GateForge looks inside and recognises them.',
      scanBtn:'Search a folder…', scanning:'Searching…', foundIn:'In', useFound:'Use the ones found', notThere:'not there',
      noApi:'This browser can’t remember folders: pick each game with its button (Chrome and Edge can).',
      ok:'Loaded', loading:'Loading…', perm:'Remembered · needs permission', saved:'Remembered', none:'Not loaded',
      choose:'Choose folder…', change:'Change…', permit:'Allow', remove:'Remove', load:'Load',
      auto:'Load the games', autoNeed:'Only those the map you open uses (recommended)', autoAll:'All of them, when GateForge opens', autoOff:'None: I load them myself',
      autoHelp:'With «only those it uses», opening a map loads only its games: lighter. The first time, the browser asks permission for each folder; choose “Allow on every visit” and it won’t ask again.',
      needLoad:'Loading what this map uses', useLoad:'Loading {g}…', useNeed:'This needs {g}: load it in Dependencies', zaxBare:'Lionheart is not loaded: the .zax will come in without its pieces until you load it (in Dependencies)', needPerm:'This map uses {g}: press its button in Dependencies to allow it', needMissing:'This map uses {g}: load it in Dependencies',
      loadAll:'Load all now', back:'Start screen', backHint:'Open or create a map, or go back to the start screen.',
      ieName:'Infinity Engine game', subIe:'Areas, tiles, BAM objects and the world map (BG, EET, IWD…)', subLh:'Grounds, buildings and objects (unpacked Data folder)',
      subP2:'Rooms and objects to build areas (Data folder)', subTe:'Areas, trees, furniture, doors and water', subPst:'Areas at BG scale and creatures for BG2 EE', subNwn:'Its areas turned into 2D maps with the BG camera', nwnuName:'Neverwinter Nights · your folder', nwnuShort:'NWN · your folder', subNwnu:'Your modules from the editor (Aurora Toolset), your haks and your override: the Neverwinter Nights folder in Documents', mods:'modules of yours', subNwn2:'Your renders of buildings and objects (NWN2-Renders folder): variations with «,» «.», turns with R', groups:'groups', models:'models',
      game:'game', exported:'exported folder', areas:'areas', files:'files',
      req:'Required', reqBadge:'Required', chipReq:'required',
      reqHelp:'GateForge makes areas for Baldur’s Gate and the Infinity Engine games: without one you can’t open the game’s areas, see its objects or check your mod. Choose its folder (EET, recommended).',
      opt:'Optional', optHelp:'Games to take pieces from for your maps. None is needed: load only the ones you will use.',
      sysNote:'Chrome or Edge say the folder <b>«contains system files»</b>? They do not open folders like <b>Program Files</b> or <b>Windows</b>. Copy the game\'s folder (or just its <b>Data</b>) somewhere else, e.g. <b>E:\\Games</b>, and pick the copy: GateForge only reads.',
      paintNote:'To <b>paint the ground</b> you need <b>Lionheart</b> (its textures) or <b>your own textures</b> in the <b>Textures</b> folder of your own folder.',
      mine:'My own folder', mineName:'My folder', mineSub:'Your textures, objects and music in a folder of yours, outside GateForge: nothing is lost when you update.',
      mineHow:'Choose any folder on your computer and put these three in it:', mineTex:'to paint the ground (PNG, JPG)', mineObj:'pictures to place on the map (PNG with transparency)',
      mineMus:'the start screen’s music (OGG, MP3, WAV), in name order', mineWhere:'In Files they are under «★ My folder»: textures in Terrain mode; objects in Objects and Area mode.',
      mineEmpty:'Nothing in Textures, Objects or Music yet.', makeDirs:'Make the folders', made:'Folders made: put your files in them and press «Load»',
      tex:'textures', obj:'objects', mus:'music tracks', noMus:'no menu music',
      needIeStrong:'<b>Required:</b> an Infinity Engine game (BG, EET…). Load it in', othersOpt:'The others are optional.' } };
  const T=()=> TX[en()?'en':'es'];
  const LS={ get:(k,d)=>{ try{ const v=localStorage.getItem(k); return v==null? d : JSON.parse(v); }catch(_e){ return d; } }, set:(k,v)=>{ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(_e){} } };
  const HAS_FS= typeof window!=='undefined' && typeof window.showDirectoryPicker==='function';
  const SKIP=/^(movies|music|save|mpsave|temp|tempsave|cache2|screenshots|portraits|characters|scripts\.bak|\.git|_diagnosticos)$/i;

  /* ---------------------------------------------------------------- the games */
  const loadedLH=()=>{ if(typeof state==='undefined') return false; for(const v of state.files.values()) if(!v.mcz && !v.p2m && !v.tem && !v.por2 && !v.nwn && !v.nwi && !v.nwp && !v.cus) return true; return false; };
  const GAMES=[
    { id:'ie', icon:'assets/start/dep_ie.png', name:()=>T().ieName, short:'Infinity Engine', sub:()=>T().subIe,
      loaded:()=> typeof IERES!=='undefined' && IERES.loaded,
      detail:()=>{ try{ const i=IERES.info; return ` · ${i.kind==='game'? T().game : T().exported} · ${IERES.list('ARE').length} ${T().areas}`; }catch(_e){ return ''; } },
      keep:p=>!/\.(mve|wbm|bik|mp4|exe|dll|pdb|ogg|acm)$/i.test(p),
      load:async files=>{ await IEAREA.loadFolder(files,{noList:true}); },
      pick:()=>IEAREA.pickFolder({noList:true}) },
    { id:'lh', icon:'assets/start/dep_lh.png', name:()=>'Lionheart', short:'Lionheart', sub:()=>T().subLh,
      loaded:loadedLH, detail:()=>'', keep:p=>/\.(png|mdl16|frm16|seq16|zax)$/i.test(p),
      load:async files=>{ loadFolder(files); }, pick:()=>$('folderInput').click() },
    { id:'p2', icon:'assets/start/dep_p2.png', name:()=>'Pool of Radiance: Ruins of Myth Drannor', short:'Pool of Radiance', sub:()=>T().subP2,
      loaded:()=> typeof POR2!=='undefined' && POR2.ready, detail:()=>'', keep:p=>/\.(mcz|wmc|wmd|ink|cnk|txt|nfo|nat|lmm|mrk|cnb)$/i.test(p),
      load:async files=>{ await POR2.load(files); }, pick:()=>$('por2Input').click() },
    { id:'te', icon:'assets/start/dep_te.png', name:()=>'The Temple of Elemental Evil', short:'ToEE', sub:()=>T().subTe,
      loaded:()=> typeof TOEE!=='undefined' && TOEE.ready, detail:()=>'', keep:p=>/\.dat$/i.test(p),
      load:async files=>{ await TOEE.load(files); }, pick:()=>$('toeeInput').click() },
    { id:'pst', icon:'assets/start/dep_pst.png', name:()=>'Planescape: Torment EE', short:'Planescape', sub:()=>T().subPst,
      loaded:()=> typeof PSTRES!=='undefined' && PSTRES.loaded,
      detail:()=>{ try{ return ` · ${PSTRES.list('ARE').length} ${T().areas}`; }catch(_e){ return ''; } },
      keep:p=>!/\.(mve|wbm|bik|mp4|exe|dll|pdb|ogg|acm)$/i.test(p), load:async files=>{ await PSTIMP.loadFolder(files,true); }, pick:()=>PSTIMP.pickFolder(()=>draw()) },
    { id:'nwn', icon:'assets/start/dep_nwn.png', name:()=>'Neverwinter Nights: Enhanced Edition', short:'NWN', sub:()=>T().subNwn,
      loaded:()=> typeof NWN1!=='undefined' && NWN1.ready,
      detail:()=>{ try{ return ` · ${NWN1.counts.modules} ${state.lang==='en'?'modules':'módulos'}`; }catch(_e){ return ''; } },
      keep:p=> typeof NWN1!=='undefined' && NWN1.keep(p), load:async files=>{ await NWN1.load(files); }, pick:()=>$('nwnInput').click() },
    // the user's NWN folder (v12.6): goes with NWN (not a game of its own: not counted, no chip of its own)
    { id:'nwnu', companion:'nwn', icon:'assets/start/dep_nwn.png', name:()=>T().nwnuName, get short(){ return T().nwnuShort; }, sub:()=>T().subNwnu,
      loaded:()=> typeof NWN1!=='undefined' && NWN1.userReady,
      detail:()=>{ try{ const i=NWN1.userInfo; return i? ` · ${i.modules} ${T().mods} · ${i.haks} haks` : ''; }catch(_e){ return ''; } },
      dirs:/^(modules|hak|override|development|tlk)$/i,
      keep:p=> typeof NWN1!=='undefined' && NWN1.keepUser(p), load:async files=>{ await NWN1.loadUser(files); }, pick:()=>$('nwnuInput').click() },
    { id:'nwn2', icon:'assets/start/dep_nwn2.png', name:()=>'Neverwinter Nights 2 · renders', short:'NWN2', sub:()=>T().subNwn2,
      loaded:()=> typeof NWN2!=='undefined' && NWN2.ready,
      detail:()=>{ try{ const c=NWN2.counts; return ` · ${c.groups} ${T().groups} · ${c.models} ${T().models}`; }catch(_e){ return ''; } },
      keep:p=>/\.png$/i.test(p) && !/\/_[^\/]*\//.test(p), load:async files=>{ NWN2.load(files); }, pick:()=>$('nwn2Input').click() },
    // my own folder (loader/custom_folder.js): textures, objects, menu music — not a game
    { id:'cus', custom:true, icon:'assets/start/dep_custom.png', name:()=>T().mineName, get short(){ return T().mineName; }, sub:()=>T().mineSub,
      loaded:()=> typeof MYDEP!=='undefined' && MYDEP.ready,
      detail:()=>{ try{ const c=MYDEP.counts; return ` · ${c.tex} ${T().tex} · ${c.obj} ${T().obj} · ${c.mus? c.mus+' '+T().mus : T().noMus}`; }catch(_e){ return ''; } },
      keep:p=> typeof MYDEP!=='undefined' && MYDEP.keep(p), load:async files=>{ MYDEP.load(files); }, pick:()=>pickMine() } ];
  const GAMESONLY=()=>GAMES.filter(g=>!g.custom && !g.companion);
  // without folder access: a folder dialog of the browser
  function pickMine(){ const i=document.createElement('input'); i.type='file'; i.webkitdirectory=true; i.multiple=true;
    i.onchange=()=>{ const f=[...i.files].filter(x=>MYDEP.keep(x.webkitRelativePath||x.name)); MYDEP.load(f); draw(); }; i.click(); }
  const G=id=>GAMES.find(g=>g.id===id);

  /* ---------------------------------------------------------------- remembered folders (IndexedDB) */
  const DB='gateforge-deps', ST='h';
  function idb(){ return new Promise((ok,ko)=>{ const r=indexedDB.open(DB,1); r.onupgradeneeded=()=>{ if(!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST); }; r.onsuccess=()=>ok(r.result); r.onerror=()=>ko(r.error); }); }
  async function idbDo(mode, fn){ const d=await idb(); try{ return await new Promise((ok,ko)=>{ const t=d.transaction(ST,mode), s=t.objectStore(ST), q=fn(s); t.oncomplete=()=>ok(q&&q.result); t.onerror=()=>ko(t.error); }); } finally{ d.close(); } }
  const saveH=(id,h,path)=>idbDo('readwrite',s=>s.put({h,path},id)).catch(e=>console.warn('deps',e));
  const delH=id=>idbDo('readwrite',s=>s.delete(id)).catch(e=>console.warn('deps',e));
  const getH=id=>idbDo('readonly',s=>s.get(id)).catch(()=>null);

  /* status of each game: ok · loading · perm (remembered, needs a click) · saved (remembered) · none */
  const S={ status:{}, prog:{}, path:{}, handles:{}, open:false, scan:null, scanning:false, target:LS.get('gf.target','eet'), load:LS.get('gf.deps.load', LS.get('gf.deps.auto',true)===false? 'off' : 'need'), idx:0, el:null };
  const statusOf=g=> S.status[g.id]==='loading' ? 'loading' : g.loaded() ? 'ok' : (S.status[g.id]||'none');

  // a folder handle → File[] with the paths the loaders expect (webkitRelativePath = «folder/sub/file»)
  // the files of a remembered folder: first the list, then the files in batches of 64 at a time, letting the page
  // breathe between batches (Lionheart's Data has ~23 000: one by one, it took long and the page stuttered)
  const pause=()=>new Promise(r=>setTimeout(r,0));
  // dirs: only these folders where they are (e.g. modules, hak… of the user's NWN folder: not saves, nwsync, logs…)
  async function filesOf(h, keep, onProgress, dirs){
    const list=[], root=h.name; let seen=0;
    async function walk(dh, rel, depth, inside){
      const E=[]; for await (const x of dh.entries()) E.push(x);
      const here= !inside && dirs && E.some(([n,e])=>e.kind==='directory' && dirs.test(n));
      for(const [name, e] of E){
        const p=rel? rel+'/'+name : name;
        if(e.kind==='directory'){ if(here && !dirs.test(name)) continue; if(depth<8 && !SKIP.test(name)) await walk(e, p, depth+1, inside||here); continue; }
        if(++seen%2000===0) await pause();
        if(keep && !keep(root+'/'+p)) continue;
        list.push([e, root+'/'+p]);
      }
    }
    await walk(h,'',0,!dirs);
    const out=[], B=64;
    for(let i=0;i<list.length;i+=B){
      const part=await Promise.all(list.slice(i,i+B).map(([e,rp])=>e.getFile().then(f=>{ Object.defineProperty(f,'webkitRelativePath',{value:rp, configurable:true}); return f; }, ()=>null)));
      for(const f of part) if(f) out.push(f);
      if(onProgress) onProgress(out.length, list.length);
      await pause();
    }
    return out;
  }
  let progT=0;
  async function loadHandle(id, h){
    const g=G(id); S.status[id]='loading'; S.prog[id]=null; draw();
    const prog=(n,tot)=>{ S.prog[id]=[n,tot]; const now=Date.now(); if(now-progT>350){ progT=now; draw(); } };
    try{ const files=await filesOf(h, g.keep, prog, g.dirs); S.prog[id]=null; draw(); await pause(); await g.load(files); S.status[id]= g.loaded()? 'ok' : 'saved'; }
    catch(e){ console.error(e); S.status[id]='saved'; toast('⚠ '+g.short+': '+(e&&e.message||e),true); }
    draw();
  }
  async function permitted(h, ask){
    try{ const o={mode:'read'}; if(await h.queryPermission(o)==='granted') return true; return ask ? (await h.requestPermission(o))==='granted' : false; }catch(_e){ return false; }
  }
  async function choose(id){
    const g=G(id);
    if(!HAS_FS){ g.pick(); watch(id); return; }
    let h; try{ h=await window.showDirectoryPicker({id:'gf-'+id, mode:'read'}); }catch(_e){ return; }
    S.handles[id]=h; S.path[id]=h.name; await saveH(id,h,h.name); await loadHandle(id,h);
  }
  async function permit(id){ const h=S.handles[id]; if(!h) return choose(id); if(await permitted(h,true)) await loadHandle(id,h); else draw(); }
  async function remove(id){ delete S.handles[id]; delete S.path[id]; S.status[id]='none'; await delH(id); draw(); }
  async function loadAll(){
    for(const g of GAMES){ const h=S.handles[g.id]; if(!h || g.loaded()) continue; if(await permitted(h,true)) await loadHandle(g.id,h); }
    draw();
  }
  // without folder access the module's own dialog loads it: show it as loaded when it is
  function watch(id){ const t0=Date.now(); const iv=setInterval(()=>{ if(G(id).loaded() || Date.now()-t0>600000){ clearInterval(iv); draw(); } },700); }

  /* ---------------------------------------------------------------- «search a folder»: recognise the games by their files */
  async function names(dh, max){ const out=new Map(); let n=0; for await (const [name,e] of dh.entries()){ out.set(name.toLowerCase(), e); if(++n>=(max||400)) break; } return out; }
  async function sniff(dh){
    const N=await names(dh), has=n=>N.has(n), dir=n=>{ const e=N.get(n); return e && e.kind==='directory' ? e : null; }, nm=dh.name.toLowerCase();
    const hits=[];
    if(has('chitin.key')){
      if(has('torment.exe') || /torment|planescape/.test(nm)) hits.push({id:'pst', h:dh, label:dh.name});
      else hits.push({id:'ie', h:dh, label:dh.name, rank: /eet/.test(nm)||has('eet')? 3 : /ii|bg2|sod|baldur/.test(nm)? 2 : 1});
    }
    else if(dir('are') && dir('wed') && dir('tis')) hits.push({id: /pst|torment|planescape/.test(nm)? 'pst' : 'ie', h:dh, label:dh.name, rank:0});
    if(has('toee.exe') || has('toee1.dat')) hits.push({id:'te', h:dh, label:dh.name});
    if(dir('data') && dir('lang')){ const D=await names(dir('data'),3000); if(D.has('nwn_base.key')) hits.push({id:'nwn', h:dh, label:dh.name}); }   // NWN:EE: data/nwn_base.key, lang
    if(dir('modules') && (dir('hak') || dir('override')) && (dir('localvault') || dir('servervault') || dir('tlk') || has('nwnplayer.ini') || has('settings.tml')))
      hits.push({id:'nwnu', h:dh, label:dh.name});                                  // the user's NWN folder (Documents/Neverwinter Nights)
    { const plc=[...N.keys()].filter(k=>/^plc_/.test(k)).length;                      // NWN2-Renders: PLC_… folders (+ grupos.csv)
      if(plc>=20 || (plc && has('grupos.csv'))) hits.push({id:'nwn2', h:dh, label:dh.name}); }
    if(has('pool_ii.exe') && dir('data')) hits.push({id:'p2', h:dir('data'), label:dh.name+'/Data'});
    else if(nm==='data' && [...N.keys()].some(k=>/\.(mcz|wmd)$/.test(k))) hits.push({id:'p2', h:dh, label:dh.name});
    if(dir('cache') && (nm==='data' || dir('levels'))) hits.push({id:'lh', h:dh, label:dh.name});
    else if(has('lionheart.exe') && dir('data')){ const D=await names(dir('data')); if(D.has('cache')) hits.push({id:'lh', h:dir('data'), label:dh.name+'/Data'}); }
    return {N, hits};
  }
  async function scan(root){
    if(!root){ if(!HAS_FS) return; try{ root=await window.showDirectoryPicker({id:'gf-games', mode:'read'}); }catch(_e){ return; } }
    S.scanning=true; draw();
    const found={}, seen=new Set(), queue=[{h:root, d:0}];
    const keepBest=(x)=>{ const cur=found[x.id]; if(!cur || (x.rank||0)>(cur.rank||0)) found[x.id]=x; };
    try{
      while(queue.length){
        const {h,d}=queue.shift(); if(seen.size>1500) break;
        const key=h.name+'|'+d+'|'+seen.size; seen.add(key);
        const {N, hits}=await sniff(h); hits.forEach(keepBest);
        if(hits.length || d>=5) continue;                              // a game is not searched inside; Steam/steamapps/common/X is 4 down
        for(const [n,e] of N) if(e.kind==='directory' && !SKIP.test(n) && !/^(windows|program ?data|\$recycle\.bin|system volume information|override|data|lang|cache|sounds)$/i.test(n)) queue.push({h:e, d:d+1});
      }
    }catch(e){ console.warn('scan',e); }
    S.scan={root:root.name, found}; S.scanning=false; draw();
    return found;
  }
  async function useFound(){
    const F=(S.scan&&S.scan.found)||{};
    for(const id of Object.keys(F)){ const x=F[id]; S.handles[id]=x.h; S.path[id]=(S.scan.root+'/'+x.label).replace(/\/+/g,'/'); await saveH(id,x.h,S.path[id]); }
    for(const id of Object.keys(F)) await loadHandle(id, F[id].h);
  }

  /* ---------------------------------------------------------------- the screen */
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const ICON={ plus:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    folder:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H7.5a2 2 0 0 0-1.9 1.4L3 19z"/><path d="M3 19l2.6-7.6A2 2 0 0 1 7.5 10H22l-2.7 8a2 2 0 0 1-1.9 1z"/></svg>',
    map:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/></svg>',
    sliders:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
    x:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    search:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    brush:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9fc8ff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none;margin-top:1px"><path d="M14.5 4.5l5 5L11 18l-5-5z"/><path d="M6 13c-2 0-3 1.5-3 3.2C3 18 2 19 2 19s3.5 1 5.3-.8C8.6 16.9 8 15 8 15"/></svg>',
    warn:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#e8b54b" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true" style="flex:none;margin-top:1px"><path d="M12 3.5L22 20.5H2z"/><path d="M12 10v4.5M12 17.6v.1"/></svg>' };
  const FLAGS={ es:'<svg width="20" height="14" viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#c60b1e"/><rect y="5" width="30" height="10" fill="#ffc400"/></svg>',
    en:'<svg width="20" height="14" viewBox="0 0 60 30" aria-hidden="true"><rect width="60" height="30" fill="#012169"/><path d="M0,0 60,30M60,0 0,30" stroke="#fff" stroke-width="6"/><path d="M0,0 60,30M60,0 0,30" stroke="#c8102e" stroke-width="2.5"/><path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/><path d="M30,0v30M0,15h60" stroke="#c8102e" stroke-width="6"/></svg>' };
  const TARGETS=()=>[['eet',T().tEet],['bg2ee',T().tBg2ee],['bg2',T().tBg2],['bgt',T().tBgt],['tutu',T().tTutu]];
  const SHORT={eet:'EET', bg2ee:'BG2 EE', bg2:'BG2', bgt:'BGT', tutu:'Tutu'};

  function build(){
    const el=document.createElement('div'); el.id='gfStart'; el.setAttribute('role','dialog'); el.setAttribute('aria-label','GateForge');
    el.innerHTML=[1,2,3,4].map((n,i)=>`<img class="gfs-slide ${i%2?'gfs-kb2':'gfs-kb1'}${i===0?' on':''}" src="assets/start/fondo${n}.jpg" alt="" draggable="false">`).join('')
      +`<div class="gfs-shade1"></div><div class="gfs-shade2"></div><div class="gfs-ui"></div>`;
    document.body.appendChild(el); S.el=el;
    el.addEventListener('click', onClick); el.addEventListener('change', onChange);
    el.addEventListener('keydown', e=>{ if(e.key==='Escape' && S.open){ S.open=false; draw(); e.stopPropagation(); } });
    // slides: cross-fade every 9 s (only while the screen shows)
    setInterval(()=>{ if(!visible() || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
      const im=el.querySelectorAll('.gfs-slide'); S.idx=(S.idx+1)%im.length; im.forEach((x,i)=>x.classList.toggle('on',i===S.idx)); }, 9000);
  }
  function draw(){
    if(!S.el) return; const t=T(), ui=S.el.querySelector('.gfs-ui');
    const L=en()?'en':'es', n=GAMESONLY().filter(g=>statusOf(g)==='ok').length, ieOk=G('ie').loaded();
    const chip=g=>{ const s=statusOf(g), req=g.id==='ie'; return `<button class="gfs-chip${s==='ok'?' ok':''}${req?' req':''}${g.custom?' mine':''}" data-a="deps" title="${esc(g.name())}${req? ' · '+esc(t.chipReq) : ''} · ${esc(stText(g,s))}"><img src="${g.icon}" alt="">${esc(g.short)}${req? `<span class="gfs-reqmark" aria-label="${esc(t.chipReq)}">${esc(t.chipReq)}</span>` : ''}<span class="gfs-dot ${s}"></span></button>`; };
    ui.innerHTML=`
      <header class="gfs-head"><span class="gfs-lang-l">${t.lang}</span>
        <button class="gfs-lang" data-a="lang" data-l="es" aria-pressed="${L==='es'}">${FLAGS.es}Español</button>
        <button class="gfs-lang" data-a="lang" data-l="en" aria-pressed="${L==='en'}">${FLAGS.en}English</button></header>
      <main class="gfs-main"><div class="gfs-col">
        <div class="gfs-eyebrow">${t.eyebrow}</div>
        <h1 class="gfs-title">GateForge</h1>
        <svg width="220" height="14" viewBox="0 0 220 14" aria-hidden="true"><path d="M0 7H96M124 7H220" stroke="#ecc877" stroke-opacity="0.5" stroke-width="1"/><path d="M110 1L116 7L110 13L104 7Z" fill="none" stroke="#ecc877" stroke-width="1.2"/><circle cx="110" cy="7" r="1.6" fill="#ecc877"/></svg>
        <p class="gfs-tag">${t.tagline}</p>
        <div class="gfs-acts">
          <button class="gfs-new" data-a="new">${ICON.plus}${t.newMap}</button>
          <button class="gfs-sec" data-a="open">${ICON.folder}${t.openMap}</button>
          <button class="gfs-sec" data-a="area">${ICON.map}${t.openArea}</button>
          ${ieOk? '' : `<div class="gfs-need req">${ICON.warn}<span>${t.needIeStrong} <button data-a="deps">${t.deps}</button>. ${t.othersOpt}</span></div>`}
        </div><div id="gfsExtra"></div></div></main>
      <footer class="gfs-foot">
        <div><div class="gfs-games-h"><b>${t.games}</b><span>${t.loaded(n,GAMESONLY().length)} · ${t.dest}: <span style="color:${S.target==='eet'?'#d6d0c3':'#ecc877'}">${SHORT[S.target]||'EET'}</span></span></div>
          <div class="gfs-chips">${GAMES.filter(g=>!g.companion).map(chip).join('')}<button class="gfs-depsbtn" data-a="deps">${ICON.sliders}${t.deps}</button></div></div>
        <div class="gfs-right"><div class="n">${t.footNote}</div><div class="v">${t.version}</div></div>
      </footer>
      ${S.open? deps() : ''}`;
    if(typeof GFDOC!=='undefined') GFDOC.renderStart(S.el.querySelector('#gfsExtra'));
    if(S.host && !S.host.hidden) S.host.innerHTML=deps();
  }
  // the same drawer over the editor (Juegos ▸ Dependencias…, the ▾ of a game, the target in the menu bar)
  function openDeps(){
    if(visible()){ S.open=true; draw(); return; }
    if(!S.host){ const h=document.createElement('div'); h.id='gfDepsHost'; h.hidden=true; document.body.appendChild(h); S.host=h;
      h.addEventListener('click', onClick); h.addEventListener('change', onChange);
      h.addEventListener('keydown', e=>{ if(e.key==='Escape'){ closeDeps(); e.stopPropagation(); } }); }
    S.host.hidden=false; draw(); const x=S.host.querySelector('.gfs-x'); if(x) x.focus();
  }
  function closeDeps(){ if(S.host){ S.host.hidden=true; S.host.innerHTML=''; } if(typeof GFMENU!=='undefined') GFMENU.tick(); }
  function stText(g,s){ const t=T(), pr=S.prog[g.id]; return s==='ok'? t.ok+g.detail() : s==='loading'? t.loading+(pr? ` ${pr[0].toLocaleString(en()?'en-GB':'es-ES')} / ${pr[1].toLocaleString(en()?'en-GB':'es-ES')}` : '') : s==='perm'? t.perm : s==='saved'? t.saved : t.none; }
  function deps(){
    const t=T(), F=S.scan&&S.scan.found;
    const card=g=>{ const s=statusOf(g), has=!!S.handles[g.id];
      const act= s==='ok'? `<button data-a="choose" data-g="${g.id}">${t.change}</button>` : s==='perm'? `<button class="pri" data-a="permit" data-g="${g.id}">${t.permit}</button>`
        : s==='saved'? `<button class="pri" data-a="permit" data-g="${g.id}">${t.load}</button>` : s==='loading'? '' : `<button class="pri" data-a="choose" data-g="${g.id}">${t.choose}</button>`;
      const badge= g.id==='ie' ? `<span class="gfs-badge">${t.reqBadge}</span>` : '';
      // my folder: what to put in it, and the folders made for you when it is empty
      const mine= !g.custom ? '' : `<div class="gfs-mine"><div class="h">${t.mineHow}</div>
          <div class="row"><span class="d">📁 ${en()?'Textures':'Texturas'}</span><span>${t.mineTex}</span></div>
          <div class="row"><span class="d">📁 ${en()?'Objects':'Objetos'}</span><span>${t.mineObj}</span></div>
          <div class="row"><span class="d">📁 ${en()?'Music':'Música'}</span><span>${t.mineMus}</span></div>
          <div class="w">${t.mineWhere}</div>
          ${s==='ok' && typeof MYDEP!=='undefined' && !MYDEP.counts.tex && !MYDEP.counts.obj && !MYDEP.counts.mus ? `<div class="empty">${t.mineEmpty}</div>` : ''}
          ${HAS_FS && has && s==='ok' && typeof MYDEP!=='undefined' && (!MYDEP.counts.tex || !MYDEP.counts.obj || !MYDEP.counts.mus) ? `<button class="gfs-btn2" data-a="makeDirs">📁 ${t.makeDirs}</button>` : ''}</div>`;
      return `<div class="gfs-card${g.id==='ie'?' req':''}${g.custom?' mine':''}" data-card="${g.id}"><img src="${g.icon}" alt=""><div class="b"><div class="nm">${esc(g.name())}${badge}</div><div class="sub">${esc(g.sub())}</div>
        <div class="st ${s}"><span class="gfs-dot ${s}"></span>${esc(stText(g,s))}</div>
        ${S.path[g.id]? `<div class="path" title="${esc(S.path[g.id])}">${esc(S.path[g.id])}</div>` : ''}
        <div class="acts">${act}${has && s!=='loading'? `<button class="rm" data-a="remove" data-g="${g.id}">${t.remove}</button>` : ''}</div>${mine}</div></div>`; };
    return `<button class="gfs-veil" data-a="close" aria-label="${t.close}"></button>
      <aside class="gfs-deps" role="dialog" aria-label="${t.deps}">
        <div class="gfs-deps-h"><h2>${t.deps}</h2><button class="gfs-x" data-a="close" aria-label="${t.close}">${ICON.x}</button></div>
        <p class="gfs-p">${t.intro}</p>
        <section class="gfs-sect"><label class="gfs-lab" for="gfsTarget">${t.target}</label><div class="gfs-help">${t.targetHelp}</div>
          <select class="gfs-sel" id="gfsTarget">${TARGETS().map(([id,l])=>`<option value="${id}" ${S.target===id?'selected':''}>${l}</option>`).join('')}</select>
          <div class="gfs-note${S.target==='eet'?'':' warn'}" role="note">${ICON.warn}<div><div>${t.eetNote}</div>${S.target==='eet'?'':`<b>${t.otherNote}</b>`}</div></div></section>
        <section class="gfs-scan"><div class="gfs-lab">${t.scanTitle}</div><div class="gfs-help">${HAS_FS? t.scanText : t.noApi}</div>
          ${HAS_FS? `<button class="gfs-btn" data-a="scan" ${S.scanning?'disabled':''}>${ICON.search}${S.scanning? t.scanning : t.scanBtn}</button>` : ''}
          ${F? `<div class="gfs-found"><div class="w">${t.foundIn} <span>${esc(S.scan.root)}</span></div>
            ${GAMES.filter(g=>!g.custom).map(g=> F[g.id] ? `<div class="f"><i>✓</i>${esc(g.name())} <span>· ${esc(F[g.id].label)}</span></div>` : `<div class="f no"><i>–</i>${esc(g.name())} — ${t.notThere}</div>`).join('')}
            ${Object.keys(F).length? `<button class="gfs-btn2" data-a="useFound">${t.useFound}</button>` : ''}</div>` : ''}
        </section>
        ${HAS_FS? `<div class="gfs-note sys" role="note">${ICON.folder}<div>${t.sysNote}</div></div>` : ''}
        <div class="gfs-secth req">${t.req}</div><div class="gfs-help">${t.reqHelp}</div>
        <div class="gfs-cards">${card(G('ie'))}</div>
        <div class="gfs-secth">${t.opt}</div><div class="gfs-help">${t.optHelp}</div>
        <div class="gfs-note paint" role="note">${ICON.brush}<div>${t.paintNote}</div></div>
        <div class="gfs-cards">${GAMESONLY().filter(g=>g.id!=='ie').map(g=>card(g)+GAMES.filter(c=>c.companion===g.id).map(c=>card(c)).join('')).join('')}</div>
        <div class="gfs-secth mine">${t.mine}</div>
        <div class="gfs-cards">${card(G('cus'))}</div>
        ${HAS_FS? `<div class="gfs-auto"><div class="gfs-lab">${t.auto}</div>
          <div class="gfs-opts" role="radiogroup">${[['need',t.autoNeed],['all',t.autoAll],['off',t.autoOff]].map(([k,l])=>`<button class="gfs-opt" data-a="load" data-k="${k}" role="radio" aria-checked="${S.load===k}"><i></i>${l}</button>`).join('')}</div>
          <div class="gfs-help">${t.autoHelp}</div><button class="gfs-btn2" data-a="loadAll">${t.loadAll}</button></div>` : ''}
      </aside>`;
  }
  function onClick(e){
    const b=e.target.closest('[data-a]'); if(!b || !(S.el.contains(b) || (S.host && S.host.contains(b)))) return;
    const a=b.dataset.a, id=b.dataset.g;
    if(a==='close' && S.host && S.host.contains(b)){ closeDeps(); return; }
    if(a==='lang'){ setLang(b.dataset.l); return; }
    if(a==='deps'){ S.open=true; draw(); return; }
    if(a==='close'){ S.open=false; draw(); return; }
    if(a==='new'){ if(typeof NEWMAP!=='undefined') NEWMAP.open(); else { hide(); $('btnNew').onclick(); } return; }   // the dialog shows over this screen; it goes when the map is made
    if(a==='open'){ if(typeof GFDOC==='undefined'){ hide(); $('mapInput').click(); return; }
      GFDOC.open().then(r=>{ if(r) hide(); }); return; }
    if(a==='area'){ if(!G('ie').loaded()){ S.open=true; draw(); const c=S.el.querySelector('[data-card="ie"]'); if(c) c.scrollIntoView({block:'center'}); return; } hide(); IEAREA.openDialog(); return; }
    if(a==='choose') return void choose(id);
    if(a==='permit') return void permit(id);
    if(a==='remove') return void remove(id);
    if(a==='scan') return void scan();
    if(a==='useFound') return void useFound();
    if(a==='loadAll') return void loadAll();
    if(a==='makeDirs') return void (async()=>{ const h=S.handles.cus; if(!h) return; if(await MYDEP.makeDirs(h)){ toast('📁 '+T().made); await loadHandle('cus',h); } })();
    if(a==='load'){ S.load=b.dataset.k; LS.set('gf.deps.load',S.load); draw(); return; }
  }
  function onChange(e){ if(e.target.id==='gfsTarget'){ S.target=e.target.value; LS.set('gf.target',S.target); draw(); } }

  /* ---------------------------------------------------------------- show / hide */
  const visible=()=> !!S.el && !S.el.hidden && !S.el.classList.contains('gfs-out');
  function show(){
    if(!S.el) build(); S.el.hidden=false; S.el.classList.remove('gfs-out'); document.body.classList.add('gfs-on'); draw();
    if(typeof MENUMUSIC!=='undefined') MENUMUSIC.sync();
  }
  function hide(){
    if(!S.el) return; S.open=false; S.el.classList.add('gfs-out'); document.body.classList.remove('gfs-on');
    setTimeout(()=>{ if(S.el.classList.contains('gfs-out')) S.el.hidden=true; },480);
    if(typeof MENUMUSIC!=='undefined') MENUMUSIC.sync();
  }
  // the old cover behind: a way back
  function backPanel(){
    const em=$('empty'); if(!em || em.querySelector('.gfs-back')) return;
    const d=document.createElement('div'); d.className='gfs-back';
    d.innerHTML=`<b>GateForge</b><span class="h"></span><button type="button">⟵ <span class="l"></span></button>`;
    d.querySelector('button').onclick=()=>show(); em.appendChild(d); backText();
  }
  function backText(){ const d=document.querySelector('#empty .gfs-back'); if(!d) return; d.querySelector('.h').textContent=T().backHint; d.querySelector('.l').textContent=T().back; }

  async function init(){
    backPanel();
    // remembered folders: load them again (if «load on open» and the browser still allows it)
    const queue=[], ask=[];
    if(typeof indexedDB!=='undefined') for(const g of GAMES){
      const r=await getH(g.id); if(!r || !r.h) continue;
      S.handles[g.id]=r.h; S.path[g.id]=r.path||r.h.name; S.status[g.id]='perm';
      const always= !!g.custom;                              // my folder: its music plays here
      if(await permitted(r.h,false)){ S.status[g.id]='saved'; if(S.load==='all' || always) queue.push([g.id, r.h]); }
      else if(always) ask.push([g.id, r.h]);
    }
    if(ask.length) askOnClick(ask);
    draw();
    wrapTools();
    // one game after another (all five at once fought for the page), once the start screen has shown
    queue.sort((a,b)=>(b[0]==='cus')-(a[0]==='cus'));
    if(queue.length){ await new Promise(r=>setTimeout(r, queue[0][0]==='cus'? 0 : 700)); for(const [id,h] of queue){ if(!G(id).loaded()) await loadHandle(id,h); } }
  }
  // remembered, but the browser wants a click to read them again: on the first click or key, ask (once)
  function askOnClick(list){
    const go=async()=>{ removeEventListener('pointerdown',go,true); removeEventListener('keydown',go,true);
      for(const [id,h] of list){ if(G(id).loaded()) continue; if(await permitted(h,true)) await loadHandle(id,h); else { S.status[id]='perm'; draw(); } } };
    addEventListener('pointerdown',go,true); addEventListener('keydown',go,true);
  }
  /* A game's tool is opened (importing a .zax, building with Pool of Radiance rooms, a ToEE map…) and the game is
     remembered but not loaded — GateForge loads only what a map uses when it opens: load it now (the click lets
     the browser ask). True when the game is loaded. */
  async function use(id){
    const g=G(id); if(!g || g.loaded()) return true;
    for(let i=0;i<900 && S.status[id]==='loading';i++) await new Promise(r=>setTimeout(r,100));
    if(g.loaded()) return true;
    if(!HAS_FS) return false;
    const h=S.handles[id] || ((await getH(id))||{}).h; if(!h) return false;
    S.handles[id]=h;
    if(!(await permitted(h,false)) && !(await permitted(h,true))){ S.status[id]='perm'; draw(); return false; }
    toast('🎲 '+T().useLoad.replace('{g}',g.short)); await loadHandle(id,h); return g.loaded();
  }
  // every tool that needs a game goes through use() first
  function wrapTools(){
    // also: folders that go with it, used when remembered (the user's NWN folder with NWN)
    const W=(obj,fn,id,also)=>{ if(!obj || typeof obj[fn]!=='function' || obj[fn]._gf) return; const f=obj[fn];
      const w=async function(...a){ if(!G(id).loaded()) await use(id); for(const x of also||[]) if(!G(x).loaded() && S.handles[x]) await use(x); return f.apply(this,a); }; w._gf=true; obj[fn]=w; };
    if(typeof POR2!=='undefined') W(POR2,'dialog','p2'); if(typeof TOEE!=='undefined') W(TOEE,'dialog','te');
    if(typeof NWN1!=='undefined'){ W(NWN1,'dialog','nwn',['nwnu']); W(NWN1,'styles','nwn',['nwnu']); } if(typeof PSTIMP!=='undefined') W(PSTIMP,'dialog','pst');
    if(typeof IEAREA!=='undefined') W(IEAREA,'openDialog','ie'); if(typeof LHDUN!=='undefined') W(LHDUN,'dialog','lh');
    // buttons: a .zax without Lionheart comes in without its pieces (they appear once it is loaded); the others ask for their folder themselves
    for(const [b,id,warn] of [['btnZax','lh','zaxBare'],['btnWorldmap','ie'],['btnCreRecolor','ie'],['btnCreBam','pst']]){
      const el=$(b); if(!el || el._gf || typeof el.onclick!=='function') continue; const f=el.onclick;
      el.onclick=async function(e){ if(!G(id).loaded() && !(await use(id)) && warn) toast('🎲 '+T()[warn], true); return f.call(this,e); };
      el._gf=true; }
  }
  function start(){
    const skip= /[?&]nostart\b/.test(location.search) || LS.get('gf.nostart',false);
    build(); if(skip){ S.el.hidden=true; S.el.classList.add('gfs-out'); } else { document.body.classList.add('gfs-on'); }
    draw(); init();
    if(typeof MENUMUSIC!=='undefined') MENUMUSIC.sync();
  }
  function lang(){ draw(); backText(); if(typeof MYDEP!=='undefined') MYDEP.relabel(); }

  /* ---------------------------------------------------------------- the games a map uses */
  // the interior tilesets of NWN:EE itself (any other comes from the user's folder)
  const NWN_BASE_SETS=new Set(['tin01','tic01','tdc01','tde01','tdm01','tdr01','tds01','tib01','tid01','tii01','tsw01','tdt01','tni01','tni02','twc03','tbw01','ttr01','tcn01','tms01','ttd01','ttf01','ttf02','tts01','tts02','tti01','ttu01','tno01','ttz01','trm02','trs02','tcm02','tss13','dag01']);
  function needs(m){
    const n=new Set(), src=m && m.source || {};
    for(const o of (m&&m.objects)||[]){ const p=String(o.path||'');
      // an NWN interior piece of a custom tileset also needs the user's NWN folder
      if(p.startsWith('NWN2\\')) n.add('nwn2'); else if(p.startsWith('NWNI\\')){ n.add('nwn'); if(!NWN_BASE_SETS.has(p.split('\\')[1])) n.add('nwnu'); } else if(p.startsWith('NWNP\\')){ n.add('nwn'); if(p[5]==='u') n.add('nwnu'); } else if(p.startsWith('PoR2\\')) n.add('p2'); else if(p.includes('🏛 ToEE')) n.add('te');
      else if(p.startsWith('Custom\\')) n.add('cus');
      else if(/^(Cache|Data)\\/i.test(p) || (typeof isMdlKey==='function' && isMdlKey(p))) n.add('lh'); }
    for(const L of (m&&m.terrainLayers)||[]){
      if(L.texKey && String(L.texKey).startsWith('Custom\\')) n.add('cus');
      if(L.kind==='lhground') n.add('lh'); else if(L.kind==='ietiles') n.add(L.src==='pst'? 'pst' : 'ie');
      else if(L.kind==='toeeground') n.add('te'); else if(L.kind==='nwnground'){ n.add('nwn'); if(L.user) n.add('nwnu'); } }
    if(typeof NWNSTYLE!=='undefined' && NWNSTYLE.mapUsesCus(m)) n.add('cus');            // a texture style takes pictures from «Mi carpeta»
    if(src.ie) n.add('ie'); if(src.pst) n.add('pst'); if(src.kind==='nwn' && src.user) n.add('nwnu');
    ({toee:'te', por2:'p2', nwn:'nwn', zax:'lh'})[src.kind] && n.add(({toee:'te', por2:'p2', nwn:'nwn', zax:'lh'})[src.kind]);
    return [...n].filter(id=>GAMES.some(g=>g.id===id));
  }
  // a map was opened: load the remembered games it uses (and only those), one after another
  let forBusy=null;
  async function forMap(m){
    const want=needs(m).filter(id=>!G(id).loaded() && S.status[id]!=='loading'); if(!want.length) return [];
    if(S.load==='off' || !HAS_FS){ toast('🎲 '+T().needMissing.replace('{g}', want.map(id=>G(id).short).join(', ')), true); return []; }
    if(forBusy) await forBusy;
    const run=(async()=>{ const done=[], asked=[];
      for(const id of want){ if(G(id).loaded()) continue; const h=S.handles[id] || ((await getH(id))||{}).h;
        if(!h){ asked.push(id); continue; } S.handles[id]=h;
        if(!(await permitted(h,false)) && !(await permitted(h,true))){ S.status[id]='perm'; asked.push(id); continue; }
        toast('🎲 '+T().needLoad+': '+G(id).short+'…'); await loadHandle(id,h); done.push(id); }
      if(asked.length) toast('🎲 '+T().needPerm.replace('{g}', asked.map(id=>G(id).short).join(', ')), true);
      draw(); return done; })();
    forBusy=run.finally(()=>{ forBusy=null; }); return run;
  }
  return { start, needs, forMap, use, show, hide, draw, lang, choose, openDeps, closeDeps, scan, sniff, filesOf, loadHandle, useFound, get visible(){ return visible(); }, get state(){ return S; }, GAMES, VERSION };
})();
if(typeof document!=='undefined'){ if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',()=>GFSTART.start()); else GFSTART.start(); }
