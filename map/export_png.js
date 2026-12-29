"use strict";
/* ============================================================ EXPORT PNG (no grid, no seams, always opaque)
   The map is rendered by the same renderer as the screen (terrain_view.js) over the opaque
   background colour, objects on top, then the "Develop" colour grade is baked in. */
// fraction (0..1) of the map covered by visible terrain (union of the masks), sampled at ≤256 px
function terrainCoverage(){
  const m=state.map, W=mapPxW(m), H=mapPxH(m), k=Math.max(W,H)/256, ow=Math.max(1,Math.round(W/k)), oh=Math.max(1,Math.round(H/k));
  const acc=new Uint8Array(ow*oh), a=new Uint8Array(ow*oh);
  for(const L of m.terrainLayers){ if(L.visible===false || (L.opacity??1)<0.02 || L.type==='curb' || isOver(L)) continue;
    if(L.kind==='lhground' || !L.mask){ return 1; }
    L.mask.sampleAlpha(0,0,ow,oh,k,a); for(let i=0;i<a.length;i++) if(a[i]>acc[i]) acc[i]=a[i]; }
  let s=0; for(let i=0;i<acc.length;i++) s+=acc[i]; return s/(255*acc.length);
}
// full-resolution render of the map → canvas (W×H); onProgress(0..1)
// opts.skip(o, part): object parts left out of the picture (they are exported as animations)
async function renderMapFull(onProgress, opts){
  const m=state.map, W=mapPxW(m), H=mapPxH(m);
  const keys=new Set();
  for(const L of m.terrainLayers) if(L.texKey) keys.add(L.texKey);
  for(const o of m.objects) keys.add(o.path);
  await ensureLoaded([...keys]);
  const c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d',{willReadFrequently:true});
  if(!x) return null;
  x.imageSmoothingEnabled=true;
  await TV.exportInto(x, p=>onProgress&&onProgress(p*0.7));
  await Promise.all([...new Set(m.objects.filter(o=>isMdlKey(o.path)).map(o=>o.path))].map(p=>ensureMdl(p)));
  if(typeof POR2!=='undefined') await POR2.prepareObjects(m);          // Pool of Radiance objects, drawn where they stand
  if(typeof TOEE!=='undefined') await TOEE.prepareObjects(m);          // ToEE objects too
  x.imageSmoothingEnabled=true;
  OSHADE.finish(); OLIT.exporting(true);
  try{ paintObjects(x, m.objects.filter(effVisible), 1, v=>v, v=>v, k=>state.imgCache.get(k), null, opts&&opts.skip||null); } finally{ OLIT.exporting(false); }
  if(hasOver(m)) await TV.exportInto(x, null, true);                  // the layers painted over the objects
  if(typeof LUZ!=='undefined') await LUZ.bake(x,W,H);                 // 💡 the light of the map
  await DEV.bake(c, p=>onProgress&&onProgress(0.7+p*0.3));
  return c;
}
function mapBaseName(){ const m=state.map; return m.source&&m.source.name? m.source.name.replace(/\.[^.]+$/,'').replace(/[^\w\- ]+/g,'_') : 'mapa'; }
$('btnExport').onclick=async ()=>{
  const m=state.map, W=mapPxW(m), H=mapPxH(m);
  if(Math.max(W,H)>16384 || W*H>1.2e8){ if(!confirm(t('c_bigExport',{w:W,h:H}))) return; }
  toast(t('t_prepExport'));
  let last=0; const c=await renderMapFull(p=>{ const now=performance.now(); if(now-last>300){ last=now; toast(t('t_exportStep',{p:Math.round(p*100)})); } });
  if(!c){ toast(t('t_exportFail'), true); return; }
  c.toBlob(b=>{ if(!b){ toast(t('t_exportFail'), true); return; }
    const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download=mapBaseName()+'.png'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    const cov=hasGround(m)? terrainCoverage() : 0;
    if(hasGround(m) && cov<0.995) toast(t('t_exportCover',{p:Math.round((1-cov)*100)}), true);
    else toast(t('t_exported',{w:W,h:H})); }, 'image/png');
};
