"use strict";
/* GateForge — the AREA EDITOR window, laid out like DLTCEP's area editor.
   Same tabs in the same order (General · Actors · Regions · Spawns · Entrances · Containers · Ambients ·
   Doors · Animations · Variables & notes · Maps · Projectiles), each with its list, «Add» buttons and
   the fields of the selected record; plus «Edit WED» (walls with their flags, WED doors, water) and
   pop-ups for songs, rest interruptions, what is shown and the resource pickers (ui/res_picker.js).
   One window for NEW areas (Lionheart maps) and GAME areas: the records live in map.ie or, for new
   areas, in map.area.recs (ie/ie_area.js), and the fields are IEAREA's (bilingual es|en).
   The window floats (moved by its title, resized by its corner), or docks to the right or the bottom;
   it remembers where it was. AREA.renderPanel() builds the parts and calls AREAWIN.render(parts). */
const AREAWIN=(()=>{
  const en=()=>state.lang==='en', T=(es,e)=>en()?e:es;
  // id, icon, es, en, DLTCEP's name, record kinds of the tab
  const TABS=[
    ['general','⚙️','General','General','General',[]],
    ['actors','🧍','Criaturas','Creatures','Actors',['actors']],
    ['regions','⚡','Regiones','Regions','Regions',['triggers','infos','travel']],
    ['spawns','👥','Apariciones','Spawns','Spawns',['spawns']],
    ['entr','📍','Entradas','Entrances','Entrances',['entr']],
    ['containers','📦','Contenedores','Containers','Containers',['containers']],
    ['ambients','🔊','Sonidos','Ambients','Ambients',['ambients']],
    ['doors','🚪','Puertas','Doors','Doors',['doors']],
    ['anims','✨','Animaciones','Animations','Animations',['anims']],
    ['vars','🔢','Variables y notas','Variables & notes','Variables & notes',['notes']],
    ['maps','🟫','Mapas','Maps','Maps',[]],
    ['traps','💥','Proyectiles','Projectiles','Projectiles',['traps']] ];
  const TAB_OF={}; for(const t of TABS) for(const k of t[5]) TAB_OF[k]=t[0];
  const KEY='gf.areaWin';
  const ST=(()=>{ let s=null; try{ s=JSON.parse(localStorage.getItem(KEY)||'null'); }catch(_e){}
    return Object.assign({mode:'right', x:340, y:120, w:620, h:640, bh:300, tab:'general', hidden:false}, s||{}); })();
  const save=()=>{ try{ localStorage.setItem(KEY, JSON.stringify(ST)); }catch(_e){} };
  let W=null, lastSel='', pop=null, parts=null;

  /* ---------------------------------------------------------------- the frame */
  function ensure(){
    if(W) return W;
    W=document.createElement('div'); W.id='awWin'; W.className='aw-win';
    W.innerHTML=`<div class="aw-head" id="awHead"><span class="aw-title" id="awTitle"></span><span class="aw-hbtns" id="awHBtns"></span></div>
      <div class="aw-tabs" id="awTabs"></div><div class="aw-body" id="awBody"></div><div class="aw-grip" id="awGrip"></div>`;
    // move by the title (floating), resize from the corner / top edge (bottom dock)
    const head=W.querySelector('#awHead');
    head.addEventListener('pointerdown',e=>{ if(ST.mode!=='float' || e.target.closest('button')) return; const r=W.getBoundingClientRect(), dx=e.clientX-r.left, dy=e.clientY-r.top; head.setPointerCapture(e.pointerId);
      const mv=ev=>{ ST.x=Math.max(0,Math.min(innerWidth-80,ev.clientX-dx)); ST.y=Math.max(0,Math.min(innerHeight-40,ev.clientY-dy)); place(); };
      const up=()=>{ head.removeEventListener('pointermove',mv); head.removeEventListener('pointerup',up); save(); };
      head.addEventListener('pointermove',mv); head.addEventListener('pointerup',up); });
    head.addEventListener('dblclick',e=>{ if(e.target.closest('button')) return; dock(ST.mode==='float'?'right':'float'); });
    const grip=W.querySelector('#awGrip');
    grip.addEventListener('pointerdown',e=>{ e.preventDefault(); grip.setPointerCapture(e.pointerId); const sx=e.clientX, sy=e.clientY, w0=ST.w, h0=ST.h, b0=ST.bh;
      const mv=ev=>{ if(ST.mode==='float'){ ST.w=Math.max(360,w0+ev.clientX-sx); ST.h=Math.max(260,h0+ev.clientY-sy); } else if(ST.mode==='bottom'){ ST.bh=Math.max(160,Math.min(innerHeight-160,b0-(ev.clientY-sy))); } place(); };
      const up=()=>{ grip.removeEventListener('pointermove',mv); grip.removeEventListener('pointerup',up); save(); };
      grip.addEventListener('pointermove',mv); grip.addEventListener('pointerup',up); });
    window.addEventListener('resize',()=>{ if(W && W.style.display!=='none') place(); });
    return W;
  }
  // where the window lives: inside the right column (docked right) or over the map (floating / bottom)
  function place(){
    ensure(); const body=$('body'), stg=$('stage');
    W.dataset.mode=ST.mode;
    if(ST.mode==='right'){ const rb=$('rightbar'); if(W.parentElement!==rb) rb.insertBefore(W, $('areaPanel')); W.style.cssText=''; }
    else { if(W.parentElement!==document.body) document.body.appendChild(W);
      if(ST.mode==='float'){ W.style.cssText=`left:${ST.x}px;top:${ST.y}px;width:${ST.w}px;height:${ST.h}px`; }
      else { const r=stg.getBoundingClientRect(); W.style.cssText=`left:${r.left}px;width:${r.width}px;top:${Math.max(r.top+60,r.bottom-ST.bh)}px;height:${Math.min(ST.bh,r.height-60)}px`; } }
    const on= state.mode==='area' && !ST.hidden;
    body.classList.toggle('aw-free', state.mode==='area' && (ST.mode!=='right' || ST.hidden));   // floating / bottom: the right column folds away
    body.classList.toggle('ie-wide', state.mode==='area' && ST.mode==='right' && !ST.hidden);
    W.style.display= on? 'flex' : 'none';
    const ap=$('areaPanel'); if(ap) ap.style.display='none';
    // the map canvas follows its box by itself (ResizeObserver on #stage); just redraw
    if(typeof markDirty==='function') requestAnimationFrame(()=>{ try{ if(typeof resizeCanvas==='function') resizeCanvas(); }catch(_e){} markDirty(); });
  }
  function dock(mode){ ST.mode=mode; ST.hidden=false; save(); place(); }
  function show(v){ ST.hidden=!v; save(); place(); if(v) AREA.renderPanel(); }
  function setVisible(){ place(); }

  /* ---------------------------------------------------------------- helpers */
  const ie=()=>IEAREA.recs(), a=()=>AREA.A();
  const NEW=()=>IEAREA.isNew();
  const nm=(k,o,i)=> o.name || o.bam || o.pro || (k==='notes'? IEAREA.noteText(o).slice(0,40) : '') || '#'+(i+1);
  const sub=(k,o)=> k==='actors'? (o.cre||'') : k==='containers'? ((o.items||[]).length? (o.items.length+' '+T('obj.','items')) : '') : k==='ambients'? ((o.sounds||[]).join(' ')) : k==='spawns'? ((o.cres||[]).join(' ')) : k==='anims'? (o.bam||'') : k==='traps'? (o.pro||'') : k==='doors'? (o.id||'') : (k==='triggers'||k==='infos')? (o.script||'') : '';
  function list(kinds, empty){
    const R=ie(), S=IEAREA.sel; let h='', n=0;
    for(const k of kinds){ const K=IEAREA.KIND[k]; if(!K || !R[k]) continue;
      R[k].forEach((o,i)=>{ n++; h+=`<div class="aw-li ${S&&S.kind===k&&S.i===i?'on':''}" data-iek="${k}" data-iei="${i}"><span class="aw-ic" style="color:${K.col}">${K.icon}</span><span class="aw-nm">${esc(nm(k,o,i))}</span><em>${esc(sub(k,o))}</em></div>`; }); }
    return {html: n? h : `<div class="aw-none">${empty}</div>`, n};
  }
  function areaList(kind){
    const L=kind==='entr'? a().entr : a().travel, s=AREA.selInfo();
    return L.map(o=>`<div class="aw-li ${s&&s.kind===kind&&s.it===o?'on':''}" data-ark="${kind}" data-arid="${o.id}"><span class="aw-ic" style="color:${kind==='entr'?'#5fbf6e':'#4daae6'}">${kind==='entr'?'📍':'🗺'}</span><span class="aw-nm">${esc(o.name)}</span><em>${kind==='travel'? '→ '+(o.dest?esc(o.dest):'<b style="color:#e3c64b">?</b>') : (o.x+', '+o.y)}</em></div>`).join('');
  }
  const addBtn=(k,l)=>`<button class="iex-btn" data-add="${k}">➕ ${esc(l)}</button>`;
  // the selected record of this tab, with IEAREA's fields; else a hint
  function inspector(kinds, hint){
    const S=IEAREA.sel, s=AREA.selInfo();
    if(S && kinds.includes(S.kind) && IEAREA.item()) return `<div class="aw-insp">${IEAREA.objTab(parts)}</div>`;
    if(s && kinds.includes(s.kind)) return `<div class="aw-insp">${IEAREA.objTab(parts)}</div>`;
    return `<div class="aw-hint">👆 ${hint}</div>`;
  }
  const split=(left,right)=>`<div class="aw-split"><div class="aw-left">${left}</div><div class="aw-right">${right}</div></div>`;
  const card=(title,body,cls)=>`<div class="aw-card${cls?' '+cls:''}">${title?`<div class="aw-ct">${title}</div>`:''}${body}</div>`;

  /* ---------------------------------------------------------------- tabs */
  function tabGeneral(){
    const R=ie(), A_=IEAREA.adapter('header'), game=!NEW();
    let h='';
    if(game) h+=card('',`<div class="aw-big">🏯 ${esc(R.res)}${R.name?' · '+esc(R.name):''}</div><div class="tp-note">WED ${esc(R.wed)}</div>
      <div class="aw-btns"><button class="iex-btn big" id="ieaSave" style="font-weight:600">💾 ${T('Guardar el área (archivos override)…','Save the area (override files)…')}</button></div>`);
    h+=`<div class="aw-btns">
      <button class="iex-btn" id="awWed">🧱 ${T('Editar WED…','Edit WED…')}</button>
      ${game && R.hasNight?`<button class="iex-btn" id="awNightWed">🌙 ${R.night?T('Ver WED de día','Show day WED'):T('Ver WED de noche','Show night WED')}</button>`:''}
      <button class="iex-btn" id="awSongs">🎶 ${T('Canciones y ambiente…','Songs and ambience…')}</button>
      <button class="iex-btn" id="awRest">🛏 ${T('Interrupciones del descanso…','Rest interruptions…')}</button>
      <button class="iex-btn" id="awView">👁 ${T('Qué se ve…','What is shown…')}</button></div>`;
    h+=`<div class="iex-card plain legacy">${parts.general}</div>`;
    h+=IEAREA.cards('header',A_,'header');
    if(!game) h+=parts.scale;
    if(!game) h+=parts.exp;                       // a game area saves with the button at the top
    return h;
  }
  function recTab(kinds, adds, hint, extraTop){
    const L=list(kinds, T('No hay ninguno todavía.','There are none yet.'));
    const left=`<div class="aw-btns">${adds}</div>${extraTop||''}<div class="aw-list">${L.html}</div>`;
    return split(left, inspector(kinds, hint));
  }
  function tabRegions(){
    const R=ie(), n=R.triggers.length+R.infos.length, m=a().travel.length;
    const left=`<div class="aw-btns">${addBtn('triggers',T('Activador','Trigger'))}${addBtn('infos',T('Punto de información','Info point'))}${addBtn('travel',T('Salida','Exit'))}</div>
      <div class="aw-list">${list(['triggers','infos'],'').html.replace(/<div class="aw-none">.*?<\/div>/,'')}${areaList('travel')}${!n&&!m?`<div class="aw-none">${T('No hay ninguna todavía.','There are none yet.')}</div>`:''}</div>
      ${NEW()? card('🧭 '+T('Salidas rápidas','Quick exits'),`<div class="aw-row"><span>${T('Destino','Destination')}</span><input type="text" id="awDest" class="iex-in mono" maxlength="8" placeholder="AR0700" value="${esc(AREA.dest||'')}" spellcheck="false" style="width:90px">
        <span class="aw-edges">${[['N','⬆'],['E','➡'],['S','⬇'],['W','⬅']].map(([k,ic])=>`<button class="iex-btn icon" data-awedge="${k}" title="${esc(t('ar_qEdge_'+k))}">${ic}</button>`).join('')}</span></div>
        ${lhHas('exits')?`<div class="aw-btns"><button class="iex-btn" id="awFromLH">🦁 ${T('Salidas y entradas de Lionheart','Lionheart exits and entrances')}</button></div>`:''}`,'thin') : ''}`;
    return split(left, inspector(['triggers','infos','travel'], T('Elige una región de la lista o del mapa, o añade una: los activadores y puntos de información se dibujan punto a punto (doble clic o Intro termina).','Pick a region from the list or the map, or add one: triggers and info points are drawn point by point (double-click or Enter finishes).')));
  }
  function lhHas(what){ const m=state.map; if(what==='exits') return !!((m.lhPolys&&m.lhPolys.some(P=>!P.coll))||(m.lhSpawns&&m.lhSpawns.length)); return false; }
  function tabEntr(){
    const left=`<div class="aw-btns">${addBtn('entr',T('Entrada','Entrance'))}${NEW()&&lhHas('exits')?`<button class="iex-btn" id="awFromLH">🦁 ${T('De Lionheart','From Lionheart')}</button>`:''}</div>
      <div class="aw-list">${areaList('entr') || `<div class="aw-none">${T('No hay ninguna todavía.','There are none yet.')}</div>`}</div>`;
    return split(left, inspector(['entr'], T('Elige una entrada, o añade una: clic donde aparece el grupo y arrastra para orientarla.','Pick an entrance, or add one: click where the party appears and drag to turn it.')));
  }
  function tabDoors(){
    if(!NEW()) return recTab(['doors'], `<button class="iex-btn" id="awDoorTiles">🧩 ${T('Puerta nueva desde tiles (herramienta G)','New door from tiles (G tool)')}</button>`,
      T('Elige una puerta. Sus tiles, muros y celdas bloqueadas se editan abajo.','Pick a door. Its tiles, walls and blocked cells are edited below.'));
    // new area: the doors are Lionheart objects with Open / Closed states; their BG options live in area.doorOpts
    const sel=selLDoor(), right= sel ? ldoorInspector(sel) : `<div class="aw-hint">👆 ${T('Elige una puerta de la lista para cambiar sus opciones de BG: sonidos, cerradura, llave, trampa, script…','Pick a door in the list to change its BG options: sounds, lock, key, trap, script…')}</div>`;
    return split(parts.doors, right);
  }
  function selLDoor(){ const id=a().doorPick; if(id==null) return null; return ARDOOR.scan(state.map).find(c=>c.o.id===id)||null; }
  function ldoorInspector(c){
    return `<div class="aw-insp"><div class="iex-head"><div class="iex-title">🚪 ${esc(c.name)}</div><div class="iex-sub">${esc(c.o.path.split('/').pop())} · ${c.startOpen?T('empieza abierta','starts open'):T('empieza cerrada','starts closed')}</div>
      <div class="iex-btns"><button class="iex-btn" id="awLDoorGo">🎯 ${T('Centrar','Centre')}</button><button class="iex-btn" id="awLDoorFlip">🔁 ${c.startOpen?T('Que empiece cerrada','Start closed'):T('Que empiece abierta','Start open')}</button>${c.nwn? `<button class="iex-btn" id="awNwnSwing">↔ ${T('Que abra hacia el otro lado','Make it open to the other side')}</button>` : ''}</div></div>
      <div class="iex-hint">${T('Los tiles, contornos, muros y celdas bloqueadas de esta puerta se crean solos al exportar.','This door\'s tiles, outlines, walls and blocked cells are made by themselves on export.')}</div>
      ${IEAREA.cards('ldoor',IEAREA.adapter('ldoor'),'ldoor')}</div>`;
  }
  function tabAnims(){
    const top= NEW()? parts.anims : '';
    return recTab(['anims'], addBtn('anims',T('Animación (BAM)','Animation (BAM)')), T('Elige una animación, o añade una: clic donde va y elige su BAM con «…».','Pick an animation, or add one: click where it goes and choose its BAM with «…».'), top);
  }
  function tabVars(){
    const R=ie();
    const vars=`${R.variables.map((v,i)=>`<div class="iex-pt var"><input class="iex-in mono" type="text" maxlength="32" data-vi="${i}" data-vf="name" value="${esc(v.name)}" spellcheck="false"><input class="iex-in num" type="number" data-vi="${i}" data-vf="value" value="${v.value|0}"><button class="iex-btn icon" data-vdel="${i}" title="${T('Quitar','Remove')}">✕</button></div>`).join('') || `<div class="aw-none">${T('Sin variables.','No variables.')}</div>`}
      <div class="aw-btns"><button class="iex-btn" id="ieaVarAdd">➕ ${T('Añadir variable','Add variable')}</button></div>`;
    const notes=list(['notes'], T('Sin notas.','No notes.'));
    const left=card('🔢 '+T('Variables del área','Area variables'), vars)+card('📝 '+T('Notas del mapa','Map notes'), `<div class="aw-btns">${addBtn('notes',T('Nota','Note'))}</div><div class="aw-list">${notes.html}</div>`);
    return split(left, inspector(['notes'], T('Elige una nota del mapa, o añade una: clic donde va.','Pick a map note, or add one: click where it goes.')));
  }
  function tabMaps(){
    const tool=AREA.tool, A_=a(), game=!NEW();
    const MAPS=[['sr','🟫',T('Mapa de búsqueda','Search map'),T('Por dónde se anda y el sonido de los pasos','Where you walk and the footstep sound')],['ht','⛰',T('Mapa de alturas','Height map'),T('Altura del suelo','Ground height')],
      ['lm','💡',T('Mapa de luz','Light map'),T('Cómo se iluminan los personajes de día','How characters are lit by day')], ...(A_.ln? [['ln','🌙',T('Luz de noche','Night light map'),T('Cómo se iluminan de noche','How they are lit at night')]] : [])];
    let h=`<div class="aw-maps">${MAPS.map(([k,ic,l,d])=>`<button class="aw-map ${tool===k?'on':''}" data-awtool="${k}"><span class="aw-mi">${ic}</span><b>${l}</b><em>${d}</em></button>`).join('')}</div>`;
    h+=`<div class="iex-hint">✏️ ${T('Pinta en el mapa con el pincel de la barra de arriba (color, tamaño, rellenar todo). La capa se ve con «Ver capa».','Paint on the map with the brush in the bar above (colour, size, fill all). The layer shows with «Overlay».')}</div>`;
    if(!game) h+=card('🤖 '+T('Automático','Automatic'),`<div class="aw-btns"><button class="iex-btn" id="awAutoSR">🟫 ${T('Mapa de búsqueda automático','Automatic search map')}</button><button class="iex-btn" id="awAutoLM">💡 ${T('Mapa de luz automático','Automatic light map')}</button></div>
      <div class="tp-note">${T('Búsqueda: material según la textura del suelo y obstáculos de Lionheart. Luz: brillo de la imagen + antorchas, faroles y fuegos.','Search: material from the ground texture and Lionheart obstacles. Light: picture brightness + torches, lanterns and fires.')}</div>`);
    // legend of the search map: material → footstep sound
    if(tool==='sr' || tool==='select' || !['ht','lm','ln'].includes(tool)) h+=card('🟫 '+T('Materiales del mapa de búsqueda','Search map materials'),`<div class="aw-legend">${AREA.MAT.map((m,i)=>`<div><span class="aw-sw" style="background:${AREA.MATC[i]}"></span><b>${i}</b> ${esc(en()?m[1]:m[0])}</div>`).join('')}</div>`);
    h+=card('🚶 '+T('Probar a caminar','Walk test'),`<div class="aw-btns"><button class="iex-btn" id="awWalk">🚶 ${T('Probar a caminar (P)','Walk test (P)')}</button></div><div class="tp-note">${T('El personaje de BG va a donde hagas clic por donde se puede andar.','The BG character goes where you click, where it can walk.')}</div>`);
    return h;
  }
  function body(){
    switch(ST.tab){
      case 'general': return tabGeneral();
      case 'actors': return recTab(['actors'], addBtn('actors',T('Criatura','Creature')), T('Elige una criatura, o añade una: clic donde va y elige su CRE con «…».','Pick a creature, or add one: click where it goes and choose its CRE with «…».'));
      case 'regions': return tabRegions();
      case 'spawns': return recTab(['spawns'], addBtn('spawns',T('Punto de aparición','Spawn point')), T('Elige un punto de aparición, o añade uno: clic donde aparecen las criaturas.','Pick a spawn point, or add one: click where the creatures appear.'));
      case 'entr': return tabEntr();
      case 'containers': return recTab(['containers'], addBtn('containers',T('Contenedor','Container')), T('Elige un contenedor, o añade uno: dibuja su contorno punto a punto (doble clic termina). Sus objetos se añaden abajo.','Pick a container, or add one: draw its outline point by point (double-click finishes). Its items are added below.'));
      case 'ambients': return recTab(['ambients'], addBtn('ambients',T('Sonido ambiental','Ambient sound')), T('Elige un sonido, o añade uno: clic donde suena. Arrastra el cuadrado verde para cambiar su radio.','Pick a sound, or add one: click where it plays. Drag the green square to change its radius.'));
      case 'doors': return tabDoors();
      case 'anims': return tabAnims();
      case 'vars': return tabVars();
      case 'maps': return tabMaps();
      case 'traps': return recTab(['traps'], addBtn('traps',T('Trampa de proyectil','Projectile trap')), T('Elige una trampa, o añade una: clic donde está y elige su proyectil (PRO).','Pick a trap, or add one: click where it is and choose its projectile (PRO).'));
    }
    return '';
  }

  /* ---------------------------------------------------------------- pop-ups (songs, rest, view, WED) */
  function popEnsure(){
    let P=$('awPop'); if(P) return P;
    P=document.createElement('div'); P.id='awPop'; P.className='aw-pop';
    P.innerHTML=`<div class="aw-pop-head" id="awPopHead"><span id="awPopTitle"></span><button class="modal-x" id="awPopX">✕</button></div><div class="aw-pop-body iex" id="awPopBody"></div>`;
    document.body.appendChild(P);
    P.querySelector('#awPopX').onclick=()=>{ pop=null; P.classList.remove('show'); };
    // Esc closes the pop-up when you are in it (outside it, Esc keeps cancelling the map tools)
    document.addEventListener('keydown',e=>{ if(e.key!=='Escape' || !P.classList.contains('show') || !P.contains(document.activeElement)) return;
      if(document.querySelector('#rpModal.show')) return;       // the file chooser on top closes first
      e.preventDefault(); e.stopPropagation(); document.activeElement.blur(); pop=null; P.classList.remove('show'); }, true);
    const head=P.querySelector('#awPopHead');
    head.addEventListener('pointerdown',e=>{ if(e.target.closest('button')) return; const r=P.getBoundingClientRect(), dx=e.clientX-r.left, dy=e.clientY-r.top; head.setPointerCapture(e.pointerId);
      const mv=ev=>{ P.style.left=Math.max(0,ev.clientX-dx)+'px'; P.style.top=Math.max(0,ev.clientY-dy)+'px'; }, up=()=>{ head.removeEventListener('pointermove',mv); head.removeEventListener('pointerup',up); };
      head.addEventListener('pointermove',mv); head.addEventListener('pointerup',up); });
    return P;
  }
  // a pop-up that was hidden opens near the top middle of the screen (later it stays where it was dragged)
  function popShow(P){ if(!P.classList.contains('show')){ P.style.left=Math.max(20,innerWidth/2-300)+'px'; P.style.top='90px'; } P.classList.add('show'); }
  function popOpen(kind){ pop=kind; popShow(popEnsure()); AREA.renderPanel(); }
  function popHtml(){
    const R=ie();
    if(pop==='songs') return [ '🎶 '+T('Canciones y ambiente','Songs and ambience'),
      `<div class="iex-row"><label>${T('Música de día / de noche (nº)','Day / night song (#)')}</label><div class="iex-val"><div class="iex-pt"><input class="iex-in num" type="number" id="apSongD" min="0" max="9999" value="${a().songDay|0}"><input class="iex-in num" type="number" id="apSongN" min="0" max="9999" value="${a().songNight|0}"></div></div></div>`
      + IEAREA.cards('songs',IEAREA.adapter('songs'),'songs') ];
    if(pop==='rest'){ const RA=IEAREA.adapter('rest');
      return [ '🛏 '+T('Interrupciones del descanso','Rest interruptions'), RA? IEAREA.cards('rest',RA,'rest') : `<div class="iex-hint">${T('Esta área no tiene encuentros al descansar.','This area has no rest encounters.')}</div><div class="aw-btns"><button class="iex-btn" id="ieaRestAdd">➕ ${T('Añadir','Add')}</button></div>` ]; }
    if(pop==='view') return [ '👁 '+T('Qué se ve encima del mapa','What is shown over the map'), IEAREA.viewTab() ];
    if(pop==='wed') return [ '🧱 '+T('Editar WED','Edit WED'), wedHtml() ];
    return ['',''];
  }
  const WBITS=['Muro (sombrea a los personajes)|Wall (shades characters)','Semitransparente (tramado)|Semi-transparent (dithered)','Flotante (usa línea base)|Hovering (uses baseline)','Tapa animaciones|Covers animations','Bit 4','Bit 5','Bit 6','Puerta|Door'];
  const L2=s=>{ const p=String(s).split('|'); return en()&&p[1]!=null? p[1] : p[0]; };
  // the selected wall polygon: its WED flags, base line, reverse, delete
  function wallInsp(wsel){
    const A_=a();
    return `<div class="iex-head"><div class="iex-title">🧱 ${T('Muro','Wall')} ${A_.walls.indexOf(wsel)+1}</div><div class="iex-sub">${wsel.pts.length/2} ${T('puntos','points')}${wsel.auto?' · 🤖':''}</div>
        <div class="iex-btns"><button class="iex-btn" id="awWallGo">🎯 ${T('Centrar','Centre')}</button><button class="iex-btn" id="awWallRev">⇄ ${T('Invertir','Reverse')}</button><button class="iex-btn danger" id="apDel">🗑 ${T('Borrar','Delete')}</button></div></div>
        <div class="iex-card plain"><div class="iex-lab">${T('Opciones del polígono','Polygon flags')}</div><div class="iex-flags">${WBITS.map((b,i)=>`<label class="iex-check"><input type="checkbox" data-awwbit="${i}" ${(wsel.flags||0)&(1<<i)?'checked':''}> ${esc(L2(b))}</label>`).join('')}</div>
        <label class="tp-row"><span>${t('ar_base')}</span><select id="apBase">
          <option value="first" ${!wsel.base&&(wsel.flags&1)?'selected':''}>${t('ar_base_first')}</option><option value="foot" ${wsel.base?'selected':''}>${t('ar_base_foot')}</option><option value="none" ${!wsel.base&&!(wsel.flags&1)?'selected':''}>${t('ar_base_none')}</option></select></label>
        <div class="iex-hint">✋ ${T('Con 🖐 arrastra sus puntos en el mapa.','With 🖐 drag its points on the map.')}</div></div>`;
  }
  function wedHtml(){
    const A_=a(), s=AREA.selInfo(), wsel= s&&s.kind==='wall'? s.it : null, R=ie(), game=!NEW();
    let h=`<div class="aw-btns"><button class="iex-btn" id="awWallDraw">✏️ ${T('Dibujar muro (W)','Draw wall (W)')}</button><button class="iex-btn" id="awWallAuto">🤖 ${T('Muros desde objetos','Walls from objects')}</button>${A_.walls.length?`<button class="iex-btn danger" id="awWallClr">🗑 ${T('Borrar todos','Delete all')}</button>`:''}${game?`<button class="iex-btn ${AREA.tool==='tile'?'on':''}" id="awTiles">🧩 ${T('Tiles (G)','Tiles (G)')}</button>`:''}</div>`;
    h+=`<div class="aw-split narrow"><div class="aw-left"><div class="aw-ct">${T('Polígonos de muro','Wall polygons')} <i>${A_.walls.length}</i></div><div class="aw-list">${A_.walls.map((w,i)=>`<div class="aw-li ${wsel===w?'on':''}" data-awwall="${w.id}"><span class="aw-ic">🧱</span><span class="aw-nm">${T('Muro','Wall')} ${i+1}${w.auto?' 🤖':''}</span><em>${w.pts.length/2} ${T('pt.','pts')} · 0x${(w.flags||0).toString(16).toUpperCase()}</em></div>`).join('') || `<div class="aw-none">${T('Sin muros.','No walls.')}</div>`}</div></div>
      <div class="aw-right">`;
    if(wsel) h+=wallInsp(wsel);
    else h+=`<div class="aw-hint">👆 ${T('Elige un muro de la lista o del mapa (herramienta 🖐).','Pick a wall from the list or the map (🖐 tool).')}</div>`;
    h+=`</div></div>`;
    if(game){
      h+=card('🚪 '+T('Puertas del WED','WED doors')+` <i>${(R.wedDoors||[]).length}</i>`, (R.wedDoors||[]).map(w=>`<div class="aw-li"><span class="aw-ic">🚪</span><span class="aw-nm">${esc(w.name)}</span><em>${w.closedDefault?T('cerrada','closed'):T('abierta','open')} · ${T('muros','walls')} ${w.open.length}/${w.closed.length}</em></div>`).join('')
        + `<div class="tp-note">${T('Los tiles y muros de cada puerta se editan en la pestaña Puertas.','Each door\'s tiles and walls are edited in the Doors tab.')}</div>`);
      h+=IEAREA.waterCard();
    } else {
      h+=card('🚪 '+T('Puertas del WED','WED doors'),`<div class="tp-note">${T('Las puertas de Lionheart crean al exportar su puerta del WED, sus tiles abierta/cerrada y sus muros (pestaña Puertas).','Lionheart doors make on export their WED door, open/closed tiles and walls (Doors tab).')}</div>`);
      h+=card('💧 '+T('Agua y lava (capas 1-4)','Water and lava (layers 1-4)'),`<div class="tp-note">${T('Las áreas nuevas aún no llevan capas de agua animada en el WED.','New areas don\'t carry animated water layers in the WED yet.')}</div>`);
    }
    return h;
  }

  /* ---------------------------------------------------------------- render + bindings */
  function tabFor(kind){ return kind==='wall' ? null : TAB_OF[kind]||null; }
  // a field that loses focus while the body is being replaced fires 'change', which asks for another
  // render in the middle of this one: queue it and run it once this one is done
  let busy=false, again=null;
  function render(p){
    if(busy){ again=p; return; }
    busy=true; try{ render0(p); } finally{ busy=false; }
    if(again){ const q=again; again=null; render(q); }
  }
  function render0(p){
    parts=p; ensure(); installLDoor(); place(); if(state.mode!=='area') return;
    const R=ie(); if(!R) return;
    // what is selected on the map opens its tab (as picking it in DLTCEP's list)
    const S=IEAREA.sel, s=AREA.selInfo(), key= S? S.kind+':'+S.i : s? s.kind+':'+(s.it&&s.it.id) : '';
    if(key && key!==lastSel){ const tb=tabFor(S? S.kind : s.kind); if(tb) ST.tab=tb; }
    lastSel=key;
    const game=!NEW(), tag= game? `🏯 ${R.res}${R.name?' · '+R.name:''}` : `🏰 ${a().resref} · ${a().modName}`;
    W.querySelector('#awTitle').textContent=`${T('Editor de área','Area editor')} — ${tag}`;
    W.querySelector('#awHBtns').innerHTML=`<button class="aw-hb" id="awHSave" title="${game? T('Guardar el área (archivos override)…','Save the area (override files)…') : T('Exportar el área para BG2 (ZIP con su .tp2)','Export the area for BG2 (ZIP with its .tp2)')}">💾</button><button class="aw-hb" id="awHWed" title="${T('Editar WED','Edit WED')}">🧱</button><button class="aw-hb" id="awHView" title="${T('Qué se ve','What is shown')}">👁</button><button class="aw-hb ${AREA.tool==='walk'?'on':''}" id="awHWalk" title="${T('Probar a caminar (P)','Walk test (P)')}">🚶</button>
      <span class="aw-sep"></span>${[['right','⇥',T('Acoplar a la derecha','Dock right')],['bottom','⬓',T('Acoplar abajo','Dock bottom')],['float','⧉',T('Ventana suelta','Floating window')]].map(([m,ic,l])=>`<button class="aw-hb ${ST.mode===m?'on':''}" data-awdock="${m}" title="${l}">${ic}</button>`).join('')}
      <button class="aw-hb" id="awHide" title="${T('Ocultar (vuelve con el botón 🏰 Área)','Hide (comes back with the 🏰 Area button)')}">✕</button>`;
    const counts={actors:R.actors.length, regions:R.triggers.length+R.infos.length+a().travel.length, spawns:R.spawns.length, entr:a().entr.length, containers:R.containers.length, ambients:R.ambients.length,
      doors: game? R.doors.length : (()=>{ try{ return ARDOOR.scan(state.map).filter(c=>ARDOOR.isOn(a(),c)).length; }catch(_e){ return 0; } })(), anims:R.anims.length, vars:R.variables.length+R.notes.length, traps:R.traps.length};
    W.querySelector('#awTabs').innerHTML=TABS.map(([id,ic,es,e,dl])=>`<button class="aw-tab ${ST.tab===id?'on':''}" data-awtab="${id}" title="DLTCEP: ${esc(dl)}">${ic} ${esc(T(es,e))}${counts[id]?` <i>${counts[id]}</i>`:''}</button>`).join('');
    const B=W.querySelector('#awBody'), keep=B.scrollTop, keepTab=B.dataset.tab;
    // the 🧩 tiles tool (game areas): the chosen cells are edited at the top of the window, whatever the tab,
    // so nothing covers the map while you click tiles (DLTCEP keeps this in its WED dialog)
    const tiles= game && AREA.tool==='tile' ? card('🧩 '+T('Tiles elegidos (herramienta G)','Selected tiles (G tool)')+` <button class="iex-btn icon aw-ct-x" id="awTilesOff" title="${T('Dejar la herramienta de tiles','Leave the tiles tool')}">✕</button>`, `<div class="aw-insp">${IEAREA.tileInspector()}</div>`, 'aw-tiles') : '';
    // a wall picked on the map: its options at the top of the window (the whole list is in «Editar WED»),
    // so no pop-up opens over the map while you draw
    const ws= s && s.kind==='wall' && pop!=='wed' ? s.it : null;
    const wall= ws ? card('🧱 '+T('Muro elegido','Selected wall')+` <button class="iex-btn aw-ct-x" id="awWallWed">${T('Todos los muros…','All walls…')}</button>`, `<div class="aw-insp">${wallInsp(ws)}</div>`, 'aw-tiles') : '';
    B.innerHTML=tiles+wall+body(); B.dataset.tab=ST.tab; if(keepTab===ST.tab) B.scrollTop=keep;
    IEAREA.bindPanel(B); bindWall(B);
    // pop-up
    const P=$('awPop');
    if(pop){ const [tt,html]=popHtml(); const PP=popEnsure(); PP.querySelector('#awPopTitle').textContent=tt; const pb=PP.querySelector('#awPopBody'), ks=pb.scrollTop; pb.innerHTML=html; pb.scrollTop=ks; popShow(PP); IEAREA.bindPanel(pb); bindPop(pb); }
    else if(P) P.classList.remove('show');
    bind();
  }
  function bind(){
    const on=(id,fn)=>{ const el=$(id); if(el) el.onclick=fn; };
    W.querySelectorAll('[data-awtab]').forEach(b=>b.onclick=()=>{ ST.tab=b.dataset.awtab; save(); AREA.renderPanel(); });
    W.querySelectorAll('[data-awdock]').forEach(b=>b.onclick=()=>{ dock(b.dataset.awdock); AREA.renderPanel(); });
    on('awHide',()=>show(false));
    on('awHSave',()=>{ if(NEW()) AREA.exportZip(); else IESAVEUI.dialog(); });
    on('awHWed',()=>popOpen('wed')); on('awHView',()=>popOpen('view')); on('awHWalk',()=>{ AREA.setTool(AREA.tool==='walk'?'select':'walk'); });
    on('awWed',()=>popOpen('wed')); on('awSongs',()=>popOpen('songs')); on('awRest',()=>popOpen('rest')); on('awView',()=>popOpen('view'));
    on('awNightWed',()=>{ const b=$('ieaNight'); if(b) b.click(); else { popOpen('view'); setTimeout(()=>{ const n=$('ieaNight'); if(n) n.click(); },0); } });
    on('awWalk',()=>AREA.setTool('walk')); on('awTilesOff',()=>AREA.setTool('select'));
    on('awAutoSR',()=>{ AREA.setTool('sr'); AREA.autoSR(); }); on('awAutoLM',()=>{ AREA.setTool('lm'); AREA.autoLM(); });
    W.querySelectorAll('[data-awtool]').forEach(b=>b.onclick=()=>{ AREA.setTool(b.dataset.awtool); });
    const de=$('awDest'); if(de) de.onchange=()=>{ AREA.setDest(de.value.toUpperCase().replace(/[^A-Z0-9_#-]/g,'').slice(0,8)); de.value=AREA.dest; };
    W.querySelectorAll('[data-awedge]').forEach(b=>b.onclick=()=>{ const v=$('awDest'); if(v) AREA.setDest(v.value.toUpperCase().replace(/[^A-Z0-9_#-]/g,'').slice(0,8)); AREA.edgeExit(b.dataset.awedge); });
    on('awFromLH',()=>AREA.fromLH());
    on('awDoorTiles',()=>{ AREA.setTool('tile'); toast(T('🧩 Elige los tiles de la puerta con la herramienta G y pulsa «Puerta nueva» en el panel de tiles.','🧩 Select the door tiles with the G tool and press «New door» in the tiles panel.')); });
    // Lionheart doors (new areas): the list picks the door whose options are shown
    W.querySelectorAll('[data-doorpick]').forEach(r=>r.onclick=ev=>{ if(ev.target.closest('input,a,button')) return; { const v=r.dataset.doorpick; a().doorPick= /^\d+$/.test(v)? +v : v; } AREA.renderPanel(); });
    on('awLDoorGo',()=>{ const c=selLDoor(); if(c) IEAREA.center([c.o.x+c.o.w/2, c.o.y+c.o.h/2]); });
    on('awNwnSwing',()=>{ const c=selLDoor(); if(!c || !c.nwn) return; NWNDOOR.swing(c.o); AREA.renderPanel(); markDirty(); });
    on('awLDoorFlip',()=>{ const c=selLDoor(); if(!c) return; if(typeof window.pushUndo==='function') window.pushUndo(); ARDOOR.switchTo(c.o, c.startOpen? c.closed : c.open); renderMinimap(); AREA.renderPanel(); markDirty(); });
  }
  function bindPop(pb){
    const on=(id,fn)=>{ const el=pb.querySelector('#'+id); if(el) el.onclick=fn; };
    const num=(id,k)=>{ const el=pb.querySelector('#'+id); if(el) el.onchange=()=>{ AREA.pushUndo(); a()[k]=Math.max(0,Math.min(9999,Math.round(+el.value||0))); }; };
    num('apSongD','songDay'); num('apSongN','songNight');
    on('awWallDraw',()=>AREA.setTool('wall')); on('awTiles',()=>AREA.setTool(AREA.tool==='tile'?'select':'tile')); on('awWallAuto',()=>AREA.autoWalls());
    on('awWallClr',()=>{ if(!confirm(t('ar_clrWalls_c'))) return; AREA.pushUndo(); a().walls=[]; AREA.setSel(null); });
    pb.querySelectorAll('[data-awwall]').forEach(r=>r.onclick=()=>{ const w=a().walls.find(x=>x.id===+r.dataset.awwall); if(!w) return; AREA.setSel({kind:'wall',id:w.id}); AREA.VIEW.walls=true; IEAREA.center([w.pts[0],w.pts[1]]); });
    bindWall(pb);
  }
  function bindWall(pb){
    const on=(id,fn)=>{ const el=pb.querySelector('#'+id); if(el) el.onclick=fn; };
    on('awWallWed',()=>popOpen('wed'));
    const s=AREA.selInfo(), w= s&&s.kind==='wall'? s.it : null;
    if(w){ pb.querySelectorAll('[data-awwbit]').forEach(cb=>cb.onchange=()=>{ AREA.pushUndo(); const b=1<<(+cb.dataset.awwbit); w.flags= cb.checked? ((w.flags||0)|b) : ((w.flags||0)&~b); markDirty(); AREA.renderPanel(); });
      on('awWallGo',()=>IEAREA.center([w.pts[0],w.pts[1]]));
      on('awWallRev',()=>{ AREA.pushUndo(); const p=[]; for(let i=w.pts.length-2;i>=0;i-=2) p.push(w.pts[i],w.pts[i+1]); w.pts=p; markDirty(); AREA.renderPanel(); }); }
  }
  // the BG options of a Lionheart door (new areas) as an IEAREA record kind «ldoor»
  function installLDoor(){
    const SC=IEAREA.SCHEMA; if(SC.ldoor) return;
    SC.ldoor=SC.doors.filter(([g])=>!/Puntos de uso|Use points/.test(g)).map(([g,fs])=>[g, fs.filter(F=>F.k!=='id' && F.k!=='launchX')]);
    IEAREA.EXT.ldoor=()=>{ const c=selLDoor(); if(!c) return null; const A_=a(); if(!A_.doorOpts) A_.doorOpts={};
      const def={name:c.name.slice(0,32), hp:0, ac:0, cursor:30, script:'', dialog:'', speaker:0xFFFFFFFF, lock:0, key:'', lockText:0xFFFFFFFF, secret:0, trapped:0, trapDetect:0, trapRemove:0, trapDetected:0, sndOpen:'', sndClose:'', travel:'', flags:0};
      const o=A_.doorOpts[c.o.id] || (A_.doorOpts[c.o.id]={...def});
      return {kind:'ldoor', o, get:k=> k==='flags' ? (((o.flags||0)&~1) | (c.startOpen?1:0))>>>0 : o[k], set:(k,v)=>{ if(k==='flags'){ if(((v>>>0)&1)!==(c.startOpen?1:0)) ARDOOR.switchTo(c.o, (v&1)? c.open : c.closed); o.flags=(v>>>0)&~1; } else o[k]=v; }, undo:AREA.pushUndo}; };
  }
  return { render, show, dock, setVisible, place, installLDoor, popOpen, get state(){ return ST; }, get tab(){ return ST.tab; }, set tab(v){ ST.tab=v; save(); }, TABS };
})();
if(typeof window!=='undefined') window.AREAWIN=AREAWIN;
