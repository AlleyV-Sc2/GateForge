"use strict";
/* ============================================================
   GateForge — map editor for Baldur's Gate 1 / 2 (Infinity Engine)
   ============================================================ */
/* settings saved by the old name (Lionheart Map Editor: «lhme_…» / «lhme.…») move to GateForge's («gf.…») once */
(()=>{ try{ const ls=window.localStorage; if(!ls || ls.getItem('gf.moved')) return;
  for(const k of Object.keys(ls)){ const m=k.match(/^lhme[._](.+)$/); if(!m) continue; const nk='gf.'+m[1]; if(ls.getItem(nk)==null) ls.setItem(nk, ls.getItem(k)); ls.removeItem(k); }
  ls.setItem('gf.moved','1'); }catch(_e){} })();
const TILE = 128;
const $ = id => document.getElementById(id);

/* ---------- i18n ---------- */
const T = {
  es:{
    b_new:"🗺️ Nuevo", b_open:"📂 Abrir", b_save:"💾 Guardar", b_export:"🖼️ Exportar PNG",
    b_zax:"📜 Importar .zax", z_btn_title:"Cargar un mapa original de Lionheart (.zax)", b_por2:"Pool of Radiance: montar mapas con sus salas", b_toee:"The Temple of Elemental Evil: áreas con sus mapas", b_pst:"Planescape: Torment: abrir sus áreas a escala BG",
    z_loaded:"Mapa .zax cargado · {n} modelos · {t} texturas", z_models_only:"{n} modelos colocados (carga la carpeta Cache para ver las imágenes)",
    z_bad:"No parece un .zax válido (falta Width/Height)", z_nocache:"Primero carga la carpeta Cache para resolver los modelos y texturas", z_loading:"Cargando mapa .zax…",
    b_terrain:"🖌️ Terreno", b_objects:"🧩 Objetos", b_folder:"📁 Cargar carpeta Data…", b_credits:"ℹ️ Créditos", b_keys:"⌨️ Atajos de teclado (F1 o ?)", b_viewer:"🔭 Visualizador",
    t_undo:"Deshacer (Ctrl+Z)", t_redo:"Rehacer (Ctrl+Y)", t_cut:"Cortar (Ctrl+X)", t_copy:"Copiar (Ctrl+C)", t_paste:"Pegar (Ctrl+V)",
    hint_paint:"Modo: Terreno — clic para pintar la textura seleccionada",
    hint_place:"Modo: Objetos — arrastra un .png al mapa; mueve y reordena con el ratón",
    h_minimap:"Minimapa", h_files:"Archivos · arrastra al mapa", ph_search:"Buscar archivo…  (escribe para filtrar)", tree_empty:"Aquí salen tus piezas: las de Lionheart, Pool of Radiance, ToEE, los renders de NWN2… y las de tu carpeta propia. Cárgalas en Juegos ▸ Dependencias.", tree_empty_tex:"No hay texturas para pintar el terreno.\nCarga Lionheart (sus texturas) o pon las tuyas en la carpeta Texturas de tu carpeta propia (Juegos ▸ Dependencias).", tree_empty_obj:"No hay objetos en Models\\Environments.\nCambia a modo Terreno o usa el Visualizador para ver el resto.",
    h_preview:"Previsualización", prev_empty:"Selecciona un archivo", h_objects:"Objetos en el mapa",
    h_layers:"Capas", t_newfolder:"Nueva carpeta", grp_name:"Carpeta", t_flipH:"Voltear horizontal (H)", t_flipV:"Voltear vertical (V)", t_bg:"Cambiar fondo (claro / cuadros / oscuro)",
    h_terr:"Capas de terreno", t_addterr:"Añadir capa (textura seleccionada)", t_needLayer:"Crea o selecciona una capa de terreno primero", terr_empty:"Sin capas de terreno.\nElige una textura en Archivos y pulsa ➕ (o arrástrala al mapa).", terr_opacity:"Opacidad de la capa", u_layer:"capa", u_layers:"capas",
    bb_brush:"Pincel", b_bam:"MDL16 → BAM (Infinity Engine)", b_crebam:"Criatura → BAM (BG): animación de criatura con la tabla G", b_wmap:"Mapamundi: iconos de zonas y conexiones (BP-BGT-Worldmap)", b_info:"Información", b_tobam:"Enviar al conversor MDL16 → BAM", t_align:"Alinear con objetivo (A)", t_alignSel:"Selecciona antes qué alinear", t_alignPick:"Haz clic sobre el objeto de referencia", t_bamNeedMdl:"Elige un .mdl16/.frm16 en el visor", tree_open_all:"Abrir todas las carpetas", tree_close_all:"Colapsar todas las carpetas", bb_circle:"Círculo", bb_square:"Cuadrado", bb_diamond:"Rombo", bb_spray:"Spray", bb_chalk:"Tiza (grano)", bb_eraser:"Borrador", bb_size:"Tamaño", bb_soft:"Difuminado", bb_flow:"Flujo", bb_fill:"Rellenar capa", bb_clear:"Vaciar capa",
    empty_h:"GateForge · editor de mapas para Baldur's Gate",
    empty_p:"Sigue estos pasos para cargar el contenido del juego:",
    empty_steps:"<li>Descomprime el archivo <code>Data.dat</code> de tu directorio de instalación de <i>Lionheart</i>.</li><li>Pulsa el botón de abajo y selecciona la carpeta <code>Data</code> que acabas de descomprimir (la que contiene <code>Cache</code> dentro).</li><li>Puedes añadir tus propias carpetas con archivos <code>.png</code> personalizados dentro de esa carpeta <code>Data</code>; el editor también los cargará.</li>",
    empty_btn:"Seleccionar carpeta Data…",
    empty_note:"Requiere Chrome o Edge. La carpeta se lee solo en tu equipo; nada se sube a ningún sitio.",
    u_tiles:"tiles", u_zoom:"zoom", u_cell:"celda", u_sel:"sel",
    prev_tex:"🟩 Textura · {n}", prev_obj:"🟦 Objeto · {n}",
    t_loaded:"Cargados {n} PNG", t_noPng:"No se encontraron .png en esa carpeta",
    t_needTex:"Selecciona una textura primero (panel azul)",
    p_new:"Tamaño del mapa en casillas (ancho x alto), cada casilla = 128 px:",
    t_badSize:"Formato no válido (ej. 32 x 32)", t_newMap:"Mapa nuevo {w}×{h}",
    t_saved:"Mapa guardado (mapa.json)", t_badJson:"JSON no válido", t_notMap:"No es un mapa de este editor",
    t_mapLoaded:"Mapa cargado", t_mapLoadedMiss:"Mapa cargado · {n} rutas no encontradas (carga la carpeta Cache)",
    t_prepExport:"Preparando exportación…",
    c_bigExport:"El mapa mide {w}×{h} px. Es muy grande y la exportación puede fallar o tardar. ¿Continuar?",
    t_exportFail:"No se pudo exportar (mapa demasiado grande)", t_exported:"Mapa exportado · {w}×{h} px",
    t_copied:"Objeto copiado", t_cut:"Objeto cortado",
    tab_cred:"Créditos", tab_fmt:"Formato FRM16 · Decoder",
    cred_title:"GateForge · editor de mapas para Baldur's Gate",
    cred_intro:"<b>GateForge</b> monta áreas para <i>Baldur's Gate</i> 1 y 2 (Infinity Engine) con el arte de otros juegos clásicos: <i>Lionheart: Legacy of the Crusader</i>, <i>Pool of Radiance: Ruins of Myth Drannor</i>… Nació de la ingeniería inversa —desde cero— del formato de imagen propietario <b>FRM16</b> de <i>Lionheart</i>.",
    cred_h_art:"Arte y assets originales", cred_studio_role:"Estudio",
    cred_studio_desc:"Creadores de <i>Lionheart: Legacy of the Crusader</i> (2003) y de todo el arte original aquí reutilizado. Con respeto y gratitud por su legado.",
    cred_h_comm:"Comunidad de modding", cred_comm_role:"Comunidad",
    cred_shs_desc:"El hogar del modding de Infinity Engine. Décadas de conocimiento compartido que hacen posibles proyectos como este.",
    cred_g3_desc:"Pilar del ecosistema EET y del modding de Baldur's Gate. Herramientas, tutoriales y una comunidad generosa.",
    cred_h_re:"Ingeniería inversa y herramientas", cred_claude_role:"Desarrollo · ingeniería inversa del formato FRM16",
    cred_claude_desc:"Decodificación byte a byte del formato FRM16 (RLE, centrado automático, sub-cabecera en offset 42), el conversor por lotes y este editor. Un formato propietario y sin documentar, resuelto y validado contra archivos reales. Con honestidad: un resultado difícil de imaginar al empezar.",
    cred_edh_role:"Base técnica del RLE",
    cred_edh_desc:"Por el esquema de 3 casos (SKIP / LITERAL / RUN) que sirvió de punto de partida para decodificar los píxeles.",
    fmt_title:"Formato FRM16 — resumen",
    fmt_intro:"Imágenes de <i>Lionheart</i> (sprites y objetos con transparencia), sueltas o embebidas dentro de archivos MDL16.",
    k_width:"ancho", v_width:"usar stored_width (+7); visible_width a veces viene corrupto",
    k_data:"datos", v_data:"empiezan en offset 42 (cabecera 32 + sub-cabecera 10)",
    k_comp:"compresión", v_comp:"RLE de 3 casos: SKIP 0x80 · LITERAL 0x40 · RUN resto",
    k_pixel:"píxel", k_transp:"transparencia", v_transp:"0xFFFF blanco; el negro 0x0000 es color real",
    k_center:"centrado", v_center:"filas rotadas; se lleva la columna menos opaca al borde (automático)",
    fmt_dec_h:"Decoder (Python · última versión)",
    dl_dec:"⬇ Descargar lionheart_frm16_decoder.py", dec_req:"Requiere Python 3 + Pillow",
  },
  en:{
    b_new:"🗺️ New", b_open:"📂 Open", b_save:"💾 Save", b_export:"🖼️ Export PNG",
    b_zax:"📜 Import .zax", z_btn_title:"Load an original Lionheart map (.zax)", b_por2:"Pool of Radiance: build maps with its rooms", b_toee:"The Temple of Elemental Evil: areas from its maps", b_pst:"Planescape: Torment: open its areas at BG scale",
    z_loaded:"Loaded .zax · {n} models · {t} textures", z_models_only:"{n} models placed (load the Cache folder to see the images)",
    z_bad:"Not a valid .zax (missing Width/Height)", z_nocache:"Load the Cache folder first to resolve models and textures", z_loading:"Loading .zax map…",
    b_terrain:"🖌️ Terrain", b_objects:"🧩 Objects", b_folder:"📁 Load Data folder…", b_credits:"ℹ️ Credits", b_keys:"⌨️ Keyboard shortcuts (F1 or ?)", b_viewer:"🔭 Content viewer",
    t_undo:"Undo (Ctrl+Z)", t_redo:"Redo (Ctrl+Y)", t_cut:"Cut (Ctrl+X)", t_copy:"Copy (Ctrl+C)", t_paste:"Paste (Ctrl+V)",
    hint_paint:"Mode: Terrain — click to paint the selected texture",
    hint_place:"Mode: Objects — drag a .png onto the map; move and reorder with the mouse",
    h_minimap:"Minimap", h_files:"Files · drag onto the map", ph_search:"Search file…  (type to filter)", tree_empty:"Your pieces show here: Lionheart's, Pool of Radiance's, ToEE's, the NWN2 renders… and your own folder's. Load them in Games ▸ Dependencies.", tree_empty_tex:"No textures to paint the ground with.\nLoad Lionheart (its textures) or put yours in the Textures folder of your own folder (Games ▸ Dependencies).", tree_empty_obj:"No objects in Models\\Environments.\nSwitch to Terrain mode or use the Viewer to see the rest.",
    h_preview:"Preview", prev_empty:"Select a file", h_objects:"Objects on the map",
    h_layers:"Layers", t_newfolder:"New folder", grp_name:"Folder", t_flipH:"Flip horizontal (H)", t_flipV:"Flip vertical (V)", t_bg:"Change background (light / checker / dark)",
    h_terr:"Terrain layers", t_addterr:"Add layer (selected texture)", t_needLayer:"Create or select a terrain layer first", terr_empty:"No terrain layers.\nPick a texture in Files and press ➕ (or drag it onto the map).", terr_opacity:"Layer opacity", u_layer:"layer", u_layers:"layers",
    bb_brush:"Brush", b_bam:"MDL16 → BAM (Infinity Engine)", b_crebam:"Creature → BAM (BG): creature animation with the G table", b_wmap:"World map: area icons and links (BP-BGT-Worldmap)", b_info:"Information", b_tobam:"Send to MDL16 → BAM converter", t_align:"Align to target (A)", t_alignSel:"Select what to align first", t_alignPick:"Click the reference object", t_bamNeedMdl:"Pick a .mdl16/.frm16 in the viewer", tree_open_all:"Expand all folders", tree_close_all:"Collapse all folders", bb_circle:"Circle", bb_square:"Square", bb_diamond:"Diamond", bb_spray:"Spray", bb_chalk:"Chalk (grain)", bb_eraser:"Eraser", bb_size:"Size", bb_soft:"Softness", bb_flow:"Flow", bb_fill:"Fill layer", bb_clear:"Clear layer",
    empty_h:"GateForge · map editor for Baldur's Gate",
    empty_p:"Follow these steps to load the game content:",
    empty_steps:"<li>Unpack the <code>Data.dat</code> file from your <i>Lionheart</i> install directory.</li><li>Click the button below and select the <code>Data</code> folder you just unpacked (the one that contains <code>Cache</code> inside).</li><li>You can add your own folders with custom <code>.png</code> files inside that <code>Data</code> folder; the editor will load them too.</li>",
    empty_btn:"Select Data folder…",
    empty_note:"Requires Chrome or Edge. The folder is read only on your computer; nothing is uploaded.",
    u_tiles:"tiles", u_zoom:"zoom", u_cell:"cell", u_sel:"sel",
    prev_tex:"🟩 Texture · {n}", prev_obj:"🟦 Object · {n}",
    t_loaded:"Loaded {n} PNG", t_noPng:"No .png found in that folder",
    t_needTex:"Select a texture first (blue panel)",
    p_new:"Map size in tiles (width x height), each tile = 128 px:",
    t_badSize:"Invalid format (e.g. 32 x 32)", t_newMap:"New map {w}×{h}",
    t_saved:"Map saved (mapa.json)", t_badJson:"Invalid JSON", t_notMap:"Not a map from this editor",
    t_mapLoaded:"Map loaded", t_mapLoadedMiss:"Map loaded · {n} paths not found (load the Cache folder)",
    t_prepExport:"Preparing export…",
    c_bigExport:"The map is {w}×{h} px. It's very large and export may fail or be slow. Continue?",
    t_exportFail:"Export failed (map too large)", t_exported:"Map exported · {w}×{h} px",
    t_copied:"Object copied", t_cut:"Object cut",
    tab_cred:"Credits", tab_fmt:"FRM16 format · Decoder",
    cred_title:"GateForge · map editor for Baldur's Gate",
    cred_intro:"<b>GateForge</b> builds areas for <i>Baldur's Gate</i> 1 and 2 (Infinity Engine) from the art of other classic games: <i>Lionheart: Legacy of the Crusader</i>, <i>Pool of Radiance: Ruins of Myth Drannor</i>… It was born from reverse-engineering —from scratch— the proprietary <b>FRM16</b> image format of <i>Lionheart</i>.",
    cred_h_art:"Original art & assets", cred_studio_role:"Studio",
    cred_studio_desc:"Creators of <i>Lionheart: Legacy of the Crusader</i> (2003) and of all the original art reused here. With respect and gratitude for their legacy.",
    cred_h_comm:"Modding community", cred_comm_role:"Community",
    cred_shs_desc:"The home of Infinity Engine modding. Decades of shared knowledge that make projects like this possible.",
    cred_g3_desc:"A pillar of the EET ecosystem and of Baldur's Gate modding. Tools, tutorials and a generous community.",
    cred_h_re:"Reverse engineering & tools", cred_claude_role:"Development · reverse engineering of the FRM16 format",
    cred_claude_desc:"Byte-by-byte decoding of the FRM16 format (RLE, automatic centering, sub-header at offset 42), the batch converter and this editor. A proprietary, undocumented format, solved and validated against real files. Honestly: a result hard to imagine at the start.",
    cred_edh_role:"RLE technical base",
    cred_edh_desc:"For the 3-case scheme (SKIP / LITERAL / RUN) that was the starting point for decoding the pixels.",
    fmt_title:"FRM16 format — summary",
    fmt_intro:"<i>Lionheart</i> images (sprites and objects with transparency), standalone or embedded inside MDL16 files.",
    k_width:"width", v_width:"use stored_width (+7); visible_width is sometimes corrupted",
    k_data:"data", v_data:"start at offset 42 (32-byte header + 10-byte sub-header)",
    k_comp:"compression", v_comp:"3-case RLE: SKIP 0x80 · LITERAL 0x40 · RUN otherwise",
    k_pixel:"pixel", k_transp:"transparency", v_transp:"0xFFFF white; black 0x0000 is a real color",
    k_center:"centering", v_center:"rows are rotated; the least-opaque column is moved to the edge (automatic)",
    fmt_dec_h:"Decoder (Python · latest version)",
    dl_dec:"⬇ Download lionheart_frm16_decoder.py", dec_req:"Requires Python 3 + Pillow",
  }
};
function t(key, p){
  let s = (T[state.lang] && T[state.lang][key]) ?? T.es[key] ?? key;
  if(p) for(const k in p) s = s.replace(new RegExp('\\{'+k+'\\}','g'), p[k]);
  return s;
}
function applyLang(){
  document.querySelectorAll('[data-i18n]').forEach(el=> el.textContent = t(el.dataset.i18n));
  document.querySelectorAll('[data-i18n-html]').forEach(el=> el.innerHTML = t(el.dataset.i18nHtml));
  document.querySelectorAll('[data-i18n-ph]').forEach(el=> el.placeholder = t(el.dataset.i18nPh));
  document.querySelectorAll('[data-i18n-title]').forEach(el=> el.title = t(el.dataset.i18nTitle));
  document.documentElement.lang = state.lang;
  setModeHint();
  renderObjList();
  if(typeof renderTerrList==='function') renderTerrList();
  if(typeof PAINT!=='undefined') PAINT.syncUI();
  updateStatus();
  if(state.selectedPath) showPreview(state.selectedPath);
  else $('preview').innerHTML = `<span style="color:var(--muted);font-size:12px">${t('prev_empty')}</span>`;
}
function setLang(l){
  state.lang = l;
  document.querySelectorAll('[data-setlang]').forEach(b=> b.dataset.active = b.dataset.setlang===l?'1':'0');
  try{ localStorage.setItem('gf.lang', l); }catch(_e){}
  applyLang();
  if(typeof GFSTART!=='undefined') GFSTART.lang();
  try{ window.dispatchEvent(new Event('gf:lang')); }catch(_e){}
}

