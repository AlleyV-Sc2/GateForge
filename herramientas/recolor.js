"use strict";
// ============ RECOLOR (cambiar colores + guardar a disco) ============
let _recolor={img:null,name:'imagen.png'};
$('btnRecolorTool').onclick=()=>{
  mdlModal('🎨 Recolorear imagen y guardar',`
    <div id="rcDrop" style="border:3px dashed var(--gold);padding:30px;text-align:center;border-radius:12px;cursor:pointer">
      <p style="font-size:1.05em">🖼️ Arrastra o haz clic — carga un <b>.png</b>, <b>.jpg</b> o un <b>.mdl16</b></p>
      <input type="file" id="rcFile" accept=".png,.jpg,.jpeg,.webp,.mdl16" style="display:none">
    </div>
    <div id="rcWork" style="display:none">
      <div style="display:grid;grid-template-columns:1fr 300px;gap:18px;margin-top:14px">
        <div style="text-align:center;background:repeating-conic-gradient(#191d22 0 25%,#20252c 0 50%) 0/16px 16px;border:1px solid var(--line);border-radius:8px;padding:10px;overflow:auto;max-height:460px">
          <canvas id="rcCanvas" style="image-rendering:pixelated;max-width:100%"></canvas>
        </div>
        <div style="background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:14px">
          ${['Tono|hue|-180|180|0','Saturación|sat|0|300|100','Brillo|bri|0|300|100','Contraste|con|0|300|100'].map(s=>{const[l,id,mn,mx,vv]=s.split('|');return `<label style="display:block;font-size:12px;color:var(--muted);margin:8px 0 2px">${l}: <span id="rc_${id}_v">${vv}</span></label><input type="range" id="rc_${id}" min="${mn}" max="${mx}" value="${vv}" style="width:100%;accent-color:var(--gold)" oninput="rcUpdate()">`;}).join('')}
          <label style="display:block;font-size:12px;color:var(--muted);margin:10px 0 2px">Tinte de color</label>
          <div style="display:flex;align-items:center;gap:8px">
            <input type="color" id="rc_tint" value="#ffffff" oninput="rcUpdate()" style="width:46px;height:30px;border:none;background:none;cursor:pointer">
            <input type="range" id="rc_tintamt" min="0" max="100" value="0" style="flex:1;accent-color:var(--gold)" oninput="rcUpdate()">
            <span id="rc_tintamt_v" style="font-size:12px;color:var(--muted)">0%</span>
          </div>
          <button class="tb-btn" style="width:100%;margin-top:12px" onclick="rcReset()">↺ Restablecer</button>
        </div>
      </div>
      <div style="display:flex;gap:10px;margin-top:14px">
        <button class="dlbtn" style="flex:1" onclick="rcSave()">💾 Guardar a disco</button>
        <button class="dlbtn" style="flex:1;background:#3a4252;color:#fff" onclick="rcLoadAnother()">📂 Cargar otra</button>
      </div>
    </div>
  `);
  const drop=$('rcDrop'), inp=$('rcFile');
  drop.onclick=()=>inp.click();
  drop.ondragover=e=>{e.preventDefault();drop.style.background='rgba(232,181,75,.08)';};
  drop.ondragleave=()=>drop.style.background='';
  drop.ondrop=e=>{e.preventDefault();drop.style.background='';rcLoad(e.dataTransfer.files[0]);};
  inp.onchange=e=>rcLoad(e.target.files[0]);
};
function rcLoad(file){
  if(!file) return;
  _recolor.name=file.name.replace(/\.(mdl16|jpg|jpeg|webp)$/i,'.png');
  if(/\.mdl16$/i.test(file.name)){
    const rd=new FileReader();
    rd.onload=e=>{ const d=new Uint8Array(e.target.result); const frames=MDL.decodeAll(d).filter(f=>f.opaque>0); let cv=null; if(frames.length){ frames.sort((a,b)=>b.opaque-a.opaque); cv=cropCanvas(MDL.toCanvas(frames[0].rows,frames[0].width,0,false)); } const im=new Image(); im.onload=()=>rcReady(im); im.src=cv?cv.toDataURL():''; };
    rd.readAsArrayBuffer(file);
  } else {
    const rd=new FileReader();
    rd.onload=e=>{ const im=new Image(); im.onload=()=>rcReady(im); im.src=e.target.result; };
    rd.readAsDataURL(file);
  }
}
function rcReady(im){ _recolor.img=im; $('rcDrop').style.display='none'; $('rcWork').style.display='block'; rcReset(); }
function rcReset(){ ['hue:0','sat:100','bri:100','con:100','tintamt:0'].forEach(s=>{const[id,v]=s.split(':');$('rc_'+id).value=v;const vs=$('rc_'+id+'_v'); if(vs)vs.textContent=(id==='tintamt'?v+'%':v);}); $('rc_tint').value='#ffffff'; rcUpdate(); }
function rcUpdate(){
  const im=_recolor.img; if(!im) return;
  const hue=+$('rc_hue').value, sat=+$('rc_sat').value, bri=+$('rc_bri').value, con=+$('rc_con').value, tA=+$('rc_tintamt').value;
  $('rc_hue_v').textContent=hue; $('rc_sat_v').textContent=sat; $('rc_bri_v').textContent=bri; $('rc_con_v').textContent=con; $('rc_tintamt_v').textContent=tA+'%';
  const cv=$('rcCanvas'); cv.width=im.naturalWidth; cv.height=im.naturalHeight;
  const ctx=cv.getContext('2d');
  ctx.clearRect(0,0,cv.width,cv.height);
  ctx.filter=`hue-rotate(${hue}deg) saturate(${sat}%) brightness(${bri}%) contrast(${con}%)`;
  ctx.drawImage(im,0,0);
  ctx.filter='none';
  if(tA>0){ // tinte: multiplicar manteniendo alpha
    const tc=$('rc_tint').value; const tr=parseInt(tc.slice(1,3),16),tg=parseInt(tc.slice(3,5),16),tb=parseInt(tc.slice(5,7),16);
    const id=ctx.getImageData(0,0,cv.width,cv.height), dd=id.data, k=tA/100;
    for(let i=0;i<dd.length;i+=4){ if(dd[i+3]===0)continue; dd[i]=dd[i]*(1-k)+(dd[i]*tr/255)*k; dd[i+1]=dd[i+1]*(1-k)+(dd[i+1]*tg/255)*k; dd[i+2]=dd[i+2]*(1-k)+(dd[i+2]*tb/255)*k; }
    ctx.putImageData(id,0,0);
  }
}
async function rcSave(){
  const cv=$('rcCanvas');
  if(Disk.supported() && 'showSaveFilePicker' in window){
    try{ const fh=await window.showSaveFilePicker({suggestedName:_recolor.name, types:[{description:'PNG',accept:{'image/png':['.png']}}]});
      const blob=await new Promise(r=>cv.toBlob(r,'image/png')); const w=await fh.createWritable(); await w.write(blob); await w.close(); toast('✅ Guardado a disco'); return; }
    catch(e){ if(e.name==='AbortError') return; }
  }
  const blob=await new Promise(r=>cv.toBlob(r,'image/png')); const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=_recolor.name; a.click(); toast('✅ Descargado');
}
function rcLoadAnother(){ $('rcWork').style.display='none'; $('rcDrop').style.display='block'; $('rcFile').value=''; _recolor.img=null; }

