"use strict";
/* ===== Keyboard shortcuts window =====
   Every shortcut of the editor by mode, with a search box, a tab per mode (the current mode opens
   first) and the version that brought it (✨ = new in the last versions). Opens with F1 or «?»,
   the ⌨ toolbar button or ℹ️ Information → Keyboard shortcuts. Printable.
   Keys: alternatives split by «|», combinations by «+»; key names are translated (Shift → Mayús…). */
const KEY_NAMES={ es:{Shift:'Mayús', Space:'Espacio', Del:'Supr', Enter:'Intro', Backspace:'Retroceso', Click:'Clic', DblClick:'Doble clic', Drag:'Arrastrar', Wheel:'Rueda', Arrows:'Flechas', Hold:'mantener', Corner:'esquina', Door:'puerta', Vertex:'vértice', Point:'punto', FirstPoint:'primer punto', Curb:'bordillo', Edge:'borde', PgUp:'Re Pág', PgDn:'Av Pág', Tile:'tile', Empty:'en un hueco', MidRight:'botón central o derecho', Title:'título' },
  en:{Shift:'Shift', Space:'Space', Del:'Delete', Enter:'Enter', Backspace:'Backspace', Click:'Click', DblClick:'Double-click', Drag:'Drag', Wheel:'Wheel', Arrows:'Arrow keys', Hold:'hold', Corner:'corner', Door:'door', Vertex:'vertex', Point:'point', FirstPoint:'first point', Curb:'curb', Edge:'edge', PgUp:'Page Up', PgDn:'Page Down', Tile:'tile', Empty:'on empty space', MidRight:'middle or right button', Title:'title' } };
