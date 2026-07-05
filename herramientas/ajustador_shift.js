"use strict";
// ============ AJUSTADOR SHIFT ============
let _shiftState={frames:null,active:0,shifts:[],fileName:''};
$('btnShiftTool').onclick=()=>{
  const body=mdlModal('🎯 Ajustador de Shift MDL16',`
    <div id="shiftDrop" style="border:3px dashed var(--gold);padding:34px;text-align:center;border-radius:12px;cursor:pointer">
      <p style="font-size:1.1em">📄 Arrastra o haz clic para cargar un <b>.mdl16</b></p>
      <p style="color:var(--muted);font-size:.85em;margin-top:6px">Se mostrarán todas las capas para ajustar individualmente</p>
      <input type="file" id="shiftFile" accept=".mdl16" style="display:none">
    </div>
    <div id="shiftWork" style="display:none">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:14px 0" id="shiftTabs"></div>
      <div style="display:grid;grid-template-columns:1fr 320px;gap:18px">
        <div style="text-align:center;background:repeating-conic-gradient(#191d22 0 25%,#20252c 0 50%) 0/16px 16px;border:1px solid var(--line);border-radius:8px;padding:10px;overflow:auto;max-height:460px">
          <canvas id="shiftCv" style="image-rendering:pixelated;max-width:100%"></canvas>
        </div>
        <div>
          <div style="background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:14px">
            <div style="font-size:11px;text-transform:uppercase;letter-spacing:.5px;color:var(--gold-dim);margin-bottom:8px">Capa activa</div>
            <div id="shiftInfo" style="font-size:13px;margin-bottom:14px;color:#c8cfd8"></div>
            <label style="display:block;font-size:12px;color:var(--muted);margin-bottom:6px">Desplazamiento (shift)</label>
            <input type="range" id="shiftRange" min="0" max="500" value="0" style="width:100%;accent-color:var(--gold)" oninput="shiftUpdate()">
            <div style="display:flex;align-items:center;gap:8px;margin-top:8px">
              <input type="number" id="shiftNum" value="0" style="width:90px;padding:7px;background:#0e1115;border:1px solid var(--line);border-radius:5px;color:var(--gold);font-weight:bold" oninput="shiftSync()">
              <button class="tb-btn" style="padding:7px 10px" onclick="shiftAuto()">Auto</button>
            </div>
          </div>
          <button class="dlbtn" style="width:100%;margin-top:14px" onclick="shiftSaveDisk()">💾 Guardar capa a disco</button>
          <button class="dlbtn" style="width:100%;margin-top:8px;background:var(--green);color:#062b10" onclick="shiftSaveDiskAll()">💾 Guardar TODAS las capas a disco</button>
          <button class="dlbtn" style="width:100%;margin-top:8px;background:#3a4252;color:#fff" onclick="shiftSaveOverride()">📦 Guardar capa en Override (caché)</button>
          <p style="color:var(--muted);font-size:11px;margin-top:10px;line-height:1.5">«A disco» abre el diálogo de guardado del navegador (o tu carpeta si la API está disponible). «Override» lo guarda en el caché interno del editor.</p>
        </div>
      </div>
    </div>
  `);
  const drop=$('shiftDrop'), inp=$('shiftFile');
  drop.onclick=()=>inp.click();
  drop.ondragover=e=>{e.preventDefault();drop.style.background='rgba(232,181,75,.08)';};
  drop.ondragleave=()=>drop.style.background='';
  drop.ondrop=e=>{e.preventDefault();drop.style.background='';shiftLoad(e.dataTransfer.files[0]);};
  inp.onchange=e=>shiftLoad(e.target.files[0]);
};

function shiftLoad(file){
  if(!file||!/\.mdl16$/i.test(file.name)){ toast('Selecciona un archivo .mdl16',true); return; }
  const rd=new FileReader();
  rd.onload=e=>{
    const d=new Uint8Array(e.target.result);
    const frames=MDL.decodeAll(d);
    if(!frames.length){ toast('No se encontraron capas',true); return; }
    _shiftState={frames,active:0,shifts:frames.map(()=>0),fileName:file.webkitRelativePath||file.name};
    $('shiftDrop').style.display='none';
    $('shiftWork').style.display='block';
    // Tabs de capas
    $('shiftTabs').innerHTML=frames.map((f,i)=>
      `<button class="tb-btn" id="shiftTab${i}" onclick="shiftSelect(${i})" style="${i===0?'background:var(--gold);color:#1a1205':''}">Capa ${i} · ${f.width}×${f.height}${f.opaque===0?' (vacía)':''}</button>`
    ).join('');
    shiftSelect(0);
  };
  rd.readAsArrayBuffer(file);
}

