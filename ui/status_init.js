"use strict";
/* ============================================================ STATUS + helpers */
function updateStatus(wx,wy){
  const m=state.map, parts=[];
  parts.push(m.pxW ? `<b>${m.pxW}×${m.pxH}</b> px` : `<b>${m.gridW}×${m.gridH}</b> ${t('u_tiles')}`);
  if(wx!=null){ const c=Math.floor(wx/TILE), r=Math.floor(wy/TILE); parts.push(`${t('u_cell')} <b>${c},${r}</b>`); }
  const o=obj(state.selObj);
  if(o){ const info=state.files.get(o.path), nw= (typeof NWN2!=='undefined' && NWN2.label(o)) || (typeof NWNI!=='undefined' && NWNI.label(o)) || (typeof NWNP!=='undefined' && NWNP.label(o)), nm= nw? nw : info? info.name : (typeof POR2!=='undefined' && POR2.label(o)) || (typeof TOEE!=='undefined' && TOEE.label(o)) || '?'; parts.push(`${t('u_sel')} <b>${esc(nm)}</b> @ ${o.x},${o.y}`); }
  $('status').innerHTML=parts.join('   ·   ');
}
function esc(s){ return s.replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m])); }
let toastT;
function toast(msg, warn){ const el=$('toast'); el.textContent=msg; el.className='show'+(warn?' warn':''); clearTimeout(toastT); toastT=setTimeout(()=>el.className='',2600); }

/* init */
$('decoderView').textContent = DECODER_SRC;
applyLang();
resizeCanvas(); renderObjList(); updateStatus(); renderMinimap();
BRUSHLIB.init().catch(e=>console.warn('brushes',e)).then(()=>PAINT.wireUI());