/* ---------- state ---------- */
const state = {
  lang:'es',
  files:new Map(), tree:null, imgCache:new Map(), pending:new Set(),
  mode:'place', selectedPath:null, paintTexture:null,
  map:newMap(40,30),
  cam:{x:-200,y:-120,zoom:0.5},
  selObj:null, clipboard:null, undo:[], redo:[], dirty:true,
};
function newMap(gw,gh){
  return { tileSize:TILE, gridW:gw, gridH:gh,
    terrain:Array.from({length:gh},()=>Array(gw).fill(null)),
    terrainLayers:[], nextTerrId:1, activeTerr:null, bgColor:'#000000', develop:null,
    objects:[], groups:[], nextId:1, nextGroupId:1 };
}
// exact map size in px: imported Lionheart maps keep their real Width/Height (not a multiple of 128)
function mapPxW(m){ m=m||state.map; return m.pxW || m.gridW*TILE; }
function mapPxH(m){ m=m||state.map; return m.pxH || m.gridH*TILE; }
const toBack = p => p.replace(/\//g,'\\');
const norm   = p => p.replace(/\\/g,'/').toLowerCase();
function classify(rel){ const l=rel.toLowerCase(); if(l.includes('textures/'))return 'tex'; if(l.includes('/models/'))return 'obj'; return 'obj'; }