function shiftSelect(i){
  _shiftState.active=i;
  const f=_shiftState.frames[i];
  _shiftState.frames.forEach((_,j)=>{ const t=$('shiftTab'+j); if(t){ t.style.background=j===i?'var(--gold)':''; t.style.color=j===i?'#1a1205':''; } });
  $('shiftInfo').innerHTML=`Capa <b>${i}</b> · ${f.width}×${f.height}<br>Píxeles visibles: ${f.opaque}`;
  $('shiftRange').max=f.width;
  $('shiftRange').value=_shiftState.shifts[i];
  $('shiftNum').value=_shiftState.shifts[i];
  shiftRender();
}

function shiftRender(){
  const i=_shiftState.active, f=_shiftState.frames[i];
  const cv=$('shiftCv');
  const src=MDL.toCanvas(f.rows,f.width,_shiftState.shifts[i],false);
  cv.width=src.width; cv.height=src.height;
  cv.getContext('2d').drawImage(src,0,0);
}

function shiftUpdate(){ const i=_shiftState.active; _shiftState.shifts[i]=parseInt($('shiftRange').value); $('shiftNum').value=_shiftState.shifts[i]; shiftRender(); }
function shiftSync(){ const i=_shiftState.active; _shiftState.shifts[i]=parseInt($('shiftNum').value)||0; $('shiftRange').value=_shiftState.shifts[i]; shiftRender(); }
function shiftAuto(){
  const i=_shiftState.active, f=_shiftState.frames[i];
  _shiftState.shifts[i]=MDL.bestShift(f.rows,f.width);
  $('shiftRange').value=_shiftState.shifts[i]; $('shiftNum').value=_shiftState.shifts[i]; shiftRender();
}

// Nombre de archivo de la capa (capa 0 sin sufijo, las demás _L<n>)
function shiftLayerName(i){
  const noExt=_shiftState.fileName.replace(/\.mdl16$/i,'');
  const base=noExt.split('/').pop();
  return i===0?`${base}.png`:`${base}_L${i}.png`;
}
async function shiftSaveDisk(){
  const i=_shiftState.active, f=_shiftState.frames[i];
  const cv=MDL.toCanvas(f.rows,f.width,_shiftState.shifts[i],true);
  if(Disk.supported() && 'showSaveFilePicker' in window){
    try{ const fh=await window.showSaveFilePicker({suggestedName:shiftLayerName(i),types:[{description:'PNG',accept:{'image/png':['.png']}}]});
      const blob=await new Promise(r=>cv.toBlob(r,'image/png')); const w=await fh.createWritable(); await w.write(blob); await w.close(); toast('✅ Guardada a disco'); return; }
    catch(e){ if(e.name==='AbortError') return; }
  }
  const blob=await new Promise(r=>cv.toBlob(r,'image/png')); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=shiftLayerName(i); a.click(); toast('✅ Descargada');
}
async function shiftSaveDiskAll(){
  let dir=null;
  if('showDirectoryPicker' in window){ dir=await Disk.pickDir(); }
  let n=0;
  for(let i=0;i<_shiftState.frames.length;i++){
    const f=_shiftState.frames[i]; if(f.opaque===0) continue;
    const cv=MDL.toCanvas(f.rows,f.width,_shiftState.shifts[i],true);
    await Disk.saveCanvas(cv, shiftLayerName(i)); n++;
  }
  toast(`✅ ${n} capas guardadas${dir?' en tu carpeta':' (descargas)'}`);
}

function overridePathFor(origPath,layer){
  // Override/<ruta original sin extensión>_L<n>.png  (capa 0 sin sufijo)
  const noExt=origPath.replace(/\.mdl16$/i,'');
  const suffix=layer===0?'':`_L${layer}`;
  return `Override/${noExt}${suffix}.png`;
}

async function shiftSaveOverride(){
  const i=_shiftState.active, f=_shiftState.frames[i];
  const cv=MDL.toCanvas(f.rows,f.width,_shiftState.shifts[i],false);
  cv.toBlob(async blob=>{
    const path=overridePathFor(_shiftState.fileName,i);
    await odbSave(path,blob,{shift:_shiftState.shifts[i],date:new Date().toISOString()});
    toast('✅ Guardada en '+path);
  });
}

async function shiftSaveAll(){
  let n=0;
  for(let i=0;i<_shiftState.frames.length;i++){
    const f=_shiftState.frames[i];
    if(f.opaque===0) continue; // saltar capas vacías
    await new Promise(res=>{
      const cv=MDL.toCanvas(f.rows,f.width,_shiftState.shifts[i],false);
      cv.toBlob(async blob=>{ await odbSave(overridePathFor(_shiftState.fileName,i),blob,{shift:_shiftState.shifts[i],date:new Date().toISOString()}); n++; res(); });
    });
  }
  toast(`✅ ${n} capas guardadas en Override`);
}

