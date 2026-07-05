"use strict";
/* ============================================================ EXPORT PNG (no grid, no seams) */
$('btnExport').onclick=async ()=>{
  const m=state.map, W=m.gridW*TILE, H=m.gridH*TILE;
  if(Math.max(W,H)>16384 || W*H>1.2e8){ if(!confirm(t('c_bigExport',{w:W,h:H}))) return; }
  toast(t('t_prepExport'));
  const keys=new Set();
  for(const L of m.terrainLayers) if(L.texKey) keys.add(L.texKey);
  for(const o of m.objects) keys.add(o.path);
  await ensureLoaded([...keys]);
  const c=document.createElement('canvas'); c.width=W; c.height=H; const x=c.getContext('2d');
  // terreno: mezcla de capas a resolución completa (texturas nítidas, máscaras suaves)
  x.imageSmoothingEnabled=true;
  for(const L of m.terrainLayers){ if(L.visible===false) continue;
    const lc=document.createElement('canvas'); lc.width=W; lc.height=H; const lx=lc.getContext('2d');
    const tex=state.imgCache.get(L.texKey);
    if(tex){ const pat=lx.createPattern(tex,'repeat'); lx.fillStyle=pat; lx.fillRect(0,0,W,H); } else { lx.fillStyle='#39414f'; lx.fillRect(0,0,W,H); }
    lx.globalCompositeOperation='destination-in'; lx.imageSmoothingEnabled=true; lx.drawImage(L._mask,0,0,W,H); lx.globalCompositeOperation='source-over';
    x.globalAlpha=(L.opacity==null?1:L.opacity); x.drawImage(lc,0,0); x.globalAlpha=1;
  }
  // asegurar que los MDL16 colocados estén decodificados antes de dibujar
  await Promise.all([...new Set(m.objects.filter(o=>isMdlKey(o.path)).map(o=>o.path))].map(p=>ensureMdl(p)));
  // objects: smoothing ON
  x.imageSmoothingEnabled=true;
  for(const o of m.objects){ if(!effVisible(o)) continue; const isM=isMdlKey(o.path); const img=isM?mdlObjImage(o):state.imgCache.get(o.path); if(img){ if(isM) drawMdlObj(x,o,o.x,o.y,1,img); else drawImgFlipped(x,img,o.x,o.y,o.w,o.h,o.flipH,o.flipV); } }
  c.toBlob(b=>{ if(!b){ toast(t('t_exportFail'), true); return; }
    const a=document.createElement('a'); a.href=URL.createObjectURL(b); a.download='mapa.png'; a.click(); URL.revokeObjectURL(a.href);
    toast(t('t_exported',{w:W,h:H})); }, 'image/png');
};

