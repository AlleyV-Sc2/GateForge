"use strict";
// ============ TAMAÑO (arrastre por esquinas) / MOVER ============
$('btnResize').onclick=()=>{
  const o=obj(state.selObj);
  if(!o){ toast('Selecciona un objeto, luego arrastra una de sus esquinas',true); return; }
  if(state.mode!=='place') setMode('place');
  toast('Arrastra una esquina del objeto para cambiar el tamaño · Shift = libre (sin proporción)');
};
$('btnMove').onclick=()=>{ toast('Arrastra el objeto seleccionado en el lienzo para moverlo'); };
