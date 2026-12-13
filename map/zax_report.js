"use strict";
/* ============================================================ IMPORT REPORT (.zax)
   Everything that went wrong (or looked odd) while loading an original map, in one text the
   user can copy: missing files, models that could not be read or drawn, sequences asked for by
   the map but absent from the model, models drawn with a special blender, and any error caught
   during import or drawing. Opened from the .zax dialog, and by itself when a map had errors. */
Object.assign(T.es,{
  zr_btn:'🩺 Informe del último mapa', zr_title:'🩺 Informe de importación', zr_copy:'📋 Copiar informe', zr_copied:'Informe copiado',
  zr_none:'Todavía no se ha importado ningún mapa en esta sesión.',
  zr_hint:'Si el mapa no se ve como en el juego, copia este informe y pégalo en el chat.',
  zr_warn:'Mapa cargado con {n} avisos · 📜 › Informe', zr_fail:'El mapa no se pudo importar: {m}',
});
Object.assign(T.en,{
  zr_btn:'🩺 Last map report', zr_title:'🩺 Import report', zr_copy:'📋 Copy report', zr_copied:'Report copied',
  zr_none:'No map has been imported in this session yet.',
  zr_hint:'If the map does not look like the game, copy this report and paste it in the chat.',
  zr_warn:'Map loaded with {n} warnings · 📜 › Report', zr_fail:'The map could not be imported: {m}',
});
const ZAXREP={ cur:null };
function zaxRepStart(name){
  ZAXREP.cur={ name, t0:performance.now(), tParse:0, tAnchor:0, w:0, h:0, parts:0, objects:0, polys:0, polyTypes:{},
    log:[], seqMiss:new Map(), noImg:new Set(), done:false };
  return ZAXREP.cur;
}
function zaxLog(msg){ const r=ZAXREP.cur; if(r && r.log.length<200) r.log.push(String(msg)); }
const zaxShort=k=>String(k||'').replace(/^Cache\\Models\\/i,'').replace(/\.mdl16$/i,'').replace(/\\/g,'/');
function zaxReportText(){
  const r=ZAXREP.cur; if(!r) return t('zr_none');
  const m=state.map, L=[];
  L.push('GateForge v3 — '+t('zr_title').replace(/^\S+\s/,''));
  L.push(`Mapa: ${r.name} · ${r.w}×${r.h} px`);
  L.push(`Navegador: ${navigator.userAgent}`);
  const imp=m.objects.filter(o=>o.ax!=null), keys=[...new Set(imp.map(o=>o.path))];
  const anchored=imp.filter(o=>o.anchored).length;
  L.push(`Partes del .zax: ${r.parts} · objetos importados: ${imp.length} (colocados ${anchored}) · modelos distintos: ${keys.length} · polígonos: ${r.polys}`);
  const pt=Object.entries(r.polyTypes).map(([k,v])=>`${k} ×${v}`).join(', '); if(pt) L.push('  tipos de polígono: '+pt);
  L.push(`Tiempo: lectura ${(r.tParse/1000).toFixed(1)} s · colocación ${r.done? (r.tAnchor/1000).toFixed(1)+' s' : 'SIN TERMINAR'}`);
  const sec=(title,arr)=>{ if(!arr.length) return; L.push(''); L.push(`${title} (${arr.length}):`); for(const s of arr.slice(0,80)) L.push('  '+s); if(arr.length>80) L.push(`  … y ${arr.length-80} más`); };
  // missing files
  const miss=[];
  for(const Lr of m.terrainLayers) if(Lr.kind==='lhground'){ for(const k of Lr.texKeys) if(!state.files.has(k)) miss.push(k);
    for(const P of (Lr.polys||[])) if(P.texKey && /Textured|Animated|Warped/i.test(P.type||'') && !state.files.has(P.texKey)) miss.push(P.texKey); }
  for(const k of keys) if(!state.files.has(k)) miss.push(k);
  sec('Archivos que faltan', [...new Set(miss)]);
  // model problems
  const cnt=k=>imp.filter(o=>o.path===k).length;
  sec('Modelos con problemas', keys.filter(k=>mdlIssues.has(k)).map(k=>`${zaxShort(k)} ×${cnt(k)} — ${mdlIssues.get(k)}`));
  sec('Modelos sin imagen', [...r.noImg].filter(k=>!mdlIssues.has(k) && state.files.has(k)).map(k=>`${zaxShort(k)} ×${cnt(k)}`));
  sec('Secuencias que no están en el modelo', [...r.seqMiss.entries()].map(([k,v])=>`${zaxShort(k.split('|')[0])}: pide "${v.want}" → se usa "${v.got}" ×${v.n}`));
  // special blenders and sequence summary of the models (helps compare with the game)
  const blend=[];
  for(const k of keys){ const e=mdlData.get(k); if(!e||!e.seqs||!e.seqs.length) continue;
    const used=new Set(imp.filter(o=>o.path===k).map(o=>o.seq||''));
    for(const q of e.seqs){ if(q.mode==='normal' && !q.alpha8 && !q.isShadow && /^transparent mask$/i.test(q.blit||'')) continue;
      if(q.isShadow && e.seqs.some(z=>!z.isShadow && z.frames.length)) continue;          // ordinary object shadow
      blend.push(`${zaxShort(k)} · "${q.name}" · ${q.blit}${q.isShadow?' · sombra':''}${q.onGround?' · suelo':''}${q.alpha8?' · alfa 8 bits':''} · ${q.frames.length} fr${[...used].some(u=>u.toLowerCase()===q.name.toLowerCase())?' · EN USO':''}`); } }
  sec('Secuencias especiales (sombra / mezcla)', blend);
  const noSeq=keys.filter(k=>{ const e=mdlData.get(k); return e && e.frames.length && !(e.seqs&&e.seqs.length); });
  sec('Modelos sin tabla de secuencias (se dibuja el fotograma más visible)', noSeq.map(k=>`${zaxShort(k)} ×${cnt(k)}`));
  sec('Errores', r.log);
  return L.join('\n');
}
function showZaxReport(){
  const txt=zaxReportText();
  const body=mdlModal(t('zr_title'), `
    <div style="color:var(--muted);margin-bottom:8px">${t('zr_hint')}</div>
    <pre id="zrText" style="max-height:min(60vh,560px);overflow:auto;background:#0e1115;border:1px solid var(--line);border-radius:6px;padding:10px;font-size:11.5px;line-height:1.45;white-space:pre-wrap;user-select:text"></pre>
    <div style="display:flex;justify-content:flex-end;margin-top:10px"><button class="tb-btn" id="zrCopy">${t('zr_copy')}</button></div>`);
  body.querySelector('#zrText').textContent=txt;
  body.querySelector('#zrCopy').onclick=()=>{
    const done=()=>toast(t('zr_copied'));
    if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done,()=>{ fallback(); });
    else fallback();
    function fallback(){ const ta=document.createElement('textarea'); ta.value=txt; document.body.appendChild(ta); ta.select(); try{ document.execCommand('copy'); done(); }catch(_e){} ta.remove(); }
  };
}
// how many things are worth looking at after a map finished loading
function zaxReportCount(){
  const r=ZAXREP.cur; if(!r) return {warn:0, hard:0};
  const keys=new Set(state.map.objects.filter(o=>o.ax!=null).map(o=>o.path));
  const bad=[...keys].filter(k=>mdlIssues.has(k)).length;
  return { warn: bad + r.seqMiss.size + r.log.length, hard: r.log.length + [...keys].filter(k=>mdlBroken.has(k)).length };
}
