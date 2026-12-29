"use strict";
/* ============================================================ MENU BAR + TOOLBAR (v8)
   · Menu bar: Archivo · Editar · Ver · Juegos · Herramientas · Ayuda — every command of the editor with its
     shortcut, so nothing hides behind an icon. Flat menus (group headings instead of sub-menus); the
     keyboard works in them (↑ ↓ Enter, ← → to the next menu, Esc).
   · Toolbar in sections with a caption under each: Archivo · Edición · Objeto · Modo · Juegos ·
     Herramientas · Ayuda. The games show the icon of their own .exe, a dot when they are loaded and
     a ▾ with their options (open, load / change its folder, dependencies).
   · Tooltips: name + shortcut, in the current language.
   · New shortcuts: Ctrl+O, Ctrl+Shift+S, Ctrl+Alt+N, Ctrl+D (objects), Ctrl++ / Ctrl+- / Ctrl+0 / Ctrl+1,
     Ctrl+' (grid), Tab (side panels). */
const GFMENU=(()=>{
  const L=()=> (typeof state!=='undefined' && state.lang==='en')? 'en' : 'es';
  const X=(es,en)=> L()==='en'? en : es;
  const ICO=n=>`<img src="assets/icons/${n}.png" alt="">`, DEP=n=>`<img src="assets/start/dep_${n}.png" alt="">`;
  const click=id=>{ const b=$(id); if(b) b.click(); };
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  /* ---------------------------------------------------------------- games */
  const gameOk=id=>{ try{ const g=GFSTART.GAMES.find(x=>x.id===id); return !!(g && g.loaded()); }catch(_e){ return false; } };
  const GAMES=[
    { id:'ie', btn:'btnIeOpen', name:()=>X('Juego del Infinity Engine','Infinity Engine game'), short:'Infinity Engine', main:()=>X('Abrir un área del juego…','Open a game area…'),
      items:()=>[ {l:X('Abrir un área del juego…','Open a game area…'), icon:ICO('ieOpen'), act:()=>IEAREA.openDialog()},
                  {l:X('Mapamundi…','World map…'), icon:ICO('worldmap'), act:()=>click('btnWorldmap')},
                  {l:X('Recolorear sus criaturas…','Recolour its creatures…'), icon:ICO('crerecolor'), act:()=>click('btnCreRecolor')},
                  {sep:1}, {l: gameOk('ie')? X('Cambiar la carpeta del juego…','Change the game folder…') : X('Cargar el juego…','Load the game…'), act:()=>loadGame('ie')} ] },
    { id:'lh', btn:'btnFolder', name:()=>'Lionheart', short:'Lionheart', main:()=>X('Cargar la carpeta Data','Load the Data folder'),
      items:()=>[ {l: gameOk('lh')? X('Cambiar la carpeta Data…','Change the Data folder…') : X('Cargar la carpeta Data…','Load the Data folder…'), icon:ICO('folder'), act:()=>loadGame('lh')},
                  {l:X('Importar un mapa .zax…','Import a .zax map…'), icon:ICO('zax'), act:()=>click('btnZax')},
                  {l:X('Mazmorra aleatoria…','Random dungeon…'), icon:DEP('lh'), act:()=>LHDUN.dialog()} ] },
    { id:'p2', btn:'btnPor2', name:()=>'Pool of Radiance: Ruins of Myth Drannor', short:'Pool of Radiance', main:()=>X('Montar mapas con sus salas','Build maps with its rooms'),
      items:()=>[ {l:X('Montar mapas con sus salas…','Build maps with its rooms…'), icon:DEP('p2'), act:()=>POR2.dialog()},
                  {sep:1}, {l: gameOk('p2')? X('Cambiar la carpeta Data…','Change the Data folder…') : X('Cargar la carpeta Data…','Load the Data folder…'), act:()=>loadGame('p2')} ] },
    { id:'te', btn:'btnToee', name:()=>'The Temple of Elemental Evil', short:'ToEE', main:()=>X('Abrir sus mapas','Open its maps'),
      items:()=>[ {l:X('Abrir sus mapas…','Open its maps…'), icon:DEP('te'), act:()=>TOEE.dialog()},
                  {sep:1}, {l: gameOk('te')? X('Cambiar la carpeta del juego…','Change the game folder…') : X('Cargar el juego…','Load the game…'), act:()=>loadGame('te')} ] },
    { id:'pst', btn:'btnPst', name:()=>'Planescape: Torment EE', short:'Planescape', main:()=>X('Abrir sus áreas a escala BG','Open its areas at BG scale'),
      items:()=>[ {l:X('Abrir sus áreas a escala BG…','Open its areas at BG scale…'), icon:DEP('pst'), act:()=>PSTIMP.dialog()},
                  {l:X('Sus criaturas → BAM…','Its creatures → BAM…'), icon:ICO('crebam'), act:()=>click('btnCreBam')},
                  {sep:1}, {l: gameOk('pst')? X('Cambiar la carpeta del juego…','Change the game folder…') : X('Cargar el juego…','Load the game…'), act:()=>loadGame('pst')} ] },
    { id:'nwn', btn:'btnNwn', name:()=>'Neverwinter Nights: Enhanced Edition', short:'NWN', main:()=>X('Convertir un área en mapa 2D','Turn an area into a 2D map'),
      items:()=>[ ...(typeof NWNBUILD!=='undefined' && NWNBUILD.layer()? [{l:X('🧱 Seguir montando este mapa','🧱 Go on building this map'), k:'Shift+B', icon:DEP('nwn'), act:()=>NWNBUILD.start()}, {sep:1}] : []),
                  {l:X('Convertir un área en mapa 2D…','Turn an area into a 2D map…'), icon:DEP('nwn'), act:()=>NWN1.dialog()},
                  {l:X('🧱 Montar un mapa con un tileset…','🧱 Build a map with a tileset…'), icon:DEP('nwn'), act:async()=>{ if(typeof NWNBUILD!=='undefined') NWNBUILD.dialog(); }},
                  {l:X('Estilos de texturas…','Texture styles…'), icon:DEP('nwn'), act:async()=>{ if(typeof NWN1==='undefined') return; if(!NWN1.ready && typeof GFSTART!=='undefined' && GFSTART.use) await GFSTART.use('nwn'); if(NWN1.ready && typeof NWNI!=='undefined' && !NWNI.ready) await new Promise(r=>setTimeout(r,400)); NWN1.styles(); }},
                  {l:X('Interiores como piezas sueltas','Interiors as loose pieces'), icon:DEP('nwn'), act:async()=>{ if(typeof NWNI==='undefined') return; if(!NWNI.ready && typeof GFSTART!=='undefined' && GFSTART.use) await GFSTART.use('nwn'); NWNI.reveal(); }},
                  {l:X('Cambiar la vista del mapa: de esquina ↔ de frente','Change the view of the map: corner ↔ straight on'), icon:DEP('nwn'), act:async()=>{ if(typeof NWNI==='undefined') return; if(!NWNI.ready && typeof GFSTART!=='undefined' && GFSTART.use) await GFSTART.use('nwn'); NWNI.changeView(); }},
                  {l:X('Muebles y objetos sueltos','Furniture and loose objects'), icon:DEP('nwn'), act:async()=>{ if(typeof NWNP==='undefined') return; if(!NWNP.ready && typeof GFSTART!=='undefined' && GFSTART.use) await GFSTART.use('nwn'); NWNP.reveal(); }},
                  {sep:1}, {l: gameOk('nwn')? X('Cambiar la carpeta del juego…','Change the game folder…') : X('Cargar el juego…','Load the game…'), act:()=>loadGame('nwn')},
                  {l: gameOk('nwnu')? X('Cambiar tu carpeta de NWN (Documentos)…','Change your NWN folder (Documents)…') : X('Tu carpeta de NWN: módulos del editor y haks…','Your NWN folder: editor modules and haks…'), act:()=>loadGame('nwnu')} ] },
    { id:'nwn2', btn:'btnNwn2', name:()=>'Neverwinter Nights 2 · renders', short:'NWN2', main:()=> gameOk('nwn2')? X('Ver sus modelos en Archivos','Show its models in Files') : X('Cargar la carpeta de renders','Load the renders folder'),
      items:()=>[ {l:X('Ver sus modelos en Archivos','Show its models in Files'), icon:DEP('nwn2'), en:()=>gameOk('nwn2'), act:()=>NWN2.reveal()},
                  {sep:1}, {l: gameOk('nwn2')? X('Cambiar la carpeta de renders…','Change the renders folder…') : X('Cargar la carpeta de renders…','Load the renders folder…'), act:()=>loadGame('nwn2')} ] } ];
  function loadGame(id){ if((typeof GFSTART!=='undefined') && GFSTART.choose) GFSTART.choose(id); }
  function deps(){ if((typeof GFSTART!=='undefined') && GFSTART.openDeps) GFSTART.openDeps(); }

  /* ---------------------------------------------------------------- the menus */
  const DOC=()=> typeof GFDOC!=='undefined'? GFDOC : null, VIEW=()=> typeof GFVIEW!=='undefined'? GFVIEW : null;
  const selN=()=>{ try{ return selection().length; }catch(_e){ return 0; } };
  const placeSel=()=> state.mode==='place' && selN()>0;
  function menus(){
    const d=DOC(), v=VIEW(), rec= d? d.recents() : [];
    return [
      { id:'file', l:X('Archivo','File'), items:[
        {l:X('Nuevo mapa…','New map…'), k:'Ctrl+Alt+N', icon:ICO('new'), act:()=>click('btnNew')},
        {l:X('Abrir mapa…','Open map…'), k:'Ctrl+O', icon:ICO('open'), act:()=> d? d.open() : click('btnOpen')},
        ...(rec.length? [{grp:X('Recientes','Recent')}, ...rec.slice(0,6).map(r=>({l:r.name, sub:r.when, act:()=>d.openRecent(r)})), {l:X('Vaciar la lista','Clear the list'), act:()=>d.clearRecents()}] : []),
        ...(d && d.hasAutosave()? [{sep:1}, {l:X('Recuperar el mapa sin guardar','Recover the unsaved map'), sub:d.autosaveInfo(), act:()=>d.recover()}] : []),
        {sep:1},
        {l:X('Guardar','Save'), k:'Ctrl+S', icon:ICO('save'), act:()=>click('btnSave')},
        {l:X('Guardar como…','Save as…'), k:'Ctrl+Shift+S', act:()=> d && d.saveAs()},
        {sep:1},
        {l:X('Exportar imagen PNG…','Export PNG image…'), icon:ICO('export'), act:()=>click('btnExport')},
        {l:X('Exportar área del juego (.zip)…','Export game area (.zip)…'), icon:ICO('exportArea'), act:()=>click('btnExportArea')},
        {sep:1},
        {l:X('Pantalla de inicio','Start screen'), act:()=> (typeof GFSTART!=='undefined') && GFSTART.show()} ]},
      { id:'edit', l:X('Editar','Edit'), items:[
        {l:X('Deshacer','Undo'), k:'Ctrl+Z', icon:ICO('undo'), en:()=>state.undo.length>0, act:()=>click('btnUndo')},
        {l:X('Rehacer','Redo'), k:'Ctrl+Y', icon:ICO('redo'), en:()=>state.redo.length>0, act:()=>click('btnRedo')},
        {sep:1},
        {l:X('Cortar','Cut'), k:'Ctrl+X', icon:ICO('cut'), en:()=>selN()>0, act:()=>click('btnCut')},
        {l:X('Copiar','Copy'), k:'Ctrl+C', icon:ICO('copy'), en:()=>selN()>0, act:()=>click('btnCopy')},
        {l:X('Pegar','Paste'), k:'Ctrl+V', icon:ICO('paste'), en:()=>!!state.clipboard, act:()=>click('btnPaste')},
        {l:X('Duplicar','Duplicate'), k:'Ctrl+D', en:placeSel, act:duplicate},
        {l:X('Borrar','Delete'), k:X('Supr','Del'), en:placeSel, act:()=>deleteSelection()},
        {sep:1},
        {l:X('Seleccionar todo','Select all'), k:'Ctrl+A', en:()=>state.mode==='place' && state.map.objects.length>0, act:()=>selectMany(state.map.objects.filter(o=>effVisible(o)).map(o=>o.id),false)},
        {l:X('Quitar la selección','Deselect'), k:'Esc', en:()=>selN()>0, act:()=>{ deselect(); renderObjList(); markDirty(); }},
        {sep:1},
        {l:X('Voltear en horizontal','Flip horizontally'), k:'H', icon:ICO('flipH'), en:placeSel, act:()=>click('btnFlipH')},
        {l:X('Voltear en vertical','Flip vertically'), k:'V', en:placeSel, act:()=>flipSel('v')},
        {l:X('Alinear con otro objeto','Align to another object'), k:'A', icon:ICO('align'), en:placeSel, act:()=>click('btnAlign')},
        {l:X('Cambiar el tamaño…','Resize…'), icon:ICO('resize'), en:placeSel, act:()=>click('btnResize')},
        {l:X('Luz y color…','Light and colour…'), k:'L', icon:ICO('light'), en:placeSel, act:()=>click('btnLight')},
        {sep:1}, ...ZORDER.menu(placeSel) ]},
      { id:'view', l:X('Ver','View'), items:[
        {l:X('Acercar','Zoom in'), k:'Ctrl++', act:()=> v && v.zoomBy(1.25)},
        {l:X('Alejar','Zoom out'), k:'Ctrl+-', act:()=> v && v.zoomBy(1/1.25)},
        {l:X('Tamaño real (100 %)','Actual size (100 %)'), k:'Ctrl+1', act:()=> v && v.zoomTo(1)},
        {l:X('Ajustar a la ventana','Fit to window'), k:'Ctrl+0', act:()=> v && v.fit()},
        {sep:1},
        {l:X('Cuadrícula','Grid'), k:"Ctrl+'", chk:()=> v && v.grid(), act:()=> v && v.toggleGrid()},
        {l:X('Salas y piezas de NWN…','NWN rooms and pieces…'), k:'Shift+B', en:()=> typeof NWNBUILD!=='undefined' && !!NWNBUILD.layer(), chk:()=>NWNBUILD.on, act:()=>NWNBUILD.toggle()},
        {l:X('Iluminación del mapa…','Map lighting…'), k:'Shift+L', chk:()=>LUZ.on(), act:()=>LUZ.show()},
        {l:X('Sombra de unos objetos sobre otros','Shadow of some objects over others'), chk:()=>OSHADE.on(), act:()=>OSHADE.toggle()},
        {l:X('Paneles laterales','Side panels'), k:'Tab', chk:()=> v && v.panels(), act:()=> v && v.togglePanels()},
        {l:X('Pantalla completa','Full screen'), k:'F11', chk:()=>!!document.fullscreenElement, act:()=> v && v.fullscreen()},
        {grp:X('Fondo','Background')},
        {l:X('Oscuro','Dark'), chk:()=>bgMode==='dark', act:()=>setBg('dark')},
        {l:X('Cuadros','Checkerboard'), chk:()=>bgMode==='checker', act:()=>setBg('checker')},
        {l:X('Claro','Light'), chk:()=>bgMode==='light', act:()=>setBg('light')},
        {grp:X('Modo','Mode')},
        {l:X('Terreno','Terrain'), icon:ICO('modePaint'), chk:()=>state.mode==='paint', act:()=>click('btnModePaint')},
        {l:X('Objetos','Objects'), icon:ICO('modePlace'), chk:()=>state.mode==='place', act:()=>click('btnModePlace')},
        {l:X('Área IE','IE area'), icon:ICO('modeArea'), chk:()=>state.mode==='area', act:()=>click('btnModeArea')},
        {grp:X('Idioma','Language')},
        {l:'Español', chk:()=>state.lang==='es', act:()=>setLang('es')},
        {l:'English', chk:()=>state.lang==='en', act:()=>setLang('en')},
        {sep:1},
        {l:X('Tema y colores…','Theme and colours…'), act:()=>click('btnInfo')} ]},
      { id:'games', l:X('Juegos','Games'), items:[
        ...GAMES.flatMap(g=>[ {grp:g.name(), gicon:g.id, ok:gameOk(g.id)}, ...g.items().filter(i=>!i.sep) ]),
        {sep:1},
        {l:X('Dependencias…','Dependencies…'), k:'', act:deps},
        {l:X('Mi carpeta (texturas, objetos, música)…','My folder (textures, objects, music)…'), act:()=>{ deps(); setTimeout(()=>{ const c=document.querySelector('[data-card="cus"]'); if(c) c.scrollIntoView({block:'center'}); },60); }},
        {l:X('Juego de destino…','Target game…'), sub:targetName(), act:deps} ]},
      { id:'tools', l:X('Herramientas','Tools'), items:[
        {l:X('Visualizador de contenido','Content viewer'), icon:ICO('viewer'), act:()=>click('btnViewer')},
        {l:'MDL16 → BAM', icon:ICO('bam'), act:()=>click('btnBamTool')},
        {l:X('Criatura → BAM','Creature → BAM'), icon:ICO('crebam'), act:()=>click('btnCreBam')},
        {l:X('Recolorear criatura del juego','Recolour a game creature'), icon:ICO('crerecolor'), act:()=>click('btnCreRecolor')},
        {l:X('Recortar el mapa al tamaño BG…','Crop the map to BG size…'), act:()=>{ if(typeof CROP!=='undefined') CROP.start(); }},
        {l:X('Mapamundi','World map'), icon:ICO('worldmap'), act:()=>click('btnWorldmap')},
        {l:X('Recolorear imágenes','Recolour images'), icon:ICO('recolor'), act:()=>click('btnRecolorTool')} ]},
      { id:'help', l:X('Ayuda','Help'), items:[
        {l:X('Atajos de teclado','Keyboard shortcuts'), k:'F1', icon:ICO('keys'), act:()=>click('btnKeys')},
        {l:X('Información, idioma y tema','Information, language and theme'), icon:ICO('info'), act:()=>click('btnInfo')},
        {l:X('Créditos','Credits'), act:()=> typeof showCredits==='function' && showCredits()},
        {sep:1},
        {l:X('Pantalla de inicio','Start screen'), act:()=> (typeof GFSTART!=='undefined') && GFSTART.show()} ]} ];
  }
  function setBg(m){ bgMode=m; markDirty(); if(VIEW()) VIEW().sync(); }
  function flipSel(axis){ const sel=selection().filter(s=>!(typeof NWN2!=='undefined' && NWN2.isObj(s)) && !(typeof NWNI!=='undefined' && (NWNI.isObj(s)||NWNP.isObj(s)))); if(!sel.length) return; pushUndo(); for(const s of sel) if(axis==='h') s.flipH=!s.flipH; else s.flipV=!s.flipV; markDirty(); renderMinimap(); }
  function duplicate(){ if(!placeSel()) return; const cb=state.clipboard; $('btnCopy').onclick(); $('btnPaste').onclick(); state.clipboard=cb; }
  function targetName(){ const t=(()=>{ try{ return JSON.parse(localStorage.getItem('gf.target')||'"eet"'); }catch(_e){ return 'eet'; } })();
    return ({eet:'EET', bg2ee:'BG2 EE', bg2:'BG2', bgt:'BGT', tutu:'Tutu'})[t]||'EET'; }

  /* ---------------------------------------------------------------- drop-down */
  let open=null;      // {el, anchor, id, items, kb}
  function itemHtml(it,i,anyChk){
    if(it.sep) return '<div class="sep"></div>';
    if(it.grp) return `<div class="grp">${it.gicon? `<img src="assets/start/dep_${it.gicon}.png" alt="" style="width:14px;height:14px;vertical-align:-3px;margin-right:6px">` : ''}${esc(it.grp)}${it.ok? ' <span style="color:var(--green)" title="'+X('Cargado','Loaded')+'">●</span>' : ''}</div>`;
    const dis= it.en && !it.en();
    const chk= (it.chk||anyChk)? `<span class="chk">${it.chk && it.chk()? '✓' : ''}</span>` : '';   // the same indent for the whole menu
    return `<button class="mi" role="menuitem" data-i="${i}" ${dis?'disabled':''}>${chk}<span class="ic">${it.icon||''}</span><span class="lb">${esc(it.l)}${it.sub? `<span class="sub">${esc(it.sub)}</span>` : ''}</span>${it.k? `<span class="k">${esc(it.k)}</span>` : ''}</button>`;
  }
  function show(anchor, items, head, id){
    close();
    const el=document.createElement('div'); el.className='gf-menu'; el.setAttribute('role','menu');
    const anyChk=items.some(i=>i.chk);
    el.innerHTML=(head||'')+items.map((it,i)=>itemHtml(it,i,anyChk)).join('');
    document.body.appendChild(el);
    const r=anchor.getBoundingClientRect(), W=innerWidth, H=innerHeight;
    let x=r.left, y=r.bottom+3; const w=el.offsetWidth, h=el.offsetHeight;
    if(x+w>W-6) x=Math.max(6,W-6-w); if(y+h>H-6) y=Math.max(6,H-6-h);
    el.style.left=x+'px'; el.style.top=y+'px'; if(h>H-12){ el.style.maxHeight=(H-12)+'px'; el.style.overflowY='auto'; }
    anchor.setAttribute('aria-expanded','true');
    el.addEventListener('click', e=>{ const b=e.target.closest('.mi'); if(!b || b.disabled) return; const it=items[+b.dataset.i]; close(); if(it && it.act) setTimeout(()=>{ try{ it.act(); }catch(err){ console.error(err); toast('⚠ '+(err&&err.message||err),true); } },0); });
    el.addEventListener('mousemove', e=>{ const b=e.target.closest('.mi'); if(b){ el.querySelectorAll('.mi.kb').forEach(x=>x.classList.remove('kb')); } });
    open={el, anchor, id, items};
  }
  function close(){ if(!open) return; open.anchor.removeAttribute('aria-expanded'); open.el.remove(); open=null; }
  function openMenu(id){ const m=menus().find(x=>x.id===id), b=document.querySelector(`.mb-m[data-m="${id}"]`); if(m && b) show(b, m.items, '', id); }
  function gameMenu(gid){
    const g=GAMES.find(x=>x.id===gid), b=document.querySelector(`.tb-caret[data-gmenu="${gid}"]`); if(!g||!b) return;
    const ok=gameOk(gid), det=(()=>{ try{ const G=GFSTART.GAMES.find(x=>x.id===gid); return ok? G.detail() : ''; }catch(_e){ return ''; } })();
    const head=`<div class="hd">${DEP(gid==='lh'?'lh':gid)}<div><div class="t">${esc(g.name())}</div><div class="s${ok?' ok':''}"><i></i>${ok? X('Cargado','Loaded')+esc(det) : X('Sin cargar','Not loaded')}</div></div></div>`;
    show(b, [...g.items(), {sep:1}, {l:X('Dependencias…','Dependencies…'), act:deps}], head, 'g:'+gid);
  }
  function kbMove(d){
    if(!open) return; const all=[...open.el.querySelectorAll('.mi:not([disabled])')]; if(!all.length) return;
    let k=all.findIndex(x=>x.classList.contains('kb')); all.forEach(x=>x.classList.remove('kb'));
    k= k<0? (d>0? 0 : all.length-1) : (k+d+all.length)%all.length; all[k].classList.add('kb'); all[k].scrollIntoView({block:'nearest'});
  }
  const ORDER=['file','edit','view','games','tools','help'];

  /* ---------------------------------------------------------------- right-click on the map */
  function pasteAt(wx,wy){
    if(!state.clipboard) return; const before=new Set(state.map.objects.map(o=>o.id)); $('btnPaste').onclick();
    const added=state.map.objects.filter(o=>!before.has(o.id)); if(!added.length) return;
    const x0=Math.min(...added.map(o=>o.x)), y0=Math.min(...added.map(o=>o.y)), dx=Math.round(wx-x0), dy=Math.round(wy-y0);
    for(const o of added){ o.x+=dx; o.y+=dy; }
    if(typeof POR2!=='undefined') POR2.objsMoved(added); if(typeof TOEE!=='undefined') TOEE.objsMoved(added); if(typeof NWNI!=='undefined') NWNI.objsMoved(added); if(typeof NWNP!=='undefined') NWNP.objsMoved(added);
    markDirty(); renderMinimap(); updateStatus();
  }
  function context(e){
    e.preventDefault();
    const r=cv.getBoundingClientRect(), wx=s2wX(e.clientX-r.left), wy=s2wY(e.clientY-r.top), v=VIEW();
    const view=[ {l:X('Acercar','Zoom in'), k:'Ctrl++', act:()=>v.zoomAt(cam.zoom*1.25, e.clientX-r.left, e.clientY-r.top)},
                 {l:X('Alejar','Zoom out'), k:'Ctrl+-', act:()=>v.zoomAt(cam.zoom/1.25, e.clientX-r.left, e.clientY-r.top)},
                 {l:X('Ajustar a la ventana','Fit to window'), k:'Ctrl+0', act:()=>v.fit()},
                 {l:X('Cuadrícula','Grid'), k:"Ctrl+'", chk:()=>v.grid(), act:()=>v.toggleGrid()} ];
    let items=view;
    if(state.mode==='place'){
      const hit= typeof hitObject==='function'? hitObject(wx,wy) : null;
      if(hit && !selSet.has(hit.id)) selectObject(hit.id);
      const pst={l:X('Pegar aquí','Paste here'), k:'Ctrl+V', icon:ICO('paste'), en:()=>!!state.clipboard, act:()=>pasteAt(wx,wy)};
      items= selN()? [
        {l:X('Cortar','Cut'), k:'Ctrl+X', icon:ICO('cut'), act:()=>click('btnCut')},
        {l:X('Copiar','Copy'), k:'Ctrl+C', icon:ICO('copy'), act:()=>click('btnCopy')}, pst,
        {l:X('Duplicar','Duplicate'), k:'Ctrl+D', act:duplicate},
        {l:X('Borrar','Delete'), k:X('Supr','Del'), act:()=>deleteSelection()},
        {sep:1},
        {l:X('Voltear en horizontal','Flip horizontally'), k:'H', icon:ICO('flipH'), act:()=>flipSel('h')},
        {l:X('Voltear en vertical','Flip vertically'), k:'V', act:()=>flipSel('v')},
        {l:X('Alinear con otro objeto','Align to another object'), k:'A', icon:ICO('align'), act:()=>click('btnAlign')},
        {l:X('Luz y color…','Light and colour…'), k:'L', icon:ICO('light'), act:()=>click('btnLight')},
        {l:X('Igualar su luz con el resto','Match its light with the rest'), act:()=>OLIT.auto()},
        {sep:1}, ...ZORDER.menu(), {sep:1}, ...view ]
      : [ pst, {l:X('Seleccionar todo','Select all'), k:'Ctrl+A', en:()=>state.map.objects.length>0, act:()=>selectMany(state.map.objects.filter(o=>effVisible(o)).map(o=>o.id),false)}, {sep:1}, ...view ];
      if(hit || selN()){ renderObjList(); markDirty(); }
    }
    const at={ getBoundingClientRect:()=>({left:e.clientX, bottom:e.clientY-3, top:e.clientY, right:e.clientX}), setAttribute(){}, removeAttribute(){} };
    show(at, items, '', 'ctx');
  }

  /* ---------------------------------------------------------------- build */
  function build(){
    const bar=$('mbMenus'); if(!bar) return;
    bar.innerHTML=ORDER.map(id=>`<button class="mb-m" data-m="${id}" role="menuitem" aria-haspopup="menu"></button>`).join('');
    bar.addEventListener('mousedown', e=>{ const b=e.target.closest('.mb-m'); if(!b) return; e.preventDefault(); if(open && open.id===b.dataset.m) close(); else openMenu(b.dataset.m); });
    bar.addEventListener('mouseover', e=>{ const b=e.target.closest('.mb-m'); if(b && open && ORDER.includes(open.id) && open.id!==b.dataset.m) openMenu(b.dataset.m); });
    document.querySelectorAll('.tb-caret').forEach(c=> c.addEventListener('mousedown', e=>{ e.preventDefault(); e.stopPropagation(); const id='g:'+c.dataset.gmenu; if(open && open.id===id) close(); else gameMenu(c.dataset.gmenu); }));
    document.querySelectorAll('.tb-caret').forEach(c=> c.addEventListener('keydown', e=>{ if(e.key==='Enter'||e.key===' '||e.key==='ArrowDown'){ e.preventDefault(); gameMenu(c.dataset.gmenu); kbMove(1); } }));
    document.addEventListener('mousedown', e=>{ if(open && !open.el.contains(e.target) && !e.target.closest('.mb-m,.tb-caret')) close(); }, true);
    window.addEventListener('blur', close); window.addEventListener('resize', close);
    cv.addEventListener('contextmenu', context);
    $('mbLogo').onclick=()=> (typeof GFSTART!=='undefined') && GFSTART.show();
    $('mbTarget').onclick=deps;
    texts(); setInterval(tick, 1000); tick(); setInterval(avail, 200);
  }
  // captions, labels and tooltips in the current language
  const CAP={file:['Archivo','File'], edit:['Edición','Edit'], obj:['Objeto','Object'], mode:['Modo','Mode'], games:['Juegos','Games'], tools:['Herramientas','Tools'], help:['Ayuda','Help']};
  const TIP={ btnNew:['Nuevo mapa','New map','Ctrl+Alt+N'], btnOpen:['Abrir mapa','Open map','Ctrl+O'], btnSave:['Guardar','Save','Ctrl+S'],
    btnExport:['Exportar imagen PNG','Export PNG image'], btnExportArea:['Exportar área del juego (.zip)','Export game area (.zip)'],
    btnUndo:['Deshacer','Undo','Ctrl+Z'], btnRedo:['Rehacer','Redo','Ctrl+Y'], btnCut:['Cortar','Cut','Ctrl+X'], btnCopy:['Copiar','Copy','Ctrl+C'], btnPaste:['Pegar','Paste','Ctrl+V'],
    btnResize:['Cambiar el tamaño','Resize'], btnMove:['Mover (arrastra el objeto)','Move (drag the object)'], btnFlipH:['Voltear en horizontal','Flip horizontally','H'], btnAlign:['Alinear con otro objeto','Align to another object','A'], btnLight:['Luz y color del objeto: brillo, contraste, sombra…','Light and colour of the object: brightness, contrast, shadow…','L'],
    btnModePaint:['Modo Terreno: pintar el suelo','Terrain mode: paint the ground'], btnModePlace:['Modo Objetos: colocar y mover objetos','Objects mode: place and move objects'], btnModeArea:['Modo Área IE: mapa de búsqueda, muros, salidas…','IE area mode: search map, walls, exits…'],
    btnLuz:['Iluminación del mapa: ambiente, velas, chimeneas y rincones','Map lighting: mood, candles, fireplaces and corners','Shift+L'],
    btnViewer:['Visualizador de contenido','Content viewer'], btnBamTool:['MDL16 → BAM (Infinity Engine)','MDL16 → BAM (Infinity Engine)'], btnCreBam:['Criatura → BAM (BG): animación de criatura con la tabla G','Creature → BAM (BG): creature animation with the G table'],
    btnCreRecolor:['Recolorear criatura: animaciones nuevas con otros colores (BG1, BG2, IWD1, IWD2)','Recolour a creature: new animations with other colours (BG1, BG2, IWD1, IWD2)'],
    btnWorldmap:['Mapamundi: zonas y conexiones (BP-BGT-Worldmap)','World map: areas and links (BP-BGT-Worldmap)'], btnRecolorTool:['Recolorear imágenes y guardar','Recolour images and save'],
    btnKeys:['Atajos de teclado','Keyboard shortcuts','F1'], btnInfo:['Información, idioma y tema','Information, language and theme'],
    vcGrid:['Cuadrícula',"Grid","Ctrl+'"], btnBg:['Fondo: oscuro · cuadros · claro','Background: dark · checkerboard · light'], vcPanels:['Paneles laterales','Side panels','Tab'],
    vcFit:['Ajustar a la ventana','Fit to window','Ctrl+0'], vcOut:['Alejar','Zoom out','Ctrl+-'], vcIn:['Acercar','Zoom in','Ctrl++'], vcZoom:['Tamaño real (100 %)','Actual size (100 %)','Ctrl+1'] };
  function texts(){
    document.querySelectorAll('.mb-m').forEach(b=>{ const m={file:['Archivo','File'],edit:['Editar','Edit'],view:['Ver','View'],games:['Juegos','Games'],tools:['Herramientas','Tools'],help:['Ayuda','Help']}[b.dataset.m]; b.textContent=X(m[0],m[1]); });
    document.querySelectorAll('.tb-cap').forEach(c=>{ const v=CAP[c.dataset.cap]; if(v) c.textContent=X(v[0],v[1]); });
    document.querySelectorAll('.tb-lab').forEach(s=>{ s.textContent={paint:X('Terreno','Terrain'), place:X('Objetos','Objects'), area:X('Área IE','IE area')}[s.dataset.lab]; });
    for(const [id,v] of Object.entries(TIP)){ const b=$(id); if(b){ b.title=X(v[0],v[1])+(v[2]? `  (${v[2]})` : ''); b.removeAttribute('data-i18n-title'); } }
    $('mbLogo').title=X('Pantalla de inicio','Start screen');
    document.querySelectorAll('.tb-caret').forEach(c=> c.title=X('Opciones de ','Options for ')+GAMES.find(g=>g.id===c.dataset.gmenu).short);
    tick();
  }
  // game dots, tooltips with their state, the target game
  function tick(){
    for(const g of GAMES){
      const w=document.querySelector(`.tb-game[data-game="${g.id}"]`); if(!w) continue;
      const ok=gameOk(g.id), busy= (typeof GFSTART!=='undefined') && GFSTART.state && GFSTART.state.status[g.id]==='loading';
      w.classList.toggle('on',ok); w.classList.toggle('busy',!!busy);
      const b=$(g.btn); if(b) b.title=`${g.name()} — ${g.main()}\n${busy? X('Cargando…','Loading…') : ok? X('● Cargado','● Loaded') : X('○ Sin cargar','○ Not loaded')} · ▾ ${X('más opciones','more options')}`;
    }
    const t=$('mbTarget'); if(t){ const n=targetName(); t.innerHTML=`${X('Destino','Target')}: <b>${n}</b>`; t.classList.toggle('warn', n!=='EET'); t.title=X('Juego para el que haces el mod (Dependencias)','Game your mod is for (Dependencies)'); }
  }

  // buttons that can't do anything now look off (they stay clickable: Ctrl+Z and friends click them)
  function avail(){
    const sel=selN()>0, place=state.mode==='place';
    const on={ btnUndo:state.undo.length>0, btnRedo:state.redo.length>0, btnCut:sel, btnCopy:sel, btnPaste:!!state.clipboard,
      btnResize:place&&sel, btnMove:place&&sel, btnFlipH:place&&sel, btnAlign:place&&sel, btnLight:place&&sel };
    for(const id in on){ const b=$(id); if(b) b.classList.toggle('off', !on[id]); }
  }

  /* ---------------------------------------------------------------- keyboard */
  const typing=e=>{ const t=e.target; return t && (t.tagName==='INPUT'||t.tagName==='SELECT'||t.tagName==='TEXTAREA'||t.isContentEditable); };
  const modalOpen=()=> !!document.querySelector('.modal-bg.show,.gf-dlg-bg,#gfStart:not([hidden]):not(.gfs-out),#gfDepsHost:not([hidden])');
  window.addEventListener('keydown', e=>{
    if(open){
      if(e.key==='Escape'){ close(); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if(e.key==='ArrowDown'||e.key==='ArrowUp'){ kbMove(e.key==='ArrowDown'?1:-1); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){ const k=ORDER.indexOf(open.id); if(k>=0){ openMenu(ORDER[(k+(e.key==='ArrowRight'?1:-1)+ORDER.length)%ORDER.length]); kbMove(1); } e.preventDefault(); e.stopImmediatePropagation(); return; }
      if(e.key==='Enter'){ const b=open.el.querySelector('.mi.kb'); if(b) b.click(); e.preventDefault(); e.stopImmediatePropagation(); return; }
      if(e.key==='Tab'){ close(); }
    }
    if(typing(e)) return;
    const ctrl=e.ctrlKey||e.metaKey, k=e.key, v=VIEW(), d=DOC();
    const eat=()=>{ e.preventDefault(); e.stopImmediatePropagation(); };
    if(ctrl && e.shiftKey && !e.altKey && (k==='s'||k==='S')){ eat(); if(d) d.saveAs(); return; }
    if(modalOpen()) return;
    if(ctrl && !e.shiftKey && !e.altKey && (k==='o'||k==='O')){ eat(); d? d.open() : click('btnOpen'); return; }
    if(ctrl && e.altKey && (k==='n'||k==='N'||e.code==='KeyN')){ eat(); click('btnNew'); return; }
    if(ctrl && !e.altKey && (k==='+'||k==='='||e.code==='NumpadAdd')){ eat(); v && v.zoomBy(1.25); return; }
    if(ctrl && !e.altKey && (k==='-'||k==='_'||e.code==='NumpadSubtract')){ eat(); v && v.zoomBy(1/1.25); return; }
    if(ctrl && !e.altKey && !e.shiftKey && (k==='0'||e.code==='Numpad0')){ eat(); v && v.fit(); return; }
    if(ctrl && !e.altKey && !e.shiftKey && (k==='1'||e.code==='Numpad1')){ eat(); v && v.zoomTo(1); return; }
    if(ctrl && !e.altKey && (e.code==='Quote'||k==="'"||e.code==='Backslash')){ eat(); v && v.toggleGrid(); return; }
    if(ctrl && !e.altKey && !e.shiftKey && (k==='d'||k==='D') && placeSel()){ eat(); duplicate(); return; }
    if(k==='Tab' && !ctrl && !e.altKey && !e.shiftKey){ eat(); v && v.togglePanels(); return; }
  }, true);

  if(typeof document!=='undefined'){ if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',build); else build(); }
  window.addEventListener('gf:lang', texts);
  return { build, texts, tick, openMenu, gameMenu, close, menus, get open(){ return open; }, duplicate, pasteAt, context };
})();
