"use strict";
// ============ EXTRACTOR / CONVERSOR UNIFICADO ============
$('btnExtractTool').onclick=()=>{
  mdlModal('📦 Extractor / Conversor MDL16 → PNG',`
    <div id="extDrop" style="border:3px dashed var(--gold);padding:34px;text-align:center;border-radius:12px;cursor:pointer">
      <p style="font-size:1.1em">📂 Selecciona una carpeta con archivos <b>.mdl16</b></p>
      <p style="color:var(--muted);font-size:.85em;margin-top:6px">Extrae <b>todas las capas</b> de cada modelo como PNG limpios e independientes</p>
      <input type="file" id="extFolder" webkitdirectory directory multiple style="display:none">
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 18px;margin-top:14px">
      <label style="display:flex;align-items:center;gap:8px;color:#c8cfd8;font-size:13px"><input type="checkbox" id="extCrop" checked> Recortar al contenido</label>
      <label style="display:flex;align-items:center;gap:8px;color:#c8cfd8;font-size:13px"><input type="checkbox" id="extSkipMask" checked> Saltar máscaras / capas vacías</label>
    </div>
    <div style="display:flex;gap:10px;margin-top:14px">
      <button class="dlbtn" id="extDisk" disabled style="flex:1;opacity:.5">💾 Guardar a disco (carpeta)</button>
      <button class="dlbtn" id="extZip" disabled style="flex:1;opacity:.5;background:#3a4252;color:#fff">📦 Descargar ZIP</button>
    </div>
    <div id="extStatus" style="margin-top:12px;color:var(--muted);text-align:center">Esperando carpeta…</div>
    <div id="extLog" style="background:#0d1014;border:1px solid var(--line);border-radius:8px;padding:12px;margin-top:12px;font-family:ui-monospace,monospace;font-size:11px;max-height:240px;overflow:auto;display:none"></div>
  `);
  let extFiles=[];
  const drop=$('extDrop'), inp=$('extFolder'), bDisk=$('extDisk'), bZip=$('extZip');
  drop.onclick=()=>inp.click();
  inp.onchange=e=>{
    extFiles=Array.from(e.target.files).filter(f=>/\.mdl16$/i.test(f.name));
    $('extStatus').textContent=extFiles.length?`✅ ${extFiles.length} archivos .mdl16`:'❌ No hay .mdl16';
    const on=extFiles.length>0;
    bDisk.disabled=!on; bDisk.style.opacity=on?'1':'.5';
    bZip.disabled=!on; bZip.style.opacity=on?'1':'.5';
    if(!Disk.supported()){ bDisk.textContent='💾 Guardar a disco (descargas)'; }
  };

  async function process(toDisk){
    const log=$('extLog'); log.style.display='block'; log.innerHTML='';
    const crop=$('extCrop').checked, skipMask=$('extSkipMask').checked;
    const logln=(t,c)=>{ const l=document.createElement('div'); if(c)l.style.color=c; l.textContent=t; log.appendChild(l); log.scrollTop=log.scrollHeight; };

    let dirOk=false;
    if(toDisk && Disk.supported() && 'showDirectoryPicker' in window){
      dirOk=!!(await Disk.pickDir());
      if(!dirOk) logln('⚠️ No se eligió carpeta; se descargará cada archivo.', '#e3c64b');
      else logln('📂 Carpeta elegida. Guardando…', '#5fbf6e');
    }
    const zip=(!toDisk)?new JSZip():null;
    let files=0, pngs=0, fail=0;
    const saveCv=async(cv,rel)=>{ if(zip){ const b=await new Promise(r=>cv.toBlob(r,'image/png')); zip.file(rel,b); } else { await Disk.saveCanvas(cv,rel); } };

    for(const file of extFiles){
      try{
        const d=new Uint8Array(await file.arrayBuffer());
        const relBase=(file.webkitRelativePath||file.name).replace(/\.mdl16$/i,'');

        // TODAS las capas limpias por separado (idéntico al render del editor)
        const frames=MDL.decodeAll(d);
        const idx=frames.map((f,i)=>i).filter(i=>frames[i].opaque>0);
        idx.sort((a,b)=>frames[b].opaque-frames[a].opaque);
        let exported=0;
        for(const i of idx){
          const rows=frames[i].rows;
          if(skipMask && !MDL.looksLikeImage(rows,frames[i].width)) continue;
          const cv=MDL.toCanvas(rows,frames[i].width,0,crop);   // sin shift: ya está colocado
          const rel = exported===0 ? relBase+'.png' : `${relBase}_L${i}.png`;
          await saveCv(cv, rel); exported++; pngs++;
        }
        if(exported===0){ fail++; logln(`✗ ${file.name}: sin capas válidas`, '#d65a5a'); }
        else files++;
        if(files%25===0) logln(`… ${files} archivos`, '#8b95a3');
      }catch(err){ fail++; logln(`✗ ${file.name}: ${err.message}`, '#d65a5a'); }
    }
    if(zip){ const blob=await zip.generateAsync({type:'blob'}); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='Lionheart_PNG.zip'; a.click(); }
    logln(`✅ ${pngs} PNG de ${files} archivos${fail?` · ${fail} fallos`:''}${dirOk?' (en tu carpeta)':''}`, '#e8b54b');
  }
  bDisk.onclick=()=>process(true);
  bZip.onclick=()=>process(false);
};

function cropCanvas(cv){
  const ctx=cv.getContext('2d'), im=ctx.getImageData(0,0,cv.width,cv.height).data;
  let mnx=cv.width,mxx=-1,mny=cv.height,mxy=-1;
  for(let y=0;y<cv.height;y++)for(let x=0;x<cv.width;x++){ if(im[(y*cv.width+x)*4+3]>0){ if(x<mnx)mnx=x;if(x>mxx)mxx=x;if(y<mny)mny=y;if(y>mxy)mxy=y; } }
  if(mxx<mnx) return cv;
  const c2=document.createElement('canvas'); c2.width=mxx-mnx+1; c2.height=mxy-mny+1;
  c2.getContext('2d').drawImage(cv,mnx,mny,c2.width,c2.height,0,0,c2.width,c2.height);
  return c2;
}