KEY_NAMES.es.Plus=KEY_NAMES.en.Plus='+'; KEY_NAMES.es.Minus=KEY_NAMES.en.Minus='−'; KEY_NAMES.es.Menu='menú'; KEY_NAMES.en.Menu='menu'; KEY_NAMES.es.RightClick='Clic derecho'; KEY_NAMES.en.RightClick='Right-click';
const KEYS_NEW_FROM=1;   // GateForge version from which a shortcut gets the ✨ badge (the old Lionheart Map Editor tags were dropped)                                 // ✨ badge for shortcuts that arrived from this version on
// [id, icon, es, en, [[keys, es, en, version?], …]]
const KEY_SECTIONS=[
  ['gen','⌨️','General','General',[
    ['F1|?','Abrir esta ventana de atajos','Open this shortcuts window'],
    ['Space(Hold)+Drag','Desplazar el lienzo','Pan the canvas'],
    ['Wheel','Acercar / alejar (zoom)','Zoom in / out'],
    ['Ctrl+Z','Deshacer','Undo'],
    ['Ctrl+Y','Rehacer','Redo'],
    ['Ctrl+C|Ctrl+X|Ctrl+V','Copiar / Cortar / Pegar','Copy / Cut / Paste'],
    ['Ctrl+S','Guardar el mapa (en su archivo; la primera vez pregunta dónde)','Save the map (to its file; the first time it asks where)'],
    ['Ctrl+Shift+S','Guardar como… (siempre pregunta dónde)','Save as… (always asks where)',8],
    ['Ctrl+O','Abrir un mapa','Open a map',8],
    ['Ctrl+Alt+N','Nuevo mapa','New map',8],
    ['Ctrl+Plus|Ctrl+Minus','Acercar / alejar (de 5 % a 400 %)','Zoom in / out (5 % to 400 %)',8],
    ['Ctrl+1','Tamaño real (100 %)','Actual size (100 %)',8],
    ['Ctrl+0','Ajustar el mapa a la ventana','Fit the map to the window',8],
    ["Ctrl+'",'Mostrar / ocultar la cuadrícula','Show / hide the grid',8],
    ['Tab','Mostrar / ocultar los paneles laterales','Show / hide the side panels',8],
    ['Arrows|Enter','En un menú: moverse / elegir (← → cambian de menú)','In a menu: move / choose (← → switch menus)',8],
    ['Shift+B','🧱 Salas y piezas de NWN: abrir / cerrar la ventana de montar en un mapa hecho con un tileset','🧱 NWN rooms and pieces: open / close the building window on a map made with a tileset',16],
    ['Shift+L','💡 Iluminación del mapa: abrir / cerrar su panel (con él abierto, las luces son bolitas: pinchar, arrastrar, Supr)','💡 Map lighting: open / close its panel (while open, the lights are dots: click, drag, Del)',16],
    ['K|Shift+K','🧱 Pincel de bordillo (pasa a Terreno) / nueva capa de bordillo','🧱 Curb brush (goes to Terrain) / new curb layer',5],
    ['Esc','Cerrar esta ventana','Close this window'],
  ]],
  ['obj','🧩','Objetos','Objects',[
    ['Click','Elegir un objeto','Select an object'],
    ['Ctrl+Click','Añadir / quitar de la selección','Add to / remove from the selection'],
    ['Shift+Drag','Elegir con un recuadro (con Ctrl, se añade)','Box select (with Ctrl, adds)'],
    ['Ctrl+A','Elegir todos los objetos visibles (con uno elegido)','Select every visible object (with one selected)'],
    ['Ctrl+D','Duplicar lo elegido (no toca el portapapeles)','Duplicate the selection (leaves the clipboard alone)',8],
    ['RightClick','Menú: cortar, copiar, pegar aquí, duplicar, borrar, voltear, alinear, zoom','Menu: cut, copy, paste here, duplicate, delete, flip, align, zoom',8],
    [',|.','Render de NWN2: variación anterior / siguiente del grupo (se queda donde está)','NWN2 render: previous / next variation of the group (it stays where it is)',9],
    ['R|Shift+R','Render de NWN2: girar 45° (8 giros; se queda sobre su base)','NWN2 render: turn 45° (8 turns; it stays on its base)',9],
    ['Drag','Archivos → NWN2: arrastra un grupo; llega con la última variación y giro que usaste','Files → NWN2: drag a group; it comes with the last variation and turn you used',9],
    ['Drag','Archivos → NWN · Interiores: arrastra una casilla; encaja sola con las otras','Files → NWN · Interiors: drag a tile; it fits with the others by itself',12],
    ['Drag','Archivos → NWN · Objetos: muebles y objetos de NWN; las cosas pequeñas se quedan encima de las mesas · «,» «.» o R giran 45° · E estilos','Files → NWN · Placeables: NWN furniture and objects; small things stay on the tables · «,» «.» or R turn 45° · E styles'],
    [',|.|R','Pieza de interior de NWN: girar 90° (4 giros, sobre su centro)','NWN interior piece: turn 90° (4 turns, about its centre)',12],
    ['R|,|.','🧱 Montar con un tileset de NWN: girar el edificio elegido','🧱 Building with an NWN tileset: turn the chosen building',15],
    ['[|]','🧱 Montar con un tileset: pincel más pequeño / más grande · M: rectángulo · G: rejilla','🧱 Building with a tileset: smaller / bigger brush · M: rectangle · G: grid',15],
    ['B|V','🧱 Montar con un tileset: quitar / variar la casilla (Mayús: la anterior) · Esc: dejar la herramienta o terminar','🧱 Building with a tileset: remove / vary the tile (Shift: the previous one) · Esc: drop the tool or finish',15],
    ['C','Con una pieza de interior de NWN elegida: el mapa entero pasa de vista de frente a vista de esquina (como en BG), o al revés','With an NWN interior piece chosen: the whole map changes from straight on to seen from the corner (as in BG), or back',14],
    ['W|Shift+W','Pieza de interior de NWN: paredes como en BG (corte en negro) → la de delante a media altura → entera → quitada','NWN interior piece: walls as in BG (black cut) → front wall at half height → whole → taken away',14],
    ['F|Shift+F','Pieza de interior de NWN: suelo automático (lo dejan las cuevas y lo hundido) → puesto → quitado','NWN interior piece: floor by itself (caves and sunken tiles keep it) → kept → left out',12],
    ['Arrows','Piezas de interior de NWN: saltan una casilla entera; de esquina, en diagonal (Shift: 1 px)','NWN interior pieces: jump a whole tile; from the corner, along a diagonal (Shift: 1 px)',12],
    ['E','Pieza de interior de NWN: estilos de texturas (cambiar texturas o colores; se ponen a las elegidas)','NWN interior piece: texture styles (change textures or colours; put on the chosen ones)',12],
    ['Drag','Mover lo elegido','Move the selection'],
    ['Drag(Empty)','Desplazar el lienzo y quitar la selección','Pan the canvas and clear the selection'],
    ['Arrows','Mover 8 px','Move 8 px'],
    ['Shift+Arrows','Mover 1 px','Move 1 px'],
    ['Arrows|Drag','Salas de Pool of Radiance: saltan una sala entera (siempre en su rejilla) y se llevan sus objetos','Pool of Radiance rooms: jump a whole room (always on their grid) and take their objects along'],
    ['Del','Borrar una sala de Pool of Radiance borra también sus objetos','Deleting a Pool of Radiance room deletes its objects too'],
    ['R|Shift+R','Girar un objeto de Pool of Radiance (15° cada vez; se queda de pie en el mismo sitio)','Turn a Pool of Radiance object (15° each time; it stays standing on the same spot)',1],
    ['R|Shift+R','Girar un objeto de ToEE (45° cada vez, sobre su pie)','Turn a ToEE object (45° each time, about its foot)',4],
    ['Drag','Objetos → 🏛 ToEE: arrastra un árbol, cofre, barril, puerta… a cualquier mapa','Objects → 🏛 ToEE: drag a tree, chest, barrel, door… onto any map',4],
    ['PgUp|PgDn','Subir / bajar un objeto de Pool of Radiance (10 unidades; con Shift, 1): para ponerlo en una mesa o en una pared','Raise / lower a Pool of Radiance object (10 units; with Shift, 1): to put it on a table or on a wall',1],
    ['Drag','Objeto de Pool of Radiance: se mueve libre y pasa a la carpeta de la sala donde lo dejas','Pool of Radiance object: moves freely and goes into the folder of the room you leave it in',1],
    ['+|-','Poner el objeto delante / detrás del siguiente que toca (p. ej. algo encima de una muralla)','Put the object in front of / behind the next one it touches (e.g. something on a wall)',13],
    ['Shift++|Shift+-','Delante / detrás de todo lo que toca','In front of / behind everything it touches',13],
    ['0','Volver al orden automático','Back to the automatic order',13],
    ['H','Voltear en horizontal','Flip horizontally'],
    ['V','Voltear en vertical','Flip vertically'],
    ['A','Alinear con otro objeto (⌖)','Align to another object (⌖)'],
    ['L','Luz y color de lo elegido: abrir / cerrar (brillo, zonas claras, contraste, color, sombra…)','Light and colour of the selection: open / close (brightness, light areas, contrast, colour, shadow…)',14],
    ['Del|Backspace','Borrar lo elegido','Delete the selection'],
    ['Drag(Corner)','Cambiar el tamaño (mantiene la proporción)','Resize (keeps the aspect)'],
    ['Shift+Drag(Corner)','Cambiar el tamaño libre','Resize freely'],
    [',|.','Estado anterior / siguiente del modelo (Idle, Abierto, Cerrado, Roto…); ya no se mueve de sitio aunque lo hayas movido o volteado','Previous / next model state (Idle, Open, Closed, Broken…); it now stays in place even if moved or mirrored'],
    ['D','Tabla de secuencias del modelo en la consola (F12)','Model sequence table in the console (F12)'],
    ['Ctrl+Click|Shift+Click','En la lista de capas: elegir varios','In the layers list: select several'],
    ['Enter|Esc','Al renombrar una carpeta o capa: aceptar / cancelar','Renaming a folder or layer: accept / cancel'],
  ]],
  ['paint','🖌️','Terreno','Terrain',[
    ['B','Pincel','Brush'],
    ['E','Borrador','Eraser'],
    ['R','Difuminar','Soften'],
    ['G','Degradado','Gradient'],
    ['I','Cuentagotas de capa','Layer picker'],
    ['X','Cambiar entre pincel y borrador','Swap brush / eraser'],
    ['[|]','Pincel más pequeño / más grande','Smaller / bigger brush'],
    ['Shift+[|Shift+]','Menos / más dureza','Less / more hardness'],
    ['1 … 9|0','Opacidad 10 % … 90 % / 100 %','Opacity 10 % … 90 % / 100 %'],
    ['Shift+1 … 9|Shift+0','Flujo 10 % … 90 % / 100 %','Flow 10 % … 90 % / 100 %'],
    ['Shift+Click','Línea recta desde el último trazo','Straight line from the last stroke'],
    ['F','⬠ Forma: haz clic en cada esquina y se rellena entera (sirve para tapar lo que sobra con una capa «Tapar»)','⬠ Shape: click each corner and it is filled whole (to cover what is left over with a «Cover» layer)',14],
    ['Enter|DblClick|Click(FirstPoint)','⬠ Forma: cerrarla y rellenarla · con Ctrl, borra esa zona','⬠ Shape: close and fill it · with Ctrl, erases that part',14],
    ['Backspace|Esc','⬠ Forma: quitar la última esquina / dejarla','⬠ Shape: remove the last corner / leave it',14],
    ['Alt+Click','Elegir la capa que se ve bajo el cursor','Pick the layer seen under the cursor'],
    ['Ctrl+Drag','Con el degradado: degradado que borra','With the gradient: erasing gradient'],
    ['K','🧱 Pincel de bordillo: elige la capa de bordillo (o crea una) desde cualquier modo','🧱 Curb brush: picks the curb layer (or makes one) from any mode',5],
    ['Shift+K','🧱 Nueva capa de bordillo (otro tono de piedra)','🧱 New curb layer (another stone tone)',5],
    ['Click','🧱 Bordillo: añadir un punto (si no estás dibujando, empieza uno nuevo)','🧱 Curb: add a point (starts a new one when not drawing)',5],
    ['Shift+Click','🧱 Bordillo: punto con esquina viva','🧱 Curb: sharp-corner point',5],
    ['Enter|DblClick','🧱 Bordillo: terminar','🧱 Curb: finish',5],
    ['Click(FirstPoint)','🧱 Bordillo: cerrar la forma','🧱 Curb: close the shape',5],
    ['Backspace','🧱 Bordillo: quitar el último punto (o el punto elegido)','🧱 Curb: remove the last point (or the selected one)',5],
    ['Esc','🧱 Bordillo: terminar / quitar la selección','🧱 Curb: finish / clear the selection',5],
    ['F','🧱 Bordillo: cambiar el lado de la calzada (donde baja el escalón y cae la sombra)','🧱 Curb: flip the road side (where the step drops and the shadow falls)',5],
    ['C','🧱 Bordillo: cerrar / abrir la forma','🧱 Curb: close / open the shape',5],
    ['Drag(Point)','🧱 Bordillo: mover un punto','🧱 Curb: move a point',5],
    ['Drag(Curb)','🧱 Bordillo: mover el bordillo entero','🧱 Curb: move the whole curb',5],
    ['Shift+Click(Point)','🧱 Bordillo: esquina viva ↔ curva','🧱 Curb: sharp corner ↔ curve',5],
    ['Del','🧱 Bordillo: borrar el bordillo elegido','🧱 Curb: delete the selected curb',5],
    ['Ctrl+Click','🧱 Bordillo: empezar otro encima de uno existente','🧱 Curb: start another one over an existing curb',5],
  ]],
  ['area','🏰','Área nueva','New area',[
    ['V','🖐 Seleccionar y mover','🖐 Select and move'],
    ['S','🟫 Mapa de búsqueda (por dónde se anda y sonido de pasos)','🟫 Search map (where you walk, footstep sound)'],
    ['H','⛰ Alturas','⛰ Heights'],
    ['L','💡 Luz','💡 Light'],
    ['W','🧱 Muros','🧱 Walls'],
    ['N','🚪 Entradas','🚪 Entrances'],
    ['T','🗺 Salidas','🗺 Exits'],
    ['P','🚶 Probar a caminar','🚶 Walk test'],
    ['Click|Drag','Con 🟫 ⛰ 💡: pintar la rejilla','With 🟫 ⛰ 💡: paint the grid'],
    ['[|]','Pincel de la rejilla más pequeño / más grande','Smaller / bigger grid brush'],
    ['Click','Con 🧱 🗺: un punto del polígono · con 🚪: poner una entrada','With 🧱 🗺: one polygon point · with 🚪: place an entrance'],
    ['Drag','Con 🚪, al ponerla: orientar la entrada','With 🚪, while placing: turn the entrance'],
    ['Enter|DblClick','Cerrar el polígono','Close the polygon'],
    ['Backspace','Quitar el último punto del polígono','Remove the polygon\'s last point'],
    ['Esc','Cancelar el polígono / quitar la selección','Cancel the polygon / clear the selection'],
    ['Del|Backspace','Borrar el muro, la salida o la entrada elegida','Delete the selected wall, exit or entrance'],
    ['Drag','Con 🖐: mover un muro, una salida o una entrada','With 🖐: move a wall, an exit or an entrance'],
    ['Drag(Vertex)','Con 🖐: mover un vértice','With 🖐: move a vertex'],
    ['Alt+Drag','Mover el personaje de referencia (Escala BG) con cualquier herramienta','Move the reference character (BG scale) with any tool'],
    ['Click','Con 🚶: el personaje va allí por donde se puede andar','With 🚶: the character walks there where it can'],
    ['Click(Door)','Con 🚶: abrir / cerrar una puerta marcada (fuera de una salida)','With 🚶: open / close a ticked door (outside an exit)'],
    ['Esc','Con 🚶: parar al personaje','With 🚶: stop the character'],
  ]],
  ['game','🏯','Criaturas, regiones…','Creatures, regions…',[
    ['G','🧩 Tiles (pintar tiles, puertas de tiles) · solo en áreas del juego','🧩 Tiles (paint tiles, door tiles) · game areas only'],
    ['Click','Elegir criatura, puerta, contenedor, región… (abre su pestaña en la ventana)','Select a creature, door, container, region… (opens its tab in the window)'],
    ['Click','Con «➕ Añadir…» de una pestaña: ponerlo en el mapa (también en áreas nuevas)','With a tab\'s «➕ Add…»: place it on the map (new areas too)'],
    ['Ctrl+C|Ctrl+V','Copiar / pegar lo elegido','Copy / paste the selection'],
    ['Ctrl+D','Duplicar lo elegido','Duplicate the selection'],
    ['Arrows','Mover 1 px','Move 1 px'],
    ['Shift+Arrows','Mover 10 px','Move 10 px'],
    ['Del|Backspace','Borrar lo elegido','Delete the selection'],
    ['Shift+Click(Edge)','Añadir un punto al contorno','Add a point to the outline'],
    ['Alt+Click(Vertex)','Quitar un punto del contorno','Remove a point from the outline'],
    ['Shift+Click','Al colocar: poner varios seguidos','While placing: place several in a row'],
    ['Enter|DblClick','Terminar un polígono nuevo','Finish a new polygon'],
    ['Backspace','Quitar la última esquina del polígono nuevo','Remove the new polygon\'s last corner'],
    ['Shift+Click(Tile)','Con 🧩: ampliar la selección de tiles','With 🧩: extend the tile selection'],
    ['Esc','Cancelar al colocar o elegir / quitar la selección','Cancel placing or picking / clear the selection'],
  ]],
  ['awin','🗂️','Ventana Editor de área','Area editor window',[
    ['DblClick(Title)','Soltar la ventana / acoplarla a la derecha','Float the window / dock it right'],
    ['Drag(Title)','Mover la ventana suelta o una ventana emergente','Move the floating window or a pop-up'],
    ['Drag(Corner)','Cambiar el tamaño (ventana suelta) o la altura (acoplada abajo)','Resize (floating window) or change the height (docked at the bottom)'],
    ['Esc','Cerrar la ventana emergente en la que escribes (WED, canciones…)','Close the pop-up you are typing in (WED, songs…)'],
    ['Click(…)','Elegir un archivo del juego (criatura, sonido, objeto, BAM…) con su nombre o dibujo','Choose a game file (creature, sound, item, BAM…) with its name or picture'],
    ['Enter','En el buscador de archivos: usar el primero de la lista','In the file chooser search: use the first one in the list'],
    ['Esc','En el buscador de archivos: cerrarlo','In the file chooser: close it'],
  ]],
  ['wmap','🗺️','Mapamundi','World map',[
    ['Wheel','Acercar / alejar','Zoom in / out'],
    ['Drag(Empty)|Drag(MidRight)','Desplazar el mapa','Pan the map'],
    ['Drag','Con «Mover»: mover un área','With «Move»: move an area'],
    ['Ctrl+Z|Ctrl+Y','Deshacer / rehacer','Undo / redo'],
    ['Del','Borrar un área nueva elegida','Delete a selected new area'],
    ['Esc','Cancelar el enlace a medias / volver a «Mover»','Cancel a half-made link / back to «Move»'],
  ]],
];
let keysTab=null, keysQuery='', keysOnlyNew=false;
function keyHtml(spec){
  const N=KEY_NAMES[state.lang]||KEY_NAMES.es;
  const word=w=>{ const m=/^(\w+)\((\w+)\)$/.exec(w); if(m) return `${N[m[1]]||m[1]} <span class="kk-note">${N[m[2]]||m[2]}</span>`; return N[w]||w; };
  return spec.split('|').map(alt=>alt.split(/\+(?=.)/).map(k=>`<kbd>${word(k)}</kbd>`).join('<span class="kk-plus">+</span>')).join('<span class="kk-or">/</span>');
}
function renderKeys(){
  const en=state.lang==='en', q=keysQuery.trim().toLowerCase(), N=KEY_NAMES[state.lang]||KEY_NAMES.es;
  $('keysTitle').textContent=en?'⌨️ Keyboard shortcuts':'⌨️ Atajos de teclado';
  const tabs=[['all','📋',en?'All':'Todo']].concat(KEY_SECTIONS.map(s=>[s[0],s[1],en?s[3]:s[2]]));
  $('keysTabs').innerHTML=tabs.map(([id,ic,l])=>`<button class="kk-tab" data-ktab="${id}" data-active="${keysTab===id?1:0}">${ic} ${l}</button>`).join('');
  $('keysTabs').querySelectorAll('[data-ktab]').forEach(b=>b.onclick=()=>{ keysTab=b.dataset.ktab; renderKeys(); });
  const plain=s=>s.replace(/<[^>]+>/g,'').toLowerCase();
  let html='', shown=0;
  for(const [id,ic,es,enT,items] of KEY_SECTIONS){
    if(keysTab!=='all' && keysTab!==id && !q) continue;
    const rows=items.filter(it=>{ if(keysOnlyNew && !(it[3]>=KEYS_NEW_FROM)) return false; if(!q) return true;
      return (plain(keyHtml(it[0]))+' '+(en?it[2]:it[1])+' '+(en?enT:es)).toLowerCase().includes(q); });
    if(!rows.length) continue; shown+=rows.length;
    html+=`<section class="kk-sec"><h3>${ic} ${en?enT:es}</h3><table class="kk-table">`+rows.map(it=>{
      const nw=it[3]>=KEYS_NEW_FROM;
      return `<tr${nw?' class="kk-new"':''}><td class="kk-keys">${keyHtml(it[0])}</td><td class="kk-desc">${en?it[2]:it[1]}${it[3]?` <span class="kk-ver" title="${en?'since':'desde'} v${it[3]}">${nw?'✨ ':''}v${it[3]}</span>`:''}</td></tr>`; }).join('')+'</table></section>';
  }
  if(!shown) html=`<div class="kk-empty">${en?'Nothing matches.':'No hay nada que coincida.'}</div>`;
  $('keysBody').innerHTML=html;
  $('keysBody').classList.toggle('kk-cols', keysTab==='all' || !!q);
  $('keysFoot').innerHTML= en ? `On Mac, <kbd>Ctrl</kbd> = <kbd>⌘</kbd>. Shortcuts don't act while you type in a box. ✨ = new in GateForge v${KEYS_NEW_FROM}.`
    : `En Mac, <kbd>Ctrl</kbd> = <kbd>⌘</kbd>. Los atajos no actúan mientras escribes en una casilla. ✨ = nuevo en GateForge v${KEYS_NEW_FROM}.`;
  const s=$('keysSearch'); if(s){ s.placeholder=en?'Search: «door», «Shift», «undo»…':'Buscar: «puerta», «Mayús», «deshacer»…'; }
  const nb=$('keysNew'); if(nb){ nb.dataset.active=keysOnlyNew?1:0; nb.textContent=en?'✨ Only new':'✨ Solo lo nuevo'; }
  const pb=$('keysPrint'); if(pb) pb.title=en?'Print or save as PDF':'Imprimir o guardar en PDF';
}
// the tab of the mode you are in opens first
function showKeys(tab){
  keysTab= typeof tab==='string' ? tab : state.mode==='paint' ? 'paint' : state.mode==='area' ? (state.map&&state.map.ie?'game':'area') : 'obj';
  if($('wmModal') && $('wmModal').classList.contains('show')) keysTab='wmap';
  keysQuery=''; const s=$('keysSearch'); if(s) s.value='';
  renderKeys(); $('keysModal').classList.add('show'); setTimeout(()=>{ const s=$('keysSearch'); if(s) s.focus(); },30);
}
function hideKeys(){ $('keysModal').classList.remove('show'); }
$('keysClose').onclick=hideKeys;
$('keysModal').addEventListener('click', e=>{ if(e.target===$('keysModal')) hideKeys(); });
$('keysSearch').oninput=e=>{ keysQuery=e.target.value; renderKeys(); };
$('keysSearch').onkeydown=e=>{ if(e.key==='Escape'){ e.stopPropagation(); if(keysQuery){ keysQuery=''; e.target.value=''; renderKeys(); } else hideKeys(); } };
$('keysNew').onclick=()=>{ keysOnlyNew=!keysOnlyNew; renderKeys(); };
$('keysPrint').onclick=()=>{ const t=keysTab, q=keysQuery; keysTab='all'; keysQuery=''; renderKeys(); document.body.classList.add('kk-printing'); window.print(); document.body.classList.remove('kk-printing'); keysTab=t; keysQuery=q; renderKeys(); };
if($('btnKeys')) $('btnKeys').onclick=()=>showKeys();
// F1 or «?» from anywhere (not while typing); Esc closes it
window.addEventListener('keydown', e=>{
  const typing=/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.target.isContentEditable;
  const open=$('keysModal').classList.contains('show');
  if(open && e.key==='Escape'){ hideKeys(); e.preventDefault(); e.stopImmediatePropagation(); return; }
  if(typing) return;
  if(e.key==='F1' || (e.key==='?' && !e.ctrlKey && !e.metaKey && !e.altKey)){ e.preventDefault(); e.stopImmediatePropagation(); if(open) hideKeys(); else showKeys(); return; }
  if(open) e.stopImmediatePropagation();                // while it is open, keys don't reach the map behind it
}, true);
