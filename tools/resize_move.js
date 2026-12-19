"use strict";
// ============ SIZE (corner drag) / MOVE ============
$('btnResize').onclick=()=>{
  const o=obj(state.selObj);
  if(!o){ toast(state.lang==='en'? 'Select an object, then drag one of its corners' : 'Selecciona un objeto, luego arrastra una de sus esquinas',true); return; }
  if(state.mode!=='place') setMode('place');
  toast(state.lang==='en'? 'Drag a corner of the object to resize it · Shift = free (no aspect)' : 'Arrastra una esquina del objeto para cambiar el tamaño · Shift = libre (sin proporción)');
};
$('btnMove').onclick=()=>{ toast(state.lang==='en'? 'Drag the selected object on the canvas to move it' : 'Arrastra el objeto seleccionado en el lienzo para moverlo'); };
