"use strict";
/* ===== Ventana de atajos de teclado ===== */
const KEYBINDINGS = {
  es:{ title:'⌨️ Atajos de teclado', groups:[
    {g:'General', items:[
      ['Espacio (mantener)','Desplazar el lienzo (paneo)'],
      ['Rueda del ratón','Acercar / alejar — zoom (máx. 100%)'],
      ['Ctrl + Z','Deshacer'],
      ['Ctrl + Y','Rehacer'],
      ['Ctrl + C / X / V','Copiar / Cortar / Pegar'],
      ['Ctrl + S','Guardar el mapa'],
    ]},
    {g:'Modo Terreno (pincel)', items:[
      ['B','Pincel'],
      ['E','Borrador'],
      ['[  /  ]','Reducir / aumentar el tamaño del pincel'],
    ]},
    {g:'Objeto seleccionado', items:[
      ['Flechas','Mover (8 px · con Mayús, 1 px)'],
      ['H','Voltear horizontalmente'],
      ['V','Voltear verticalmente'],
      ['Supr / Retroceso','Eliminar el objeto'],
      ['Arrastrar una esquina','Redimensionar (Mayús = libre, sin mantener proporción)'],
    ]},
    {g:'Objeto MDL16 seleccionado', items:[
      [',&nbsp; /&nbsp; .','Capa anterior / siguiente'],
      ['S','Activar / salir del modo Shift (ajuste de desplazamiento)'],
      [',&nbsp; /&nbsp; .  (en modo Shift)','Ajustar el desplazamiento de la capa en vivo'],
    ]},
  ]},
  en:{ title:'⌨️ Keyboard shortcuts', groups:[
    {g:'General', items:[
      ['Space (hold)','Pan the canvas'],
      ['Mouse wheel','Zoom in / out (max 100%)'],
      ['Ctrl + Z','Undo'],
      ['Ctrl + Y','Redo'],
      ['Ctrl + C / X / V','Copy / Cut / Paste'],
      ['Ctrl + S','Save the map'],
    ]},
    {g:'Terrain mode (brush)', items:[
      ['B','Brush'],
      ['E','Eraser'],
      ['[  /  ]','Decrease / increase brush size'],
    ]},
    {g:'Selected object', items:[
      ['Arrow keys','Move (8 px · 1 px with Shift)'],
      ['H','Flip horizontally'],
      ['V','Flip vertically'],
      ['Delete / Backspace','Delete the object'],
      ['Drag a corner','Resize (Shift = free, no aspect lock)'],
    ]},
    {g:'Selected MDL16 object', items:[
      [',&nbsp; /&nbsp; .','Previous / next layer'],
      ['S','Toggle Shift mode (offset adjust)'],
      [',&nbsp; /&nbsp; .  (in Shift mode)','Adjust the layer offset live'],
    ]},
  ]},
};
function renderKeys(){
  const data=KEYBINDINGS[state.lang]||KEYBINDINGS.es;
  $('keysTitle').textContent=data.title;
  let html='';
  for(const sec of data.groups){
    html+=`<div style="margin:0 0 16px"><div style="color:var(--gold);font-weight:700;font-size:13px;margin:0 0 8px;letter-spacing:.3px">${sec.g}</div><table style="width:100%;border-collapse:collapse;font-size:13px">`;
    for(const [k,d] of sec.items){
      html+=`<tr><td style="white-space:nowrap;padding:5px 14px 5px 0;vertical-align:top"><kbd style="background:var(--panel2);border:1px solid var(--line);border-bottom-width:2px;border-radius:5px;padding:2px 8px;font-family:ui-monospace,monospace;font-size:12px;color:var(--ink)">${k}</kbd></td><td style="padding:5px 0;color:#c8cfd8;vertical-align:top">${d}</td></tr>`;
    }
    html+='</table></div>';
  }
  $('keysBody').innerHTML=html;
}
$('btnKeys').onclick=()=>{ renderKeys(); $('keysModal').classList.add('show'); };
$('keysClose').onclick=()=> $('keysModal').classList.remove('show');
$('keysModal').addEventListener('click', e=>{ if(e.target===$('keysModal')) $('keysModal').classList.remove('show'); });

